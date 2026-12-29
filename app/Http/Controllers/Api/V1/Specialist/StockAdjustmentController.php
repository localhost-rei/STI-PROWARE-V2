<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Actions\Stock\CorrectStock;
use App\Enums\StockCorrectionReason;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreStockCorrectionRequest;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Services\Stock\StockCost;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * Adjust Stock on the Specialist's phone (29 Dec 2026), as on the website's
 * Stock Adjustments: one Reason, a number for each size or color to adjust,
 * the same checks (StoreStockCorrectionRequest) and the same message.
 */
class StockAdjustmentController extends Controller
{
    /**
     * The reasons, and each size or color with its stock, the pieces held for
     * orders and arrived preorders, and what a piece last cost on the eStore
     * (null when never delivered: the pop-up then asks).
     */
    public function show(Product $product): JsonResponse
    {
        $product->loadMissing('variants');

        return response()->json([
            'product' => [
                'id' => $product->id,
                'name' => $product->name,
                'stock_on_hand' => (int) $product->variants->sum('stock_on_hand'),
            ],
            'reasons' => StockCorrectionReason::options(),
            'variants' => $product->variants->map(fn (ProductVariant $variant): array => [
                'id' => $variant->id,
                'label' => $variant->label(),
                'stock_on_hand' => $variant->stock_on_hand,
                'held_pieces' => $variant->held_pieces + $variant->preorder_held_pieces,
                'last_piece_cost_centavos' => StockCost::lastPieceCost($variant->id),
            ])->values(),
        ]);
    }

    /**
     * Adjusts each size or color sent, all or none.
     */
    public function store(StoreStockCorrectionRequest $request, Product $product, CorrectStock $correctStock): JsonResponse
    {
        $reason = $request->reason();

        $corrections = DB::transaction(fn (): array => array_map(
            fn (array $item): array => [
                $item['variant'],
                $correctStock->handle($item['variant'], $request->user(), $reason, $item['amount'], $request->note(), $item['centavos_per_piece']),
            ],
            $request->adjustments(),
        ));

        return response()->json(['message' => CorrectStock::productMessage($product, $reason, $corrections)]);
    }
}
