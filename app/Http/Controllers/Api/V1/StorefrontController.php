<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StoreType;
use App\Http\Controllers\Controller;
use App\Http\Requests\FilterStorefrontRequest;
use App\Models\Product;
use App\Services\Shop\BuyerLimit;
use App\Services\Storefront\StorefrontFeed;
use App\Services\Storefront\StorefrontProduct;
use App\Services\Storefront\StorefrontUniformSets;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The storefront on the phone app: the same sections and product views as
 * the website (StorefrontFeed, StorefrontProduct).
 */
class StorefrontController extends Controller
{
    /**
     * Coming Soon, On Sale and Uniform Sets, for the top of the Home screen,
     * only what matches the search when there is one; every one of them when
     * On Sale or Preorder is opened on its own (view). Also the store pop-up
     * (back in stock and on sale, never searched), the banner's changing
     * cards, the types All Merchandise can be narrowed to, and the items in
     * the buyer's wishlist (the filled hearts), like the website.
     */
    public function home(FilterStorefrontRequest $request): JsonResponse
    {
        $search = $request->search();
        $view = $request->view();
        $user = $request->user('sanctum');

        return response()->json([
            'coming_soon' => StorefrontFeed::comingSoon($search, $view === 'preorder' ? StorefrontFeed::VIEW_ALL_LIMIT : 20),
            'on_sale' => StorefrontFeed::onSale($search, $view === 'on_sale' ? StorefrontFeed::VIEW_ALL_LIMIT : 20),
            'uniform_sets' => StorefrontUniformSets::all($search),
            // The most uniform sets this buyer can add at once (BuyerLimit).
            'most_per_item' => BuyerLimit::for($user),
            'spotlight' => StorefrontFeed::spotlight(),
            // The banner shows only on the whole store.
            'deck' => $search === null && $view === null ? StorefrontFeed::deck() : [],
            'types' => StoreType::options(),
            'wishlisted_ids' => $user?->isBuyer() ? $user->wishlistItems()->distinct()->pluck('product_id')->all() : [],
        ]);
    }

    /**
     * All Merchandise, 20 at a time, by name (the search of every section,
     * and find, typed at All Merchandise), Available / Out of Stock and type.
     */
    public function merchandise(FilterStorefrontRequest $request): JsonResponse
    {
        return response()->json(StorefrontFeed::merchandise($request->search(), $request->show(), $request->find(), $request->type())
            ->paginate(20)
            ->withQueryString()
            ->through(StorefrontProduct::tile(...)));
    }

    /**
     * One product's view: photos, options, sizes or colors with today's
     * prices and stock, and the packs students can buy.
     */
    public function show(Request $request, Product $product): JsonResponse
    {
        return response()->json(StorefrontProduct::forStudents($product, $request->user('sanctum')));
    }
}
