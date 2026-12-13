import { Form } from '@inertiajs/react';
import { LoaderCircle, PackageX, X } from 'lucide-react';
import { useState } from 'react';
import PreorderRestockController from '@/actions/App/Http/Controllers/PreorderRestockController';
import InputError from '@/components/input-error';
import { LINE_BUTTON } from '@/components/new-look';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { confirmLeave } from '@/lib/back-guard';
import { cn } from '@/lib/utils';

export type NotRestockedTarget = {
    variantId: number;
    /** "BSIT Polo" */
    product: string;
    /** "XS"; null for a product without sizes or colors. */
    size: string | null;
    /** Buyers waiting for it. */
    students: number;
};

const REASON_MAX = 200;

/**
 * "Won't be restocked?" (the new look, 13 Dec 2026): the Specialist says a
 * sold-out size will not come back. Every preorder waiting for it is closed
 * and each buyer is notified, with the reason if one is written.
 */
export default function NotRestockedDialog({
    target,
    onClose,
    onDone,
}: {
    target: NotRestockedTarget | null;
    onClose: () => void;
    onDone: () => void;
}) {
    return (
        <Dialog
            open={target !== null}
            onOpenChange={(open) => !open && confirmLeave(onClose)}
        >
            <DialogContent className="gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 sm:max-w-117.5 [&>button:last-child]:hidden">
                {target && (
                    <NotRestockedForm
                        key={target.variantId}
                        target={target}
                        onDone={onDone}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function NotRestockedForm({
    target,
    onDone,
}: {
    target: NotRestockedTarget;
    onDone: () => void;
}) {
    const [reason, setReason] = useState('');
    // Closing with a reason typed asks first.
    const unsaved = useUnsavedChanges(reason.trim() !== '');
    const facts: [string, string][] = [
        ['Product', target.product],
        ...(target.size
            ? ([['Size / Color', target.size]] as [string, string][])
            : []),
        [
            'Buyers waiting',
            target.students === 0 ? 'None' : String(target.students),
        ],
    ];

    return (
        <Form
            {...PreorderRestockController.store.form(target.variantId)}
            options={{ preserveScroll: true }}
            onSuccess={onDone}
        >
            {({ processing, errors }) => (
                <>
                    {unsaved.prompt}
                    <div className="px-6 pt-4.5 pb-4">
                        <div className="flex items-start justify-between gap-3">
                            <DialogTitle className="text-lg leading-6.5 font-semibold">
                                Won&apos;t be restocked?
                            </DialogTitle>
                            <DialogClose className="-mt-1.5 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                                <X size={20} />
                                <span className="sr-only">Close</span>
                            </DialogClose>
                        </div>
                        <dl className="mt-3.5 divide-y divide-slate-200 rounded-[14px] border border-slate-200 text-sm">
                            {facts.map(([label, value]) => (
                                <div
                                    key={label}
                                    className="flex justify-between gap-4 px-3.75 py-2.5"
                                >
                                    <dt className="text-slate-500">{label}</dt>
                                    <dd className="text-right font-semibold">
                                        {value}
                                    </dd>
                                </div>
                            ))}
                        </dl>

                        <label className="mt-4 block text-sm font-medium">
                            Reason the buyers see{' '}
                            <span className="font-normal text-slate-500">
                                (optional)
                            </span>
                            <textarea
                                name="reason"
                                data-test="not-restocked-reason"
                                value={reason}
                                onChange={(event) =>
                                    setReason(
                                        event.target.value.slice(0, REASON_MAX),
                                    )
                                }
                                maxLength={REASON_MAX}
                                rows={3}
                                placeholder="e.g. Head Office no longer makes this size."
                                aria-invalid={Boolean(errors.reason)}
                                className="mt-1.5 block w-full rounded-[10px] border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-950 transition outline-none placeholder:text-slate-400 hover:border-slate-300 focus:border-[#16397f] focus:ring-4 focus:ring-blue-100 aria-invalid:border-red-400"
                            />
                        </label>
                        <p className="mt-1 text-right text-[13px] text-slate-500">
                            {reason.length} of {REASON_MAX} characters
                        </p>
                        <InputError message={errors.reason} />
                        <DialogDescription className="mt-2 text-sm leading-5.5 text-slate-500">
                            {target.students === 0
                                ? ''
                                : `Every preorder waiting for it is closed and each buyer is notified. `}
                            Buyers will no longer be able to preorder it while
                            it is out of stock.
                        </DialogDescription>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-3.5">
                        <DialogClose
                            className={cn(LINE_BUTTON, 'h-9.5 px-4 text-sm')}
                        >
                            Keep Waiting
                        </DialogClose>
                        <button
                            type="submit"
                            data-test="mark-not-restocked"
                            disabled={processing}
                            className="inline-flex h-9.5 items-center justify-center gap-2 rounded-[9px] border border-red-600 bg-red-600 px-4 text-sm font-medium whitespace-nowrap text-white transition outline-none hover:border-red-700 hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-red-300 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
                        >
                            {processing ? (
                                <LoaderCircle
                                    size={16}
                                    className="animate-spin"
                                />
                            ) : (
                                <PackageX size={16} />
                            )}
                            Mark as Not Restocked
                        </button>
                    </div>
                </>
            )}
        </Form>
    );
}
