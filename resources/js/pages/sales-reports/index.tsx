import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Banknote,
    ClipboardList,
    Gift,
    History,
    Package,
    PackageCheck,
    PackageX,
    SearchX,
    ShoppingCart,
    TrendingDown,
    TrendingUp,
    Trophy,
    Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import ProductStockController from '@/actions/App/Http/Controllers/ProductStockController';
import SalesReportController from '@/actions/App/Http/Controllers/SalesReportController';
import { DeliveryStatusTag, ReceivedBar } from '@/components/delivery-progress';
import FreeUniformGroupDialog from '@/components/free-uniform-group-dialog';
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
    Tabs,
} from '@/components/new-look';
import Pagination from '@/components/pagination';
import PurchaseOrderDetailsDialog from '@/components/purchase-order-details-dialog';
import {
    CLICKABLE_ROW,
    Dash,
    FilterLine,
    HEAD_ROW,
    ListNote,
    money,
    OnePageCount,
    PeriodPicker,
    periodText,
    ProductCell,
    profitClass,
    ReportTable,
    ReportWindow,
    ViewButton,
    WINDOW_HEAD,
    WINDOW_ROW,
    WindowLabel,
    WindowTable,
} from '@/components/report-parts';
import {
    OptionTable,
    SalesTrendControls,
    SalesTrendView,
} from '@/components/sales-breakdown';
import { formatDateOrdered, formatDateTime, formatPeso } from '@/lib/format';
import { formatUnits } from '@/lib/units';
import { cn, isSameSearch } from '@/lib/utils';
import type {
    MovementRow,
    OptionSales,
    SalesByOption,
    SalesTrend,
    StockMovementProductDetails,
    StockMovementProduct,
    BestSellerRow,
    FreeRow,
    FreeUniformGroupDetails,
    Paginated,
    PriceHistory,
    SalesReportFilters,
    SalesSummary,
    SalesTab,
    SoldDetails,
    SoldProduct,
    SoldRow,
    SpentRow,
} from '@/types';

type ReportSection = 'sales' | 'inventory';

/** The two reports under Reports in the sidebar (27 Nov 2026), each with its tabs; the first opens by default. */
const reports: Record<
    ReportSection,
    {
        title: string;
        url: () => string;
        tabs: { value: SalesTab; label: string }[];
    }
> = {
    sales: {
        title: 'Sales Report',
        url: () => SalesReportController.index().url,
        tabs: [
            { value: 'sold', label: 'Sales' },
            { value: 'sales_trend', label: 'Sales Trend' },
            { value: 'best', label: 'Top Sellers' },
            { value: 'size', label: 'By Size' },
            { value: 'color', label: 'By Color' },
            { value: 'grade', label: 'By Grade' },
        ],
    },
    inventory: {
        title: 'Inventory Report',
        url: () => SalesReportController.inventory().url,
        tabs: [
            { value: 'spent', label: 'Purchase Orders' },
            { value: 'trend', label: 'Stock Movement' },
            { value: 'fast', label: 'Fast-Moving Items' },
            { value: 'slow', label: 'Slow-Moving Items' },
            { value: 'free', label: 'Free Uniform Issuance' },
        ],
    },
};

/**
 * Loads a pop-up's details with a partial reload, and remembers when that
 * failed (offline or a server error), so the window can say so and offer
 * Try again.
 */
function useDetailsLoader(only: string) {
    const [failed, setFailed] = useState(false);

    const load = (data: Record<string, number | string>) => {
        const fail = () => {
            setFailed(true);

            return false;
        };

        setFailed(false);
        router.reload({
            data,
            only: [only],
            onHttpException: fail,
            onNetworkError: fail,
        });
    };

    return { failed, load };
}

/**
 * The Specialist's Sales Report and Inventory Report (the new look, 13 Dec
 * 2026, from the approved pictures): the title with Export to Excel, four
 * cards, then one box with the report's tabs, the search (Sales and Stock
 * Movement), the period, one line on what the list shows, and the list.
 * View opens the details of a row.
 */
