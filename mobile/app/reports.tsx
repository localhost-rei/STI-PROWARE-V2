import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, CalendarDays, Check, ChevronDown } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CenterPopup from '@/components/CenterPopup';
import LoadError from '@/components/LoadError';
import { DatesSheet } from '@/components/PaymentFilterParts';
import UnderlineTabs from '@/components/UnderlineTabs';
import { formatDate, formatPeso } from '@/lib/format';
import type {
    CancelledReportCards,
    CancelledReportRow,
    InventoryReportCards,
    InventoryReportRow,
    ReorderReportCards,
    ReorderReportRow,
    ReportPeriod,
    SalesReportCards,
    SalesReportRow,
} from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

const NAVY = '#0b1f4d';

/** Rows shown at a time; Show more adds as many again. */
const STEP = 10;

type Tab = 'sales' | 'inventory' | 'reorder' | 'cancelled';

const TABS: { key: Tab; label: string }[] = [
    { key: 'sales', label: 'Sales' },
    { key: 'inventory', label: 'Inventory' },
    { key: 'reorder', label: 'Reorder' },
    { key: 'cancelled', label: 'Cancelled' },
];

/** The website's periods (ReportPeriodBar), All Time first chosen. */
const PERIODS: { value: string; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This Week' },
    { value: 'month', label: 'This Month' },
    { value: 'semester', label: 'This Semester' },
    { value: 'school_year', label: 'This School Year' },
    { value: 'all', label: 'All Time' },
];

/** Label colours that stay readable on navy. */
const TONE = { blue: '#93c5fd', amber: '#fcd34d', green: '#86efac', red: '#fca5a5', violet: '#c4b5fd' } as const;

/** Tag colours, as on the website (V1's colours). */
const TAG = {
    amber: { color: '#b45309', background: '#fef3c7' },
    blue: { color: '#1d4ed8', background: '#dbeafe' },
    green: { color: '#047857', background: '#d1fae5' },
    red: { color: '#dc2626', background: '#fee2e2' },
    grey: { color: '#475569', background: '#f1f5f9' },
} as const;

const DELIVERY_TAG: Record<InventoryReportRow['status'], keyof typeof TAG> = {
    awaiting: 'amber',
    partially_received: 'blue',
    completed: 'green',
    completed_short: 'red',
};

const REORDER_TAG: Record<ReorderReportRow['status'], keyof typeof TAG> = { out_of_stock: 'red', reorder: 'amber', on_order: 'blue' };

const count = (value: number): string => value.toLocaleString('en-PH');
const pieces = (value: number): string => `${count(value)} ${value === 1 ? 'pc' : 'pcs'}`;
const items = (value: number): string => `${count(value)} ${value === 1 ? 'item' : 'items'}`;

type Filters = { period: string; date_from: string; date_to: string };

/**
 * The Specialist's Reports on the phone (30 Dec 2026, the user's design A):
 * the website's four reports as tabs that share the width, Sales (opens
 * first), Inventory, Reorder and Cancelled. The navy top has the period (All
 * Time first, as on the website; Reorder is the stock right now, so it has
 * none). Each tab: its navy cards, then its list 10 at a time with Show
 * more. Opened from the Dashboard's Reports row. Export to Excel stays on
 * the website.
 */
