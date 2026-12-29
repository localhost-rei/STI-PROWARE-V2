<?php

namespace App\Http\Controllers;

use App\Enums\PreorderStatus;
use App\Enums\ProductStatus;
use App\Http\Requests\SetPreorderPaymentDatesRequest;
use App\Http\Requests\UpdatePreorderCloseDateRequest;
use App\Models\Preorder;
use App\Models\Product;
use App\Services\Preorders\BackOrders;
use App\Services\Preorders\PaymentDates;
use App\Services\Preorders\PreorderStages;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The Specialist's Preorders page. Each Preorder product goes through
 * three stages: Taking preorders (students can still preorder), To order
 * (preorders closed: order that many in the eStore), and Arrived (the
 * product is for sale and the students who preordered were told). A product
 * for sale whose sold-out sizes students preordered is Waiting for restock
 * (order more in the eStore, or say a size will not be restocked). The page
 * shows how many products and pieces are in each stage, each product's
 * pieces per size or color, who preordered, the close date (which she can
 * move), and a CSV export of what is still to order. Cancelled and closed
 * preorders are not counted.
 *
 * The stages and their numbers are in PreorderStages (shared with the phone).
 */
class PreorderController extends Controller
{
    public const STAGES = PreorderStages::STAGES;

    /** Students listed in the details popup; the full list has its own page. */
    public const DETAILS_SHOWN = 100;

