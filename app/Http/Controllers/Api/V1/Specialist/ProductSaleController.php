<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Actions\Sales\EndSale;
use App\Actions\Sales\PutOnSale;
use App\Enums\ProductStatus;
use App\Http\Controllers\Controller;
use App\Http\Controllers\ProductSaleController as WebsiteProductSaleController;
use App\Http\Requests\PutOnSaleRequest;
use App\Models\Product;
use App\Services\Sales\HeadOfficeCost;
use Illuminate\Http\JsonResponse;

/**
 * Put on Sale on the Specialist's phone (29 Dec 2026), as on the website:
 * the same pop-up details, the same checks (PutOnSaleRequest) and the same
 * messages. Change Sale saves again; End Sale ends it early.
 */
class ProductSaleController extends Controller
{
    /**
     * The normal prices, the variants by price, the Cost and the running sale.
     */
    public function show(Product $product, HeadOfficeCost $headOfficeCost): JsonResponse
    {
        return app(WebsiteProductSaleController::class)->show($product, $headOfficeCost);
    }

    public function store(PutOnSaleRequest $request, Product $product, PutOnSale $putOnSale): JsonResponse
    {
        $endsAt = $putOnSale->handle(
            $product,
            $request->piecePriceCentavos(),
            $request->groupSalePrices(),
            $request->packSalePrices(),
            $request->integer('days'),
        );

        return response()->json([
            'message' => WebsiteProductSaleController::onSaleMessage($product, $endsAt),
            'ends_at' => $endsAt->toIso8601String(),
        ]);
    }

    public function destroy(Product $product, EndSale $endSale): JsonResponse
    {
        abort_unless($product->status === ProductStatus::OnSale, 404, 'This product is not on sale.');

        $endSale->handle($product);

        return response()->json(['message' => WebsiteProductSaleController::endedMessage($product)]);
    }
}
