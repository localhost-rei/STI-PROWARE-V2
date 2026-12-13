import { Head, router, usePage } from '@inertiajs/react';
import { Ban, CalendarX, SearchX } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import CancelledReportController from '@/actions/App/Http/Controllers/CancelledReportController';
import InputError from '@/components/input-error';
import {
    BOX,
    ExportButton,
    FigureCard,
    NothingHere,
    PageTop,
    SearchBar,
    SOLID_BUTTON,
    StatusTag,
} from '@/components/new-look';
import type { StatusTone } from '@/components/new-look';
import Pagination from '@/components/pagination';
import {
    BODY_ROW,
    CLICKABLE_ROW,
    HEAD_ROW,
    ListNote,
    OnePageCount,
    PeriodPicker,
    ReportTable,
    ReportWindow,
    ViewButton,
    WINDOW_HEAD,
    WINDOW_ROW,
    WindowList,
    WindowTable,
} from '@/components/report-parts';
import type { ReportPeriod } from '@/components/report-period-bar';
import { formatDateOrdered, formatDateTime, formatPeso } from '@/lib/format';
import { formatUnits } from '@/lib/units';
import { cn, isSameSearch } from '@/lib/utils';
import type { CancelledRow, Paginated } from '@/types';

type CancelledType = 'order' | 'preorder';

type Filters = ReportPeriod & {
    type: CancelledType | null;
    search: string | null;
};

/**
 * Reports > Cancelled Orders (the new look, 13 Dec 2026, from the approved
 * pictures): the orders and preorders cancelled in a period, newest first,
 * with who cancelled them (the buyer, a staff member, or expired) and why.
 * Two cards choose orders or preorders; View lists the items.
 */
