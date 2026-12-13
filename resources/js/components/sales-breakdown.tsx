import { router } from '@inertiajs/react';
import { Layers, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { NothingHere, Tabs } from '@/components/new-look';
import {
    BODY_ROW,
    CLICKABLE_ROW,
    Dash,
    HEAD_ROW,
    money,
    profitClass,
    ReportTable,
    ReportWindow,
    ViewButton,
    WINDOW_HEAD,
    WINDOW_ROW,
    WindowTable,
} from '@/components/report-parts';
import { formatDateTime, formatPeso } from '@/lib/format';
import { formatUnits } from '@/lib/units';
import { cn } from '@/lib/utils';
import type {
    SalesTrend,
    SalesTrendBy,
    SalesTrendRow,
    OptionGroup,
    OptionSales,
    SalesByOption,
} from '@/types';

const groupTitle: Record<OptionGroup, string> = {
    size: 'Size',
    color: 'Color',
    grade: 'Grade Level',
};

/**
 * Sales Reports, By Size / By Color / By Grade (panel revision D1; the new
 * look 13 Dec 2026): one row per size, color or grade level, like the Sales
 * table: the products sold in it, pieces, sales, cost and gross profit, and
 * its share of the pieces. View lists every sale in it.
 */
export function OptionTable({
    data,
    details,
}: {
    data: SalesByOption;
    /** The row opened with View; undefined while it loads. */
    details: OptionSales | null | undefined;
}) {
    const [viewing, setViewing] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const title = groupTitle[data.group];

    const view = (label: string) => {
        const fail = () => {
            setFailed(true);

            return false;
        };

        setViewing(label);
        setFailed(false);
        router.reload({
            data: { option: label },
            only: ['option_details'],
            onHttpException: fail,
            onNetworkError: fail,
        });
    };

    const shown = details && details.label === viewing ? details : undefined;

    return (
        <>
            <OptionSalesDialog
                title={title}
                label={viewing}
                details={shown}
                failed={failed && !shown}
                onRetry={() => viewing !== null && view(viewing)}
                onClose={() => setViewing(null)}
            />
            {data.pieces === 0 ? (
                <NothingHere
                    icon={ShoppingBag}
                    title="Nothing sold in this period"
                    detail="Choose another period, or All Time."
                />
            ) : (
                <ReportTable>
                    <thead>
                        <tr className={HEAD_ROW}>
                            <th>{title}</th>
                            <th>Products</th>
                            <th className="text-right">Qty Sold</th>
                            <th className="text-right">Total Sales</th>
                            <th className="text-right">Total Cost</th>
                            <th className="text-right">Gross Profit</th>
                            <th className="text-right">Share</th>
                            <th>
                                <span className="sr-only">View</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.rows.map((row) => (
                            <tr
                                key={row.label}
                                data-test="option-row"
                                onClick={() => view(row.label)}
                                className={CLICKABLE_ROW}
                            >
                                <td className="font-semibold whitespace-nowrap">
                                    {row.label}
                                </td>
                                <td className="max-w-90">
                                    <span className="block font-semibold">
                                        {row.products}{' '}
                                        {row.products === 1
                                            ? 'product'
                                            : 'products'}
                                    </span>
                                    <span className="block text-[13px] text-slate-500">
                                        {row.top}
                                    </span>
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
                                <td className="text-right whitespace-nowrap">
                                    {row.share}%
                                </td>
                                <td className="text-right">
                                    <ViewButton
                                        label={`${title} ${row.label}`}
                                        onClick={() => view(row.label)}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr
                            className={cn(
                                BODY_ROW,
                                'bg-slate-50 font-semibold',
                            )}
                        >
                            <td>Total</td>
                            <td />
                            <td className="text-right whitespace-nowrap">
                                {formatUnits(data.pieces, 'Piece')}
                            </td>
                            <td className="text-right whitespace-nowrap">
                                {formatPeso(data.price_total_centavos)}
                            </td>
                            <td className="text-right whitespace-nowrap">
                                {money(data.cost_total_centavos)}
                            </td>
                            <td
                                className={cn(
                                    'text-right whitespace-nowrap',
                                    profitClass(data.profit_centavos),
                                )}
                            >
                                {money(data.profit_centavos)}
                            </td>
                            <td className="text-right">100%</td>
                            <td />
                        </tr>
                    </tfoot>
                </ReportTable>
            )}
        </>
    );
}

/** Every sale in one size, color or grade level, the oldest first. */
function OptionSalesDialog({
    title,
    label,
    details,
    failed,
    onRetry,
    onClose,
}: {
    title: string;
    label: string | null;
    details: OptionSales | undefined;
    failed: boolean;
    onRetry: () => void;
    onClose: () => void;
}) {
    const pieces = details?.sales.reduce((sum, sale) => sum + sale.pieces, 0);
    const total = details?.sales.reduce(
        (sum, sale) => sum + sale.price_total_centavos,
        0,
    );

    return (
        <ReportWindow
            open={label !== null}
            onClose={onClose}
            icon={Layers}
            title={`${title}: ${label ?? ''}`}
            description={`Every sale in this ${title.toLowerCase()} in the period, the oldest first.`}
            size="sm:max-w-6xl"
            state={failed ? 'failed' : details ? 'ready' : 'loading'}
            onRetry={onRetry}
            facts={
                details
                    ? [
                          [
                              'Sales',
                              details.sales.length.toLocaleString('en-PH'),
                          ],
                          ['Qty Sold', formatUnits(pieces ?? 0, 'Piece')],
                          ['Total Sales', formatPeso(total ?? 0)],
                      ]
                    : undefined
            }
        >
            {details && details.sales.length === 0 ? (
                <p className="px-6 py-12 text-center text-sm text-slate-500">
                    Nothing was sold in this {title.toLowerCase()} in this
                    period.
                </p>
            ) : (
                details && (
                    <WindowTable minWidth="min-w-220">
                        <thead>
                            <tr className={WINDOW_HEAD}>
                                <th>Date Sold</th>
                                <th>Order #</th>
                                <th>Buyer</th>
                                <th>Item</th>
                                <th className="text-right">Qty</th>
                                <th className="text-right">Price Each</th>
                                <th className="text-right">Total</th>
                                <th className="text-right">Cost</th>
                                <th className="text-right">Profit</th>
                            </tr>
                        </thead>
                        <tbody>
                            {details.sales.map((sale, index) => (
                                <tr
                                    key={`${sale.order_number}-${index}`}
                                    className={WINDOW_ROW}
                                >
                                    <td className="whitespace-nowrap">
                                        {formatDateTime(sale.sold_at)}
                                    </td>
                                    <td className="font-semibold whitespace-nowrap">
                                        {sale.order_number ?? <Dash />}
                                    </td>
                                    <td>{sale.buyer}</td>
                                    <td>
                                        <span className="block font-semibold">
                                            {sale.product_name}
                                        </span>
                                        {sale.variant_label && (
                                            <span className="block text-[13px] text-slate-500">
                                                {sale.variant_label}
                                            </span>
                                        )}
                                    </td>
                                    <td className="text-right whitespace-nowrap">
                                        {formatUnits(
                                            sale.quantity,
                                            sale.unit_name,
                                        )}
                                    </td>
                                    <td className="text-right whitespace-nowrap">
                                        {formatPeso(sale.price_each_centavos)}
                                    </td>
                                    <td className="text-right font-semibold whitespace-nowrap">
                                        {formatPeso(sale.price_total_centavos)}
                                    </td>
                                    <td className="text-right whitespace-nowrap">
                                        {money(sale.cost_total_centavos)}
                                    </td>
                                    <td
                                        className={cn(
                                            'text-right font-semibold whitespace-nowrap',
                                            profitClass(sale.profit_centavos),
                                        )}
                                    >
                                        {money(sale.profit_centavos)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </WindowTable>
                )
            )}
        </ReportWindow>
    );
}

const chart = {
    width: 1100,
    height: 250,
    left: 86,
    right: 14,
    top: 12,
    bottom: 30,
};
const plotWidth = chart.width - chart.left - chart.right;
const plotHeight = chart.height - chart.top - chart.bottom;

/** Round numbers for the left side: 0 and 3 steps up to the highest value. */
export function scale(
    highest: number,
    steps: number[] = [1, 2, 2.5, 5, 10],
): number[] {
    const raw = Math.max(1, highest) / 3;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const step = steps.map((m) => m * magnitude).find((s) => s >= raw) ?? raw;

    return [0, step, step * 2, step * 3];
}

/** The grid lines, the amounts on the left and some days or weeks below. */
function Axes({
    ticks,
    rows,
    xOf,
}: {
    ticks: number[];
    rows: { label: string; from: string }[];
    xOf: (index: number) => number;
}) {
    const top = ticks[ticks.length - 1];
    const every = Math.max(1, Math.ceil(rows.length / 12));

    return (
        <>
            {ticks.map((tick) => {
                const y = chart.top + plotHeight - (tick / top) * plotHeight;

                return (
                    <g key={tick}>
                        <line
                            x1={chart.left}
                            x2={chart.width - chart.right}
                            y1={y}
                            y2={y}
                            className="stroke-slate-200"
                            strokeDasharray={tick === 0 ? undefined : '4 4'}
                        />
                        <text
                            x={chart.left - 10}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-500 text-[12.5px]"
                        >
                            ₱{tick.toLocaleString('en-PH')}
                        </text>
                    </g>
                );
            })}
            {rows.map((row, index) =>
                index === rows.length - 1 ||
                (index % every === 0 &&
                    // Not so close to the last date that the two overlap.
                    rows.length - 1 - index > every / 2) ? (
                    <text
                        key={row.from}
                        x={xOf(index)}
                        y={chart.height - 8}
                        textAnchor={
                            xOf(index) > chart.width - chart.right - 30
                                ? 'end'
                                : 'middle'
                        }
                        className="fill-slate-500 text-[12.5px]"
                    >
                        {row.label.replace('Week of ', '')}
                    </text>
                ) : null,
            )}
        </>
    );
}

const trendBy: { value: SalesTrendBy; label: string }[] = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
];

/** The product and Day / Week / Month of the Sales Trend, beside the period. */
export function SalesTrendControls({
    trend,
    products,
    product,
    onProduct,
    onBy,
}: {
    trend: SalesTrend;
    products: { id: number; name: string }[];
    product: number | null;
    onProduct: (product: number | null) => void;
    onBy: (by: SalesTrendBy) => void;
}) {
    return (
        <div className="flex flex-wrap items-center gap-2.5">
            <select
                value={product ?? ''}
                aria-label="Product"
                data-test="trend-product"
                onChange={(event) =>
                    onProduct(
                        event.target.value === ''
                            ? null
                            : Number(event.target.value),
                    )
                }
                className="h-9 w-60 cursor-pointer rounded-[9px] border border-slate-200 bg-white px-3 text-sm font-medium text-slate-950 transition outline-none hover:border-slate-300 focus:border-[#16397f] focus:ring-4 focus:ring-blue-100"
            >
                <option value="">All products</option>
                {products.map((option) => (
                    <option key={option.id} value={option.id}>
                        {option.name}
                    </option>
                ))}
            </select>
            <Tabs
                label="Show by"
                options={trendBy}
                value={trend.by}
                testId="trend-by"
                onChange={onBy}
            />
        </div>
    );
}

/**
 * Sales Report, Sales Trend (27 Nov 2026; the new look 13 Dec 2026): per
 * day, week or month of the period, a graph of the sales (bars) and the
 * gross profit (line), then the table with the orders, pieces, sales, cost
 * and profit, and the Total.
 */
export function SalesTrendView({ trend }: { trend: SalesTrend }) {
    const unit = { day: 'Day', week: 'Week', month: 'Month' }[trend.by];
    // The table lists only the days (weeks, months) with sales; the graph shows them all.
    const soldRows = trend.rows.filter((row) => row.orders > 0);
    const unitWords = { day: 'Days', week: 'Weeks', month: 'Months' }[trend.by];

    return (
        <>
            <section className="border-b border-slate-200 px-4.5 pt-3.5 pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <h3 className="text-[15px] font-semibold">
                            Sales per {unit.toLowerCase()}
                        </h3>
                        <p className="text-[13px] text-slate-500">
                            What buyers paid for the items released to them, and
                            the gross profit.
                        </p>
                    </div>
                    <div className="flex gap-4 text-[13px] text-slate-500">
                        <span className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-[3px] bg-[#16397f]" />
                            Total Sales
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span className="h-0.75 w-3.5 rounded-full bg-green-500" />
                            Gross Profit
                        </span>
                    </div>
                </div>
                <div className="mt-2">
                    <SalesBars rows={trend.rows} />
                </div>
            </section>

            <ReportTable minWidth="min-w-160">
                <thead>
                    <tr className={HEAD_ROW}>
                        <th>{unit}</th>
                        <th className="text-right">Orders</th>
                        <th className="text-right">Pieces Sold</th>
                        <th className="text-right">Total Sales</th>
                        <th className="text-right">Total Cost</th>
                        <th className="text-right">Gross Profit</th>
                    </tr>
                </thead>
                <tbody>
                    {soldRows.length === 0 && (
                        <tr>
                            <td
                                colSpan={6}
                                className="px-5 py-10 text-center text-sm text-slate-500"
                            >
                                Nothing was released to buyers in this period.
                            </td>
                        </tr>
                    )}
                    {soldRows.map((row) => (
                        <tr key={row.from} className={BODY_ROW}>
                            <td className="font-semibold whitespace-nowrap">
                                {row.label}
                            </td>
                            <td className="text-right">
                                {row.orders.toLocaleString('en-PH')}
                            </td>
                            <td className="text-right">
                                {row.pieces.toLocaleString('en-PH')}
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
                    ))}
                </tbody>
                <tfoot>
                    <tr className={cn(BODY_ROW, 'bg-slate-50 font-semibold')}>
                        <td>Total</td>
                        <td className="text-right">
                            {trend.totals.orders.toLocaleString('en-PH')}
                        </td>
                        <td className="text-right whitespace-nowrap">
                            {formatUnits(trend.totals.pieces, 'Piece')}
                        </td>
                        <td className="text-right whitespace-nowrap">
                            {formatPeso(trend.totals.price_total_centavos)}
                        </td>
                        <td className="text-right whitespace-nowrap">
                            {money(trend.totals.cost_total_centavos)}
                        </td>
                        <td
                            className={cn(
                                'text-right whitespace-nowrap',
                                profitClass(trend.totals.profit_centavos),
                            )}
                        >
                            {money(trend.totals.profit_centavos)}
                        </td>
                    </tr>
                </tfoot>
            </ReportTable>
            {soldRows.length > 0 && soldRows.length < trend.rows.length && (
                <p className="border-t border-slate-200 px-4.5 py-2.75 text-[13px] text-slate-500">
                    {unitWords} with no sales are not listed; the graph shows
                    all {unitWords.toLowerCase()}.
                </p>
            )}
        </>
    );
}

/** Sales as bars and the gross profit as a line, on one scale. */
function SalesBars({ rows }: { rows: SalesTrendRow[] }) {
    const ticks = scale(
        Math.max(...rows.map((row) => row.price_total_centavos / 100)),
    );
    const top = ticks[ticks.length - 1];
    const slot = plotWidth / Math.max(1, rows.length);
    const bar = Math.max(2, Math.min(44, slot * 0.46));
    const xOf = (index: number) => chart.left + slot * index + slot / 2;
    const yOf = (pesos: number) =>
        chart.top + plotHeight - (Math.max(0, pesos) / top) * plotHeight;
    const bottom = chart.top + plotHeight;
    const profit = rows
        .map((row, index) =>
            row.profit_centavos === null
                ? null
                : ([xOf(index), yOf(row.profit_centavos / 100)] as const),
        )
        .filter((point): point is readonly [number, number] => point !== null);

    return (
        <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            className="h-auto w-full"
            role="img"
            aria-label="Sales and gross profit per day, week or month"
        >
            <Axes ticks={ticks} rows={rows} xOf={xOf} />
            {rows.map((row, index) =>
                row.price_total_centavos > 0 ? (
                    <rect
                        key={row.from}
                        x={xOf(index) - bar / 2}
                        y={yOf(row.price_total_centavos / 100)}
                        width={bar}
                        height={Math.max(
                            2,
                            bottom - yOf(row.price_total_centavos / 100),
                        )}
                        rx={4}
                        className="fill-[#16397f]"
                    >
                        <title>{`${row.label}: sales ${formatPeso(row.price_total_centavos)}${row.profit_centavos === null ? '' : `, profit ${formatPeso(row.profit_centavos)}`}`}</title>
                    </rect>
                ) : null,
            )}
            {profit.length > 1 && (
                <polyline
                    points={profit.map((point) => point.join(',')).join(' ')}
                    fill="none"
                    className="stroke-green-500"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                />
            )}
            {rows.length <= 40 &&
                profit.map(([x, y], index) => (
                    <circle
                        key={index}
                        cx={x}
                        cy={y}
                        r={3.5}
                        className="fill-white stroke-green-500"
                        strokeWidth={2}
                    />
                ))}
        </svg>
    );
}
