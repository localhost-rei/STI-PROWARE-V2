import { Form } from '@inertiajs/react';
import { CalendarDays, CircleAlert, LoaderCircle, X } from 'lucide-react';
import { useState } from 'react';
import PreorderController from '@/actions/App/Http/Controllers/PreorderController';
import { LINE_BUTTON, SOLID_BUTTON } from '@/components/new-look';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { confirmLeave } from '@/lib/back-guard';
import { openCalendar } from '@/lib/open-calendar';
import { cn } from '@/lib/utils';

export type CloseDateTarget = {
    id: number;
    name: string;
    preorders_close_on: string | null;
    /** The first day buyers can pay; null until the payment dates are set. */
    preorder_pay_from?: string | null;
};

/**
 * Change Dates (the new look, 13 Dec 2026): the first day buyers can pay,
 * and the close date (the last day to pay and to preorder). Buyers with
 * unpaid preorders are told; those not paid by the close date are dropped.
 */
export default function PreorderCloseDateDialog({
    product,
    today,
    onClose,
}: {
    product: CloseDateTarget | null;
    today: string;
    onClose: () => void;
}) {
    return (
        <Dialog
            open={product !== null}
            onOpenChange={(open) => !open && confirmLeave(onClose)}
        >
            <DialogContent className="gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 sm:max-w-117.5 [&>button:last-child]:hidden">
                {product && (
                    <PaymentDatesForm
                        key={product.id}
                        product={product}
                        today={today}
                        onClose={onClose}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

const dateInput =
    'mt-1.5 block h-11 w-full cursor-pointer rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-950 transition outline-none hover:border-slate-300 focus:border-[#16397f] focus:ring-4 focus:ring-blue-100 aria-invalid:border-red-400 aria-invalid:ring-4 aria-invalid:ring-red-100';

/** A problem with a date, under its box. */
function Problem({ message }: { message?: string | null }) {
    if (!message) {
        return null;
    }

    return (
        <p
            role="alert"
            className="mt-1.5 flex items-start gap-1.5 text-[13px] text-red-700"
        >
            <CircleAlert size={15} className="mt-0.5 shrink-0" />
            {message}
        </p>
    );
}

/**
 * The two dates, checked as they are typed: a day that has passed, or a
 * close date before the start date, is refused at once, not only after
 * Save Dates.
 */
function PaymentDatesForm({
    product,
    today,
    onClose,
}: {
    product: CloseDateTarget;
    today: string;
    onClose: () => void;
}) {
    const [payFrom, setPayFrom] = useState(product.preorder_pay_from ?? today);
    const [closeOn, setCloseOn] = useState(product.preorders_close_on ?? '');
    const fromProblem =
        payFrom === ''
            ? 'Choose the first day buyers can pay.'
            : payFrom < today
              ? 'The start date cannot be in the past.'
              : null;
    const closeProblem =
        closeOn === ''
            ? 'Choose the last day to pay.'
            : closeOn < payFrom
              ? 'The close date cannot be before the start date.'
              : null;
    const changed =
        payFrom !== (product.preorder_pay_from ?? today) ||
        closeOn !== (product.preorders_close_on ?? '');
    // Closing with changed dates asks first.
    const unsaved = useUnsavedChanges(changed);

    return (
        <Form
            {...PreorderController.updatePaymentDates.form(product.id)}
            options={{ preserveScroll: true }}
            onSuccess={onClose}
        >
            {({ processing, errors }) => (
                <>
                    {unsaved.prompt}
                    <div className="px-6 pt-4.5 pb-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <DialogTitle className="text-lg leading-6.5 font-semibold">
                                    Change Dates
                                </DialogTitle>
                                <DialogDescription className="text-sm text-slate-500">
                                    {product.name}
                                </DialogDescription>
                            </div>
                            <DialogClose className="-mt-1.5 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                                <X size={20} />
                                <span className="sr-only">Close</span>
                            </DialogClose>
                        </div>

                        <label className="mt-4 block text-sm font-medium">
                            Start date{' '}
                            <span className="font-normal text-slate-500">
                                (buyers can pay from)
                            </span>
                            <input
                                type="date"
                                name="preorder_pay_from"
                                data-test="pay-from"
                                value={payFrom}
                                onChange={(event) =>
                                    setPayFrom(event.target.value)
                                }
                                onClick={openCalendar}
                                min={today}
                                aria-invalid={
                                    fromProblem !== null ||
                                    Boolean(errors.preorder_pay_from)
                                }
                                className={dateInput}
                            />
                        </label>
                        <Problem
                            message={fromProblem ?? errors.preorder_pay_from}
                        />

                        <label className="mt-3.5 block text-sm font-medium">
                            Close date{' '}
                            <span className="font-normal text-slate-500">
                                (last day to pay and to preorder)
                            </span>
                            <input
                                type="date"
                                name="preorders_close_on"
                                data-test="close-on"
                                value={closeOn}
                                onChange={(event) =>
                                    setCloseOn(event.target.value)
                                }
                                onClick={openCalendar}
                                min={payFrom || today}
                                aria-invalid={
                                    closeProblem !== null ||
                                    Boolean(errors.preorders_close_on)
                                }
                                className={dateInput}
                            />
                        </label>
                        <Problem
                            message={closeProblem ?? errors.preorders_close_on}
                        />

                        <p className="mt-3.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] leading-5 text-amber-900">
                            Buyers with unpaid preorders are told to pay at the
                            cashier between these dates. Preorders not paid by
                            the end of the close date are dropped.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-6 py-3.5">
                        <DialogClose
                            className={cn(LINE_BUTTON, 'h-9.5 px-4 text-sm')}
                        >
                            Cancel
                        </DialogClose>
                        <button
                            type="submit"
                            data-test="save-dates"
                            disabled={
                                processing ||
                                fromProblem !== null ||
                                closeProblem !== null
                            }
                            className={cn(
                                SOLID_BUTTON,
                                'h-9.5 px-4 text-sm disabled:pointer-events-none disabled:opacity-40',
                            )}
                        >
                            {processing ? (
                                <LoaderCircle
                                    size={16}
                                    className="animate-spin"
                                />
                            ) : (
                                <CalendarDays size={16} />
                            )}
                            Save Dates
                        </button>
                    </div>
                </>
            )}
        </Form>
    );
}