export default function CancelledReport({
    rows,
    counts,
    filters,
}: {
    rows: Paginated<CancelledRow>;
    counts: Record<'all' | CancelledType, number>;
    filters: Filters;
}) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [viewing, setViewing] = useState<CancelledRow | null>(null);
    const [loading, setLoading] = useState(false);
    const firstRender = useRef(true);

    const show = (next: Partial<Filters>) => {
        const merged = { ...filters, ...next };
        const query: Record<string, string> = {};

        // All Time is the default, so it stays out of the address.
        if (merged.period !== 'all') {
            query.period = merged.period;
        }

        if (merged.period === 'custom') {
            query.date_from = merged.date_from;
            query.date_to = merged.date_to;
        }

        if (merged.type) {
            query.type = merged.type;
        }

        if (merged.search) {
            query.search = merged.search;
        }

        router.get(CancelledReportController.index().url, query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    };

    // Search as the Specialist types, after a short pause.
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;

            return;
        }

        if (isSameSearch(search, filters.search)) {
            return;
        }

        const timer = window.setTimeout(
            () => show({ search: search.trim() === '' ? null : search.trim() }),
            400,
        );

        return () => window.clearTimeout(timer);
        // Only the typed search starts a new search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const exportUrl = CancelledReportController.export({
        query: {
            ...(filters.period !== 'all' ? { period: filters.period } : {}),
            ...(filters.period === 'custom'
                ? { date_from: filters.date_from, date_to: filters.date_to }
                : {}),
            ...(filters.type ? { type: filters.type } : {}),
            ...(filters.search ? { search: filters.search } : {}),
        },
    }).url;

    const cards: {
        value: CancelledType;
        label: string;
        count: number;
        unit: [string, string];
        detail: string;
        icon: LucideIcon;
    }[] = [
        {
            value: 'order',
            label: 'Cancelled Orders',
            count: counts.order,
            unit: ['order', 'orders'],
            detail: 'cancelled or expired in this period',
            icon: Ban,
        },
        {
            value: 'preorder',
            label: 'Cancelled Preorders',
            count: counts.preorder,
            unit: ['preorder', 'preorders'],
            detail: 'back orders and preorders',
            icon: CalendarX,
        },
    ];

    return (
        <>
            <Head title="Cancelled Orders" />

            <div className="space-y-3.5">
                <PageTop title="Cancelled Orders">
                    <ExportButton
                        href={exportUrl}
                        nothing={
                            rows.total === 0 ? 'Nothing in this list.' : null
                        }
                        testId="export"
                    />
                </PageTop>

                {/* The cards choose the list; chosen again, every cancellation shows. */}
                <section className="grid gap-3.5 sm:grid-cols-2">
                    {cards.map((card) => {
                        const active = filters.type === card.value;

                        return (
                            <FigureCard
                                key={card.value}
                                label={card.label}
                                value={`${card.count.toLocaleString('en-PH')} ${card.unit[card.count === 1 ? 0 : 1]}`}
                                detail={
                                    active
                                        ? 'Select again to see all cancellations'
                                        : card.detail
                                }
                                icon={card.icon}
                                active={active}
                                testId={`card-${card.value}`}
                                onClick={() =>
                                    show({ type: active ? null : card.value })
                                }
                            />
                        );
                    })}
                </section>

                <section className={BOX}>
                    <div className="space-y-3 px-4.5 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="max-w-95 min-w-60 flex-1">
                                <SearchBar
                                    value={search}
                                    onChange={setSearch}
                                    loading={loading}
                                    found={
                                        isSameSearch(search, filters.search)
                                            ? rows.total
                                            : null
                                    }
                                    maxLength={120}
                                    placeholder="Search reference, buyer or item"
                                    label="Search reference, buyer or item"
                                />
                            </div>
                            <PeriodPicker filters={filters} onChange={show} />
                        </div>
                        <InputError
                            message={
                                errors.search ??
                                errors.date_from ??
                                errors.date_to
                            }
                        />
                    </div>

                    <div
                        aria-busy={loading}
                        className={cn(
                            'overflow-hidden rounded-b-[21px] border-t border-slate-200 transition-opacity',
                            loading && 'pointer-events-none opacity-50',
                        )}
                    >
                        <ListNote>
                            Newest first.{' '}
                            {filters.type === null
                                ? 'Select a card to see orders or preorders only.'
                                : 'Select the card again to see all cancellations.'}
                        </ListNote>
                        {rows.data.length === 0 ? (
                            filters.search ? (
                                <NothingHere
                                    icon={SearchX}
                                    title={`Nothing matches "${filters.search}"`}
                                    detail="Check the reference, the buyer's name or the item, or choose another period."
                                >
                                    <button
                                        type="button"
                                        data-test="clear-search"
                                        onClick={() => setSearch('')}
                                        className={cn(
                                            SOLID_BUTTON,
                                            'mt-4 h-9 px-3.75 text-sm',
                                        )}
                                    >
                                        Clear search
                                    </button>
                                </NothingHere>
                            ) : (
                                <NothingHere
                                    icon={Ban}
                                    title={
                                        filters.type === 'order'
                                            ? 'No order was cancelled in this period'
                                            : filters.type === 'preorder'
                                              ? 'No preorder was cancelled in this period'
                                              : 'Nothing was cancelled in this period'
                                    }
                                    detail="Choose another period, or All Time."
                                />
                            )
                        ) : (
                            <ReportTable>
                                <thead>
                                    <tr className={HEAD_ROW}>
                                        <th>Date Cancelled</th>
                                        <th>Reference</th>
                                        <th>Buyer</th>
                                        <th>Items</th>
                                        <th>Cancelled By</th>
                                        <th>
                                            <span className="sr-only">
                                                View
                                            </span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.data.map((row) => (
                                        <tr
                                            key={`${row.kind}-${row.id}`}
                                            data-test="cancelled-row"
                                            onClick={() => setViewing(row)}
                                            className={CLICKABLE_ROW}
                                        >
                                            <td className="whitespace-nowrap">
                                                <span className="block font-semibold">
                                                    {formatDateOrdered(
                                                        row.cancelled_at,
                                                    )}
                                                </span>
                                                <span className="block text-[13px] text-slate-500">
                                                    {formatTime(
                                                        row.cancelled_at,
                                                    )}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap">
                                                <span className="block font-semibold">
                                                    {row.number ??
                                                        typeLabel(
                                                            row.type_label,
                                                        )}
                                                </span>
                                                <span className="block text-[13px] text-slate-500">
                                                    {row.number
                                                        ? typeLabel(
                                                              row.type_label,
                                                          )
                                                        : 'No reference'}
                                                    {row.was_paid
                                                        ? ' · paid'
                                                        : ''}
                                                </span>
                                            </td>
                                            <td>
                                                <span className="block font-semibold">
                                                    {row.buyer_name}
                                                </span>
                                                {row.buyer_id && (
                                                    <span className="block text-[13px] text-slate-500">
                                                        {row.buyer_id}
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                <span className="line-clamp-2 block min-w-36 font-medium">
                                                    {row.items_text}
                                                </span>
                                                <span className="block text-[13px] text-slate-500">
                                                    {formatUnits(
                                                        row.pieces,
                                                        'Piece',
                                                    )}
                                                </span>
                                            </td>
                                            <td>
                                                <CancelledByTag row={row} />
                                                <span className="mt-1 line-clamp-2 block min-w-32 text-[13px] text-slate-500">
                                                    {row.reason ??
                                                        'No reason given'}
                                                </span>
                                            </td>
                                            <td className="text-right">
                                                <ViewButton
                                                    label={
                                                        row.number ??
                                                        typeLabel(
                                                            row.type_label,
                                                        )
                                                    }
                                                    onClick={() =>
                                                        setViewing(row)
                                                    }
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </ReportTable>
                        )}
                        <OnePageCount rows={rows} itemName="cancellations" />
                        <Pagination
                            pagination={rows}
                            itemName="cancellations"
                        />
                    </div>
                </section>
            </div>

            <CancelledDetailsDialog
                row={viewing}
                onClose={() => setViewing(null)}
            />
        </>
    );
}

CancelledReport.layout = { newLook: true };

/** Who cancelled it: the buyer red, expired amber, a staff member grey. */
function CancelledByTag({ row }: { row: CancelledRow }) {
    const tone: StatusTone =
        row.cancelled_by === 'Buyer'
            ? 'red'
            : row.cancelled_by.startsWith('Expired')
              ? 'amber'
              : 'grey';

    return <StatusTag tone={tone}>{row.cancelled_by}</StatusTag>;
}

/** "Back order" from the preorder's kind, in title case on this report: "Back Order". */
function typeLabel(label: string): string {
    return label.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** "8:31 PM" */
function formatTime(value: string | null): string {
    return value === null
        ? ''
        : new Intl.DateTimeFormat('en-PH', {
              hour: 'numeric',
              minute: '2-digit',
          }).format(new Date(value));
}

/** One cancelled order or preorder in full, with its items. */
function CancelledDetailsDialog({
    row,
    onClose,
}: {
    row: CancelledRow | null;
    onClose: () => void;
}) {
    return (
        <ReportWindow
            open={row !== null}
            onClose={onClose}
            icon={row?.kind === 'preorder' ? CalendarX : Ban}
            title={
                row
                    ? row.number
                        ? `${typeLabel(row.type_label)} ${row.number}`
                        : `${typeLabel(row.type_label)} of ${row.items_text}`
                    : 'Cancelled'
            }
            tag={<StatusTag tone="red">Cancelled</StatusTag>}
            description={
                row
                    ? `${row.buyer_name}${row.buyer_id ? ` · ${row.buyer_id}` : ''}`
                    : ''
            }
            size="sm:max-w-2xl"
            facts={
                row
                    ? [
                          ['Placed', formatDateTime(row.placed_at)],
                          ['Cancelled', formatDateTime(row.cancelled_at)],
                          ...(row.kind === 'order'
                              ? ([
                                    [
                                        'Payment',
                                        row.was_paid
                                            ? 'Paid at the cashier'
                                            : 'Not paid',
                                    ],
                                ] as [string, string][])
                              : []),
                      ]
                    : undefined
            }
        >
            {row && (
                <>
                    <WindowList
                        rows={[
                            [
                                'Cancelled by',
                                <CancelledByTag key="by" row={row} />,
                            ],
                            ['Reason', row.reason ?? 'No reason given'],
                        ]}
                    />
                    <WindowTable minWidth="min-w-110">
                        <thead>
                            <tr className={WINDOW_HEAD}>
                                <th>Item</th>
                                <th className="text-right">Qty</th>
                                <th className="text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            {row.items.map((item, index) => (
                                <tr key={index} className={WINDOW_ROW}>
                                    <td className="font-semibold">
                                        {item.name}
                                        {item.variant_label && (
                                            <span className="font-normal text-slate-500">
                                                {' '}
                                                · {item.variant_label}
                                            </span>
                                        )}
                                    </td>
                                    <td className="text-right whitespace-nowrap">
                                        {formatUnits(
                                            item.quantity,
                                            item.unit_name,
                                        )}
                                    </td>
                                    <td className="text-right font-semibold whitespace-nowrap">
                                        {formatPeso(item.amount_centavos)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr
                                className={cn(
                                    BODY_ROW,
                                    'bg-slate-50 font-semibold [&>td:first-child]:pl-6 [&>td:last-child]:pr-6',
                                )}
                            >
                                <td>Total</td>
                                <td className="text-right whitespace-nowrap">
                                    {formatUnits(row.pieces, 'Piece')}
                                </td>
                                <td className="text-right whitespace-nowrap">
                                    {formatPeso(row.amount_centavos)}
                                </td>
                            </tr>
                        </tfoot>
                    </WindowTable>
                </>
            )}
        </ReportWindow>
    );
}
