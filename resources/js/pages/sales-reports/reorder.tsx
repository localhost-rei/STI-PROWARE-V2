import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    History,
    PackageCheck,
    PackageX,
    SearchX,
    ShoppingCart,
    TrendingDown,
    Truck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ProductStockController from '@/actions/App/Http/Controllers/ProductStockController';
import ReorderReportController from '@/actions/App/Http/Controllers/ReorderReportController';
import InputError from '@/components/input-error';
import {
    BOX,
    Cards,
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
    CLICKABLE_ROW,
    Dash,
    HEAD_ROW,
    OnePageCount,
    ReportTable,
    ReportWindow,
    ViewButton,
    WindowList,
} from '@/components/report-parts';
import { formatUnits } from '@/lib/units';
import { cn, isSameSearch } from '@/lib/utils';
import type {
    Paginated,
    ReorderProductRow,
    ReorderStatusFilter,
} from '@/types';

type Filters = { status: ReorderStatusFilter | null; search: string | null };

/** V1's colours: red out of stock, amber waiting to be ordered, blue on its way. */
const statusTones: Record<string, StatusTone> = {
    out_of_stock: 'red',
    reorder: 'amber',
    on_order: 'blue',
};

/** The status names on this report (27 Nov 2026). */
const statusLabels: Record<string, string> = {
    out_of_stock: 'Out of Stock',
    reorder: 'Below Reorder Point',
    on_order: 'Awaiting Delivery',
};

/**
 * Reports > Reorder Report (the new look, 13 Dec 2026, from the approved
 * pictures): every size or color at or below its Reorder Point, Out of Stock
 * first, with the suggested quantity to order on the eStore. Four cards
 * choose the list; the search is on the left. View shows how the Reorder
 * Point and the suggested quantity were worked out.
 */
