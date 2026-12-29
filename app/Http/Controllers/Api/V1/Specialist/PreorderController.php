<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Actions\Preorders\MarkNotRestocked;
use App\Http\Controllers\Controller;
use App\Http\Requests\MarkNotRestockedRequest;
use App\Http\Requests\SetPreorderPaymentDatesRequest;
use App\Models\Preorder;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Services\Preorders\PaymentDates;
use App\Services\Preorders\PreorderStages;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The Specialist's Preorders on the phone (29 Dec 2026, design B), the same
 * lists and numbers as the website's Preorders page (PreorderStages): the
 * tabs To order (opens first), Back Orders, Taking Preorders and Arrived; one
 * product with its sizes and who preordered; Change Dates and Won't be
 * restocked, as on the website. The Excel exports stay on the website.
 */
class PreorderController extends Controller
{
    /** The phone's tabs: the website's stages without All. */
    public const TABS = ['to_order', 'sold_out', 'open', 'arrived'];

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'stage' => ['nullable', Rule::in(self::TABS)],
        ], [
            'stage.in' => 'Choose To order, Back Orders, Taking Preorders or Arrived.',
        ]);
        $search = trim((string) ($validated['search'] ?? ''));
        $stage = $validated['stage'] ?? 'to_order';

        $products = PreorderStages::products($stage, $search)->paginate(20)->withQueryString();

        return response()->json([
            ...$products->toArray(),
            'data' => PreorderStages::rows($products->getCollection(), $stage),
            // Each tab's products, following the search.
            'counts' => collect(self::TABS)->mapWithKeys(fn (string $tab): array => [
                $tab => PreorderStages::products($tab, $search)->count(),
            ])->all(),
            // The pieces of the open tab, for the line above the list.
            'pieces' => PreorderStages::numbers($stage)['pieces'],
        ]);
    }

    /**
     * One product as it shows under a tab: its numbers and its sizes or
     * colors (the buyers come page by page from buyers()).
     */
    public function show(Request $request, Product $product): JsonResponse
    {
        $tab = $this->tab($request);
        $product = PreorderStages::withPreorderTotals(Product::query()->whereKey($product->id))->with('mainPhoto')->firstOrFail();

        return response()->json([
            ...PreorderStages::rows([$product], $tab)[0],
            'buyers_count' => PreorderStages::preordersOf($product, $tab)->count(),
        ]);
    }

    /**
     * Who preordered the product, the newest first, 20 at a time.
     */
    public function buyers(Request $request, Product $product): JsonResponse
    {
        $tab = $this->tab($request);
        $product = PreorderStages::withPreorderTotals(Product::query()->whereKey($product->id))->firstOrFail();

        return response()->json(
            PreorderStages::preordersOf($product, $tab)
                ->paginate(20)
                ->withQueryString()
                ->through(fn (Preorder $preorder): array => PreorderStages::preorderRow($preorder)),
        );
    }

    /**
     * Change Dates, as on the website: buyers with unpaid preorders are told.
     */
    public function paymentDates(SetPreorderPaymentDatesRequest $request, Product $product): JsonResponse
    {
        return response()->json([
            'message' => PaymentDates::set($product, (string) $request->input('preorder_pay_from'), (string) $request->input('preorders_close_on')),
        ]);
    }

    /**
     * Won't be restocked, as on the website: every preorder waiting for the
     * size is closed and each buyer is told.
     */
    public function notRestocked(MarkNotRestockedRequest $request, ProductVariant $variant, MarkNotRestocked $markNotRestocked): JsonResponse
    {
        $students = $markNotRestocked->handle($variant, $request->reason());

        return response()->json([
            'message' => MarkNotRestocked::message($variant->load('product'), $students),
        ]);
    }

    /**
     * The tab the product was opened from (it decides Back Order or
     * Arrived for a product that is both); none = as on the website's All.
     */
    private function tab(Request $request): string
    {
        $validated = $request->validate([
            'stage' => ['nullable', Rule::in(self::TABS)],
        ], [
            'stage.in' => 'Choose To order, Back Orders, Taking Preorders or Arrived.',
        ]);

        return $validated['stage'] ?? 'all';
    }
}
