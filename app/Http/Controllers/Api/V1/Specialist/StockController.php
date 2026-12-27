<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Http\Controllers\Controller;
use App\Http\Requests\FilterStockHistoryRequest;
use App\Models\Product;
use App\Services\Stock\LowStockAlerts;
use App\Services\Stock\ProductStock;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Stock lookup on the Specialist's phone: find a product by name, or only
 * those to reorder or out of stock (the website's and the Dashboard's
 * Reorder now and Out of stock lists, same rules and numbers), then see each
 * size or color's pieces, Reorder Point and the history of changes, as on the
 * website's Stock History page (ProductStock).
 */
class StockController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'stock' => ['nullable', Rule::in(['low', 'out'])],
        ], [
            'stock.in' => 'Choose Reorder now or Out of stock.',
        ]);
        $search = trim((string) ($validated['search'] ?? ''));
        $stock = $validated['stock'] ?? null;
        $matching = Product::query()->when($search !== '', fn (Builder $query) => $query->whereLike('name', "%{$search}%"));

        $products = (clone $matching)
            ->with(['mainPhoto', 'options'])
            ->withSum('variants', 'stock_on_hand')
            ->withSum('variants', 'held_pieces')
            ->withCount([
                'variants as low_sizes_count' => fn (Builder $variants) => $variants->lowOnShelf(),
                'variants as sold_out_sizes_count' => fn (Builder $variants) => $variants->nothingLeft(),
            ])
            ->when($stock === 'low', fn (Builder $query) => $query->lowButNotOut())
            ->when($stock === 'out', fn (Builder $query) => $query->soldOut())
            ->orderBy('name')
            ->orderBy('id')
            ->paginate(20)
            ->withQueryString()
            ->through(function (Product $product): array {
                $isSold = LowStockAlerts::isSold($product);

                return [
                    'id' => $product->id,
                    'name' => $product->name,
                    'photo_url' => $product->mainPhoto?->url(),
                    // In the store with no pieces left reads as Out of stock, not Available.
                    'status_label' => $isSold && (int) $product->getAttribute('variants_sum_stock_on_hand') === 0
                        ? 'Out of stock'
                        : $product->status->label(),
                    'stock_on_hand' => (int) $product->getAttribute('variants_sum_stock_on_hand'),
                    'held_pieces' => (int) $product->getAttribute('variants_sum_held_pieces'),
                    'low_stock_alert_at' => $product->low_stock_alert_at,
                    'is_sold' => $isSold,
                    // As the website's Reorder now list: a size with some pieces left, at or below its Reorder Point.
                    'is_low' => $isSold && (int) $product->getAttribute('low_sizes_count') > 0,
                    // As the website's Out of stock list: sizes with nothing left to sell.
                    'sold_out_sizes' => $isSold ? (int) $product->getAttribute('sold_out_sizes_count') : 0,
                    // "size" or "color", so the phone says "2 colors out" for a tumbler.
                    'option_name' => $product->singleOptionName(),
                ];
            });

        // The three tabs' counts (All products, Reorder now, Out of stock), following the search.
        return response()->json([
            ...$products->toArray(),
            'counts' => [
                'all' => (clone $matching)->count(),
                'low' => (clone $matching)->lowButNotOut()->count(),
                'out' => (clone $matching)->soldOut()->count(),
            ],
        ]);
    }

    /**
     * One product's stock per size or color and its latest changes.
     */
    public function show(FilterStockHistoryRequest $request, Product $product): JsonResponse
    {
        return response()->json([
            ...ProductStock::summary($product),
            'movements' => ProductStock::history($product, $request->variantId()),
        ]);
    }
}