export default function SalesReportsIndex({
    section,
    summary,
    spent,
    sold,
    best,
    options,
    option_details,
    movement,
    stock_movement,
    stock_details,
    sales_trend,
    trend_products,
    free,
    free_group,
    sold_details,
    filters,
}: {
    /** The Sales Report or the Inventory Report. */
    section: ReportSection;
    summary: SalesSummary;
    spent: Paginated<SpentRow> | null;
    sold: Paginated<SoldProduct> | null;
    best: Paginated<BestSellerRow> | null;
    /** By Size, By Color or By Grade (panel revision D1). */
    options: SalesByOption | null;
    /** Every sale in the row opened with View there; undefined until loaded. */
    option_details?: OptionSales | null;
    /** Fast & Slow Moving. */
    movement: {
        rows: Paginated<MovementRow>;
        fast: number;
        slow: number;
    } | null;
    /** Stock Movement per product (27 Nov 2026). */
    stock_movement: Paginated<StockMovementProduct> | null;
    /** The product opened with View on Stock Movement; undefined until loaded. */
    stock_details?: StockMovementProductDetails | null;
    /** Sales Trend (27 Nov 2026). */
    sales_trend: SalesTrend | null;
    trend_products: { id: number; name: string }[] | null;
    free: Paginated<FreeRow> | null;
    /** The group opened with View on Free Uniforms; undefined until loaded. */
    free_group?: FreeUniformGroupDetails | null;
    /** The product opened with View on Sales; undefined until loaded. */
    sold_details?: SoldDetails | null;
    filters: SalesReportFilters;
}) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [loading, setLoading] = useState(false);
    const firstRender = useRef(true);
    const report = reports[section];
    const tabs = report.tabs;
    const searchable = filters.tab === 'sold' || filters.tab === 'trend';

    const show = (next: Partial<SalesReportFilters>) => {
        const merged = { ...filters, ...next };
        const query: Record<string, string> = {};

        // Each report's first tab stays out of the address.
        if (merged.tab !== tabs[0].value) {
            query.tab = merged.tab;
        }

        // All Time is the default (1 Dec 2026; was This Month), so it stays out of the address.
        if (merged.period !== 'all') {
            query.period = merged.period;
        }

        if (merged.period === 'custom') {
            query.date_from = merged.date_from;
            query.date_to = merged.date_to;
        }

        if (merged.search) {
            query.search = merged.search;
        }

        if ((merged.tab === 'sold' || merged.tab === 'spent') && merged.only) {
            query.only = merged.only;
        }

        if (
            (merged.tab === 'trend' || merged.tab === 'sales_trend') &&
            merged.product
        ) {
            query.product = String(merged.product);
        }

        if (merged.tab === 'sales_trend' && merged.by) {
            query.by = merged.by;
        }

        router.get(report.url(), query, {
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

    const exportQuery: Record<string, string> =
        filters.period === 'custom'
            ? {
                  period: 'custom',
                  date_from: filters.date_from,
                  date_to: filters.date_to,
              }
            : { period: filters.period };

    // Export to Excel downloads what the tab shows; tabs without one have none.
    const exportUrl: string | null =
        filters.tab === 'sold'
            ? SalesReportController.export({ query: exportQuery }).url
            : filters.tab === 'trend'
              ? SalesReportController.exportTrend({
                    query: {
                        ...exportQuery,
                        ...(filters.search ? { search: filters.search } : {}),
                    },
                }).url
              : filters.tab === 'fast' || filters.tab === 'slow'
                ? SalesReportController.exportMovement({
                      query: { ...exportQuery, tab: filters.tab },
                  }).url
                : options
                  ? SalesReportController.exportOptions({
                        query: { ...exportQuery, tab: options.group },
                    }).url
                  : sales_trend
                    ? SalesReportController.exportSalesTrend({
                          query: {
                              ...exportQuery,
                              by: sales_trend.by,
                              ...(filters.product
                                  ? { product: String(filters.product) }
                                  : {}),
                          },
                      }).url
                    : null;

    const found =
        searchable && isSameSearch(search, filters.search)
            ? (sold?.total ?? stock_movement?.total ?? null)
            : null;

    return (
        <>
            <Head title={report.title} />

            <div className="space-y-3.5">
                <PageTop title={report.title}>
                    {exportUrl && (
                        <ExportButton
                            href={exportUrl}
                            nothing={null}
                            testId="export"
                        />
                    )}
                </PageTop>

                {section === 'sales' ? (
                    <SalesNumbers
                        summary={summary}
                        showingBelowCost={filters.only === 'below_cost'}
                        onBelowCost={(on) =>
                            show(
                                on
                                    ? { tab: 'sold', only: 'below_cost' }
                                    : { only: null },
                            )
                        }
                    />
                ) : (
                    <InventoryNumbers
                        summary={summary}
                        showingShort={filters.only === 'short'}
                        onPurchases={() => show({ tab: 'spent', only: null })}
                        onShort={(on) =>
                            show(
                                on
                                    ? { tab: 'spent', only: 'short' }
                                    : { only: null },
                            )
                        }
                        onReceived={() => show({ tab: 'trend', only: null })}
                        onFree={() => show({ tab: 'free', only: null })}
                    />
                )}

                <section className={BOX}>
                    <div className="space-y-3 px-4.5 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <Tabs
                                label={report.title}
                                options={tabs}
                                value={filters.tab}
                                testId="tab"
                                onChange={(tab) => {
                                    setSearch('');
                                    show({
                                        tab,
                                        only: null,
                                        speed: 'all',
                                        by: null,
                                        product: null,
                                        search: null,
                                    });
                                }}
                            />
                            <span
                                data-test="period-text"
                                className="text-sm text-slate-500"
                            >
                                {periodText(filters)}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            {searchable ? (
                                <div className="max-w-95 min-w-60 flex-1">
                                    <SearchBar
                                        value={search}
                                        onChange={setSearch}
                                        loading={loading}
                                        found={found}
                                        maxLength={120}
                                        placeholder="Search product or item code"
                                        label="Search product or item code"
                                    />
                                </div>
                            ) : sales_trend ? (
                                <SalesTrendControls
                                    trend={sales_trend}
                                    products={trend_products ?? []}
                                    product={filters.product}
                                    onProduct={(product) => show({ product })}
                                    onBy={(by) => show({ by })}
                                />
                            ) : (
                                <span />
                            )}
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
                        {spent && (
                            <>
                                {filters.only === 'short' && (
                                    <FilterLine
                                        icon={PackageX}
                                        tone="amber"
                                        text="Only the orders closed with some items not received"
                                        button="Show all orders"
                                        onClick={() => show({ only: null })}
                                    />
                                )}
                                <SpentTable rows={spent} />
                            </>
                        )}
                        {sold && (
                            <>
                                <ListNote>
                                    Highest gross profit first. eStore Cost is
                                    from the latest eStore order.
                                </ListNote>
                                {filters.only === 'below_cost' && (
                                    <FilterLine
                                        icon={TrendingDown}
                                        tone="red"
                                        text="Only the products sold below their eStore cost"
                                        button="Show all products"
                                        onClick={() => show({ only: null })}
                                    />
                                )}
                                <SoldTable
                                    rows={sold}
                                    details={sold_details}
                                    onlyBelowCost={
                                        filters.only === 'below_cost'
                                    }
                                    search={filters.search}
                                    onClearSearch={() => setSearch('')}
                                />
                            </>
                        )}
                        {best && (
                            <BestSellersTable
                                rows={best}
                                details={sold_details}
                            />
                        )}
                        {options && (
                            <>
                                <ListNote>
                                    {options.group === 'grade'
                                        ? "Grade 11 and 12 come from a product's Program option; College and Senior High from its category. "
                                        : ''}
                                    Adds up to the Sales tab&apos;s total. Most
                                    pieces first.
                                </ListNote>
                                <OptionTable
                                    data={options}
                                    details={option_details}
                                />
                            </>
                        )}
                        {movement &&
                            (filters.tab === 'fast' ||
                                filters.tab === 'slow') && (
                                <MovementTable
                                    movement={movement}
                                    speed={filters.tab}
                                    details={sold_details}
                                />
                            )}
                        {sales_trend && <SalesTrendView trend={sales_trend} />}
                        {stock_movement && (
                            <>
                                <ListNote>
                                    In pieces. Opening + Received − Sold −
                                    Issued Free ± Adjustments = Closing.
                                </ListNote>
                                <StockMovementTable
                                    rows={stock_movement}
                                    details={stock_details}
                                    search={filters.search}
                                    onClearSearch={() => setSearch('')}
                                />
                            </>
                        )}
                        {free && (
                            <FreeTable rows={free} groupDetails={free_group} />
                        )}
                    </div>
                </section>
            </div>
        </>
    );
}

SalesReportsIndex.layout = { newLook: true };

/**
 * The Sales Report's cards: Total Sales, Total Cost, Gross Profit and the
 * loss on sales below cost (which shows only those products when chosen,
 * and all of them again when chosen again).
 */
function SalesNumbers({
    summary,
    showingBelowCost,
    onBelowCost,
}: {
    summary: SalesSummary;
    showingBelowCost: boolean;
    onBelowCost: (on: boolean) => void;
}) {
    const lossLines = summary.below_cost_lines;
    const share =
        summary.price_centavos > 0
            ? Math.round(
                  (summary.profit_centavos / summary.price_centavos) * 1000,
              ) / 10
            : null;

    return (
        <Cards>
            <FigureCard
                label="Total Sales"
                value={formatPeso(summary.price_centavos)}
                detail={`${summary.orders.toLocaleString('en-PH')} ${summary.orders === 1 ? 'order' : 'orders'} · ${formatUnits(summary.pieces, 'Piece')} sold`}
                icon={Banknote}
                testId="card-sales"
            />
            <FigureCard
                label="Total Cost"
                value={formatPeso(summary.cost_centavos)}
                detail="eStore cost of the pieces sold"
                icon={Wallet}
                testId="card-cost"
            />
            <FigureCard
                label="Gross Profit"
                value={
                    <span
                        className={cn(
                            summary.profit_centavos < 0 && 'text-red-700',
                        )}
                    >
                        {formatPeso(summary.profit_centavos)}
                    </span>
                }
                detail={
                    share === null
                        ? 'Nothing sold in this period'
                        : `${share.toLocaleString('en-PH')}% of total sales`
                }
                icon={summary.profit_centavos < 0 ? TrendingDown : TrendingUp}
                testId="card-profit"
            />
            <FigureCard
                label="Below-Cost Loss"
                value={formatPeso(summary.below_cost_loss_centavos)}
                detail={
                    lossLines === 0
                        ? 'No sales below the eStore cost'
                        : showingBelowCost
                          ? 'Select again to see all products'
                          : `${lossLines} ${lossLines === 1 ? 'sale' : 'sales'} below the eStore cost`
                }
                icon={TrendingDown}
                active={showingBelowCost}
                title={
                    lossLines > 0 && !showingBelowCost
                        ? 'Show only the products sold below cost'
                        : undefined
                }
                testId="card-below-cost"
                onClick={
                    lossLines > 0 || showingBelowCost
                        ? () => onBelowCost(!showingBelowCost)
                        : undefined
                }
            />
        </Cards>
    );
}

/**
 * The Inventory Report's cards: what the eStore orders cost, what was not
 * received (chosen: only those orders), the pieces that arrived from Head
 * Office, and the free uniforms given (what they cost PROWARE). Each opens
 * its tab.
 */
function InventoryNumbers({
    summary,
    showingShort,
    onPurchases,
    onShort,
    onReceived,
    onFree,
}: {
    summary: SalesSummary;
    showingShort: boolean;
    onPurchases: () => void;
    onShort: (on: boolean) => void;
    onReceived: () => void;
    onFree: () => void;
}) {
    return (
        <Cards>
            <FigureCard
                label="Total Purchases"
                value={formatPeso(summary.spent_centavos)}
                detail={`${summary.purchase_orders.toLocaleString('en-PH')} ${summary.purchase_orders === 1 ? 'order' : 'orders'} from the eStore`}
                icon={ClipboardList}
                testId="card-purchases"
                onClick={onPurchases}
            />
            <FigureCard
                label="Not Received"
                value={formatPeso(summary.not_arrived_centavos)}
                detail={
                    showingShort
                        ? 'Select again to see all orders'
                        : `${summary.short_orders.toLocaleString('en-PH')} ${summary.short_orders === 1 ? 'order' : 'orders'} closed with some missing`
                }
                icon={PackageX}
                active={showingShort}
                testId="card-not-received"
                onClick={() => onShort(!showingShort)}
            />
            <FigureCard
                label="Pieces Received"
                value={formatUnits(summary.received_pieces, 'Piece')}
                detail="from Head Office"
                icon={PackageCheck}
                testId="card-received"
                onClick={onReceived}
            />
            <FigureCard
                label="Free Uniforms Given"
                value={formatPeso(summary.free_cost_centavos)}
                detail={`${formatUnits(summary.free_pieces, 'Piece')} at eStore cost`}
                title={`Cost to PROWARE. Worth ${formatPeso(summary.free_price_centavos)} at selling price.`}
                icon={Gift}
                testId="card-free"
                onClick={onFree}
            />
        </Cards>
    );
}

/** A number in a movement table: "+12", "−4" or a dash. */
function Moved({
    value,
    sign,
    tone,
}: {
    value: number;
    /** '+' for what came in, '−' for what went out, 'both' for adjustments. */
    sign: '+' | '−' | 'both' | '';
    tone?: string;
}) {
    if (value === 0) {
        return <Dash />;
    }

    const text =
        sign === 'both'
            ? `${value > 0 ? '+' : '−'}${Math.abs(value).toLocaleString('en-PH')}`
            : `${sign}${value.toLocaleString('en-PH')}`;

    return <span className={tone}>{text}</span>;
}

/**
 * Stock Movement (Inventory Report, 27 Nov 2026): one row per product: the
 * stock at the start of the period, what came in, was sold, issued free or
 * adjusted, and the stock at the end. View has each size or color and every
 * stock entry of the period.
 */
function StockMovementTable({
    rows,
    details,
    search,
    onClearSearch,
}: {
    rows: Paginated<StockMovementProduct>;
    details: StockMovementProductDetails | null | undefined;
    search: string | null;
    onClearSearch: () => void;
}) {
    const [viewing, setViewing] = useState<StockMovementProduct | null>(null);
    const { failed, load } = useDetailsLoader('stock_details');

    const view = (row: StockMovementProduct) => {
        setViewing(row);
        load({ stock: row.product_id });
    };

    if (rows.data.length === 0) {
        return search ? (
            <NoMatch search={search} onClear={onClearSearch} />
        ) : (
            <NothingHere
                icon={TrendingUp}
                title="No stock moved in this period"
                detail="Choose another period, or All Time."
            />
        );
    }

    const shown =
        details === null || details?.product_id === viewing?.product_id
            ? details
            : undefined;

    return (
        <>
            <StockMovementDialog
                row={viewing}
                details={shown}
                failed={failed && shown === undefined}
                onRetry={() => viewing && view(viewing)}
                onClose={() => setViewing(null)}
            />
            <ReportTable>
                <thead>
                    <tr className={HEAD_ROW}>
                        <th>Product</th>
                        <th className="text-right">Opening</th>
                        <th className="text-right">Received</th>
                        <th className="text-right">Sold</th>
                        <th className="text-right">Issued Free</th>
                        <th className="text-right">Adjustments</th>
                        <th className="text-right">Closing</th>
                        <th>
                            <span className="sr-only">View</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.data.map((row) => (
                        <tr
                            key={row.product_id}
                            data-test="movement-row"
                            onClick={() => view(row)}
                            className={CLICKABLE_ROW}
                        >
                            <td>
                                <ProductCell
                                    name={row.product_name}
                                    variants={row.variants_count}
                                    code={row.item_code}
                                />
                            </td>
                            <td className="text-right">
                                {row.opening.toLocaleString('en-PH')}
                            </td>
                            <td className="text-right">
                                <Moved
                                    value={row.received}
                                    sign="+"
                                    tone="text-green-700"
                                />
                            </td>
                            <td className="text-right">
                                <Moved value={row.sold} sign="−" />
                            </td>
                            <td className="text-right">
                                <Moved value={row.free} sign="−" />
                            </td>
                            <td className="text-right">
                                <Moved
                                    value={row.adjustments}
                                    sign="both"
                                    tone={
                                        row.adjustments < 0
                                            ? 'text-red-700'
                                            : undefined
                                    }
                                />
                            </td>
                            <td className="text-right font-semibold whitespace-nowrap">
                                {formatUnits(row.closing, 'Piece')}
                            </td>
                            <td className="text-right">
                                <ViewButton
                                    label={row.product_name}
                                    onClick={() => view(row)}
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </ReportTable>
            <OnePageCount rows={rows} itemName="products" />
            <Pagination pagination={rows} itemName="products" />
        </>
    );
}

/** A product's stock movement: each size or color, then every entry. */
function StockMovementDialog({
    row,
    details,
    failed,
    onRetry,
    onClose,
}: {
    row: StockMovementProduct | null;
    /** Undefined while it loads. */
    details: StockMovementProductDetails | null | undefined;
    failed: boolean;
    onRetry: () => void;
    onClose: () => void;
}) {
    return (
        <ReportWindow
            open={row !== null}
            onClose={onClose}
            icon={TrendingUp}
            title={row?.product_name ?? 'Stock movement'}
            description={`${row?.item_code ?? 'No Item Code'} · stock movement in this period`}
            size="sm:max-w-5xl"
            state={
                failed ? 'failed' : details === undefined ? 'loading' : 'ready'
            }
            onRetry={onRetry}
            facts={
                row
                    ? [
                          ['Opening', formatUnits(row.opening, 'Piece')],
                          ['Received', formatUnits(row.received, 'Piece')],
                          [
                              'Sold and Issued Free',
                              formatUnits(row.sold + row.free, 'Piece'),
                          ],
                          ['Closing', formatUnits(row.closing, 'Piece')],
                      ]
                    : undefined
            }
            buttons={row && <StockHistoryLink productId={row.product_id} />}
        >
            {details === null ? (
                <p className="px-6 py-12 text-center text-sm text-slate-500">
                    This product was not found.
                </p>
            ) : (
                details && (
                    <>
                        <WindowLabel>By size or color</WindowLabel>
                        <WindowTable>
                            <thead>
                                <tr className={WINDOW_HEAD}>
                                    <th>Variant</th>
                                    <th className="text-right">Opening</th>
                                    <th className="text-right">Received</th>
                                    <th className="text-right">Sold</th>
                                    <th className="text-right">Issued Free</th>
                                    <th className="text-right">Adjustments</th>
                                    <th className="text-right">Closing</th>
                                </tr>
                            </thead>
                            <tbody>
                                {details.variants.map((variant) => (
                                    <tr
                                        key={variant.variant_id}
                                        className={WINDOW_ROW}
                                    >
                                        <td className="font-semibold">
                                            {variant.label}
                                        </td>
                                        <td className="text-right">
                                            {variant.opening}
                                        </td>
                                        <td className="text-right">
                                            <Moved
                                                value={variant.received}
                                                sign="+"
                                                tone="text-green-700"
                                            />
                                        </td>
                                        <td className="text-right">
                                            <Moved
                                                value={variant.sold}
                                                sign="−"
                                            />
                                        </td>
                                        <td className="text-right">
                                            <Moved
                                                value={variant.free}
                                                sign="−"
                                            />
                                        </td>
                                        <td className="text-right">
                                            <Moved
                                                value={variant.adjustments}
                                                sign="both"
                                                tone={
                                                    variant.adjustments < 0
                                                        ? 'text-red-700'
                                                        : undefined
                                                }
                                            />
                                        </td>
                                        <td className="text-right font-semibold">
                                            {variant.closing}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </WindowTable>
                        <WindowLabel>Stock entries</WindowLabel>
                        {details.entries.length === 0 ? (
                            <p className="px-6 pb-5 text-sm text-slate-500">
                                No stock moved in this period.
                            </p>
                        ) : (
                            <WindowTable>
                                <thead>
                                    <tr className={WINDOW_HEAD}>
                                        <th>Date</th>
                                        <th>Variant</th>
                                        <th>Entry</th>
                                        <th className="text-right">Pieces</th>
                                        <th className="text-right">Balance</th>
                                        <th>By</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {details.entries.map((entry, index) => (
                                        <tr
                                            key={`${entry.at}-${index}`}
                                            className={WINDOW_ROW}
                                        >
                                            <td className="whitespace-nowrap">
                                                {formatDateTime(entry.at)}
                                            </td>
                                            <td>{entry.variant}</td>
                                            <td>
                                                <span className="block font-semibold">
                                                    {entry.type}
                                                </span>
                                                {entry.note && (
                                                    <span className="block text-[13px] text-slate-500">
                                                        {entry.note}
                                                    </span>
                                                )}
                                            </td>
                                            <td
                                                className={cn(
                                                    'text-right font-semibold',
                                                    entry.pieces < 0
                                                        ? 'text-red-700'
                                                        : 'text-green-700',
                                                )}
                                            >
                                                {entry.pieces > 0
                                                    ? `+${entry.pieces}`
                                                    : `−${Math.abs(entry.pieces)}`}
                                            </td>
                                            <td className="text-right">
                                                {entry.balance_after}
                                            </td>
                                            <td>{entry.by ?? <Dash />}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </WindowTable>
                        )}
                    </>
                )
            )}
        </ReportWindow>
    );
}

/** Stock History of one product, as a dark button. */
function StockHistoryLink({ productId }: { productId: number }) {
    return (
        <Link
            href={ProductStockController.choose({
                query: { product: productId },
            })}
            data-test="open-stock-history"
            className={cn(SOLID_BUTTON, 'h-9.5 px-4 text-sm')}
        >
            <History size={16} />
            Open Stock History
        </Link>
    );
}

/** A search that found nothing, with Clear search. */
function NoMatch({ search, onClear }: { search: string; onClear: () => void }) {
    return (
        <NothingHere
            icon={SearchX}
            title={`Nothing matches "${search}"`}
            detail="Check the product name or Item Code, or choose another period."
        >
            <button
                type="button"
                data-test="clear-search"
                onClick={onClear}
                className={cn(SOLID_BUTTON, 'mt-4 h-9 px-3.75 text-sm')}
            >
                Clear search
            </button>
        </NothingHere>
    );
}

/**
 * Purchase Orders: the uploaded eStore orders of the period: what was
 * bought, how much arrived, how much was for buyers' preorders and what it
 * cost (closed short: only what arrived, with what did not arrive). View
 * opens the order to read only (Stock In is on Purchase Orders).
 */
function SpentTable({ rows }: { rows: Paginated<SpentRow> }) {
    const [viewingId, setViewingId] = useState<number | null>(null);

    if (rows.data.length === 0) {
        return (
            <NothingHere
                icon={ShoppingCart}
                title="No eStore orders in this period"
                detail="Choose another period, or All Time."
            />
        );
    }

    return (
        <>
            <PurchaseOrderDetailsDialog
                purchaseOrderId={viewingId}
                onClose={() => setViewingId(null)}
                readOnly
            />
            <ReportTable minWidth="min-w-230">
                <thead>
                    <tr className={HEAD_ROW}>
                        <th>Order #</th>
                        <th>Date Ordered</th>
                        <th>Items</th>
                        <th>Delivery</th>
                        <th className="text-right">Preorders</th>
                        <th className="text-right">Amount</th>
                        <th>Uploaded By</th>
                        <th>
                            <span className="sr-only">View</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.data.map((row) => (
                        <tr
                            key={row.id}
                            data-test="spent-row"
                            onClick={() => setViewingId(row.id)}
                            className={CLICKABLE_ROW}
                        >
                            <td className="font-semibold whitespace-nowrap">
                                {row.order_number
                                    ? `#${row.order_number}`
                                    : 'No order #'}
                            </td>
                            <td className="whitespace-nowrap">
                                {formatDateOrdered(row.date_ordered)}
                            </td>
                            <td className="max-w-60 font-medium">
                                {row.items_label}
                            </td>
                            <td>
                                <DeliveryStatusTag
                                    status={row.delivery_status}
                                    label={row.delivery_status_label}
                                />
                                <div className="mt-1.25 flex items-center gap-2.25 text-[13px] leading-4.25 whitespace-nowrap text-slate-500">
                                    <ReceivedBar
                                        progress={{
                                            delivery_status:
                                                row.delivery_status,
                                            percent_received:
                                                row.quantity_ordered > 0
                                                    ? Math.round(
                                                          (row.quantity_received /
                                                              row.quantity_ordered) *
                                                              100,
                                                      )
                                                    : 0,
                                        }}
                                        className="w-20"
                                    />
                                    {`${row.quantity_received.toLocaleString('en-PH')} of ${row.quantity_ordered.toLocaleString('en-PH')} received`}
                                </div>
                            </td>
                            {/* How many of the ordered items were for buyers' preorders. */}
                            <td className="text-right whitespace-nowrap">
                                {row.preorder_quantity === null ? (
                                    <span
                                        className="text-slate-300"
                                        title="Ordered before preorders were counted"
                                    >
                                        —
                                    </span>
                                ) : row.preorder_quantity > 0 ? (
                                    row.preorder_quantity.toLocaleString(
                                        'en-PH',
                                    )
                                ) : (
                                    <span className="text-slate-400">None</span>
                                )}
                            </td>
                            <td className="text-right whitespace-nowrap">
                                <span className="block font-semibold">
                                    {formatPeso(row.total_centavos)}
                                </span>
                                {/* Closed short: only what arrived counts. */}
                                {row.not_arrived_centavos > 0 && (
                                    <>
                                        <span className="block text-[13px] text-slate-500">
                                            of{' '}
                                            {formatPeso(row.ordered_centavos)}{' '}
                                            ordered
                                        </span>
                                        <span className="block text-[13px] text-red-700">
                                            {formatPeso(
                                                row.not_arrived_centavos,
                                            )}{' '}
                                            not received
                                        </span>
                                    </>
                                )}
                            </td>
                            <td>{row.uploaded_by}</td>
                            <td className="text-right">
                                <ViewButton
                                    label={
                                        row.order_number
                                            ? `Order #${row.order_number}`
                                            : 'this order'
                                    }
                                    onClick={() => setViewingId(row.id)}
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </ReportTable>
            {rows.data.some((row) => row.not_arrived_centavos > 0) && (
                <p className="border-t border-slate-200 px-4.5 py-2.5 text-[13px] text-slate-500">
                    An order closed short (the rest will not arrive) includes
                    only what was received. What was not received is shown in
                    red and is not included.
                </p>
            )}
            {rows.data.some((row) => row.preorder_quantity === null) && (
                <p className="border-t border-slate-200 px-4.5 py-2.5 text-[13px] text-slate-500">
                    Preorders &ldquo;—&rdquo;: ordered before preorders were
                    counted.
                </p>
            )}
            <OnePageCount rows={rows} itemName="orders" />
            <Pagination pagination={rows} itemName="orders" />
        </>
    );
}

/** What a product's View window needs before its details arrive. */
type OpenedProduct = {
    product_id: number;
    product_name: string;
    item_code: string | null;
    variants_count?: number;
    /** Slow-Moving: shown when nothing of it was sold. */
    price?: string;
    stock?: number;
};

/** A product's View on Sales, Top Sellers, Fast- and Slow-Moving Items. */
function useSoldViewer(details: SoldDetails | null | undefined) {
    const [viewing, setViewing] = useState<OpenedProduct | null>(null);
    const { failed, load } = useDetailsLoader('sold_details');

    const view = (product: OpenedProduct) => {
        setViewing(product);
        load({ details: product.product_id });
    };

    // Another product's details (from before) count as loading.
    const shown =
        details === null || details?.product_id === viewing?.product_id
            ? details
            : undefined;

    const dialog = (
        <SoldDetailsDialog
            product={viewing}
            details={shown}
            failed={failed && shown === undefined}
            onRetry={() => viewing && view(viewing)}
            onClose={() => setViewing(null)}
        />
    );

    return { view, dialog };
}

/**
 * Top Sellers: products ranked by pieces sold in the period (all sizes,
 * colors and prices together; the same pieces share a rank), with their
 * sales, profit and top variant. View is the same as on Sales.
 */
function BestSellersTable({
    rows,
    details,
}: {
    rows: Paginated<BestSellerRow>;
    details: SoldDetails | null | undefined;
}) {
    const { view, dialog } = useSoldViewer(details);

    if (rows.data.length === 0) {
        return (
            <NothingHere
                icon={Trophy}
                title="Nothing sold in this period"
                detail="Choose another period, or All Time."
            />
        );
    }

    const open = (row: BestSellerRow) =>
        view({
            product_id: row.product_id,
            product_name: row.product_name,
            item_code: null,
        });

    return (
        <>
            {dialog}
            <ListNote>
                Ranked by quantity sold, then total sales. Products with the
                same quantity share a rank.
            </ListNote>
            <ReportTable minWidth="min-w-180">
                <thead>
                    <tr className={HEAD_ROW}>
                        <th>Rank</th>
                        <th>Product</th>
                        <th className="text-right">Qty Sold</th>
                        <th>Top Variant</th>
                        <th className="text-right">Total Sales</th>
                        <th className="text-right">Gross Profit</th>
                        <th>
                            <span className="sr-only">View</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.data.map((row) => (
                        <tr
                            key={row.product_id}
                            data-test="best-row"
                            onClick={() => open(row)}
                            className={CLICKABLE_ROW}
                        >
                            <td>
                                <span
                                    className={cn(
                                        'inline-flex h-7 min-w-9 items-center justify-center rounded-full px-2 text-[13px] font-semibold',
                                        row.rank <= 3
                                            ? 'bg-[#FFD400] text-[#0b1f4d]'
                                            : 'bg-slate-100 text-slate-600',
                                    )}
                                >
                                    #{row.rank}
                                </span>
                            </td>
                            <td className="font-semibold">
                                {row.product_name}
                            </td>
                            <td className="text-right font-semibold whitespace-nowrap">
                                {formatUnits(row.pieces, 'Piece')}
                            </td>
                            <td className="whitespace-nowrap">
                                {row.top_variant_label === null
                                    ? 'One size'
                                    : `${row.top_variant_label} · ${formatUnits(row.top_variant_pieces, 'Piece')}`}
                            </td>
                            <td className="text-right font-semibold whitespace-nowrap">
                                {formatPeso(row.price_total_centavos)}
                            </td>
                            <td
                                className={cn(
                                    'text-right font-semibold whitespace-nowrap',
                                    profitClass(row.profit_centavos),
                                )}
                            >
                                {money(row.profit_centavos)}
                            </td>
                            <td className="text-right">
                                <ViewButton
                                    label={row.product_name}
                                    onClick={() => open(row)}
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </ReportTable>
            <OnePageCount rows={rows} itemName="products" />
            <Pagination pagination={rows} itemName="products" />
        </>
    );
}

/**
 * Fast-Moving Items and Slow-Moving Items (Inventory Report, each its own
 * tab since 27 Nov 2026): every product sold in the period or for sale with
 * stock, with its pieces sold and the stock on hand; the slow-moving show
 * the slowest first. View is the same as on Sales.
 */
function MovementTable({
    movement,
    speed,
    details,
}: {
    movement: {
        rows: Paginated<MovementRow>;
        fast: number;
        slow: number;
    };
    speed: 'fast' | 'slow';
    details: SoldDetails | null | undefined;
}) {
    const { view, dialog } = useSoldViewer(details);
    const { rows } = movement;

    const open = (row: MovementRow) =>
        view({
            product_id: row.product_id,
            product_name: row.product_name,
            item_code: row.item_code,
            variants_count: row.variants_count,
            price: `${priceRange(row.price_from_centavos, row.price_to_centavos)} / pc`,
            stock: row.stock,
        });

    return (
        <>
            {dialog}
            <ListNote>
                {speed === 'fast'
                    ? 'Most pieces sold first.'
                    : 'Fewest pieces sold first. Products that sold slowly in this period while there was stock to sell.'}
            </ListNote>
            {rows.data.length === 0 ? (
                <NothingHere
                    icon={TrendingUp}
                    title={
                        speed === 'fast'
                            ? 'No item is fast-moving in this period'
                            : 'No item is slow-moving in this period'
                    }
                    detail="Choose another period, or All Time."
                />
            ) : (
                <ReportTable minWidth="min-w-180">
                    <thead>
                        <tr className={HEAD_ROW}>
                            <th>Product</th>
                            <th className="text-right">Selling Price</th>
                            <th className="text-right">Qty Sold</th>
                            <th className="text-right">Stock on Hand</th>
                            <th className="text-right">Total Sales</th>
                            <th className="text-right">Gross Profit</th>
                            <th>
                                <span className="sr-only">View</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.data.map((row) => (
                            <tr
                                key={row.product_id}
                                data-test="speed-row"
                                onClick={() => open(row)}
                                className={CLICKABLE_ROW}
                            >
                                <td>
                                    <ProductCell
                                        name={row.product_name}
                                        variants={row.variants_count}
                                        code={row.item_code}
                                    />
                                </td>
                                <td className="text-right whitespace-nowrap">
                                    {priceRange(
                                        row.price_from_centavos,
                                        row.price_to_centavos,
                                    )}{' '}
                                    / pc
                                </td>
                                <td className="text-right font-semibold whitespace-nowrap">
                                    {formatUnits(row.pieces, 'Piece')}
                                </td>
                                <td className="text-right whitespace-nowrap">
                                    {formatUnits(row.stock, 'Piece')}
                                </td>
                                <td
                                    className={cn(
                                        'text-right whitespace-nowrap',
                                        row.price_total_centavos === 0
                                            ? 'text-slate-500'
                                            : 'font-semibold',
                                    )}
                                >
                                    {formatPeso(row.price_total_centavos)}
                                </td>
                                <td
                                    className={cn(
                                        'text-right font-semibold whitespace-nowrap',
                                        profitClass(row.profit_centavos),
                                    )}
                                >
                                    {row.profit_centavos === null ? (
                                        <Dash />
                                    ) : (
                                        formatPeso(row.profit_centavos)
                                    )}
                                </td>
                                <td className="text-right">
                                    <ViewButton
                                        label={row.product_name}
                                        onClick={() => open(row)}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </ReportTable>
            )}
            <OnePageCount rows={rows} itemName="products" />
            <Pagination pagination={rows} itemName="products" />
        </>
    );
}

/**
 * Sales: one row per product, all its sizes, colors and prices together,
 * with its eStore price now. View shows each size or color, and what Head
 * Office charged on each eStore order of it.
 */
function SoldTable({
    rows,
    details,
    onlyBelowCost,
    search,
    onClearSearch,
}: {
    rows: Paginated<SoldProduct>;
    details: SoldDetails | null | undefined;
    onlyBelowCost: boolean;
    /** The search typed, for the empty message. */
    search: string | null;
    onClearSearch: () => void;
}) {
    const { view, dialog } = useSoldViewer(details);

    if (rows.data.length === 0) {
        return search ? (
            <NoMatch search={search} onClear={onClearSearch} />
        ) : (
            <NothingHere
                icon={onlyBelowCost ? TrendingDown : TrendingUp}
                title={
                    onlyBelowCost
                        ? 'No sales below cost in this period'
                        : 'Nothing sold in this period'
                }
                detail="Choose another period, or All Time."
            />
        );
    }

    return (
        <>
            {dialog}
            <ReportTable>
                <thead>
                    <tr className={HEAD_ROW}>
                        <th>Product</th>
                        <th className="text-right">eStore Cost</th>
                        <th className="text-right">Selling Price</th>
                        <th className="text-right">Qty Sold</th>
                        <th className="text-right">Total Sales</th>
                        <th className="text-right">Total Cost</th>
                        <th className="text-right">Gross Profit</th>
                        <th>
                            <span className="sr-only">View</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.data.map((row) => (
                        <SoldProductRow
                            key={row.product_id}
                            row={row}
                            onView={() =>
                                view({
                                    product_id: row.product_id,
                                    product_name: row.product_name,
                                    item_code: row.item_code,
                                    variants_count: row.variants_count,
                                })
                            }
                        />
                    ))}
                </tbody>
            </ReportTable>
            <OnePageCount rows={rows} itemName="products" />
            <Pagination pagination={rows} itemName="products" />
        </>
    );
}

function SoldProductRow({
    row,
    onView,
}: {
    row: SoldProduct;
    onView: () => void;
}) {
    return (
        <tr
            data-test="sold-row"
            onClick={onView}
            className={cn(
                CLICKABLE_ROW,
                row.below_cost && 'bg-red-50/60 hover:bg-red-50',
            )}
        >
            <td>
                <ProductCell
                    name={row.product_name}
                    variants={row.variants_count}
                    code={row.item_code}
                />
                {row.below_cost && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-red-700">
                        <TrendingDown size={13} />
                        Below cost · loss {formatPeso(row.loss_centavos)}
                    </span>
                )}
            </td>
            <td className="text-right">
                {row.estore_unit_price_centavos === null ? (
                    <span className="text-[13px] text-slate-400">
                        Not on an eStore order yet
                    </span>
                ) : (
                    <>
                        <span className="block font-semibold whitespace-nowrap">
                            {formatPeso(row.estore_unit_price_centavos)}
                        </span>
                        <span className="block max-w-44 text-[13px] text-slate-500">
                            {perUnit(
                                row.estore_unit_name,
                                row.estore_pieces_per_unit,
                            )}
                            {row.estore_pieces_per_unit > 1 &&
                                row.estore_cost_per_piece_centavos !== null &&
                                ` = ${formatPeso(row.estore_cost_per_piece_centavos)} each`}
                            {' · '}
                            <PriceChange
                                current={row.estore_unit_price_centavos}
                                change={row.estore_change_centavos}
                            />
                        </span>
                    </>
                )}
            </td>
            <td className="text-right">
                <span className="font-semibold whitespace-nowrap">
                    {priceRange(row.price_from_centavos, row.price_to_centavos)}{' '}
                    / pc
                </span>
                {row.lower_price_labels.length > 0 && (
                    <span className="block text-[13px] text-amber-700">
                        Includes{' '}
                        {row.lower_price_labels
                            .map((label) =>
                                label === 'On sale'
                                    ? 'sale price'
                                    : label.toLowerCase(),
                            )
                            .join(', ')}
                    </span>
                )}
            </td>
            <td className="text-right whitespace-nowrap">
                {formatUnits(row.pieces, 'Piece')}
            </td>
            <td className="text-right font-semibold whitespace-nowrap">
                {formatPeso(row.price_total_centavos)}
            </td>
            <td className="text-right whitespace-nowrap">
                {money(row.cost_total_centavos)}
            </td>
            <td
                className={cn(
                    'text-right font-semibold whitespace-nowrap',
                    profitClass(row.profit_centavos),
                )}
            >
                {money(row.profit_centavos)}
            </td>
            <td className="text-right">
                <ViewButton label={row.product_name} onClick={onView} />
            </td>
        </tr>
    );
}

/** One size or color at one price, in a product's View window. */
function SoldTableRow({ row }: { row: SoldRow }) {
    const unit = row.pieces_per_unit > 1 ? row.unit_name.toLowerCase() : 'pc';

    return (
        <tr className={cn(WINDOW_ROW, row.below_cost && 'bg-red-50/60')}>
            <td>
                <span className="block font-semibold">
                    {row.variant_label ?? 'One size'}
                </span>
                <span className="block text-[13px] text-slate-500">
                    {row.pieces_per_unit > 1
                        ? `${row.unit_name} of ${row.pieces_per_unit}`
                        : 'By the piece'}
                </span>
                {row.below_cost && (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-red-700">
                        <TrendingDown size={13} />
                        Below cost · loss {formatPeso(row.loss_centavos)}
                    </span>
                )}
            </td>
            <td className="text-right whitespace-nowrap">
                {row.cost_each_centavos === null ? (
                    <Dash />
                ) : (
                    <Each value={row.cost_each_centavos} unit={unit} />
                )}
            </td>
            <td className="text-right whitespace-nowrap">
                {row.normal_each_centavos !== null && (
                    <span className="mr-1.5 text-[13px] text-slate-400 line-through">
                        {formatPeso(row.normal_each_centavos)}
                    </span>
                )}
                <Each value={row.price_each_centavos} unit={unit} strong />
                {row.normal_each_centavos !== null && (
                    <span className="block text-[13px] text-amber-700">
                        {row.lower_price_label ?? 'On sale'} ·{' '}
                        {formatPeso(
                            row.normal_each_centavos - row.price_each_centavos,
                        )}{' '}
                        less each
                    </span>
                )}
            </td>
            <td className="text-right whitespace-nowrap">
                {formatUnits(row.quantity, row.unit_name)}
            </td>
            <td className="text-right font-semibold whitespace-nowrap">
                {formatPeso(row.price_total_centavos)}
            </td>
            <td className="text-right whitespace-nowrap">
                {money(row.cost_total_centavos)}
            </td>
            <td
                className={cn(
                    'text-right font-semibold whitespace-nowrap',
                    profitClass(row.profit_centavos),
                )}
            >
                {money(row.profit_centavos)}
            </td>
        </tr>
    );
}

function Each({
    value,
    unit,
    strong = false,
}: {
    value: number;
    unit: string;
    strong?: boolean;
}): ReactNode {
    return (
        <span className={cn(strong && 'font-semibold')}>
            {formatPeso(value)}
            <span className="font-normal text-slate-500"> / {unit}</span>
        </span>
    );
}

/**
 * Free Uniform Issuance: one row per Free Uniforms group: its students,
 * sets, pieces and what they were worth. View shows each student with their
 * sizes. Pieces given one by one before there were groups are one row per
 * day.
 */
function FreeTable({
    rows,
    groupDetails,
}: {
    rows: Paginated<FreeRow>;
    groupDetails: FreeUniformGroupDetails | null | undefined;
}) {
    const [viewingGroupId, setViewingGroupId] = useState<number | null>(null);
    const [viewingDay, setViewingDay] = useState<FreeRow | null>(null);

    if (rows.data.length === 0) {
        return (
            <NothingHere
                icon={Gift}
                title="No free uniforms given in this period"
                detail="Free uniforms are recorded by group on the Free Uniforms page."
            />
        );
    }

    const view = (row: FreeRow) => {
        if (row.group_id === null) {
            setViewingDay(row);

            return;
        }

        setViewingGroupId(row.group_id);
        router.reload({
            data: { free_group: row.group_id },
            only: ['free_group'],
        });
    };

    return (
        <>
            <FreeUniformGroupDialog
                open={viewingGroupId !== null}
                // Another group's details (from before) count as loading.
                details={
                    groupDetails === null || groupDetails?.id === viewingGroupId
                        ? groupDetails
                        : undefined
                }
                onClose={() => setViewingGroupId(null)}
                // A report shows the group only: giving is on the Free Uniforms page.
                readOnly
            />
            <FreePiecesDialog
                row={viewingDay}
                onClose={() => setViewingDay(null)}
            />
            <ListNote>
                Newest first. Value at Cost is what the pieces cost on their
                eStore orders; Value at Selling Price uses today&apos;s selling
                price.
            </ListNote>
            <ReportTable minWidth="min-w-180">
                <thead>
                    <tr className={HEAD_ROW}>
                        <th>Group</th>
                        <th>Recipients</th>
                        <th className="text-right">Qty Given</th>
                        <th className="text-right">Value at Cost</th>
                        <th className="text-right">Value at Selling Price</th>
                        <th>
                            <span className="sr-only">View</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.data.map((row) => (
                        <tr
                            key={row.key}
                            data-test="free-row"
                            onClick={() => view(row)}
                            className={CLICKABLE_ROW}
                        >
                            <td className="whitespace-nowrap">
                                <span className="block font-semibold">
                                    {row.group_id === null
                                        ? 'Not in a group'
                                        : `Group #${row.group_id}`}
                                </span>
                                <span className="block text-[13px] text-slate-500">
                                    {formatDateTime(row.given_at)}
                                    {row.given_by && ` · by ${row.given_by}`}
                                </span>
                            </td>
                            <td>
                                <span className="block font-semibold">
                                    {row.students_count}{' '}
                                    {row.students_count === 1
                                        ? 'student'
                                        : 'students'}
                                </span>
                                {/* The sets under the count; the students' names are in View. */}
                                {row.sets && (
                                    <span className="block text-[13px] text-slate-500">
                                        {row.sets}
                                    </span>
                                )}
                            </td>
                            <td className="text-right whitespace-nowrap">
                                <span className="block font-semibold">
                                    {formatUnits(row.pieces, 'Piece')}
                                </span>
                                {row.still_to_give > 0 && (
                                    <span className="block text-[13px] text-amber-700">
                                        {row.still_to_give} pending
                                    </span>
                                )}
                            </td>
                            <td className="text-right whitespace-nowrap">
                                <span className="block font-semibold">
                                    {formatPeso(row.cost_centavos)}
                                </span>
                                {row.missing_cost_pieces > 0 && (
                                    <span className="block text-[13px] text-amber-700">
                                        {row.missing_cost_pieces} without a Cost
                                    </span>
                                )}
                            </td>
                            <td className="text-right whitespace-nowrap">
                                {formatPeso(row.price_centavos)}
                            </td>
                            <td className="text-right">
                                <ViewButton
                                    label={
                                        row.group_id === null
                                            ? 'these pieces'
                                            : `Group #${row.group_id}`
                                    }
                                    onClick={() => view(row)}
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </ReportTable>
            <OnePageCount rows={rows} itemName="groups" />
            <Pagination pagination={rows} itemName="groups" />
        </>
    );
}

/**
 * A day of pieces given one by one (before there were groups): each piece
 * with who received it and what it was worth.
 */
function FreePiecesDialog({
    row,
    onClose,
}: {
    row: FreeRow | null;
    onClose: () => void;
}) {
    return (
        <ReportWindow
            open={row !== null}
            onClose={onClose}
            icon={Gift}
            title="Free Uniforms · not in a group"
            description={`${row ? formatDateOrdered(row.given_at.slice(0, 10)) : ''} · given one by one, before there were groups`}
            facts={
                row
                    ? [
                          ['Qty Given', formatUnits(row.pieces, 'Piece')],
                          ['Value at Cost', formatPeso(row.cost_centavos)],
                          [
                              'Value at Selling Price',
                              formatPeso(row.price_centavos),
                          ],
                      ]
                    : undefined
            }
        >
            <WindowTable minWidth="min-w-180">
                <thead>
                    <tr className={WINDOW_HEAD}>
                        <th>Recipient</th>
                        <th>Product</th>
                        <th className="text-right">Qty Given</th>
                        <th className="text-right">Value at Cost</th>
                        <th className="text-right">Value at Selling Price</th>
                    </tr>
                </thead>
                <tbody>
                    {row?.items.map((item) => (
                        <tr key={item.id} className={WINDOW_ROW}>
                            <td>
                                <span className="block font-semibold">
                                    {item.recipient_name}
                                </span>
                                <span className="block text-[13px] text-slate-500">
                                    Enrollment form #
                                    {item.enrollment_form_number}
                                </span>
                            </td>
                            <td>
                                <span className="block font-semibold">
                                    {item.product_name}
                                </span>
                                {item.variant_label && (
                                    <span className="block text-[13px] text-slate-500">
                                        {item.variant_label}
                                    </span>
                                )}
                            </td>
                            <td className="text-right">
                                {formatUnits(item.pieces, 'Piece')}
                            </td>
                            <td className="text-right font-semibold whitespace-nowrap">
                                {item.cost_centavos === null ? (
                                    <span className="text-[13px] font-medium text-amber-700">
                                        Cost not set
                                    </span>
                                ) : (
                                    formatPeso(item.cost_centavos)
                                )}
                            </td>
                            <td className="text-right whitespace-nowrap">
                                {formatPeso(item.price_centavos)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </WindowTable>
        </ReportWindow>
    );
}

/** "per piece", or "per Pack (10 pcs)" for an item Head Office sends in packs. */
function perUnit(unitName: string, piecesPerUnit: number): string {
    return piecesPerUnit > 1
        ? `per ${unitName} (${piecesPerUnit} pcs)`
        : 'per piece';
}

/** "₱450.00", or "₱450.00 – ₱480.00" when sizes have different prices. */
function priceRange(from: number | null, to: number | null): string {
    if (from === null || to === null) {
        return 'No price';
    }

    return from === to
        ? formatPeso(from)
        : `${formatPeso(from)} – ${formatPeso(to)}`;
}

/**
 * How Head Office's price moved from the order before, in plain words:
 * "₱620.00 → ₱650.00", dearer in red, cheaper in green.
 */
function PriceChange({
    current,
    change,
}: {
    current: number;
    /** Up or down from the order before; null on the first order. */
    change: number | null;
}) {
    if (change === null) {
        return (
            <span className="text-[13px] text-slate-400">
                First eStore order
            </span>
        );
    }

    if (change === 0) {
        return <span className="text-[13px] text-slate-500">No change</span>;
    }

    return (
        <span
            className={cn(
                'text-[13px] font-medium whitespace-nowrap',
                change > 0 ? 'text-red-700' : 'text-green-700',
            )}
        >
            {formatPeso(current - change)} → {formatPeso(current)}
        </span>
    );
}

/**
 * A product's View window on Sales, Top Sellers and Fast- and Slow-Moving
 * Items: its totals, each size or color at each price it sold for, and what
 * Head Office charged on each eStore order of it. When nothing of it was
 * sold in the period (Slow-Moving), it says so, with its stock and a way to
 * its Stock History.
 */
function SoldDetailsDialog({
    product,
    details,
    failed,
    onRetry,
    onClose,
}: {
    product: OpenedProduct | null;
    /** Undefined while it loads. */
    details: SoldDetails | null | undefined;
    failed: boolean;
    onRetry: () => void;
    onClose: () => void;
}) {
    const variants = product?.variants_count;
    const pieces =
        details?.variants.reduce(
            (sum, variant) => sum + variant.quantity * variant.pieces_per_unit,
            0,
        ) ?? 0;
    const sum = (pick: (row: SoldRow) => number | null): number | null =>
        details?.variants.some((row) => pick(row) === null)
            ? null
            : (details?.variants.reduce(
                  (total, row) => total + (pick(row) ?? 0),
                  0,
              ) ?? 0);
    const code = details?.estore?.item_code ?? product?.item_code ?? null;

    const facts: [string, ReactNode][] | undefined =
        details === null && product
            ? [
                  ...(product.price
                      ? ([['Selling Price', product.price]] as [
                            string,
                            ReactNode,
                        ][])
                      : []),
                  ['Sold in this Period', '0 pcs'],
                  ...(product.stock !== undefined
                      ? ([
                            [
                                'Stock on Hand',
                                formatUnits(product.stock, 'Piece'),
                            ],
                        ] as [string, ReactNode][])
                      : []),
              ]
            : details
              ? [
                    ['Qty Sold', formatUnits(pieces, 'Piece')],
                    [
                        'Total Sales',
                        formatPeso(sum((row) => row.price_total_centavos) ?? 0),
                    ],
                    [
                        'Total Cost',
                        money(sum((row) => row.cost_total_centavos)),
                    ],
                    [
                        'Gross Profit',
                        <span
                            key="profit"
                            className={profitClass(
                                sum((row) => row.profit_centavos),
                            )}
                        >
                            {money(sum((row) => row.profit_centavos))}
                        </span>,
                    ],
                ]
              : undefined;

    return (
        <ReportWindow
            open={product !== null}
            onClose={onClose}
            icon={details === null ? Package : Banknote}
            title={product?.product_name ?? 'Product details'}
            description={[
                code ?? 'No Item Code',
                variants === undefined
                    ? null
                    : `${variants} ${variants === 1 ? 'variant' : 'variants'}`,
            ]
                .filter(Boolean)
                .join(' · ')}
            size={details === null ? 'sm:max-w-2xl' : 'sm:max-w-5xl'}
            state={
                failed ? 'failed' : details === undefined ? 'loading' : 'ready'
            }
            onRetry={onRetry}
            facts={facts}
            buttons={
                details === null &&
                product && <StockHistoryLink productId={product.product_id} />
            }
        >
            {details === null ? (
                <div data-test="nothing-sold" className="px-6 py-9 text-center">
                    <Package size={30} className="mx-auto text-slate-400" />
                    <p className="mt-2 text-base font-semibold">
                        Nothing of this product was sold in this period
                    </p>
                    <p className="mt-0.5 text-sm text-slate-500">
                        {product?.stock !== undefined
                            ? `${formatUnits(product.stock, 'Piece')} on hand. `
                            : ''}
                        Choose another period, or open its stock history.
                    </p>
                </div>
            ) : (
                details && (
                    <>
                        <WindowLabel>Variants sold</WindowLabel>
                        <WindowTable minWidth="min-w-220">
                            <thead>
                                <tr className={WINDOW_HEAD}>
                                    <th>Variant</th>
                                    <th className="text-right">Unit Cost</th>
                                    <th className="text-right">
                                        Selling Price
                                    </th>
                                    <th className="text-right">Qty Sold</th>
                                    <th className="text-right">Total Sales</th>
                                    <th className="text-right">Total Cost</th>
                                    <th className="text-right">Gross Profit</th>
                                </tr>
                            </thead>
                            <tbody>
                                {details.variants.map((row) => (
                                    <SoldTableRow key={row.key} row={row} />
                                ))}
                            </tbody>
                        </WindowTable>

                        <WindowLabel>
                            eStore cost history (newest first)
                        </WindowLabel>
                        {!details.estore ||
                        details.estore.orders.length === 0 ? (
                            <p className="px-6 pb-5 text-sm text-slate-500">
                                Not on an eStore order yet.
                            </p>
                        ) : (
                            <EstoreOrders history={details.estore} />
                        )}
                    </>
                )
            )}
        </ReportWindow>
    );
}

/**
 * A product's eStore orders, newest first: the Unit Price on each, the
 * Cost per piece, and how much it went up or down from the order before.
 */
function EstoreOrders({ history }: { history: PriceHistory }) {
    return (
        <WindowTable>
            <thead>
                <tr className={WINDOW_HEAD}>
                    <th>PO</th>
                    <th className="text-right">Qty Ordered</th>
                    <th className="text-right">Unit Price</th>
                    <th className="text-right">Cost per Piece</th>
                    <th className="text-right">Change</th>
                </tr>
            </thead>
            <tbody>
                {history.orders.map((order) => (
                    <tr key={order.purchase_order_id} className={WINDOW_ROW}>
                        <td>
                            <span className="block font-semibold">
                                #{order.order_number ?? '—'}
                            </span>
                            <span className="block text-[13px] text-slate-500">
                                {formatDateOrdered(order.date_ordered)}
                            </span>
                        </td>
                        <td className="text-right">
                            {formatUnits(
                                order.quantity_ordered,
                                history.unit_name,
                            )}
                        </td>
                        <td className="text-right font-semibold">
                            {formatPeso(order.unit_price_centavos)}
                        </td>
                        <td className="text-right">
                            {formatPeso(order.cost_per_piece_centavos)}
                        </td>
                        <td className="text-right whitespace-nowrap">
                            <PriceChange
                                current={order.unit_price_centavos}
                                change={order.change_centavos}
                            />
                        </td>
                    </tr>
                ))}
            </tbody>
        </WindowTable>
    );
}
