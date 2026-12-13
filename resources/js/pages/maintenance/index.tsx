import { Head, router, useForm, useHttp } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    LoaderCircle,
    Pencil,
    Plus,
    Search,
    Settings,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import MaintenanceController from '@/actions/App/Http/Controllers/MaintenanceController';
import ConfirmDialog from '@/components/confirm-dialog';
import {
    BOX,
    LINE_BUTTON,
    PageTop,
    SOLID_BUTTON,
    tabClassName,
    TAB_ROW,
} from '@/components/new-look';
import { Field, InputBox, Problem } from '@/components/product-form-parts';
import { BODY_ROW, HEAD_ROW, ReportTable } from '@/components/report-parts';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatDateOrdered } from '@/lib/format';
import { wholeNumberInput } from '@/lib/number-input';
import { cn } from '@/lib/utils';

/** A setting's value, its limits (or its choices), and who changed it last. */
type SettingValue = {
    value: number;
    min?: number;
    max?: number;
    choices?: number[];
    changed_at: string | null;
    changed_by: string | null;
};

type SettingRow = {
    name: string;
    description: string;
    /** One and many: ['day', 'days']. */
    unit: [string, string];
    setting: SettingValue;
    /** The name the server reads the number by, and where it is saved. */
    field: string;
    url: string;
    fieldLabel: string;
    help: string;
};

/** A buyer allowed more of one item than everyone else. */
type LimitException = {
    id: number;
    name: string;
    email: string;
    id_number: string | null;
    most_per_item: number;
};

/** A buyer found while searching in Add Exception. */
type FoundBuyer = Omit<LimitException, 'most_per_item'> & {
    most_per_item: number | null;
};

type BuyersAnswer = { buyers: FoundBuyer[]; more: boolean };

const BUTTON = 'h-9.5 px-4 text-sm';
const DISABLED = 'disabled:pointer-events-none disabled:opacity-40';

/** "1 day", "1,000 pieces". */
const counted = (count: number, [one, many]: [string, string]) =>
    `${count.toLocaleString('en-PH')} ${count === 1 ? one : many}`;

const PIECES: [string, string] = ['piece', 'pieces'];

/**
 * System Settings, the first page of Maintenance (the new look, 13 Dec 2026,
 * from the approved pictures): the six settings, each with who changed it
 * last, and under them the Purchase Limit Exceptions. Changes apply right
 * away and are written in Change History.
 */