export default function ReportsScreen() {
    const insets = useSafeAreaInsets();
    const [tab, setTab] = useState<Tab>('sales');
    const [filters, setFilters] = useState<Filters>({ period: 'all', date_from: '', date_to: '' });
    const [choosingPeriod, setChoosingPeriod] = useState(false);
    const [choosingDates, setChoosingDates] = useState(false);
    const [shown, setShown] = useState(STEP);
    const [refreshing, setRefreshing] = useState(false);
    const list = useRef<ScrollView>(null);

    const query = new URLSearchParams({ period: filters.period });

    if (filters.period === 'custom') {
        query.set('date_from', filters.date_from);
        query.set('date_to', filters.date_to);
    }

    const sales = usePagedList<SalesReportRow, { period: ReportPeriod; cards: SalesReportCards; total: number }>(`/specialist/reports/sales?${query}`);
    const inventory = usePagedList<InventoryReportRow, { period: ReportPeriod; cards: InventoryReportCards; total: number }>(
        `/specialist/reports/inventory?${query}`,
    );
    const reorder = usePagedList<ReorderReportRow, { cards: ReorderReportCards; total: number }>('/specialist/reports/reorder');
    const cancelled = usePagedList<CancelledReportRow, { period: ReportPeriod; cards: CancelledReportCards; total: number }>(
        `/specialist/reports/cancelled?${query}`,
    );
    const active = { sales, inventory, reorder, cancelled }[tab];
    const { reload } = active;

    // Another tab or period loads again, from the top, with the first 10.
    useEffect(() => {
        setShown(STEP);
        list.current?.scrollTo({ y: 0, animated: false });
        void reload();
    }, [reload]);

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await reload();
        setRefreshing(false);
    };

    const total = active.extra?.total ?? 0;
    const rowCount = active.items?.length ?? 0;
    const firstLoad = active.items === null;

    const showMore = (): void => {
        if (shown + STEP > rowCount) {
            void active.loadMore();
        }

        setShown((current) => current + STEP);
    };

    const choosePeriod = (period: string): void => {
        setChoosingPeriod(false);
        setFilters({ period, date_from: '', date_to: '' });
    };

    const periodLabel =
        filters.period === 'custom'
            ? // "Dec 1 – Dec 20, 2026": the year once when both days are in it.
              `${filters.date_from.slice(0, 4) === filters.date_to.slice(0, 4) ? formatDate(filters.date_from).replace(/, \d{4}$/, '') : formatDate(filters.date_from)} – ${formatDate(filters.date_to)}`
            : (PERIODS.find((option) => option.value === filters.period)?.label ?? 'All Time');
    const noneWords = filters.period === 'today' ? 'today' : 'in this period';

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back, the title and the period. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-4">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/todo'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <Text className="font-sans-bold text-[22px] text-white">Reports</Text>
                </View>

                {tab === 'reorder' ? (
                    <View className="mt-3 h-10 justify-center">
                        <Text className="font-sans-bold text-[15px]" style={{ color: '#cbd5e1' }}>
                            Stock right now
                        </Text>
                    </View>
                ) : (
                    <Pressable
                        onPress={() => setChoosingPeriod(true)}
                        accessibilityRole="button"
                        accessibilityLabel={`Period: ${periodLabel}. Change.`}
                        className="mt-3 h-10 flex-row items-center gap-2 self-start rounded-xl px-3.5 active:opacity-80"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' }}
                    >
                        <CalendarDays size={17} color="#ffffff" />
                        <Text className="font-sans-bold text-[15px] text-white">{periodLabel}</Text>
                        <ChevronDown size={17} color="#cbd5e1" />
                    </Pressable>
                )}
            </View>

            <UnderlineTabs tabs={TABS.map((option) => ({ ...option, count: undefined }))} chosen={tab} onChoose={setTab} />

            <ScrollView
                ref={list}
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 8 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {active.error ? <LoadError message={active.error} onRetry={active.reload} compact={!firstLoad} /> : null}

                {firstLoad ? (
                    active.error ? null : (
                        <Skeleton />
                    )
                ) : (
                    <View className="gap-2" style={{ opacity: active.loading && !refreshing ? 0.6 : 1 }}>
                        {tab === 'sales' && sales.extra && (
                            <>
                                <Cards
                                    first={[
                                        { label: 'Total Sales', tone: 'blue', value: formatPeso(sales.extra.cards.sales_centavos), line: `${count(sales.extra.cards.orders)} ${sales.extra.cards.orders === 1 ? 'order' : 'orders'} · ${pieces(sales.extra.cards.pieces)}` },
                                        { label: 'Total Cost', tone: 'amber', value: formatPeso(sales.extra.cards.cost_centavos), line: 'eStore cost' },
                                    ]}
                                    second={[
                                        { label: 'Gross Profit', tone: 'green', value: formatPeso(sales.extra.cards.profit_centavos), line: 'Sales − Cost' },
                                        {
                                            label: 'Below-Cost Loss',
                                            tone: 'red',
                                            value: formatPeso(sales.extra.cards.below_cost_loss_centavos),
                                            line: `${count(sales.extra.cards.below_cost_lines)} ${sales.extra.cards.below_cost_lines === 1 ? 'sale' : 'sales'}`,
                                        },
                                    ]}
                                />
                                {rowCount > 0 && <Caption text={`Sales by product · ${count(total)}`} />}
                                {rowCount === 0 ? (
                                    <Empty title={`No sales ${noneWords}`} line="Choose another period." />
                                ) : (
                                    <Rows>
                                        {(sales.items ?? []).slice(0, shown).map((row, index) => (
                                            <Row
                                                key={row.id}
                                                first={index === 0}
                                                title={row.name}
                                                line={`${pieces(row.pieces)} sold`}
                                                right={formatPeso(row.sales_centavos)}
                                                under={<ProfitLine centavos={row.profit_centavos} />}
                                            />
                                        ))}
                                    </Rows>
                                )}
                            </>
                        )}

                        {tab === 'inventory' && inventory.extra && (
                            <>
                                <Cards
                                    first={[
                                        {
                                            label: 'Total Purchases',
                                            tone: 'blue',
                                            value: formatPeso(inventory.extra.cards.purchases_centavos),
                                            line: `${count(inventory.extra.cards.purchase_orders)} eStore ${inventory.extra.cards.purchase_orders === 1 ? 'order' : 'orders'}`,
                                        },
                                        {
                                            label: 'Not Received',
                                            tone: 'amber',
                                            value: formatPeso(inventory.extra.cards.not_received_centavos),
                                            line: `${count(inventory.extra.cards.short_orders)} short ${inventory.extra.cards.short_orders === 1 ? 'order' : 'orders'}`,
                                        },
                                    ]}
                                    second={[
                                        { label: 'Pieces Received', tone: 'green', value: pieces(inventory.extra.cards.received_pieces), line: 'from the eStore' },
                                        { label: 'Free Uniforms', tone: 'violet', value: pieces(inventory.extra.cards.free_pieces), line: 'given out' },
                                    ]}
                                />
                                {rowCount > 0 && <Caption text={`eStore orders · ${count(total)}`} />}
                                {rowCount === 0 ? (
                                    <Empty title={`No eStore orders ${noneWords}`} line="Choose another period." />
                                ) : (
                                    <Rows>
                                        {(inventory.items ?? []).slice(0, shown).map((row, index) => (
                                            <Row
                                                key={row.id}
                                                first={index === 0}
                                                title={row.order_number ? `Order #${row.order_number}` : 'Order'}
                                                line={`Ordered ${formatDate(row.date_ordered)}`}
                                                right={formatPeso(row.total_centavos)}
                                                under={<Tag text={row.status_label} tone={DELIVERY_TAG[row.status]} />}
                                            />
                                        ))}
                                    </Rows>
                                )}
                            </>
                        )}

                        {tab === 'reorder' && reorder.extra && (
                            <>
                                <Cards
                                    first={[
                                        { label: 'To Reorder', tone: 'blue', value: items(reorder.extra.cards.all), line: 'need ordering' },
                                        { label: 'Out of Stock', tone: 'red', value: items(reorder.extra.cards.out_of_stock), line: 'none left' },
                                    ]}
                                    second={[
                                        { label: 'Running Low', tone: 'amber', value: items(reorder.extra.cards.reorder), line: 'below reorder point' },
                                        { label: 'On the Way', tone: 'green', value: items(reorder.extra.cards.on_order), line: 'ordered, not here' },
                                    ]}
                                />
                                {rowCount > 0 && <Caption text={`To reorder · ${count(total)}`} />}
                                {rowCount === 0 ? (
                                    <Empty title="Nothing to reorder" line="Every item is above its reorder point." />
                                ) : (
                                    <Rows>
                                        {(reorder.items ?? []).slice(0, shown).map((row, index) => (
                                            <Row
                                                key={row.id}
                                                first={index === 0}
                                                title={row.name}
                                                line={`${row.variant_label ? `${row.variant_label} · ` : ''}${count(row.free_to_sell)} left`}
                                                right={`Order ${pieces(row.suggested)}`}
                                                under={<Tag text={row.status_label} tone={REORDER_TAG[row.status]} />}
                                            />
                                        ))}
                                    </Rows>
                                )}
                            </>
                        )}

                        {tab === 'cancelled' && cancelled.extra && (
                            <>
                                <Cards
                                    first={[
                                        { label: 'Cancelled Orders', tone: 'red', value: count(cancelled.extra.cards.orders), line: formatPeso(cancelled.extra.cards.orders_centavos) },
                                        { label: 'Cancelled Preorders', tone: 'amber', value: count(cancelled.extra.cards.preorders), line: formatPeso(cancelled.extra.cards.preorders_centavos) },
                                    ]}
                                />
                                {rowCount > 0 && <Caption text={`Cancelled · ${count(total)}`} />}
                                {rowCount === 0 ? (
                                    <Empty title={`Nothing cancelled ${noneWords}`} line="Choose another period." />
                                ) : (
                                    <Rows>
                                        {(cancelled.items ?? []).slice(0, shown).map((row, index) => (
                                            <Row
                                                key={row.id}
                                                first={index === 0}
                                                title={`${row.number ?? row.type_label} · ${row.buyer_name}`}
                                                line={row.items_text}
                                                right={formatPeso(row.amount_centavos)}
                                                under={
                                                    <View className="flex-row items-center gap-1.5">
                                                        <Text className="font-sans text-[12.5px] text-slate-500">{formatDate(row.cancelled_at).replace(/, \d{4}$/, '')}</Text>
                                                        <CancelledByTag by={row.cancelled_by} />
                                                    </View>
                                                }
                                            />
                                        ))}
                                    </Rows>
                                )}
                            </>
                        )}

                        {rowCount > 0 && shown < total && (
                            <Pressable
                                onPress={showMore}
                                disabled={active.loadingMore}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: active.loadingMore, busy: active.loadingMore }}
                                className="h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                            >
                                {active.loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                                <Text className="font-sans-bold text-sm text-slate-700">
                                    {active.loadingMore ? 'Loading…' : `Show more (${count(Math.min(shown, rowCount))} of ${count(total)})`}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </ScrollView>

            <CenterPopup open={choosingPeriod} onClose={() => setChoosingPeriod(false)} title="Show figures for">
                <View className="gap-0.5">
                    {PERIODS.map((option) => {
                        const chosen = filters.period === option.value;

                        return (
                            <Pressable
                                key={option.value}
                                onPress={() => choosePeriod(option.value)}
                                accessibilityRole="button"
                                accessibilityState={{ selected: chosen }}
                                className="h-12 flex-row items-center justify-between rounded-xl px-3.5 active:bg-slate-100"
                                style={chosen ? { backgroundColor: '#eef2ff' } : undefined}
                            >
                                <Text className="font-sans-bold text-[16px]" style={{ color: chosen ? NAVY : '#0f172a' }}>
                                    {option.label}
                                </Text>
                                {chosen && <Check size={19} color={NAVY} strokeWidth={3} />}
                            </Pressable>
                        );
                    })}
                    <Pressable
                        onPress={() => {
                            setChoosingPeriod(false);
                            setChoosingDates(true);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: filters.period === 'custom' }}
                        className="h-12 flex-row items-center justify-between rounded-xl px-3.5 active:bg-slate-100"
                        style={filters.period === 'custom' ? { backgroundColor: '#eef2ff' } : undefined}
                    >
                        <View className="flex-row items-center gap-2.5">
                            <CalendarDays size={18} color={NAVY} />
                            <Text className="font-sans-bold text-[16px]" style={{ color: filters.period === 'custom' ? NAVY : '#0f172a' }}>
                                Choose dates
                            </Text>
                        </View>
                        {filters.period === 'custom' && <Check size={19} color={NAVY} strokeWidth={3} />}
                    </Pressable>
                </View>
            </CenterPopup>

            <DatesSheet
                open={choosingDates}
                filters={filters}
                onClose={() => setChoosingDates(false)}
                onShow={(from, to) => {
                    setChoosingDates(false);
                    setFilters({ period: 'custom', date_from: from, date_to: to });
                }}
            />
        </View>
    );
}

type Card = { label: string; tone: keyof typeof TONE; value: string; line: string };

/** The navy cards, two in a row. */
function Cards({ first, second }: { first: Card[]; second?: Card[] }) {
    return (
        <View className="gap-2">
            {[first, second].map((pair, index) =>
                pair ? (
                    <View key={index} className="flex-row gap-2">
                        {pair.map((card) => (
                            <View key={card.label} accessible accessibilityLabel={`${card.label}, ${card.value}, ${card.line}`} className="min-w-0 flex-1 rounded-[18px] px-3 py-2.5" style={{ backgroundColor: NAVY }}>
                                <Text numberOfLines={1} className="font-sans-bold text-[13.5px]" style={{ color: TONE[card.tone] }}>
                                    {card.label}
                                </Text>
                                <Text numberOfLines={1} adjustsFontSizeToFit className="mt-0.5 font-sans-bold text-[19px] text-white">
                                    {card.value}
                                </Text>
                                <Text numberOfLines={1} className="font-sans text-[12.5px]" style={{ color: '#cbd5e1' }}>
                                    {card.line}
                                </Text>
                            </View>
                        ))}
                    </View>
                ) : null,
            )}
        </View>
    );
}

function Caption({ text }: { text: string }) {
    return <Text className="mx-0.5 mt-1 font-sans-bold text-xs uppercase tracking-wide text-slate-500">{text}</Text>;
}

function Rows({ children }: { children: ReactNode }) {
    return <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">{children}</View>;
}

/** One line of a list: the name and one line under it; the amount on the right with a tag or line under it. */
function Row({ first, title, line, right, under }: { first: boolean; title: string; line: string; right: string; under: ReactNode }) {
    return (
        <View className="flex-row items-center gap-2.5 px-3.5 py-2.5" style={first ? undefined : { borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
            <View className="min-w-0 flex-1">
                <Text numberOfLines={2} className="font-sans-bold text-[15px] text-slate-900">
                    {title}
                </Text>
                <Text numberOfLines={2} className="mt-0.5 font-sans text-[13px] text-slate-500">
                    {line}
                </Text>
            </View>
            <View className="items-end gap-1">
                <Text className="font-sans-bold text-[15px] text-slate-900">{right}</Text>
                {under}
            </View>
        </View>
    );
}

/** A product's profit in green; sold below cost, the loss in red (as the website's Loss); nothing without a Cost. */
function ProfitLine({ centavos }: { centavos: number | null }) {
    if (centavos === null) {
        return null;
    }

    return (
        <Text className="font-sans-bold text-[13px]" style={{ color: centavos < 0 ? TAG.red.color : centavos === 0 ? '#64748b' : TAG.green.color }}>
            {centavos < 0 ? `Loss ${formatPeso(-centavos)}` : `Profit ${formatPeso(centavos)}`}
        </Text>
    );
}

/** Who cancelled it, as on the website: the buyer red, expired amber, a staff member grey. */
function CancelledByTag({ by }: { by: string }) {
    const expired = by.startsWith('Expired');

    return <Tag text={expired ? 'Expired' : by} tone={by === 'Buyer' ? 'red' : expired ? 'amber' : 'grey'} />;
}

function Tag({ text, tone }: { text: string; tone: keyof typeof TAG }) {
    return (
        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: TAG[tone].background }}>
            <Text className="font-sans-bold text-[12px]" style={{ color: TAG[tone].color }}>
                {text}
            </Text>
        </View>
    );
}

/** Nothing in the list: the reason and what to do, in a white box. */
function Empty({ title, line }: { title: string; line: string }) {
    return (
        <View className="items-center rounded-2xl border border-slate-200 bg-white px-4 py-6">
            <Text className="text-center font-sans-bold text-[17px] text-slate-900">{title}</Text>
            <Text className="mt-1 text-center font-sans text-sm text-slate-500">{line}</Text>
        </View>
    );
}

/** Grey blocks while the first figures load. */
function Skeleton() {
    return (
        <View className="gap-2" accessibilityLabel="Loading">
            {[0, 1].map((pair) => (
                <View key={pair} className="flex-row gap-2">
                    <View className="h-[78px] flex-1 rounded-[18px]" style={{ backgroundColor: '#cbd5e1' }} />
                    <View className="h-[78px] flex-1 rounded-[18px]" style={{ backgroundColor: '#cbd5e1' }} />
                </View>
            ))}
            <View className="gap-3.5 rounded-2xl border border-slate-200 bg-white p-3.5">
                {['70%', '50%', '80%', '40%'].map((width) => (
                    <View key={width} className="h-3.5 rounded-lg bg-slate-200" style={{ width: width as `${number}%` }} />
                ))}
            </View>
        </View>
    );
}
