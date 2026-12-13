import { Head, router, useForm } from '@inertiajs/react';
import { LoaderCircle, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import MaintenanceController from '@/actions/App/Http/Controllers/MaintenanceController';
import ConfirmDialog from '@/components/confirm-dialog';
import {
    BOX,
    LINE_BUTTON,
    PageTop,
    SOLID_BUTTON,
    StatusTag,
} from '@/components/new-look';
import type { StatusTone } from '@/components/new-look';
import { Field, InputBox, Problem } from '@/components/product-form-parts';
import StoreNoticeBar from '@/components/store-notice-bar';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { formatDateOrdered } from '@/lib/format';
import { cn } from '@/lib/utils';

type Notice = {
    message: string;
    from: string;
    until: string;
    status: 'showing' | 'waiting' | 'ended';
};

const BUTTON = 'h-9.5 px-4 text-sm';

const statusTags: Record<Notice['status'], [StatusTone, string]> = {
    showing: ['green', 'Showing now'],
    waiting: ['amber', 'Not showing yet'],
    ended: ['grey', 'Ended'],
};

/**
 * The Store Notice (13 Dec 2026, from the approved pictures): one short
 * message at the top of the store for every buyer, shown only from its first
 * day to its last, e.g. when the office is closed for the holidays.
 */
export default function StoreNotice(props: {
    notice: Notice | null;
    today: string;
    maxLength: number;
}) {
    const { notice } = props;

    // Saved or removed: the form starts again from what is saved.
    return (
        <NoticeForm
            key={
                notice
                    ? `${notice.message}|${notice.from}|${notice.until}`
                    : 'none'
            }
            {...props}
        />
    );
}

StoreNotice.layout = { newLook: true };

function NoticeForm({
    notice,
    today,
    maxLength,
}: {
    notice: Notice | null;
    today: string;
    maxLength: number;
}) {
    const form = useForm({
        message: notice?.message ?? '',
        from: notice?.from ?? today,
        until: notice?.until ?? '',
    });
    const { data, setData, errors, processing } = form;
    const [removing, setRemoving] = useState(false);
    const [busy, setBusy] = useState(false);
    const unsaved = useUnsavedChanges(form.isDirty && !processing);
    const message = data.message.trim();
    const why =
        message === ''
            ? 'Enter the message first.'
            : data.from === '' || data.until === ''
              ? 'Choose the first and last day first.'
              : data.until < data.from
                ? 'The last day cannot be before the first day.'
                : data.until < today
                  ? 'The last day cannot be in the past.'
                  : !form.isDirty
                    ? 'Change something first.'
                    : undefined;
    const tag = notice ? statusTags[notice.status] : null;

    return (
        <>
            <Head title="Store Notice" />
            {unsaved.prompt}

            <div className="space-y-4">
                <div>
                    <PageTop title="Store Notice" />
                    <p className="mt-0.5 text-sm text-slate-500">
                        A short message at the top of the store, for every
                        buyer. It shows only between its dates.
                    </p>
                </div>

                <section className={cn(BOX, 'grid gap-5 p-4.5 lg:grid-cols-2')}>
                    <form
                        noValidate
                        onSubmit={(event) => {
                            event.preventDefault();

                            if (why !== undefined) {
                                return;
                            }

                            form.transform((values) => ({
                                ...values,
                                message: values.message.trim(),
                            }));
                            form.put(
                                MaintenanceController.saveStoreNotice().url,
                                { preserveScroll: true },
                            );
                        }}
                        className="min-w-0 space-y-3.5"
                    >
                        <div className="flex items-center justify-between gap-3">
                            <h2 className="text-base font-semibold">Notice</h2>
                            {tag ? (
                                <StatusTag tone={tag[0]} testId="notice-status">
                                    {tag[1]}
                                </StatusTag>
                            ) : (
                                <StatusTag tone="grey" testId="notice-status">
                                    No notice
                                </StatusTag>
                            )}
                        </div>

                        <div>
                            <Field
                                id="notice-message"
                                label="Message"
                                required={message === ''}
                                error={errors.message}
                                hint={`${data.message.length} of ${maxLength} characters`}
                            >
                                <textarea
                                    id="notice-message"
                                    data-test="notice-message"
                                    value={data.message}
                                    onChange={(event) =>
                                        setData('message', event.target.value)
                                    }
                                    maxLength={maxLength}
                                    rows={3}
                                    placeholder="e.g. The PROWARE office is closed Dec 24 to Jan 2."
                                    aria-invalid={Boolean(errors.message)}
                                    className={cn(
                                        'block w-full resize-none rounded-[10px] border bg-white px-3 py-2.5 text-sm leading-5.5 font-medium transition outline-none placeholder:font-normal placeholder:text-slate-400 focus:ring-4',
                                        errors.message
                                            ? 'border-red-400 focus:ring-red-100'
                                            : 'border-slate-200 hover:border-slate-300 focus:border-blue-400 focus:ring-blue-100',
                                    )}
                                />
                            </Field>
                        </div>

                        <div className="grid gap-3.5 sm:grid-cols-2">
                            <Field
                                id="notice-from"
                                label="Show from"
                                required={data.from === ''}
                                error={errors.from}
                            >
                                <InputBox
                                    id="notice-from"
                                    data-test="notice-from"
                                    type="date"
                                    value={data.from}
                                    onChange={(event) =>
                                        setData('from', event.target.value)
                                    }
                                    invalid={Boolean(errors.from)}
                                />
                            </Field>
                            <Field
                                id="notice-until"
                                label="Until"
                                required={data.until === ''}
                                error={errors.until}
                            >
                                <InputBox
                                    id="notice-until"
                                    data-test="notice-until"
                                    type="date"
                                    value={data.until}
                                    min={data.from > today ? data.from : today}
                                    onChange={(event) =>
                                        setData('until', event.target.value)
                                    }
                                    invalid={Boolean(errors.until)}
                                />
                            </Field>
                        </div>
                        {why !== undefined &&
                            why !== 'Change something first.' &&
                            why !== 'Enter the message first.' &&
                            why !== 'Choose the first and last day first.' && (
                                <Problem message={why} />
                            )}

                        <div className="flex flex-wrap justify-end gap-2 pt-1">
                            {notice && (
                                <button
                                    type="button"
                                    data-test="remove-notice"
                                    onClick={() => setRemoving(true)}
                                    className={cn(
                                        LINE_BUTTON,
                                        BUTTON,
                                        'text-red-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700',
                                    )}
                                >
                                    <Trash2 size={16} />
                                    Remove Notice
                                </button>
                            )}
                            <span title={why}>
                                <button
                                    type="submit"
                                    data-test="save-notice"
                                    disabled={processing || why !== undefined}
                                    className={cn(
                                        SOLID_BUTTON,
                                        BUTTON,
                                        'disabled:pointer-events-none disabled:opacity-40',
                                    )}
                                >
                                    {processing ? (
                                        <LoaderCircle
                                            size={16}
                                            className="animate-spin"
                                        />
                                    ) : (
                                        <Save size={16} />
                                    )}
                                    Save Notice
                                </button>
                            </span>
                        </div>
                    </form>

                    <div className="min-w-0">
                        <h2 className="mb-2.5 text-base font-semibold">
                            How buyers see it
                        </h2>
                        <div className="overflow-hidden rounded-[14px] border border-slate-200">
                            <StoreNoticeBar
                                message={
                                    message === ''
                                        ? 'Your message appears here.'
                                        : message
                                }
                                faded={message === ''}
                            />
                            <div className="grid grid-cols-3 gap-2.5 p-3.5">
                                {[1, 2, 3].map((box) => (
                                    <span
                                        key={box}
                                        className="h-20 rounded-[10px] bg-slate-100"
                                    />
                                ))}
                            </div>
                            <p className="px-3.5 pb-3 text-[13px] text-slate-500">
                                The top of every store page
                                {data.from && data.until
                                    ? `, from ${formatDateOrdered(data.from)} to ${formatDateOrdered(data.until)}.`
                                    : '.'}
                            </p>
                        </div>
                    </div>
                </section>
            </div>

            <ConfirmDialog
                open={removing}
                newLook
                title="Remove the store notice?"
                description="Buyers will no longer see it at the top of the store."
                cancelLabel="Cancel"
                confirmLabel="Remove Notice"
                confirmIcon={Trash2}
                tone="red"
                busy={busy}
                onConfirm={() => {
                    setBusy(true);
                    router.delete(
                        MaintenanceController.removeStoreNotice().url,
                        {
                            preserveScroll: true,
                            onFinish: () => {
                                setBusy(false);
                                setRemoving(false);
                            },
                        },
                    );
                }}
                onClose={() => setRemoving(false)}
            />
        </>
    );
}