    /**
     * Products by stage (To order in eStore by default since 6 Dec 2026, as
     * Orders opens on Ready to Release; All lists to order and waiting for
     * restock first, then those taking preorders closing soonest, then
     * arrived ones), with a search, the numbers per stage, and one product's
     * details when asked.
     */
    public function index(Request $request): Response
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'stage' => ['nullable', Rule::in(self::STAGES)],
            'details' => ['nullable', 'integer'],
        ]);
        $search = trim((string) ($validated['search'] ?? ''));
        $stage = $validated['stage'] ?? 'to_order';
        $today = now()->toDateString();

        $products = PreorderStages::products($stage, $search)
            ->paginate(20)
            ->withQueryString();

        $ids = $products->getCollection()->modelKeys();
        $waiting = PreorderStages::countsByVariant($ids, PreorderStatus::Active);
        $arrived = PreorderStages::countsByVariant($ids, PreorderStatus::Arrived);

        return Inertia::render('preorders/index', [
            'products' => $products->through(fn (Product $product): array => [
                ...PreorderStages::productSummary($product, $stage),
                'variants' => (PreorderStages::stageOf($product, $stage) === 'arrived' ? $arrived : $waiting)->get($product->id, collect())->values()->all(),
            ]),
            'filters' => ['search' => $search === '' ? null : $search, 'stage' => $stage],
            'summary' => PreorderStages::summary(),
            // Back orders by status (panel revision A2): Pending, Filled, Cancelled, Not restocked.
            'backOrders' => BackOrders::counts(),
            'details' => Inertia::optional(fn (): ?array => isset($validated['details']) ? $this->details((int) $validated['details'], $stage) : null),
            'today' => $today,
        ]);
    }

    /**
     * Who preordered one product (the full list): each student, size or
     * color, how many, and whether it arrived.
     */
    public function show(Product $product): Response
    {
        $product = PreorderStages::withPreorderTotals(Product::query()->whereKey($product->id))
            ->with('mainPhoto')
            ->firstOrFail();

        return Inertia::render('preorders/show', [
            'product' => [
                ...PreorderStages::productSummary($product),
                'variants' => PreorderStages::countsByVariant([$product->id], PreorderStages::countedStatus($product))->get($product->id, collect())->values()->all(),
            ],
            'preorders' => PreorderStages::preordersOf($product)
                ->paginate(50)
                ->withQueryString()
                ->through(fn (Preorder $preorder): array => PreorderStages::preorderRow($preorder)),
            'today' => now()->toDateString(),
        ]);
    }

    /**
     * What to order in the eStore, as a CSV file that opens in Excel: the
     * products whose preorders closed and the sold-out sizes students are
     * waiting for, only the sizes or colors with pieces, and a total per
     * product. With ?product= it is that one product's preorders so far.
     * The Item Code column is left out when no row has one.
     */
    /**
     * Every back order (panel revision A2), the newest first, with its status
     * kept apart: Pending, Filled, Cancelled or Not restocked. PROWARE has no
     * returned orders, which the last line says.
     */
    public function exportBackOrders(): StreamedResponse
    {
        $backOrders = BackOrders::query()
            ->with(['student', 'product', 'variant'])
            ->latest('id')
            ->get();

        return response()->streamDownload(function () use ($backOrders): void {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Date placed', 'Buyer', 'Product', 'Size / Color', 'Item Code', 'Pieces', 'Status']);

            foreach ($backOrders as $backOrder) {
                fputcsv($out, [
                    $backOrder->created_at?->format('M j, Y'),
                    $backOrder->student->name,
                    $backOrder->product->name,
                    $backOrder->variant === null || $backOrder->variant->choices === [] ? '' : $backOrder->variant->label(),
                    $backOrder->variant?->estore_item_code ?? '',
                    $backOrder->quantity,
                    BackOrders::STATUSES[BackOrders::statusOf($backOrder)]['label'],
                ]);
            }

            fputcsv($out, []);
            fputcsv($out, ['Returned orders: none. A release is final and there are no refunds.']);
            fclose($out);
        }, 'back-orders-'.now()->toDateString().'.csv', ['Content-Type' => 'text/csv']);
    }

    public function export(Request $request): StreamedResponse
    {
        $productId = $request->integer('product') ?: null;
        $products = ($productId !== null
            ? Product::query()->whereKey($productId)
            : Product::query()->where(fn (Builder $either) => $either
                ->where(fn (Builder $closed) => PreorderStages::inStage($closed, 'to_order'))
                ->orWhere(fn (Builder $soldOut) => PreorderStages::inStage($soldOut, 'sold_out'))))
            ->with(['variants' => fn ($variants) => $variants->orderBy('position')->orderBy('id')])
            ->orderBy('name')
            ->get();
        $counts = PreorderStages::countsByVariant($products->modelKeys(), PreorderStatus::Active);
        $studentsByProduct = Preorder::query()
            ->where('status', PreorderStatus::Active)
            ->whereIn('product_id', $products->modelKeys())
            ->groupBy('product_id')
            ->selectRaw('product_id, count(distinct user_id) as students')
            ->pluck('students', 'product_id');

        // Only sizes or colors someone preordered.
        $rows = [];

        foreach ($products as $product) {
            $variantCounts = $counts->get($product->id, collect())->keyBy('id');
            $productRows = [];

            foreach ($product->variants as $variant) {
                $pieces = (int) ($variantCounts->get($variant->id)['pieces'] ?? 0);

                if ($pieces > 0) {
                    $productRows[] = [
                        'product' => $product->name,
                        'variant' => $variant->choices === [] ? '' : $variant->label(),
                        'code' => $variant->estore_item_code ?? '',
                        'close' => $product->status === ProductStatus::Preorder ? ($product->preorders_close_on?->format('M j, Y') ?? '') : 'Out of stock',
                        'students' => (int) ($variantCounts->get($variant->id)['students'] ?? 0),
                        'pieces' => $pieces,
                    ];
                }
            }

            if (count($productRows) > 1) {
                $productRows[] = [
                    'product' => $product->name,
                    'variant' => 'Total',
                    'code' => '',
                    'close' => '',
                    'students' => (int) ($studentsByProduct[$product->id] ?? 0),
                    'pieces' => array_sum(array_column($productRows, 'pieces')),
                ];
            }

            array_push($rows, ...$productRows);
        }

        $withCodes = collect($rows)->contains(fn (array $row): bool => $row['code'] !== '');
        $fileName = ($productId !== null && $products->isNotEmpty()
            ? Str::slug($products->first()->name).'-preorders-'
            : 'what-to-order-').now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($rows, $withCodes): void {
            $file = fopen('php://output', 'w');

            if ($file === false) {
                return;
            }

            // Lets Excel read the file as UTF-8 (₱, ñ).
            fwrite($file, "\xEF\xBB\xBF");
            fputcsv($file, array_values(array_filter(
                ['Product', 'Size / Color', $withCodes ? 'Item Code' : null, 'Preorders Close', 'No. of Students', 'Pieces to Order'],
                fn (?string $heading): bool => $heading !== null,
            )), escape: '');

            foreach ($rows as $row) {
                if (! $withCodes) {
                    unset($row['code']);
                }

                fputcsv($file, array_values($row), escape: '');
            }

            fclose($file);
        }, $fileName, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Move the last day students can preorder the product.
     */
    /**
     * Set the payment dates of the item's preorders; the buyers with
     * unpaid preorders are told.
     */
    public function updatePaymentDates(SetPreorderPaymentDatesRequest $request, Product $product): RedirectResponse
    {
        Inertia::flash('toast', [
            'type' => 'success',
            'message' => PaymentDates::set($product, (string) $request->input('preorder_pay_from'), (string) $request->input('preorders_close_on')),
        ]);

        return back();
    }

    public function updateCloseDate(UpdatePreorderCloseDateRequest $request, Product $product): RedirectResponse
    {
        $closeOn = CarbonImmutable::parse((string) $request->input('preorders_close_on'));
        $product->update(['preorders_close_on' => $closeOn->toDateString()]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Preorders for {$product->name} will now close on {$closeOn->format('M j, Y')}.",
        ]);

        return back();
    }

    /**
     * One product for the details popup: pieces per size or color (what to
     * order) and the students who preordered, the newest first.
     *
     * @return array<string, mixed>|null
     */
    private function details(int $productId, string $tab = 'all'): ?array
    {
        $product = PreorderStages::withPreorderTotals(Product::query()->whereKey($productId))->with('mainPhoto')->first();

        if ($product === null) {
            return null;
        }

        $preorders = PreorderStages::preordersOf($product, $tab);

        return [
            ...PreorderStages::productSummary($product, $tab),
            'variants' => PreorderStages::countsByVariant([$product->id], PreorderStages::countedStatus($product, $tab))->get($product->id, collect())->values()->all(),
            'preorders' => array_values($preorders->clone()->limit(self::DETAILS_SHOWN)->get()->map(fn (Preorder $preorder): array => PreorderStages::preorderRow($preorder))->all()),
            'preorders_count' => $preorders->count(),
        ];
    }
}
