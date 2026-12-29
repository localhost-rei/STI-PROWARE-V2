<?php

namespace App\Http\Controllers;

use App\Http\Requests\ScanEstorePoRequest;
use App\Services\EstorePo\EstorePoParser;
use App\Services\EstorePo\PendingPurchaseOrderScan;
use App\Services\EstorePo\ScanChecks;
use App\Services\EstorePo\UnreadablePurchaseOrderException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Lets the PROWARE Specialist paste (or upload) an eStore order and review
 * what the scanner read from it before saving.
 */
class PurchaseOrderScanController extends Controller
{
    /**
     * Show the upload form and, when a file was just scanned, its result.
     */
    public function create(Request $request, EstorePoParser $parser, PendingPurchaseOrderScan $pendingScans): Response
    {
        $pending = $pendingScans->get($request->session());
        $scan = null;

        if ($pending !== null) {
            try {
                $scan = $parser->parseFile($pendingScans->absolutePath($pending['path']));
            } catch (UnreadablePurchaseOrderException) {
                $pendingScans->discard($request->session());
                $pending = null;
            }
        }

        $duplicate = ScanChecks::alreadyUploaded($scan);

        return Inertia::render('purchase-orders/scan', [
            'scan' => $scan?->toArray(),
            'fileName' => $pending['file_name'] ?? null,
            'duplicate' => $duplicate,
            'alreadyWaiting' => $scan === null || $duplicate !== null ? [] : ScanChecks::alreadyWaiting($scan),
        ]);
    }

    /**
     * Scan the pasted order details email (or the uploaded file) and keep it
     * until the Specialist saves or discards it.
     */
    public function store(ScanEstorePoRequest $request, EstorePoParser $parser, PendingPurchaseOrderScan $pendingScans): RedirectResponse
    {
        $pendingScans->discard($request->session());

        $text = $request->pastedText();

        if ($text !== null) {
            try {
                $parser->parseText($text);
            } catch (UnreadablePurchaseOrderException $exception) {
                throw ValidationException::withMessages(['email_text' => $exception->getMessage()]);
            }

            $pendingScans->putText($request->session(), $text);

            return to_route('purchase-orders.scan');
        }

        $document = $request->file('document');

        try {
            $parser->parseFile($document->getRealPath());
        } catch (UnreadablePurchaseOrderException $exception) {
            throw ValidationException::withMessages(['document' => $exception->getMessage()]);
        }

        $pendingScans->put($request->session(), $document);

        return to_route('purchase-orders.scan');
    }

    /**
     * Throw away the scanned file without saving it: "Discard this scan", or
     * leaving the page (Leave, sent in the background, answered with nothing).
     */
    public function destroy(Request $request, PendingPurchaseOrderScan $pendingScans): RedirectResponse|HttpResponse
    {
        $pendingScans->discard($request->session());

        if (! $request->hasHeader('X-Inertia')) {
            return response()->noContent();
        }

        return to_route('purchase-orders.scan');
    }
}