export default function ReorderProducts({
    rows,
    counts,
    filters,
}: {
    rows: Paginated<ReorderProductRow>;
    counts: Record<'all' | ReorderStatusFilter, number>;
    filters: Filters;
}) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [viewing, setViewing] = useState<ReorderProductRow | null>(null);
    const [loading, setLoading] = useState(false);
    const firstRender = useRef(true);

    const query = (next: Partial<Filters> = {}): Record<string, string> => {
        const merged = { ...filters, ...next };
        const values: Record<string, string> = {};

        if (merged.status) {
            values.status = merged.status;
        }

        if (merged.search) {
            values.search = merged.search;
        }

        return values;
    };

    const show = (next: Partial<Filters>) =>
        router.get(ReorderReportController.index().url, query(next), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });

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

    const cards: {
        value: ReorderStatusFilter | null;
        label: string;
        detail: string;
        icon: LucideIcon;
    }[] = [
        {
            value: null,
            label: 'Items to Reorder',
            detail: 'at or below their reorder point',
            icon: ShoppingCart,
        },
        {
            value: 'out_of_stock',
            label: 'Out of Stock',
            detail: 'none left to sell',
            icon: PackageX,
        },
        {
            value: 'reorder',
            label: 'Below Reorder Point',
            detail: 'still some left',
            icon: TrendingDown,
        },
        {
            value: 'on_order',
            label: 'Awaiting Delivery',
            detail: 'already ordered on the eStore',
            icon: Truck,
        },
    ];

    return (
        <>
            <Head title="Reorder Report" />

            <div className="space-y-3.5">
                <PageTop title="Reorder Report">
                    <ExportButton
                        href={
                            ReorderReportController.export({ query: query() })
                                .url
                        }
                        nothing={
                            rows.total === 0 ? 'Nothing in this list.' : null
                        }
                        testId="export"
                    />
                </PageTop>

                <Cards>
                    {cards.map((card) => {
                        const count = counts[card.value ?? 'all'];

                        return (
                            <FigureCard
                                key={card.label}
                                label={card.label}
                                value={`${count.toLocaleString('en-PH')} ${count === 1 ? 'item' : 'items'}`}
                                detail={card.detail}
                                icon={card.icon}
                                active={filters.status === card.value}
                                testId={`card-${card.value ?? 'all'}`}
                                onClick={() => show({ status: card.value })}
                            />
                        );
                    })}
                </Cards>

                <section className={BOX}>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4.5 py-3">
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
                            placeholder="Search product or item code"
                            label="Search product or item code"
                        />
                        <p className="text-[13px] text-slate-500">
                            Out of stock first, then the fewest left.
                        </p>
                        <InputError message={errors.search} />
                    </div>

                    <div
                        aria-busy={loading}
                        className={cn(
                            'overflow-hidden rounded-b-[21px] border-t border-slate-200 transition-opacity',
                            loading && 'pointer-events-none opacity-50',
                        )}
                    >
                        {rows.data.length === 0 ? (
                            filters.search ? (
                                <NothingHere
                                    icon={SearchX}
                                    title={`Nothing matches "${filters.search}"`}
                                    detail="Check the product name or Item Code."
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
                                    icon={PackageCheck}
                                    title={
                                        filters.status
                                            ? `No item is ${statusLabels[filters.status]?.toLowerCase()}`
                                            : 'Nothing needs reordering'
                                    }
                                    detail={
                                        filters.status
                                            ? 'Choose another card to see the other items.'
                                            : 'Every size and color has more stock than its reorder point.'
                                    }
                                />
                            )
                        ) : (
                            <ReportTable>
                                <thead>
                                    <tr className={HEAD_ROW}>
                                        <th>Item</th>
                                        <th>Status</th>
                                        <th className="text-right">
                                            Available Stock
                                        </th>
                                        <th className="text-right">
                                            Reorder Point
                                        </th>
                                        <th className="text-right">
                                            Awaiting Delivery
                                        </th>
                                        <th className="text-right">
                                            Suggested Qty
                                        </th>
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
                                            key={row.variant_id}
                                            data-test="reorder-row"
                                            onClick={() => setViewing(row)}
                                            className={CLICKABLE_ROW}
                                        >
                                            <td>
                                                <span className="block min-w-36 font-semibold">
                                                    {row.product_name}
                                                </span>
                                                <span className="block text-[13px] text-slate-500">
                                                    {[
                                                        row.variant_label,
                                                        row.item_code,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </span>
                                            </td>
                                            <td>
                                                <ReorderTag row={row} />
                                            </td>
                                            <td
                                                className={cn(
                                                    'text-right font-semibold whitespace-nowrap',
                                                    row.free_to_sell === 0
                                                        ? 'text-red-700'
                                                        : 'text-amber-700',
                                                )}
                                            >
                                                {formatUnits(
                                                    row.free_to_sell,
                                                    'Piece',
                                                )}
                                            </td>
                                            <td className="text-right whitespace-nowrap">
                                                {formatUnits(
                                                    row.reorder.reorder_point,
                                                    'Piece',
                                                )}
                                            </td>
                                            <td className="text-right whitespace-nowrap">
                                                {row.reorder.on_order > 0 ? (
                                                    formatUnits(
                                                        row.reorder.on_order,
                                                        'Piece',
                                                    )
                                                ) : (
                                                    <Dash />
                                                )}
                                            </td>
                                            <td className="text-right">
                                                {row.reorder.suggested > 0 ? (
                                                    <span className="font-semibold whitespace-nowrap">
                                                        {formatUnits(
                                                            row.reorder
                                                                .suggested,
                                                            'Piece',
                                                        )}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-500">
                                                        Already ordered
                                                    </span>
                                                )}
                                                {row.sent_by &&
                                                    row.reorder.suggested >
                                                        0 && (
                                                        <span className="block text-[13px] text-slate-500">
                                                            by {row.sent_by}
                                                        </span>
                                                    )}
                                            </td>
                                            <td className="text-right">
                                                <ViewButton
                                                    label={`${row.product_name}${row.variant_label ? ` ${row.variant_label}` : ''}`}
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
                        <OnePageCount rows={rows} itemName="items" />
                        <Pagination pagination={rows} itemName="items" />
                    </div>
                </section>
            </div>

            <ReorderDetailsDialog
                row={viewing}
                onClose={() => setViewing(null)}
            />
        </>
    );
}

ReorderProducts.layout = { newLook: true };

function ReorderTag({ row }: { row: ReorderProductRow }) {
    return (
        <StatusTag tone={statusTones[row.reorder.status] ?? 'grey'}>
            {statusLabels[row.reorder.status] ?? row.reorder.status_label}
        </StatusTag>
    );
}

/** One item in full: its stock, how its Reorder Point was worked out, and what to order. */
function ReorderDetailsDialog({
    row,
    onClose,
}: {
    row: ReorderProductRow | null;
    onClose: () => void;
}) {
    return (
        <ReportWindow
            open={row !== null}
            onClose={onClose}
            icon={ShoppingCart}
            title={
                row
                    ? `${row.product_name}${row.variant_label ? ` · ${row.variant_label}` : ''}`
                    : 'Item'
            }
            tag={row && <ReorderTag row={row} />}
            description={row?.item_code ?? 'No Item Code'}
            size="sm:max-w-xl"
            facts={
                row
                    ? [
                          [
                              'Available Stock',
                              <span
                                  key="available"
                                  className={
                                      row.free_to_sell === 0
                                          ? 'text-red-700'
                                          : 'text-amber-700'
                                  }
                              >
                                  {formatUnits(row.free_to_sell, 'Piece')}
                              </span>,
                          ],
                          [
                              'Reorder Point',
                              formatUnits(row.reorder.reorder_point, 'Piece'),
                          ],
                          [
                              'Suggested Qty',
                              row.reorder.suggested > 0
                                  ? formatUnits(row.reorder.suggested, 'Piece')
                                  : 'None',
                          ],
                      ]
                    : undefined
            }
            buttons={
                row && (
                    <Link
                        href={ProductStockController.choose({
                            query: {
                                product: row.product_id,
                                variant: row.variant_id,
                            },
                        })}
                        data-test="open-stock-history"
                        className={cn(SOLID_BUTTON, 'h-9.5 px-4 text-sm')}
                    >
                        <History size={16} />
                        Open Stock History
                    </Link>
                )
            }
        >
            {row && (
                <>
                    <WindowList
                        rows={[
                            [
                                'Stock on Hand',
                                formatUnits(row.stock_on_hand, 'Piece'),
                            ],
                            [
                                'Reserved for Paid Orders',
                                formatUnits(row.held_pieces, 'Piece'),
                            ],
                            [
                                'Used in the Last 30 Days',
                                formatUnits(
                                    row.reorder.used_last_30_days,
                                    'Piece',
                                ),
                            ],
                            [
                                'Lead Time (Head Office)',
                                `${row.reorder.lead_days} ${row.reorder.lead_days === 1 ? 'day' : 'days'}`,
                            ],
                            [
                                'Safety Stock',
                                formatUnits(row.reorder.safety_stock, 'Piece'),
                            ],
                            [
                                'Awaiting Delivery (eStore)',
                                formatUnits(row.reorder.on_order, 'Piece'),
                            ],
                            [
                                'Back Orders',
                                formatUnits(row.reorder.back_ordered, 'Piece'),
                            ],
                            ...(row.reorder.suggested > 0
                                ? []
                                : ([
                                      [
                                          'Suggested Qty',
                                          'None: enough is already awaiting delivery from the eStore',
                                      ],
                                  ] as [string, string][])),
                            ...(row.sent_by && row.reorder.suggested > 0
                                ? ([['Ordered by', row.sent_by]] as [
                                      string,
                                      string,
                                  ][])
                                : []),
                        ]}
                    />
                    <p className="mx-6 mb-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[13px] leading-5 text-slate-500">
                        {row.reorder.formula}
                    </p>
                </>
            )}
        </ReportWindow>
    );
}
