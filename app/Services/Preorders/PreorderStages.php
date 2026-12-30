<?php

namespace App\Services\Preorders;

use App\Enums\PreorderStatus;
use App\Enums\ProductStatus;
use App\Models\Preorder;
use App\Models\Product;
use App\Models\ProductVariant;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;

/**
 * The stages of the Preorders page, shared by the website and the
 * Specialist's phone so both list the same products with the same numbers.
 * Each Preorder product goes through three stages: Taking preorders
 * (students can still preorder), To order (preorders closed: order that many
 * in the eStore), and Arrived (the product is for sale and the students who
 * preordered were told). A product for sale whose sold-out sizes students
 * preordered is a Back Order (order more in the eStore, or say a size will
 * not be restocked). Cancelled and closed preorders are not counted.
 *
 * @phpstan-type VariantCount array{id: int, label: string|null, estore_item_code: string|null, students: int, pieces: int, paid_pieces: int, free_to_sell: int, not_restocked: bool}
 */
final class PreorderStages
{
    public const STAGES = ['all', 'sold_out', 'open', 'to_order', 'arrived'];

    /**
     * The products of a stage, with their totals and main photo, matching
     * the search: on All, to order and waiting for restock first, then
     * those taking preorders closing soonest, then arrived ones.
     *
     * @return Builder<Product>
     */
    public static function products(string $stage, string $search = ''): Builder
    {
        return self::withPreorderTotals(self::inStage(Product::query(), $stage))
            ->with('mainPhoto')
            ->when($search !== '', fn (Builder $query) => $query->whereLike('name', "%{$search}%"))
            ->orderByRaw(
                "case when status = 'preorder' and preorders_close_on >= ? then 1 when status in ('available', 'on_sale') and exists (select 1 from preorders where preorders.product_id = products.id and preorders.status = 'active') then 0 when status in ('available', 'on_sale') then 2 when status = 'preorder' and preorders_close_on is null then 1 else 0 end",
                [now()->toDateString()],
            )
            ->orderByRaw('case when preorders_close_on is null then 1 else 0 end')
            ->orderBy('preorders_close_on')
            ->orderBy('name');
    }

    /**
     * Keeps the products in a stage:
     * - open: Preorder products still taking preorders;
     * - to_order: Preorder products whose preorders closed with pieces to
     *   order (and products taken off preorder that still have waiting
     *   preorders);
     * - sold_out: products for sale with preorders waiting for a sold-out
     *   size, or a size marked as not restocked;
     * - arrived: products for sale whose preorders arrived.
     *
     * @param  Builder<Product>  $query
     * @return Builder<Product>
     */
    public static function inStage(Builder $query, string $stage): Builder
    {
        $soldOut = fn (Builder $products) => $products
            ->whereIn('status', [ProductStatus::Available, ProductStatus::OnSale])
            ->where(fn (Builder $either) => $either
                ->whereHas('preorders', fn (Builder $preorders) => $preorders->where('status', PreorderStatus::Active))
                ->orWhereHas('variants', fn (Builder $variants) => $variants->whereNotNull('not_restocked_at')));
        $today = now()->toDateString();
        $open = fn (Builder $products) => $products
            ->where('status', ProductStatus::Preorder)
            ->where(fn (Builder $date) => $date->whereNull('preorders_close_on')->orWhereDate('preorders_close_on', '>=', $today));
        $toOrder = fn (Builder $products) => $products
            ->where(fn (Builder $either) => $either
                // A closed preorder nobody bought has nothing to order (the user, 30 Dec 2026).
                ->where(fn (Builder $closed) => $closed->where('status', ProductStatus::Preorder)->whereDate('preorders_close_on', '<', $today)
                    ->whereHas('preorders', fn (Builder $preorders) => $preorders->countedAs(PreorderStatus::Active)))
                ->orWhere(fn (Builder $other) => $other
                    ->whereNotIn('status', [ProductStatus::Preorder, ProductStatus::Available, ProductStatus::OnSale])
                    ->whereHas('preorders', fn (Builder $preorders) => $preorders->where('status', PreorderStatus::Active))));
        $arrived = fn (Builder $products) => $products
            ->whereIn('status', [ProductStatus::Available, ProductStatus::OnSale])
            ->whereHas('preorders', fn (Builder $preorders) => $preorders->whereIn('status', PreorderStatus::arrivedGroup()));

        return match ($stage) {
            'open' => $query->where($open),
            'to_order' => $query->where($toOrder),
            'sold_out' => $query->where($soldOut),
            'arrived' => $query->where($arrived),
            default => $query->where(fn (Builder $any) => $any->where($open)->orWhere($toOrder)->orWhere($soldOut)->orWhere($arrived)),
        };
    }

