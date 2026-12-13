import { Link, router } from '@inertiajs/react';
import {
    CalendarDays,
    CircleAlert,
    Download,
    ImageIcon,
    LoaderCircle,
    PackageX,
    RotateCw,
    Users,
    X,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import PreorderController from '@/actions/App/Http/Controllers/PreorderController';
import PreorderRestockController from '@/actions/App/Http/Controllers/PreorderRestockController';
import { LINE_BUTTON, StatusTag } from '@/components/new-look';
import type { NotRestockedTarget } from '@/components/not-restocked-dialog';
import PreorderStageBadge, {
    PreorderOutcome,
    PreorderWhen,
} from '@/components/preorder-stage-badge';
import {
    Dash,
    WINDOW_HEAD,
    WINDOW_ROW,
    WindowFacts,
    WindowLabel,
    WindowTable,
} from '@/components/report-parts';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatDateOrdered, formatDateTime } from '@/lib/format';
import { formatUnits } from '@/lib/units';
import { cn } from '@/lib/utils';
import type { PreorderDetails, PreorderProductSummary } from '@/types';

const BUTTON = 'h-9.5 px-4 text-sm';

/**
 * One Preorder product, opened with View (the new look, 13 Dec 2026, from
 * the approved pictures): the key numbers in one row, what to order in the
 * eStore (pieces per size or color, with the eStore item codes) or what
 * arrived, and the buyers who preordered (newest first; the full list has
 * its own page). Change Dates while it is on Preorder, Export to Excel of
 * this product, and Full List. While it waits for a restock, each size
 * shows its stock, and a sold-out size can be marked as not restocked (or
 * allowed again).
 */