export default function SystemSettings({
    followUpDays,
    reorderLeadDays,
    promoGroupSize,
    mostPerItem,
    slowMovingPieces,
    slowMovingDays,
    buyersAllowedMore,
}: {
    followUpDays: SettingValue;
    reorderLeadDays: SettingValue;
    promoGroupSize: SettingValue;
    mostPerItem: SettingValue;
    slowMovingPieces: SettingValue;
    slowMovingDays: SettingValue;
    buyersAllowedMore: LimitException[];
}) {
    const [editing, setEditing] = useState<SettingRow | null>(null);

    const settings: SettingRow[] = [
        {
            name: 'Maximum Quantity per Item',
            description: 'Maximum pieces of one item per buyer',
            unit: PIECES,
            setting: mostPerItem,
            field: 'most_per_item',
            url: MaintenanceController.updateMostPerItem().url,
            fieldLabel: 'Maximum quantity',
            help: 'A buyer cannot order or preorder more than this of one item. Buyers under Purchase Limit Exceptions keep their own limit.',
        },
        {
            name: 'Delayed Delivery Threshold',
            description: 'Days before an incomplete order is marked delayed',
            unit: ['day', 'days'],
            setting: followUpDays,
            field: 'follow_up_days',
            url: MaintenanceController.updateFollowUpDays().url,
            fieldLabel: 'Days after the Date Ordered',
            help: 'A purchase order not fully received by then is marked Delayed on Purchase Orders, Receive Stock and the dashboards.',
        },
        {
            name: 'Head Office Lead Time',
            description: 'Expected delivery time from Head Office',
            unit: ['day', 'days'],
            setting: reorderLeadDays,
            field: 'lead_days',
            url: MaintenanceController.updateReorderLeadDays().url,
            fieldLabel: 'Lead time',
            help: 'Used for the suggested Reorder Points. Reorder Points set on Edit Product are kept.',
        },
        {
            name: 'Free Uniform Group Size',
            description: 'Minimum number of students enrolling together',
            unit: ['student', 'students'],
            setting: promoGroupSize,
            field: 'group_size',
            url: MaintenanceController.updatePromoGroupSize().url,
            fieldLabel: 'Minimum students',
            help: 'Each student in a group of this size or larger receives one free uniform set. Groups already recorded are not changed.',
        },
        {
            name: 'Slow-Moving Threshold',
            description: 'Maximum pieces sold to be considered slow-moving',
            unit: PIECES,
            setting: slowMovingPieces,
            field: 'slow_moving_pieces',
            url: MaintenanceController.updateSlowMovingPieces().url,
            fieldLabel: 'Maximum pieces sold',
            help: 'An item that sold this many pieces or fewer is slow-moving. An item that sold more is fast-moving.',
        },
        {
            name: 'Slow-Moving Review Period',
            description: 'Number of days of sales reviewed',
            unit: ['day', 'days'],
            setting: slowMovingDays,
            field: 'slow_moving_days',
            url: MaintenanceController.updateSlowMovingDays().url,
            fieldLabel: 'Review period',
            help: 'The Slow-moving list on All Products opens with this period. Reports use the period chosen on the page.',
        },
    ];

    return (
        <>
            <Head title="System Settings" />

            <div className="space-y-4">
                <div>
                    <PageTop title="System Settings" />
                    <p className="mt-0.5 text-sm text-slate-500">
                        Settings that control ordering, stock and reports.
                        Changes apply right away.
                    </p>
                </div>

                <section className={cn(BOX, 'overflow-hidden')}>
                    <ReportTable minWidth="min-w-190">
                        <thead>
                            <tr className={HEAD_ROW}>
                                <th>Setting</th>
                                <th>Current Value</th>
                                <th>Last Updated</th>
                                <th>
                                    <span className="sr-only">Edit</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {settings.map((row) => (
                                <tr
                                    key={row.field}
                                    data-test="setting-row"
                                    className={BODY_ROW}
                                >
                                    <td>
                                        <span className="block font-semibold">
                                            {row.name}
                                        </span>
                                        <span className="block text-[13px] text-slate-500">
                                            {row.description}
                                        </span>
                                    </td>
                                    <td className="font-semibold whitespace-nowrap">
                                        {counted(row.setting.value, row.unit)}
                                    </td>
                                    <td className="whitespace-nowrap">
                                        {row.setting.changed_at ? (
                                            <>
                                                <span className="block">
                                                    {formatDateOrdered(
                                                        row.setting.changed_at,
                                                    )}
                                                </span>
                                                <span className="block text-[13px] text-slate-500">
                                                    {row.setting.changed_by ??
                                                        '—'}
                                                </span>
                                            </>
                                        ) : (
                                            <span className="text-slate-500">
                                                Default value
                                            </span>
                                        )}
                                    </td>
                                    <td className="text-right">
                                        <button
                                            type="button"
                                            data-test="edit-setting"
                                            onClick={() => setEditing(row)}
                                            aria-label={`Edit ${row.name}`}
                                            className={cn(
                                                LINE_BUTTON,
                                                'h-8 px-3 text-[13px]',
                                            )}
                                        >
                                            <Pencil size={14} />
                                            Edit
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </ReportTable>
                </section>

                <LimitExceptions
                    buyers={buyersAllowedMore}
                    setting={mostPerItem}
                />
            </div>

            {editing && (
                <EditSettingDialog
                    row={editing}
                    onClose={() => setEditing(null)}
                />
            )}
        </>
    );
}

SystemSettings.layout = { newLook: true };

/** The top of a window of this page: its icon, name, line and X. */
function WindowTop({
    icon: Icon,
    title,
    description,
}: {
    icon: LucideIcon;
    title: string;
    description: ReactNode;
}) {
    return (
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4.5">
            <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                    <Icon size={21} />
                </span>
                <div>
                    <DialogTitle className="text-lg font-semibold">
                        {title}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-slate-500">
                        {description}
                    </DialogDescription>
                </div>
            </div>
            <DialogClose className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                <X size={20} />
                <span className="sr-only">Close</span>
            </DialogClose>
        </div>
    );
}

const WINDOW =
    'flex max-h-[94vh] flex-col gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 sm:max-w-130 [&>button:last-child]:hidden';

function EditSettingDialog({
    row,
    onClose,
}: {
    row: SettingRow;
    onClose: () => void;
}) {
    const { setting, field, unit } = row;
    const form = useForm<Record<string, string>>({
        [field]: String(setting.value),
    });
    const typed = form.data[field] ?? '';
    const error = form.errors[field];
    const unchanged = typed === String(setting.value);
    const empty = typed === '';

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={WINDOW}>
                <WindowTop
                    icon={Settings}
                    title={`Edit ${row.name}`}
                    description={row.description}
                />
                <form
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.patch(row.url, {
                            preserveScroll: true,
                            onSuccess: onClose,
                        });
                    }}
                    className="flex min-h-0 flex-col"
                >
                    <div className="min-h-0 space-y-3 overflow-y-auto px-6 py-4.5">
                        {setting.choices ? (
                            <div>
                                <p className="mb-1.5 text-sm font-medium">
                                    {row.fieldLabel}
                                </p>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <div
                                        role="group"
                                        aria-label={row.fieldLabel}
                                        className={TAB_ROW}
                                    >
                                        {setting.choices.map((choice) => (
                                            <button
                                                key={choice}
                                                type="button"
                                                data-test={`choice-${choice}`}
                                                onClick={() =>
                                                    form.setData(
                                                        field,
                                                        String(choice),
                                                    )
                                                }
                                                aria-pressed={
                                                    typed === String(choice)
                                                }
                                                className={tabClassName(
                                                    typed === String(choice),
                                                )}
                                            >
                                                {choice}
                                            </button>
                                        ))}
                                    </div>
                                    <span className="text-sm text-slate-500">
                                        {unit[1]}
                                    </span>
                                </div>
                                <Problem message={error} />
                            </div>
                        ) : (
                            <Field
                                id="setting-value"
                                label={`${row.fieldLabel} (${setting.min?.toLocaleString('en-PH')} to ${setting.max?.toLocaleString('en-PH')})`}
                                required={empty}
                                error={error}
                            >
                                <InputBox
                                    id="setting-value"
                                    inputMode="numeric"
                                    autoFocus
                                    value={typed}
                                    onChange={(event) =>
                                        form.setData(
                                            field,
                                            wholeNumberInput(
                                                event.target.value,
                                                setting.max ?? 0,
                                            ),
                                        )
                                    }
                                    after={typed === '1' ? unit[0] : unit[1]}
                                    invalid={error !== undefined}
                                    boxClass="w-44"
                                />
                            </Field>
                        )}
                        <p className="text-sm leading-6 text-slate-500">
                            {row.help}
                        </p>
                    </div>
                    <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-3.5">
                        <DialogClose
                            type="button"
                            className={cn(LINE_BUTTON, BUTTON)}
                        >
                            Cancel
                        </DialogClose>
                        <span
                            title={
                                empty
                                    ? `Enter the ${row.fieldLabel.toLowerCase()} first.`
                                    : unchanged
                                      ? 'Change the value first.'
                                      : undefined
                            }
                        >
                            <button
                                type="submit"
                                data-test="save-setting"
                                disabled={form.processing || unchanged || empty}
                                className={cn(SOLID_BUTTON, BUTTON, DISABLED)}
                            >
                                {form.processing && (
                                    <LoaderCircle
                                        size={16}
                                        className="animate-spin"
                                    />
                                )}
                                Save Changes
                            </button>
                        </span>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Buyers allowed more of one item than everyone else (e.g. 500 shirts for an
 * event), until the exception is removed.
 */
function LimitExceptions({
    buyers,
    setting,
}: {
    buyers: LimitException[];
    setting: SettingValue;
}) {
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<LimitException | null>(null);
    const [busy, setBusy] = useState(false);
    const limit = counted(setting.value, PIECES);

    const remove = (buyer: LimitException) => {
        setBusy(true);
        router.delete(
            MaintenanceController.removeBuyerAllowance(buyer.id).url,
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusy(false);
                    setRemoving(null);
                },
            },
        );
    };

    return (
        <section
            data-test="limit-exceptions"
            className={cn(BOX, 'overflow-hidden')}
        >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4.5 py-3">
                <div className="min-w-0">
                    <h2 className="text-base font-semibold">
                        Purchase Limit Exceptions
                    </h2>
                    <p className="text-[13px] text-slate-500">
                        Buyers who may order more than the Maximum Quantity per
                        Item ({limit}).
                    </p>
                </div>
                <button
                    type="button"
                    data-test="add-exception"
                    onClick={() => setAdding(true)}
                    className={cn(SOLID_BUTTON, 'h-9 px-3.75 text-sm')}
                >
                    <Plus size={16} />
                    Add Exception
                </button>
            </div>

            {buyers.length === 0 ? (
                <p
                    data-test="no-exceptions"
                    className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 border-t border-slate-200 px-6 py-4.5 text-sm text-slate-500"
                >
                    <Users size={18} className="text-slate-700" />
                    <span className="font-semibold text-slate-950">
                        No purchase limit exceptions.
                    </span>
                    Every buyer can order up to {limit} of one item.
                </p>
            ) : (
                <div className="border-t border-slate-200">
                    <ReportTable minWidth="min-w-170">
                        <thead>
                            <tr className={HEAD_ROW}>
                                <th>Buyer</th>
                                <th>Email</th>
                                <th className="text-right">Maximum Quantity</th>
                                <th>
                                    <span className="sr-only">Remove</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {buyers.map((buyer) => (
                                <tr
                                    key={buyer.id}
                                    data-test="exception-row"
                                    className={BODY_ROW}
                                >
                                    <td>
                                        <span className="block font-semibold">
                                            {buyer.name}
                                        </span>
                                        {buyer.id_number && (
                                            <span className="block text-[13px] text-slate-500">
                                                {buyer.id_number}
                                            </span>
                                        )}
                                    </td>
                                    <td className="break-all text-slate-600">
                                        {buyer.email}
                                    </td>
                                    <td className="text-right font-semibold whitespace-nowrap">
                                        {counted(buyer.most_per_item, PIECES)}
                                    </td>
                                    <td className="text-right">
                                        <button
                                            type="button"
                                            data-test="remove-exception"
                                            onClick={() => setRemoving(buyer)}
                                            className={cn(
                                                LINE_BUTTON,
                                                'h-8 px-3 text-[13px] text-red-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700',
                                            )}
                                        >
                                            <Trash2 size={14} />
                                            Remove
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </ReportTable>
                </div>
            )}

            {adding && (
                <AddExceptionDialog
                    setting={setting}
                    onClose={() => setAdding(false)}
                />
            )}
            {removing && (
                <ConfirmDialog
                    open
                    newLook
                    title={`Remove ${removing.name}'s exception?`}
                    description={`${removing.name} returns to the Maximum Quantity per Item: ${limit}. A cart above it must be lowered before an order is placed.`}
                    cancelLabel="Cancel"
                    confirmLabel="Remove"
                    confirmIcon={Trash2}
                    tone="red"
                    busy={busy}
                    onConfirm={() => remove(removing)}
                    onClose={() => setRemoving(null)}
                />
            )}
        </section>
    );
}

/** The initials in a buyer's round badge. */
const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0]?.toUpperCase())
        .join('');

function BuyerLine({ buyer }: { buyer: FoundBuyer }) {
    return (
        <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-[#0b1f4d]">
                {initials(buyer.name)}
            </span>
            <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                    {buyer.name}
                </span>
                <span className="block truncate text-xs text-slate-500">
                    {buyer.id_number ? `${buyer.id_number} · ` : ''}
                    {buyer.email}
                </span>
            </span>
        </span>
    );
}

/**
 * Add Exception: the buyer is found by name, ID number or email and picked
 * from the list (no whole email to type), then the most they may order.
 */
function AddExceptionDialog({
    setting,
    onClose,
}: {
    setting: SettingValue;
    onClose: () => void;
}) {
    const form = useForm({ email: '', most_per_item: '' });
    const http = useHttp<Record<string, never>, BuyersAnswer>({});
    const [picked, setPicked] = useState<FoundBuyer | null>(null);
    const [search, setSearch] = useState('');
    const [found, setFound] = useState<BuyersAnswer | null>(null);
    const [searching, setSearching] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const latest = useRef('');
    const max = setting.max ?? 0;
    const lowest = setting.value + 1;
    const typed = search.trim();
    const most = Number(form.data.most_per_item);
    const quantityOk =
        form.data.most_per_item !== '' && most >= lowest && most <= max;

    // Search as it is typed, after a short pause; only the last answer counts.
    useEffect(() => {
        setProblem(null);

        if (picked || typed.length < 2) {
            setFound(null);
            setSearching(false);

            return;
        }

        setSearching(true);
        latest.current = typed;
        const timer = window.setTimeout(() => {
            const failed = (message: string) => {
                if (latest.current === typed) {
                    setProblem(message);
                    setSearching(false);
                }

                return false as const;
            };

            void http
                .get(
                    MaintenanceController.buyers({ query: { search: typed } })
                        .url,
                    {
                        onSuccess: (answer) => {
                            if (latest.current === typed) {
                                setFound(answer);
                                setSearching(false);
                            }
                        },
                        onHttpException: () =>
                            failed('The buyers could not be loaded.'),
                        onNetworkError: () =>
                            failed(
                                'You are offline, so the buyers could not be loaded. Check your internet connection.',
                            ),
                    },
                )
                .catch(() => undefined);
        }, 300);

        return () => window.clearTimeout(timer);
        // `http` changes on every render; the typed text and Try again load.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [typed, picked, attempt]);

    const pick = (buyer: FoundBuyer) => {
        setPicked(buyer);
        form.setData('email', buyer.email);
        form.clearErrors('email');
    };

    const unpick = () => {
        setPicked(null);
        form.setData('email', '');
    };

    const why = !picked
        ? 'Choose the buyer first.'
        : !quantityOk
          ? `Enter a maximum quantity from ${lowest.toLocaleString('en-PH')} to ${max.toLocaleString('en-PH')}.`
          : undefined;

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={WINDOW}>
                <WindowTop
                    icon={UserPlus}
                    title="Add Exception"
                    description="Allow one buyer to order more of one item, e.g. for an event."
                />
                <form
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();

                        if (why !== undefined) {
                            return;
                        }

                        form.post(MaintenanceController.allowBuyerMore().url, {
                            preserveScroll: true,
                            onSuccess: onClose,
                        });
                    }}
                    className="flex min-h-0 flex-col"
                >
                    <div className="min-h-0 space-y-4 overflow-y-auto px-6 py-4.5">
                        <div>
                            <p className="mb-1.5 text-sm leading-5 font-medium">
                                <label htmlFor="exception-buyer">
                                    {!picked && (
                                        <span
                                            aria-hidden="true"
                                            className="mr-0.5 text-red-600"
                                        >
                                            *
                                        </span>
                                    )}
                                    Buyer
                                </label>
                            </p>
                            {picked ? (
                                <div
                                    data-test="picked-buyer"
                                    className="flex items-center justify-between gap-3 rounded-[12px] border border-slate-200 py-2 pr-2 pl-3"
                                >
                                    <BuyerLine buyer={picked} />
                                    <button
                                        type="button"
                                        data-test="change-buyer"
                                        onClick={unpick}
                                        className={cn(
                                            LINE_BUTTON,
                                            'h-8 shrink-0 px-3 text-[13px]',
                                        )}
                                    >
                                        Change
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <InputBox
                                        id="exception-buyer"
                                        data-test="buyer-search"
                                        value={search}
                                        onChange={(event) =>
                                            setSearch(event.target.value)
                                        }
                                        maxLength={120}
                                        autoFocus
                                        autoComplete="off"
                                        placeholder="Enter a name, ID number or email"
                                        before=""
                                        invalid={Boolean(form.errors.email)}
                                    />
                                    <BuyerResults
                                        typed={typed}
                                        searching={searching}
                                        found={found}
                                        problem={problem}
                                        onRetry={() =>
                                            setAttempt((count) => count + 1)
                                        }
                                        onPick={pick}
                                    />
                                </>
                            )}
                            <Problem message={form.errors.email} />
                            {picked?.most_per_item != null && (
                                <p className="mt-1.5 text-[13px] text-amber-700">
                                    {picked.name} is already allowed{' '}
                                    {counted(picked.most_per_item, PIECES)}.
                                    Saving changes it.
                                </p>
                            )}
                        </div>

                        <Field
                            id="exception-most"
                            label={`Maximum quantity (${lowest.toLocaleString('en-PH')} to ${max.toLocaleString('en-PH')})`}
                            required={form.data.most_per_item === ''}
                            error={form.errors.most_per_item}
                            hint={
                                picked && quantityOk
                                    ? `${picked.name} can order up to ${counted(most, PIECES)} of one item instead of ${counted(setting.value, PIECES)}.`
                                    : undefined
                            }
                        >
                            <InputBox
                                id="exception-most"
                                data-test="exception-most"
                                inputMode="numeric"
                                value={form.data.most_per_item}
                                onChange={(event) =>
                                    form.setData(
                                        'most_per_item',
                                        wholeNumberInput(
                                            event.target.value,
                                            max,
                                        ),
                                    )
                                }
                                placeholder="500"
                                after="pieces"
                                invalid={Boolean(form.errors.most_per_item)}
                                boxClass="w-44"
                            />
                        </Field>
                    </div>
                    <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-3.5">
                        <DialogClose
                            type="button"
                            className={cn(LINE_BUTTON, BUTTON)}
                        >
                            Cancel
                        </DialogClose>
                        <span title={why}>
                            <button
                                type="submit"
                                data-test="save-exception"
                                disabled={form.processing || why !== undefined}
                                className={cn(SOLID_BUTTON, BUTTON, DISABLED)}
                            >
                                {form.processing ? (
                                    <LoaderCircle
                                        size={16}
                                        className="animate-spin"
                                    />
                                ) : (
                                    <Plus size={16} />
                                )}
                                Add Exception
                            </button>
                        </span>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** The buyers found for what is typed, to pick one; or why there are none. */
function BuyerResults({
    typed,
    searching,
    found,
    problem,
    onRetry,
    onPick,
}: {
    typed: string;
    searching: boolean;
    found: BuyersAnswer | null;
    problem: string | null;
    onRetry: () => void;
    onPick: (buyer: FoundBuyer) => void;
}) {
    const box =
        'mt-1.5 rounded-[12px] border border-slate-200 p-1 shadow-[0_8px_24px_rgba(15,23,42,0.08)]';
    const line = 'px-3 py-2 text-[13px] text-slate-500';

    if (typed.length < 2) {
        return (
            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-slate-500">
                <Search size={14} />
                Enter at least 2 characters to find the buyer.
            </p>
        );
    }

    if (problem) {
        return (
            <div data-test="buyers-failed" className={box}>
                <p className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[13px] text-red-700">
                    {problem}
                    <button
                        type="button"
                        onClick={onRetry}
                        className={cn(LINE_BUTTON, 'h-8 px-3 text-[13px]')}
                    >
                        Try again
                    </button>
                </p>
            </div>
        );
    }

    if (searching || found === null) {
        return (
            <div className={box}>
                <p className={cn(line, 'flex items-center gap-2')}>
                    <LoaderCircle size={14} className="animate-spin" />
                    Finding buyers…
                </p>
            </div>
        );
    }

    if (found.buyers.length === 0) {
        return (
            <div data-test="no-buyer" className={box}>
                <p className={line}>
                    No buyer matches “{typed}”. Check the spelling, or ask the
                    buyer to register first.
                </p>
            </div>
        );
    }

    return (
        <div data-test="buyer-results" className={box}>
            {found.buyers.map((buyer) => (
                <button
                    key={buyer.id}
                    type="button"
                    data-test="buyer-option"
                    onClick={() => onPick(buyer)}
                    className="flex w-full items-center rounded-[9px] px-2 py-1.75 text-left transition outline-none hover:bg-slate-100 focus-visible:bg-slate-100"
                >
                    <BuyerLine buyer={buyer} />
                </button>
            ))}
            <p className={line}>
                {found.more
                    ? `The first ${found.buyers.length} buyers are shown. Type more to narrow the list.`
                    : `${found.buyers.length} ${found.buyers.length === 1 ? 'buyer' : 'buyers'} found.`}
            </p>
        </div>
    );
}