    /**
     * The product's stage. A product for sale can be both waiting for a
     * restock and arrived: the tab shown decides; on All it is waiting for
     * restock while students wait or a size is marked as not restocked.
     * Needs withPreorderTotals.
     */
    public static function stageOf(Product $product, string $tab = 'all'): string
    {
        if ($product->status === ProductStatus::Preorder) {
            return $product->acceptsPreorders() ? 'open' : 'to_order';
        }

        if (! in_array($product->status, [ProductStatus::Available, ProductStatus::OnSale], true)) {
            return 'to_order';
        }

        if (in_array($tab, ['sold_out', 'arrived'], true)) {
            return $tab;
        }

        return (int) $product->getAttribute('students_count') > 0 || (int) $product->getAttribute('not_restocked_variants') > 0
            ? 'sold_out'
            : 'arrived';
    }

    /**
     * Arrived products count the preorders that arrived; the others count
     * those still waiting.
     */
    public static function countedStatus(Product $product, string $tab = 'all'): PreorderStatus
    {
        return self::stageOf($product, $tab) === 'arrived' ? PreorderStatus::Arrived : PreorderStatus::Active;
    }

    /**
     * How many products, students and pieces are in each stage.
     *
     * @return array<string, array{products: int, students: int, pieces: int}>
     */
    public static function summary(): array
    {
        return [
            'sold_out' => self::numbers('sold_out'),
            'open' => self::numbers('open'),
            'to_order' => self::numbers('to_order'),
            'arrived' => self::numbers('arrived'),
        ];
    }

    /**
     * How many products, students and pieces are in one stage (Arrived
     * counts the preorders that arrived; the others those still waiting).
     *
     * @return array{products: int, students: int, pieces: int}
     */
    public static function numbers(string $stage): array
    {
        $productIds = self::inStage(Product::query(), $stage)->select('id');
        $preorders = Preorder::query()
            ->countedAs($stage === 'arrived' ? PreorderStatus::Arrived : PreorderStatus::Active)
            ->whereIn('product_id', $productIds);

        return [
            'products' => self::inStage(Product::query(), $stage)->count(),
            'students' => (clone $preorders)->distinct()->count('user_id'),
            'pieces' => (int) (clone $preorders)->sum('quantity'),
        ];
    }

    /**
     * The products as listed under a tab: each one's summary and its sizes
     * or colors with the students and pieces counted there.
     *
     * @param  iterable<int, Product>  $products  loaded with withPreorderTotals
     * @return list<array<string, mixed>>
     */
    public static function rows(iterable $products, string $tab): array
    {
        $products = collect($products);
        $ids = $products->map(fn (Product $product): int => $product->id)->all();
        $waiting = self::countsByVariant($ids, PreorderStatus::Active);
        $arrived = self::countsByVariant($ids, PreorderStatus::Arrived);

        return $products->map(fn (Product $product): array => [
            ...self::productSummary($product, $tab),
            'variants' => (self::stageOf($product, $tab) === 'arrived' ? $arrived : $waiting)->get($product->id, collect())->values()->all(),
        ])->values()->all();
    }

    /**
     * The product's preorders that count (waiting, or arrived once it is
     * for sale), the newest first. Once it arrived, also the students who
     * gave up the pieces held for them, so the Specialist sees what became
     * of every hold.
     *
     * @return HasMany<Preorder, Product>
     */
    public static function preordersOf(Product $product, string $tab = 'all'): HasMany
    {
        $status = self::countedStatus($product, $tab);

        return $product->preorders()
            ->where(fn (Builder $query) => $query
                ->countedAs($status)
                ->when($status === PreorderStatus::Arrived, fn (Builder $gaveUp) => $gaveUp->orWhere(fn (Builder $held) => $held
                    ->where('status', PreorderStatus::Cancelled)
                    ->whereNotNull('arrived_at'))))
            ->with(['student', 'variant', 'order'])
            ->latest('id');
    }

    /**
     * @return array{id: int, student_name: string, student_email: string, variant_label: string|null, quantity: int, status: string, status_label: string, created_at: string|null, arrived_at: string|null, held_until: string|null, order_number: string|null}
     */
    public static function preorderRow(Preorder $preorder): array
    {
        $gaveUp = $preorder->status === PreorderStatus::Cancelled && $preorder->arrived_at !== null;

        return [
            'id' => $preorder->id,
            'student_name' => $preorder->student->name,
            'student_email' => $preorder->student->email,
            'variant_label' => $preorder->variant->choices === [] ? null : $preorder->variant->label(),
            'quantity' => $preorder->quantity,
            'status' => $gaveUp ? 'gave_up' : $preorder->status->value,
            'status_label' => $gaveUp ? 'Gave up the pieces' : $preorder->status->staffLabel(),
            'created_at' => $preorder->created_at?->toIso8601String(),
            'arrived_at' => $preorder->arrived_at?->toIso8601String(),
            'held_until' => $preorder->held_until?->toIso8601String(),
            'order_number' => $preorder->order?->number,
        ];
    }

