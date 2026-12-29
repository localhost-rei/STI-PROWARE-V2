<?php

namespace App\Services\EstorePo;

use App\Enums\DeliveryStatus;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;

/**
 * What a scanned eStore order is checked against before it is saved
 * (website and phone): an order already in PROWARE with the same Order #,
 * and items still waiting to arrive on other orders.
 */
class ScanChecks
{
    /**
     * The saved order already in PROWARE with this scan's Order #, if any.
     *
     * @return array{uploaded_at: string|null, uploaded_by: string}|null
     */
    public static function alreadyUploaded(?ScannedPurchaseOrder $scan): ?array
    {
        if ($scan?->orderNumber === null) {
            return null;
        }

        $duplicate = PurchaseOrder::query()
            ->with('uploader')
            ->where('order_number', $scan->orderNumber)
            ->first();

        return $duplicate === null ? null : [
            'uploaded_at' => $duplicate->created_at?->toIso8601String(),
            'uploaded_by' => $duplicate->uploader->name,
        ];
    }

    /**
     * Items of the scanned order still waiting to arrive on another order,
     * e.g. ordered again before the first order came. Ordering more can be
     * on purpose, so it is only pointed out.
     *
     * @return list<array{item_code: string, description: string, order_number: string|null, remaining: int}>
     */
    public static function alreadyWaiting(ScannedPurchaseOrder $scan): array
    {
        $codes = array_values(array_unique(array_filter(array_map(
            fn (ScannedPurchaseOrderItem $item): ?string => $item->itemCode,
            $scan->items,
        ))));

        if ($codes === []) {
            return [];
        }

        return array_values(PurchaseOrderItem::query()
            ->select('purchase_order_items.*')
            ->join('purchase_orders', 'purchase_orders.id', '=', 'purchase_order_items.purchase_order_id')
            ->whereIn('purchase_orders.delivery_status', [DeliveryStatus::Awaiting, DeliveryStatus::PartiallyReceived])
            ->whereColumn('purchase_order_items.quantity_delivered', '<', 'purchase_order_items.quantity_ordered')
            ->whereIn('purchase_order_items.item_code', $codes)
            ->orderBy('purchase_orders.date_ordered')
            ->orderBy('purchase_order_items.id')
            ->with('purchaseOrder')
            ->get()
            ->map(fn (PurchaseOrderItem $item): array => [
                'item_code' => $item->item_code,
                'description' => $item->description,
                'order_number' => $item->purchaseOrder->order_number,
                'remaining' => $item->quantityRemaining(),
            ])
            ->all());
    }
}
