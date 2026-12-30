<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Http\Controllers\Controller;
use App\Http\Requests\CancelledReportRequest;
use App\Http\Requests\ReorderReportRequest;
use App\Http\Requests\SalesReportRequest;
use App\Services\Reports\CancelledReport;
use App\Services\Reports\SalesReport;
use App\Services\Stock\ReorderList;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Pagination\LengthAwarePaginator;

/**
 * The Specialist's Reports on the phone (30 Dec 2026, design A): the
 * website's four reports as tabs, each with its cards and its first list,
 * from the same services as the website; the cards choose the list as on
 * the website (31 Dec 2026). Sales: the cards and Sales by Product. Inventory: the cards and the eStore orders. Reorder: the counts
 * and what to reorder (stock now, no period). Cancelled: the counts and the
 * cancelled orders and preorders. The Excel exports stay on the website.
 */
class ReportController extends Controller
{
    public function sales(SalesReportRequest $request): JsonResponse
    {
        [$from, $to] = $request->range();
        $summary = SalesReport::summary($from, $to);
        // The Below-Cost Loss card: only the products sold below cost.
        $products = SalesReport::soldProducts($from, $to, null, $request->onlyBelowCost());

        return response()->json([
            'period' => $this->period($request->period(), $from, $to),
            'cards' => [
                'sales_centavos' => $summary['price_centavos'],
                'orders' => $summary['orders'],
                'pieces' => $summary['pieces'],
                'cost_centavos' => $summary['cost_centavos'],
                'profit_centavos' => $summary['profit_centavos'],
                'below_cost_loss_centavos' => $summary['below_cost_loss_centavos'],
                'below_cost_lines' => $summary['below_cost_lines'],
            ],
            ...$this->page($products, fn (array $row): array => [
                'id' => $row['product_id'],
                'name' => $row['product_name'],
                'pieces' => $row['pieces'],
                'sales_centavos' => $row['price_total_centavos'],
                'profit_centavos' => $row['profit_centavos'],
            ]),
        ]);
    }

    public function inventory(SalesReportRequest $request): JsonResponse
    {
        [$from, $to] = $request->range();
        $summary = SalesReport::summary($from, $to);
        // The Not Received card: only the orders closed with some missing.
        $orders = SalesReport::spent($from, $to, $request->input('only') === 'short');

        return response()->json([
            'period' => $this->period($request->period(), $from, $to),
            'cards' => [
                'purchases_centavos' => $summary['spent_centavos'],
                'purchase_orders' => $summary['purchase_orders'],
                'not_received_centavos' => $summary['not_arrived_centavos'],
                'short_orders' => $summary['short_orders'],
                'received_pieces' => $summary['received_pieces'],
                'free_pieces' => $summary['free_pieces'],
                'free_cost_centavos' => $summary['free_cost_centavos'],
            ],
            ...$this->page($orders, fn (array $row): array => [
                'id' => $row['id'],
                'order_number' => $row['order_number'],
                'date_ordered' => $row['date_ordered'],
                'total_centavos' => $row['total_centavos'],
                'not_received_centavos' => $row['not_arrived_centavos'],
                'status' => $row['delivery_status'],
                'status_label' => $row['delivery_status_label'],
            ]),
        ]);
    }

    public function reorder(ReorderReportRequest $request): JsonResponse
    {
        // A card chooses the list: Out of Stock, Below Reorder Point or Awaiting Delivery; all without one.
        $list = ReorderList::page($request->status(), null, max(1, $request->integer('page', 1)));

        return response()->json([
            'cards' => $list['counts'],
            ...$this->page($list['rows'], fn (array $row): array => [
                'id' => $row['variant_id'],
                'product_id' => $row['product_id'],
                'name' => $row['product_name'],
                'variant_label' => $row['variant_label'],
                'free_to_sell' => $row['free_to_sell'],
                'suggested' => $row['reorder']['suggested'],
                'status' => $row['reorder']['status'],
                'status_label' => $row['reorder']['status_label'],
            ]),
        ]);
    }

    public function cancelled(CancelledReportRequest $request): JsonResponse
    {
        [$from, $to] = $request->range();

        // As on the website: All Time goes back to the first cancellation.
        if ($request->period() === 'all' && ($first = CancelledReport::firstDay()) !== null && $first->lt($from)) {
            $from = $first;
        }

        // A card chooses the list: only the orders or only the preorders; both without one.
        $report = CancelledReport::page($from, $to, $request->type(), null);

        return response()->json([
            'period' => $this->period($request->period(), $from, $to),
            'cards' => [
                'orders' => $report['counts']['order'],
                'orders_centavos' => $report['totals']['order_centavos'],
                'preorders' => $report['counts']['preorder'],
                'preorders_centavos' => $report['totals']['preorder_centavos'],
            ],
            ...$this->page($report['rows'], fn (array $row): array => [
                // Orders and preorders share one list, so the kind keeps each row apart.
                'id' => $row['kind'].'-'.$row['id'],
                'number' => $row['number'],
                'type_label' => $row['type_label'],
                'buyer_name' => $row['buyer_name'],
                'items_text' => $row['items_text'],
                'amount_centavos' => $row['amount_centavos'],
                'cancelled_at' => $row['cancelled_at'],
                'cancelled_by' => $row['cancelled_by'],
            ]),
        ]);
    }

    /**
     * @return array{period: string, date_from: string, date_to: string}
     */
    private function period(string $period, CarbonImmutable $from, CarbonImmutable $to): array
    {
        return ['period' => $period, 'date_from' => $from->toDateString(), 'date_to' => $to->toDateString()];
    }

    /**
     * One page of a list, in the phone's usual shape.
     *
     * @param  LengthAwarePaginator<int, array<string, mixed>>  $rows
     * @param  \Closure(array<string, mixed>): array<string, mixed>  $map
     * @return array{data: list<array<string, mixed>>, current_page: int, last_page: int, total: int}
     */
    private function page(LengthAwarePaginator $rows, \Closure $map): array
    {
        return [
            'data' => array_map($map, $rows->items()),
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'total' => $rows->total(),
        ];
    }
}