    /**
     * Adds how many students preordered and how many pieces, still waiting
     * and arrived, and when the students were told it arrived.
     *
     * @param  Builder<Product>  $query
     * @return Builder<Product>
     */
    public static function withPreorderTotals(Builder $query): Builder
    {
        $ofProduct = fn (PreorderStatus $status) => Preorder::query()
            ->whereColumn('preorders.product_id', 'products.id')
            ->countedAs($status);

        return $query->addSelect([
            'students_count' => $ofProduct(PreorderStatus::Active)->selectRaw('count(distinct user_id)'),
            'pieces_total' => $ofProduct(PreorderStatus::Active)->selectRaw('coalesce(sum(quantity), 0)'),
            // The waiting pieces already paid at the cashier: the ones to order for.
            'paid_pieces' => $ofProduct(PreorderStatus::Active)->paid()->selectRaw('coalesce(sum(quantity), 0)'),
            'arrived_students' => $ofProduct(PreorderStatus::Arrived)->selectRaw('count(distinct user_id)'),
            'arrived_pieces' => $ofProduct(PreorderStatus::Arrived)->selectRaw('coalesce(sum(quantity), 0)'),
            'arrived_at' => $ofProduct(PreorderStatus::Arrived)->selectRaw('max(arrived_at)'),
            'not_restocked_variants' => ProductVariant::query()
                ->whereColumn('product_variants.product_id', 'products.id')
                ->whereNotNull('not_restocked_at')
                ->selectRaw('count(*)'),
        ]);
    }

    /**
     * @return array{id: int, name: string, photo_url: string|null, status: string, status_label: string, stage: string, preorders_close_on: string|null, preorder_pay_from: string|null, accepts_preorders: bool, students_count: int, pieces_total: int, paid_pieces: int, arrived_at: string|null}
     */
    public static function productSummary(Product $product, string $tab = 'all'): array
    {
        $stage = self::stageOf($product, $tab);
        $arrivedAt = $product->getAttribute('arrived_at');

        return [
            'id' => $product->id,
            'name' => $product->name,
            'photo_url' => $product->mainPhoto?->url(),
            'status' => $product->status->value,
            'status_label' => $product->status->label(),
            'stage' => $stage,
            'preorders_close_on' => $product->preorders_close_on?->toDateString(),
            // The payment dates' start; null until the Specialist sets them.
            'preorder_pay_from' => $product->preorder_pay_from?->toDateString(),
            'accepts_preorders' => $product->acceptsPreorders(),
            'students_count' => (int) $product->getAttribute($stage === 'arrived' ? 'arrived_students' : 'students_count'),
            'pieces_total' => (int) $product->getAttribute($stage === 'arrived' ? 'arrived_pieces' : 'pieces_total'),
            'paid_pieces' => (int) $product->getAttribute('paid_pieces'),
            'arrived_at' => is_string($arrivedAt) ? CarbonImmutable::parse($arrivedAt)->toIso8601String() : null,
        ];
    }

    /**
     * Students and pieces per size or color, for these products, counting
     * preorders with this status.
     *
     * @param  array<int, int>  $productIds
     * @return Collection<int|string, Collection<int|string, VariantCount>> by product id
     */
    public static function countsByVariant(array $productIds, PreorderStatus $status): Collection
    {
        $counts = Preorder::query()
            ->countedAs($status)
            ->whereIn('product_id', $productIds)
            ->groupBy('product_variant_id')
            ->selectRaw('product_variant_id, count(distinct user_id) as students, sum(quantity) as pieces')
            ->get()
            ->keyBy('product_variant_id');
        // Waiting pieces already paid, per size: the ones to order for.
        $paid = $status === PreorderStatus::Active
            ? Preorder::query()->where('status', PreorderStatus::Active)->paid()->whereIn('product_id', $productIds)->groupBy('product_variant_id')->selectRaw('product_variant_id, sum(quantity) as pieces')->pluck('pieces', 'product_variant_id')
            : collect();

        return ProductVariant::query()
            ->whereIn('product_id', $productIds)
            ->orderBy('position')
            ->get()
            ->groupBy('product_id')
            ->map(fn (Collection $variants): Collection => $variants->map(fn (ProductVariant $variant): array => [
                'id' => $variant->id,
                'label' => $variant->choices === [] ? null : $variant->label(),
                'estore_item_code' => $variant->estore_item_code,
                'students' => (int) ($counts->get($variant->id)?->getAttribute('students') ?? 0),
                'pieces' => (int) ($counts->get($variant->id)?->getAttribute('pieces') ?? 0),
                'paid_pieces' => (int) ($paid->get($variant->id) ?? 0),
                'free_to_sell' => $variant->freeToSell(),
                'not_restocked' => $variant->not_restocked_at !== null,
            ]));
    }
}