export default function PreorderDetailsDialog({
    product,
    details,
    failed,
    today,
    onRetry,
    onClose,
    onChangeDate,
    onMarkNotRestocked,
    onChanged,
}: {
    /** The row opened, shown at once while its details load. */
    product: PreorderProductSummary | null;
    /** Undefined while it loads. */
    details: PreorderDetails | null | undefined;
    /** The details could not be loaded (offline or a server error). */
    failed: boolean;
    today: string;
    onRetry: () => void;
    onClose: () => void;
    onChangeDate: (product: PreorderDetails) => void;
    onMarkNotRestocked: (target: NotRestockedTarget) => void;
    /** After a size was allowed to be preordered again. */
    onChanged: () => void;
}) {
    const [allowing, setAllowing] = useState<number | null>(null);
    const shown = details ?? product;
    const arrived = shown?.stage === 'arrived';
    const restock = shown?.stage === 'sold_out';
    const counted = details?.variants ?? [];
    const oneSize = counted.length === 1 && counted[0].label === null;

    const allowAgain = (variantId: number) => {
        setAllowing(variantId);
        router.delete(PreorderRestockController.destroy(variantId).url, {
            preserveScroll: true,
            onSuccess: onChanged,
            onFinish: () => setAllowing(null),
        });
    };

    const facts: [string, ReactNode][] = shown
        ? [
              ['Buyers', shown.students_count.toLocaleString('en-PH')],
              [
                  arrived
                      ? 'Arrived for them'
                      : restock
                        ? 'Waiting for stock'
                        : 'Preordered',
                  <span
                      key="pieces"
                      className={cn(
                          (restock || shown.stage === 'to_order') &&
                              shown.pieces_total > 0 &&
                              'text-amber-700',
                      )}
                  >
                      {formatUnits(shown.pieces_total, 'Piece')}
                  </span>,
              ],
              ...(arrived
                  ? ([
                        [
                            'Buyers Notified',
                            formatDateOrdered(shown.arrived_at),
                        ],
                    ] as [string, ReactNode][])
                  : ([
                        [
                            'Paid',
                            <span key="paid" className="text-green-700">
                                {formatUnits(shown.paid_pieces, 'Piece')}
                            </span>,
                        ],
                        [
                            'Preorders Close',
                            shown.preorders_close_on
                                ? formatDateOrdered(shown.preorders_close_on)
                                : 'No date',
                        ],
                    ] as [string, ReactNode][])),
          ]
        : [];

    return (
        <Dialog
            open={product !== null}
            onOpenChange={(isOpen) => !isOpen && onClose()}
        >
            <DialogContent
                className={cn(
                    'flex max-h-[94vh] flex-col gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 [&>button:last-child]:hidden',
                    restock ? 'sm:max-w-5xl' : 'sm:max-w-225',
                )}
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4.5">
                    <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-300">
                            {shown?.photo_url ? (
                                <img
                                    src={shown.photo_url}
                                    alt=""
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <ImageIcon size={20} />
                            )}
                        </span>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <DialogTitle className="text-lg font-semibold break-words">
                                    {shown?.name ?? 'Preorder'}
                                </DialogTitle>
                                {shown && (
                                    <PreorderStageBadge stage={shown.stage} />
                                )}
                            </div>
                            <DialogDescription asChild>
                                <div className="text-sm text-slate-500">
                                    {shown && (
                                        <PreorderWhen
                                            product={shown}
                                            today={today}
                                        />
                                    )}
                                    {shown?.preorder_pay_from &&
                                        !arrived &&
                                        ` · buyers pay from ${formatDateOrdered(shown.preorder_pay_from)}`}
                                </div>
                            </DialogDescription>
                        </div>
                    </div>
                    <DialogClose className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                        <X size={20} />
                        <span className="sr-only">Close</span>
                    </DialogClose>
                </div>

                <div className="min-h-0 overflow-y-auto">
                    {failed && details === undefined ? (
                        <div role="alert" className="px-6 py-14 text-center">
                            <CircleAlert
                                size={32}
                                className="mx-auto text-red-500"
                            />
                            <p className="mt-3 text-base font-semibold">
                                The details could not be loaded
                            </p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                                Check your internet connection and try again.
                            </p>
                            <button
                                type="button"
                                data-test="try-again"
                                onClick={onRetry}
                                className={cn(
                                    LINE_BUTTON,
                                    'mt-4 h-9 px-3.75 text-sm',
                                )}
                            >
                                <RotateCw size={15} />
                                Try again
                            </button>
                        </div>
                    ) : details === null ? (
                        <p className="px-6 py-14 text-center text-sm text-slate-500">
                            This product was not found. It may no longer be a
                            preorder.
                        </p>
                    ) : details === undefined ? (
                        <div
                            role="status"
                            className="flex items-center justify-center gap-2 px-6 py-16 text-sm text-slate-500"
                        >
                            <LoaderCircle size={18} className="animate-spin" />
                            Loading…
                        </div>
                    ) : (
                        <>
                            <WindowFacts facts={facts} />
                            <WindowLabel>
                                {arrived
                                    ? 'What arrived for them'
                                    : restock
                                      ? 'Back orders: order these in the eStore'
                                      : details.stage === 'to_order'
                                        ? 'What to order in the eStore'
                                        : 'Preordered so far'}
                            </WindowLabel>
                            {restock && (
                                <p className="-mt-1 px-6 pb-2 text-[13px] text-slate-500">
                                    Buyers are told by themselves when a
                                    delivery puts the size back in stock. If a
                                    size will not come back, mark it as not
                                    restocked.
                                </p>
                            )}
                            <WindowTable
                                minWidth={restock ? 'min-w-200' : 'min-w-140'}
                            >
                                <thead>
                                    <tr className={WINDOW_HEAD}>
                                        <th>Size / Color</th>
                                        <th>Item Code</th>
                                        <th className="text-right">Buyers</th>
                                        <th className="text-right">Pieces</th>
                                        {restock && (
                                            <>
                                                <th className="text-right">
                                                    In Stock
                                                </th>
                                                <th>
                                                    <span className="sr-only">
                                                        Action
                                                    </span>
                                                </th>
                                            </>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {counted.map((variant) => (
                                        <tr
                                            key={variant.id}
                                            className={cn(
                                                WINDOW_ROW,
                                                'align-middle',
                                            )}
                                        >
                                            <td className="font-semibold">
                                                {oneSize
                                                    ? 'One size'
                                                    : variant.label}
                                            </td>
                                            <td className="text-slate-500">
                                                {variant.estore_item_code ?? (
                                                    <Dash />
                                                )}
                                            </td>
                                            <td className="text-right">
                                                {variant.students}
                                            </td>
                                            <td
                                                className={cn(
                                                    'text-right whitespace-nowrap',
                                                    variant.pieces > 0
                                                        ? 'font-semibold'
                                                        : 'text-slate-400',
                                                )}
                                            >
                                                {formatUnits(
                                                    variant.pieces,
                                                    'Piece',
                                                )}
                                            </td>
                                            {restock && (
                                                <>
                                                    <td
                                                        className={cn(
                                                            'text-right whitespace-nowrap',
                                                            variant.free_to_sell ===
                                                                0 &&
                                                                'font-medium text-red-700',
                                                        )}
                                                    >
                                                        {variant.free_to_sell ===
                                                        0
                                                            ? 'Out of stock'
                                                            : formatUnits(
                                                                  variant.free_to_sell,
                                                                  'Piece',
                                                              )}
                                                    </td>
                                                    <td className="text-right">
                                                        {variant.not_restocked ? (
                                                            <span className="inline-flex flex-wrap items-center justify-end gap-2">
                                                                <StatusTag tone="red">
                                                                    Not
                                                                    restocked
                                                                </StatusTag>
                                                                <button
                                                                    type="button"
                                                                    data-test="allow-again"
                                                                    disabled={
                                                                        allowing !==
                                                                        null
                                                                    }
                                                                    onClick={() =>
                                                                        allowAgain(
                                                                            variant.id,
                                                                        )
                                                                    }
                                                                    className={cn(
                                                                        LINE_BUTTON,
                                                                        'h-8 px-3 text-[13px] disabled:pointer-events-none disabled:opacity-50',
                                                                    )}
                                                                >
                                                                    {allowing ===
                                                                        variant.id && (
                                                                        <LoaderCircle
                                                                            size={
                                                                                14
                                                                            }
                                                                            className="animate-spin"
                                                                        />
                                                                    )}
                                                                    Allow
                                                                    Preorders
                                                                    Again
                                                                </button>
                                                            </span>
                                                        ) : variant.free_to_sell ===
                                                          0 ? (
                                                            <button
                                                                type="button"
                                                                data-test="wont-be-restocked"
                                                                onClick={() =>
                                                                    onMarkNotRestocked(
                                                                        {
                                                                            variantId:
                                                                                variant.id,
                                                                            product:
                                                                                details.name,
                                                                            size: variant.label,
                                                                            students:
                                                                                variant.students,
                                                                        },
                                                                    )
                                                                }
                                                                className={cn(
                                                                    LINE_BUTTON,
                                                                    'h-8 px-3 text-[13px] text-red-700 hover:border-red-200 hover:bg-red-50',
                                                                )}
                                                            >
                                                                <PackageX
                                                                    size={15}
                                                                />
                                                                Won&apos;t Be
                                                                Restocked
                                                            </button>
                                                        ) : null}
                                                    </td>
                                                </>
                                            )}
                                        </tr>
                                    ))}
                                    <tr
                                        className={cn(
                                            WINDOW_ROW,
                                            'border-slate-200 bg-slate-50 font-semibold',
                                        )}
                                    >
                                        <td colSpan={2}>Total</td>
                                        <td className="text-right">
                                            {details.students_count}
                                        </td>
                                        <td className="text-right whitespace-nowrap text-amber-700">
                                            {formatUnits(
                                                details.pieces_total,
                                                'Piece',
                                            )}
                                        </td>
                                        {restock && <td colSpan={2} />}
                                    </tr>
                                </tbody>
                            </WindowTable>

                            <WindowLabel>
                                Who preordered ({details.preorders_count})
                            </WindowLabel>
                            {details.preorders.length === 0 ? (
                                <p className="px-6 pb-5 text-sm text-slate-500">
                                    No buyer has preordered it yet.
                                </p>
                            ) : (
                                <WindowTable>
                                    <thead>
                                        <tr className={WINDOW_HEAD}>
                                            <th>Buyer</th>
                                            <th>Size and Qty</th>
                                            <th>Preordered On</th>
                                            {arrived && <th>What Happened</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {details.preorders.map((preorder) => (
                                            <tr
                                                key={preorder.id}
                                                className={WINDOW_ROW}
                                            >
                                                <td>
                                                    <span className="block font-semibold">
                                                        {preorder.student_name}
                                                    </span>
                                                    <span className="block text-[13px] text-slate-500">
                                                        {preorder.student_email}
                                                    </span>
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    {preorder.variant_label &&
                                                        `${preorder.variant_label} · `}
                                                    {formatUnits(
                                                        preorder.quantity,
                                                        'Piece',
                                                    )}
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    {formatDateTime(
                                                        preorder.created_at,
                                                    )}
                                                </td>
                                                {arrived && (
                                                    <td>
                                                        <PreorderOutcome
                                                            preorder={preorder}
                                                        />
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </WindowTable>
                            )}
                            {details.preorders_count >
                                details.preorders.length && (
                                <p className="border-t border-slate-200 px-6 py-2.5 text-[13px] text-slate-500">
                                    The newest {details.preorders.length} of{' '}
                                    {details.preorders_count} are shown. Full
                                    List has them all.
                                </p>
                            )}
                        </>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-3.5">
                    <div className="flex flex-wrap gap-2">
                        {details && details.status === 'preorder' && (
                            <button
                                type="button"
                                data-test="change-dates"
                                onClick={() => onChangeDate(details)}
                                className={cn(LINE_BUTTON, BUTTON)}
                            >
                                <CalendarDays size={16} />
                                {details.accepts_preorders
                                    ? 'Change Dates'
                                    : 'Reopen / Change Dates'}
                            </button>
                        )}
                        {details && !arrived && details.pieces_total > 0 && (
                            <a
                                href={
                                    PreorderController.export({
                                        query: { product: details.id },
                                    }).url
                                }
                                data-test="export-product"
                                className={cn(LINE_BUTTON, BUTTON)}
                            >
                                <Download size={16} />
                                Export to Excel
                            </a>
                        )}
                        {details && (
                            <Link
                                href={PreorderController.show(details.id)}
                                data-test="full-list"
                                className={cn(LINE_BUTTON, BUTTON)}
                            >
                                <Users size={16} />
                                Full List
                            </Link>
                        )}
                    </div>
                    <DialogClose className={cn(LINE_BUTTON, BUTTON)}>
                        Close
                    </DialogClose>
                </div>
            </DialogContent>
        </Dialog>
    );
}
