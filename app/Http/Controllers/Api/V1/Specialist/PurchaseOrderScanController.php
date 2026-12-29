<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Actions\PurchaseOrders\SavePurchaseOrder;
use App\Http\Controllers\Controller;
use App\Http\Requests\ScanEstorePoRequest;
use App\Services\EstorePo\EstorePoParser;
use App\Services\EstorePo\PendingPurchaseOrderScan;
use App\Services\EstorePo\ScanChecks;
use App\Services\EstorePo\ScannedPurchaseOrder;
use App\Services\EstorePo\UnreadablePurchaseOrderException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Scan eStore PO on the Specialist's phone (29 Dec 2026), as on the
 * website: the order details email is pasted, read with the same scanner and
 * saved with the same checks. The phone keeps the pasted text and sends it
 * again to save, so nothing waits on the server in between.
 */
class PurchaseOrderScanController extends Controller
{
    /**
     * What the scanner read from the pasted email, an order already in
     * PROWARE with the same Order #, and items still waiting on other orders.
     */
    public function scan(ScanEstorePoRequest $request, EstorePoParser $parser): JsonResponse
    {
        $scan = $this->read($request, $parser, 'email_text');
        $duplicate = ScanChecks::alreadyUploaded($scan);

        return response()->json([
            'scan' => $scan->toArray(),
            'duplicate' => $duplicate,
            'already_waiting' => $duplicate === null ? ScanChecks::alreadyWaiting($scan) : [],
        ]);
    }

    /**
     * Save the pasted order as a purchase order waiting to arrive.
     */
    public function store(ScanEstorePoRequest $request, EstorePoParser $parser, SavePurchaseOrder $savePurchaseOrder): JsonResponse
    {
        $text = (string) $request->pastedText();
        $scan = $this->read($request, $parser, 'save');

        $documentPath = 'purchase-orders/'.Str::uuid()->toString().'.txt';
        Storage::disk('local')->put($documentPath, $text);

        try {
            $purchaseOrder = $savePurchaseOrder->handle($scan, $request->user(), PendingPurchaseOrderScan::PASTED_EMAIL, $documentPath, $request->boolean('warnings_checked'));
        } catch (Throwable $exception) {
            Storage::disk('local')->delete($documentPath);

            throw $exception;
        }

        return response()->json([
            'message' => "Order #{$purchaseOrder->order_number} has been saved",
            'purchase_order_id' => $purchaseOrder->id,
            'new_item_codes' => SavePurchaseOrder::newItemCodes($purchaseOrder),
        ]);
    }

    /**
     * @throws ValidationException when nothing was pasted or the email cannot be read
     */
    private function read(ScanEstorePoRequest $request, EstorePoParser $parser, string $errorKey): ScannedPurchaseOrder
    {
        $text = $request->pastedText();

        if ($text === null) {
            throw ValidationException::withMessages(['email_text' => 'Paste the order details email from the eStore.']);
        }

        try {
            return $parser->parseText($text);
        } catch (UnreadablePurchaseOrderException $exception) {
            throw ValidationException::withMessages([$errorKey => $exception->getMessage()]);
        }
    }
}
