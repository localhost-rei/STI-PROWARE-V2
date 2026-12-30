<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Enums\PreorderStatus;
use App\Http\Controllers\Controller;
use App\Models\FreeUniformGroup;
use App\Models\FreeUniformStudent;
use App\Models\Product;
use App\Services\Dashboard\SchoolAdminDashboard;
use App\Services\Dashboard\SpecialistDashboard;
use App\Services\Preorders\PreorderStages;
use App\Services\Shop\SpecialistOrders;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

/**
 * The Specialist's Dashboard on the phone (27 Dec 2026, the user's design):
 *
 * - Sales this month, as on the website dashboard's graph (released orders).
 * - To release: orders paid at the cashier, waiting to be handed over.
 * - To pay: orders placed, not paid at the cashier yet.
 * - To reorder: the products with a size or color low or out of stock, with
 *   the Reorder Report's suggested order (the School Admin's list).
 * - Preorders (29 Dec 2026): the pieces to order in the eStore and the
 *   products with pieces to order, from the website's Preorders page (To
 *   order); a closed preorder nobody bought has nothing to order.
 * - Free Uniforms (29 Dec 2026): the students still waiting for a piece of
 *   their free set and the groups recorded, as on the Free Uniforms page.
 */
class DashboardController extends Controller
{
    /** Products to order listed in the Preorders pop-up; the rest are on the Preorders page. */
    public const PREORDERS_SHOWN = 10;

    public function __invoke(): JsonResponse
    {
        $sales = SpecialistDashboard::salesGraph(SpecialistDashboard::DEFAULT_SALES_PERIOD);
        $orders = SpecialistOrders::dashboardCards();
        $reorder = SchoolAdminDashboard::reorder(wholeReorderReport: true);
        $toOrder = PreorderStages::numbers('to_order');
        $withPieces = fn (Builder $products): Builder => $products->whereHas(
            'preorders',
            fn (Builder $preorders) => $preorders->countedAs(PreorderStatus::Active),
        );

        return response()->json([
            'sales' => [
                'from' => $sales['from'],
                'to' => $sales['to'],
                'days' => array_map(fn (array $day): array => [
                    'date' => $day['date'],
                    'label' => $day['label'],
                    'sales_centavos' => $day['sales_centavos'],
                ], $sales['days']),
                'totals' => $sales['totals'],
            ],
            'to_release' => $orders['paid'],
            'to_pay' => $orders['waiting'],
            'reorder' => [
                'count' => count($reorder['products']),
                'products' => $reorder['products'],
            ],
            'preorders' => [
                'pieces' => $toOrder['pieces'],
                'count' => $withPieces(PreorderStages::inStage(Product::query(), 'to_order'))->count(),
                'products' => PreorderStages::rows($withPieces(PreorderStages::products('to_order'))->limit(self::PREORDERS_SHOWN)->get(), 'to_order'),
            ],
            'free_uniforms' => [
                'still_to_give' => FreeUniformStudent::query()->stillOwed()->count(),
                'groups' => FreeUniformGroup::query()->count(),
            ],
        ]);
    }
}
