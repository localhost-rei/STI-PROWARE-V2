<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Http\Controllers\Controller;
use App\Http\Requests\AnnounceProductRequest;
use App\Services\Dashboard\TopBuyers;
use Illuminate\Http\JsonResponse;

/**
 * Tell the top buyers about a product from the phone's Tell Top Buyers page,
 * as on the website (TopBuyers).
 */
class ProductAnnouncementController extends Controller
{
    /**
     * What the Tell Top Buyers page needs: the products in stock (the latest
     * to arrive first), the Top 10 / 20 / 50 choices and how many bought in
     * the last 3 months.
     */
    public function index(): JsonResponse
    {
        $card = TopBuyers::card();

        return response()->json([
            'buyers_count' => $card['buyers_count'],
            'sizes' => $card['sizes'],
            'products' => $card['products'],
        ]);
    }

    public function store(AnnounceProductRequest $request): JsonResponse
    {
        return response()->json([
            'message' => TopBuyers::announce($request->product(), $request->integer('top'), $request->input('note'), $request->user()),
        ]);
    }
}
