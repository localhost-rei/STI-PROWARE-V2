<?php

namespace App\Actions\PurchaseOrders;

use App\Models\PurchaseOrder;
use App\Models\User;
use App\Notifications\PurchaseOrderUploaded;
use App\Services\EstorePo\ScannedPurchaseOrder;
use App\Services\EstorePo\ScannedPurchaseOrderItem;
use App\Services\Preorders\PreorderDemand;
use App\Services\Stock\StockTeam;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

/**
 * Saves a scanned eStore order as a purchase order waiting to arrive
 * (website and phone): the same checks, the same rows, the same notice to
 * the stock team.
 */
class SavePurchaseOrder
{
    /**
     * @throws ValidationException when a "Must fix" problem is left, the warnings were not checked, or the Order # is already saved
     */
    public function handle(ScannedPurchaseOrder $scan, User $uploader, string $originalFileName, string $documentPath, bool $warningsChecked): PurchaseOrder
    {
        if ($scan->hasBlockingProblems()) {
            throw ValidationException::withMessages(['save' => 'This order cannot be saved because some essential details could not be read. Check the problems marked "Must fix".']);
        }

        if ($scan->warnings !== [] && ! $warningsChecked) {
            throw ValidationException::withMessages(['warnings_checked' => 'Confirm that you have checked the warnings above.']);
        }

        $this->ensureNotAlreadyUploaded($scan);

        try {
            $purchaseOrder = DB::transaction(function () use ($scan, $uploader, $originalFileName, $documentPath): PurchaseOrder {
                $purchaseOrder = PurchaseOrder::create([
                    'order_number' => $scan->orderNumber,
                    'school' => $scan->school,
                    'ordered_by' => $scan->orderedBy,
                    'uploaded_by' => $uploader->id,
                    'date_ordered' => $scan->dateOrdered,
                    'time_ordered' => $scan->timeOrdered,
                    'category' => $scan->category,
                    'total_amount_centavos' => $scan->totalAmountCentavos,
                    'original_file_name' => $originalFileName,
                    'document_path' => $documentPath,
                ]);

                $purchaseOrder->items()->createMany(array_map(
                    fn (ScannedPurchaseOrderItem $item): array => [
                        'row_number' => $item->rowNumber,
                        'item_code' => (string) $item->itemCode,
                        'description' => $item->description,
                        'stock_on_hand' => $item->stockOnHand,
                        'quantity_ordered' => (int) $item->quantityOrdered,
                        'unit_price_centavos' => (int) $item->unitPriceCentavos,
                        'amount_centavos' => $item->amountCentavos ?? (int) $item->quantityOrdered * (int) $item->unitPriceCentavos,
                    ],
                    $scan->items,
                ));

                $purchaseOrder->refreshDeliveryProgress();
                // How much of it is for buyers' preorders, and how much is the Specialist's own order.
                PreorderDemand::record($purchaseOrder);

                return $purchaseOrder;
            });
        } catch (UniqueConstraintViolationException) {
            $this->ensureNotAlreadyUploaded($scan);

            throw ValidationException::withMessages(['save' => "Order #{$scan->orderNumber} was already uploaded."]);
        }

        Notification::send(StockTeam::toTell($uploader), new PurchaseOrderUploaded($purchaseOrder));

        return $purchaseOrder;
    }

    /**
     * How many item codes in the order are not linked to a product yet.
     */
    public static function newItemCodes(PurchaseOrder $purchaseOrder): int
    {
        return $purchaseOrder->items()->notLinkedToProduct()->distinct()->count('item_code');
    }

    /**
     * The eStore's Order # identifies an order, so the same Order # cannot
     * be saved twice.
     */
    private function ensureNotAlreadyUploaded(ScannedPurchaseOrder $scan): void
    {
        $duplicate = PurchaseOrder::query()
            ->with('uploader')
            ->where('order_number', $scan->orderNumber)
            ->first();

        if ($duplicate !== null) {
            throw ValidationException::withMessages(['save' => sprintf(
                'Order #%s was already uploaded on %s by %s.',
                $scan->orderNumber,
                $duplicate->created_at?->format('M j, Y g:i A'),
                $duplicate->uploader->name,
            )]);
        }
    }
}
