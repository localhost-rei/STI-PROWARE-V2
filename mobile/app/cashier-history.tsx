import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Banknote, CalendarDays, ChevronRight, ReceiptText, Search, SearchX, Smartphone, Undo2, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import { BigFigure, SmallFigure } from '@/components/FigureCards';
import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { datesProblem, filtersFromLink, paymentQuery } from '@/components/PaymentPeriodPicker';
import SheetButton from '@/components/SheetButton';
import StaffTag from '@/components/StaffTag';
import UnderlineTabs from '@/components/UnderlineTabs';
import { loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatClock, formatDate, formatDateTime, formatPeso, isoDate, paymentReference, receiptCount } from '@/lib/format';
import type { Page, PaymentFilters, PaymentRow, PaymentTotals } from '@/lib/types';

const NAVY = '#0b1f4d';

type HistoryAnswer = {
    payments: Page<PaymentRow>;
    cards: PaymentTotals;
    types: { all: number; order: number; preorder: number };
    filters: PaymentFilters;
};
type Card = 'total' | 'cash' | 'gcash' | 'void';

const START: PaymentFilters = { period: 'all', date_from: '', date_to: '', method: '', type: '', status: '', search: '', group: 'day' };

const PERIODS: { value: PaymentFilters['period']; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This Week' },
    { value: 'month', label: 'This Month' },
    { value: 'all', label: 'All Time' },
];

/** What each figure lists when tapped. */
const CARD_FILTERS: Record<Card, Pick<PaymentFilters, 'method' | 'status'>> = {
    total: { method: '', status: '' },
    cash: { method: 'cash', status: 'paid' },
    gcash: { method: 'gcash', status: 'paid' },
    void: { method: '', status: 'void' },
};

function chosenCard(filters: PaymentFilters): Card {
    if (filters.status === 'void') {
        return 'void';
    }

    return filters.method === 'cash' ? 'cash' : filters.method === 'gcash' ? 'gcash' : 'total';
}

/**
 * Payment History on the phone (new look, 23 Dec 2026, the user's choice
 * "A, tabs like Pending", enhanced): every payment with its OR#, All Time
 * first like the website. All slips | Orders | Preorders tabs with their
 * counts; Today / This Week / This Month / All Time and a calendar button
 * for chosen days; four figures (Total collected, Cash, GCash, Voided) that
 * list only their payments when tapped; the payments under each day.
 * Tapping a payment opens its receipt. The School Admin views it too,
 * without Open the Slip.
 */
export default function CashierHistoryScreen() {
    const insets = useSafeAreaInsets();
    const { request, user } = useAuth();
    const isCashier = user?.role === 'cashier';
    const params = useLocalSearchParams<{ period?: string; date_from?: string; date_to?: string; method?: string; status?: string }>();
    const [first] = useState<PaymentFilters>(() => filtersFromLink(START, params));
    const [filters, setFilters] = useState<PaymentFilters>(first);
    const [search, setSearch] = useState('');
    const [answer, setAnswer] = useState<HistoryAnswer | null>(null);
    const [rows, setRows] = useState<PaymentRow[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [viewing, setViewing] = useState<PaymentRow | null>(null);
    const [choosingDates, setChoosingDates] = useState(false);
    const latest = useRef(0);

    const load = useCallback(
        async (next: PaymentFilters, pageNumber = 1): Promise<void> => {
            const requestNumber = ++latest.current;
            setFilters(next);

            if (pageNumber === 1) {
                setLoading(true);
            } else {
                setLoadingMore(true);
            }

            try {
                const result = await request<HistoryAnswer>(`/cashier/payments?${paymentQuery(next, pageNumber)}`);

                if (requestNumber === latest.current) {
                    setAnswer(result);
                    setFilters(result.filters);
                    setRows((current) => (pageNumber === 1 ? result.payments.data : [...(current ?? []), ...result.payments.data]));
                    setError(null);
                }
            } catch (caught) {
                if (requestNumber === latest.current) {
                    setError(loadErrorMessage(caught, 'The payments could not be loaded.'));
                }
            } finally {
                if (requestNumber === latest.current) {
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        },
        [request],
    );

    useEffect(() => {
        void load(first);
    }, [load, first]);

    // A new search waits for the typing to stop.
    const typed = search.trim();
    useEffect(() => {
        if (typed === filters.search) {
            return;
        }

        const timer = setTimeout(() => void load({ ...filters, search: typed }), typed === '' ? 0 : 400);

        return () => clearTimeout(timer);
        // Only the typed search starts a new search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [typed]);

    const show = (next: Partial<PaymentFilters>): void => void load({ ...filters, ...next, search: typed });

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load(filters);
        setRefreshing(false);
    };

    const card = chosenCard(filters);
    const cards = answer?.cards ?? null;
    const payments = answer?.payments ?? null;
    const onlyLabel = card === 'cash' ? 'cash' : card === 'gcash' ? 'GCash' : card === 'void' ? 'voided' : null;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back, the title and the search. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace(isCashier ? '/cashier' : '/admin-payments'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="flex-1">
                        <Text className="font-sans-bold text-xl text-white">Payment History</Text>
                        <Text className="font-sans text-xs text-slate-300">Every payment recorded, with its OR#</Text>
                    </View>
                </View>
                <View className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={search}
                        onChangeText={setSearch}
                        maxLength={100}
                        placeholder="OR#, slip, buyer or GCash ref."
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="search"
                        accessibilityLabel="Search payments"
                        className="h-12 flex-1 font-sans-semibold text-[15px] text-slate-900"
                    />
                    {search !== '' && (
                        <Pressable
                            onPress={() => setSearch('')}
                            accessibilityRole="button"
                            accessibilityLabel="Clear the search"
                            hitSlop={8}
                            className="h-[26px] w-[26px] items-center justify-center rounded-full bg-slate-200 active:bg-slate-300"
                        >
                            <X size={15} color="#475569" />
                        </Pressable>
                    )}
                </View>
            </View>

            <UnderlineTabs
                tabs={[
                    { key: '', label: 'All slips', count: answer?.types.all },
                    { key: 'order', label: 'Orders', count: answer?.types.order },
                    { key: 'preorder', label: 'Preorders', count: answer?.types.preorder },
                ]}
                chosen={filters.type}
                onChoose={(type) => show({ type })}
            />

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 12 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {/* The periods and the calendar button for chosen days. */}
                <View className="gap-2">
                    <View className="flex-row gap-1.5">
                        {PERIODS.map((period) => {
                            const chosen = filters.period === period.value;

                            return (
                                <Pressable
                                    key={period.value}
                                    onPress={() => show({ period: period.value, date_from: '', date_to: '' })}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: chosen }}
                                    className="h-[34px] flex-1 items-center justify-center rounded-full border active:opacity-80"
                                    style={{ backgroundColor: chosen ? NAVY : '#ffffff', borderColor: chosen ? NAVY : '#e2e8f0' }}
                                >
                                    <Text numberOfLines={1} className="font-sans-bold text-[12.5px]" style={{ color: chosen ? '#ffffff' : '#475569' }}>
                                        {period.label}
                                    </Text>
                                </Pressable>
                            );
                        })}
                        <Pressable
                            onPress={() => setChoosingDates(true)}
                            accessibilityRole="button"
                            accessibilityLabel="Choose dates"
                            accessibilityState={{ selected: filters.period === 'custom' }}
                            className="h-[34px] w-[34px] items-center justify-center rounded-full border active:opacity-80"
                            style={{ backgroundColor: filters.period === 'custom' ? NAVY : '#ffffff', borderColor: filters.period === 'custom' ? NAVY : '#e2e8f0' }}
                        >
                            <CalendarDays size={15} color={filters.period === 'custom' ? '#ffffff' : '#475569'} />
                        </Pressable>
                    </View>
                    {filters.period === 'custom' && (
                        <Text className="font-sans-semibold text-[12.5px] text-slate-600">
                            {formatDate(filters.date_from)} – {formatDate(filters.date_to)}
                        </Text>
                    )}
                </View>

                {/* The figures in navy cards like the Dashboard: Total collected big, the other three small; each lists only its payments when tapped (yellow outline = shown). */}
                <View className="gap-2">
                    <BigFigure
                        label="Total collected"
                        value={peso(cards?.total_centavos)}
                        detail={cards ? receiptCount(cards.count) : ''}
                        chosen={card === 'total'}
                        onPress={() => show(CARD_FILTERS.total)}
                        accessibilityLabel={figureLabel('Total collected', cards?.total_centavos, card === 'total')}
                    />
                    <View className="flex-row gap-2">
                        <SmallFigure
                            label="Cash"
                            tone="plain"
                            value={peso(cards?.cash_centavos)}
                            detail={cards ? receiptCount(cards.cash_count) : ''}
                            chosen={card === 'cash'}
                            onPress={() => show(card === 'cash' ? CARD_FILTERS.total : CARD_FILTERS.cash)}
                            accessibilityLabel={figureLabel('Cash', cards?.cash_centavos, card === 'cash')}
                        />
                        <SmallFigure
                            label="GCash"
                            tone="plain"
                            value={peso(cards?.gcash_centavos)}
                            detail={cards ? receiptCount(cards.gcash_count) : ''}
                            chosen={card === 'gcash'}
                            onPress={() => show(card === 'gcash' ? CARD_FILTERS.total : CARD_FILTERS.gcash)}
                            accessibilityLabel={figureLabel('GCash', cards?.gcash_centavos, card === 'gcash')}
                        />
                        <SmallFigure
                            label="Voided"
                            tone="red"
                            value={peso(cards?.void_centavos)}
                            detail={cards ? (cards.void_count > 0 ? `${cards.void_count}, not counted` : 'None') : ''}
                            chosen={card === 'void'}
                            onPress={() => show(card === 'void' ? CARD_FILTERS.total : CARD_FILTERS.void)}
                            accessibilityLabel={figureLabel('Voided', cards?.void_centavos, card === 'void')}
                        />
                    </View>
                </View>

                {error ? <LoadError message={error} onRetry={() => load(filters)} compact={rows !== null} /> : null}

                {rows === null ? (
                    error ? null : <SkeletonCards />
                ) : rows.length === 0 ? (
                    typed !== '' ? (
                        <Empty
                            icon={SearchX}
                            title={`No payments match “${typed}”`}
                            line="Check the OR#, slip number, buyer or GCash reference."
                            action={{ label: 'Clear Search', onPress: () => setSearch('') }}
                        />
                    ) : onlyLabel !== null || filters.type !== '' ? (
                        <Empty icon={ReceiptText} title="No payments to show" line={`No ${onlyLabel ?? ''}${onlyLabel ? ' ' : ''}payments ${filters.type === 'order' ? 'for orders ' : filters.type === 'preorder' ? 'for preorders ' : ''}in this period.`} />
                    ) : filters.period === 'today' ? (
                        <Empty icon={ReceiptText} title="No payments today" line="Payments recorded today appear here." />
                    ) : (
                        <Empty icon={ReceiptText} title="No payments in this period" line="Choose another period, or All Time." />
                    )
                ) : (
                    <View className="gap-2" style={{ opacity: loading ? 0.6 : 1 }}>
                        {rows.map((row, index) => {
                            const day = isoDate(new Date(row.paid_at));
                            const newDay = index === 0 || isoDate(new Date(rows[index - 1].paid_at)) !== day;

                            return (
                                <Fragment key={row.id}>
                                    {newDay && <Text className="mt-1 px-0.5 font-sans-bold text-[12.5px] tracking-wide text-slate-500">{formatDate(day).toUpperCase()}</Text>}
                                    <PaymentCard row={row} onPress={() => setViewing(row)} />
                                </Fragment>
                            );
                        })}
                        {onlyLabel !== null && (
                            <Text className="mt-1 text-center font-sans text-[12.5px] text-slate-500">Showing only {onlyLabel} payments. Tap Total collected for all.</Text>
                        )}
                        {payments !== null && payments.current_page < payments.last_page && (
                            <Pressable
                                onPress={() => void load(filters, payments.current_page + 1)}
                                disabled={loadingMore}
                                accessibilityRole="button"
                                className="mt-1 h-11 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white active:bg-slate-50"
                            >
                                {loadingMore ? <ActivityIndicator size="small" color={NAVY} /> : null}
                                <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                                    {loadingMore ? 'Loading…' : `Show More (${rows.length} of ${payments.total})`}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </ScrollView>

            <ReceiptSheet row={viewing} canOpenSlip={isCashier} onClose={() => setViewing(null)} />
            <DatesSheet
                open={choosingDates}
                filters={filters}
                onClose={() => setChoosingDates(false)}
                onShow={(from, to) => {
                    setChoosingDates(false);
                    show({ period: 'custom', date_from: from, date_to: to });
                }}
            />
        </View>
    );
}

/** A figure's amount; a dash until it arrives, never a ₱0.00 that looks real. */
function peso(amount: number | undefined): string {
    return amount === undefined ? '—' : formatPeso(amount);
}

function figureLabel(label: string, amount: number | undefined, chosen: boolean): string {
    return `${label}${amount === undefined ? '' : `, ${formatPeso(amount)}`}. ${chosen ? 'Shown.' : 'Show only these.'}`;
}

/** One payment: Cash / GCash (or undo) icon, the OR#, buyer and slip, the time, the amount. */
function PaymentCard({ row, onPress }: { row: PaymentRow; onPress: () => void }) {
    const Icon = row.void ? Undo2 : row.method === 'cash' ? Banknote : Smartphone;

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${paymentReference(row)}, ${row.buyer_name}, ${formatPeso(row.amount_centavos)}${row.void ? ', voided' : ''}. View the receipt.`}
            className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 active:bg-slate-50"
        >
            <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: row.void ? '#fee2e2' : '#eef2ff' }}>
                <Icon size={17} color={row.void ? '#b91c1c' : '#1d4ed8'} />
            </View>
            <View className="flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-sm text-slate-900">
                    {paymentReference(row)}
                </Text>
                <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                    <Text numberOfLines={1} className="shrink font-sans text-[12.5px] text-slate-600">
                        {row.buyer_name} · {row.number}
                    </Text>
                    {row.is_staff && <StaffTag />}
                </View>
                <Text className="mt-px font-sans text-xs text-slate-500">
                    {formatClock(row.paid_at)} · {row.method_label}
                    {row.void ? <Text className="font-sans-bold text-red-700"> · Voided</Text> : null}
                </Text>
            </View>
            <Text className="font-sans-bold text-sm" style={row.void ? { color: '#94a3b8', textDecorationLine: 'line-through' } : { color: '#0f172a' }}>
                {formatPeso(row.amount_centavos)}
            </Text>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** A payment's receipt: the status, the amount and its details; Open the Slip for the cashier. */
function ReceiptSheet({ row, canOpenSlip, onClose }: { row: PaymentRow | null; canOpenSlip: boolean; onClose: () => void }) {
    // Keep the last payment while the panel slides away.
    const [shown, setShown] = useState<PaymentRow | null>(row);

    if (row !== null && row !== shown) {
        setShown(row);
    }

    const payment = row ?? shown;
    const tag = payment?.void
        ? { label: 'Voided', color: '#b91c1c', background: '#fee2e2' }
        : payment?.released
          ? { label: 'Released', color: '#047857', background: '#d1fae5' }
          : { label: 'Paid', color: '#1d4ed8', background: '#dbeafe' };
    const details: [string, string, boolean?][] = payment
        ? [
              ['Buyer', payment.buyer_name],
              ['Slip', `${payment.number ?? '—'} · ${payment.kind === 'order' ? 'Order' : 'Preorder'}`],
              ['Method', payment.method_label],
              ...(payment.method === 'cash'
                  ? ([
                        ['Amount received', formatPeso(payment.amount_received_centavos)],
                        ['Change', formatPeso(payment.change_centavos)],
                    ] as [string, string][])
                  : ([['GCash reference', payment.gcash_reference ?? '—']] as [string, string][])),
              ['Recorded by', payment.cashier ?? '—'],
              ['Date', formatDateTime(payment.paid_at)],
              ...(payment.void
                  ? ([
                        ['Voided by', `${payment.voided_by ?? '—'} · ${formatDateTime(payment.voided_at)}`, true],
                        ['Reason', payment.void_reason ?? '—', true],
                    ] as [string, string, boolean][])
                  : []),
          ]
        : [];
    const canOpen = canOpenSlip && payment !== null && !payment.void && payment.number !== null;

    return (
        <BottomSheet
            plain
            open={row !== null}
            onClose={onClose}
            title={payment ? paymentReference(payment) : ''}
            footer={
                canOpen ? (
                    <Pressable
                        onPress={() => {
                            const code = payment?.number ?? '';
                            onClose();
                            // Open the slip once the panel has slid away: opening it while the panel
                            // closes left this page not answering taps on the way back.
                            setTimeout(() => router.push({ pathname: '/cashier-slip', params: { code } }), 350);
                        }}
                        accessibilityRole="button"
                        className="h-12 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white active:bg-slate-50"
                    >
                        <ReceiptText size={18} color={NAVY} />
                        <Text className="font-sans-bold text-[15px]" style={{ color: NAVY }}>
                            Open the Slip
                        </Text>
                    </Pressable>
                ) : (
                    <Text className="pb-1 text-center font-sans text-[12.5px] text-slate-500">
                        {payment?.void ? 'Not counted in the totals.' : 'The buyer has the official receipt.'}
                    </Text>
                )
            }
        >
            {payment && (
                <View>
                    <View className="flex-row items-center gap-2">
                        <View className="rounded-full px-2.5 py-0.5" style={{ backgroundColor: tag.background }}>
                            <Text className="font-sans-bold text-xs" style={{ color: tag.color }}>
                                {tag.label}
                            </Text>
                        </View>
                        {payment.is_staff && <StaffTag />}
                    </View>
                    <Text className="mt-2 font-sans-bold text-[30px]" style={payment.void ? { color: '#94a3b8', textDecorationLine: 'line-through' } : { color: '#0f172a' }}>
                        {formatPeso(payment.amount_centavos)}
                    </Text>
                    <View className="mt-3 rounded-2xl border border-slate-200">
                        {details.map(([label, value, red], index) => (
                            <View key={label} className={`flex-row justify-between gap-4 px-3.5 py-2.5 ${index === 0 ? '' : 'border-t border-slate-100'}`}>
                                <Text className="font-sans text-[13.5px] text-slate-500">{label}</Text>
                                <Text className="flex-1 text-right font-sans-bold text-[13.5px]" style={{ color: red ? '#b91c1c' : '#0f172a' }}>
                                    {value}
                                </Text>
                            </View>
                        ))}
                    </View>
                </View>
            )}
        </BottomSheet>
    );
}

/** Choose Dates: From and To (YYYY-MM-DD), at most one year, not after today. */
function DatesSheet({ open, filters, onClose, onShow }: { open: boolean; filters: PaymentFilters; onClose: () => void; onShow: (from: string, to: string) => void }) {
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [wasOpen, setWasOpen] = useState(open);

    // Each opening starts from the days shown, if any.
    if (open !== wasOpen) {
        setWasOpen(open);

        if (open) {
            setFrom(filters.period === 'custom' ? filters.date_from : '');
            setTo(filters.period === 'custom' ? filters.date_to : '');
            setError(null);
        }
    }

    const submit = (): void => {
        const problem = datesProblem(from.trim(), to.trim());
        setError(problem);

        if (problem === null) {
            onShow(from.trim(), to.trim());
        }
    };

    return (
        <BottomSheet
            plain
            open={open}
            onClose={onClose}
            title="Choose Dates"
            subtitle="Up to one year, not after today."
            footer={<SheetButton label="Show These Dates" enabled={from.trim().length === 10 && to.trim().length === 10} error={error} onPress={submit} />}
        >
            <View className="flex-row gap-2.5">
                <DateField label="From" value={from} onChange={(value) => {
                    setFrom(value);
                    setError(null);
                }} example="2026-11-01" />
                <DateField label="To" value={to} onChange={(value) => {
                    setTo(value);
                    setError(null);
                }} example="2026-11-30" />
            </View>
        </BottomSheet>
    );
}

function DateField({ label, value, onChange, example }: { label: string; value: string; onChange: (value: string) => void; example: string }) {
    return (
        <View className="flex-1">
            <Text className="mb-1.5 font-sans-bold text-[12.5px] text-slate-700">{label}</Text>
            <View className="h-12 flex-row items-center gap-2 rounded-xl border border-slate-200 bg-white" style={{ paddingHorizontal: 12 }}>
                <CalendarDays size={16} color="#94a3b8" />
                <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numbers-and-punctuation"
                    maxLength={10}
                    accessibilityLabel={`${label} date, for example ${example}`}
                    className="h-12 flex-1 font-sans-semibold text-[15px] text-slate-900"
                />
            </View>
            <Text className="mt-1 font-sans text-[11.5px] text-slate-400">e.g. {example}</Text>
        </View>
    );
}

/** Nothing to list: a soft circle, the title, one line and maybe a button. */
function Empty({ icon: Icon, title, line, action }: { icon: LucideIcon; title: string; line: string; action?: { label: string; onPress: () => void } }) {
    return (
        <View className="items-center px-6 pt-8">
            <View className="h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: '#e0e7ff' }}>
                <Icon size={28} color={NAVY} strokeWidth={2.2} />
            </View>
            <Text className="mt-3 text-center font-sans-bold text-[17px] text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text>
            {action && (
                <Pressable
                    onPress={action.onPress}
                    accessibilityRole="button"
                    className="mt-4 h-[44px] w-[190px] items-center justify-center rounded-2xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <Text className="font-sans-bold text-[15px] text-white">{action.label}</Text>
                </Pressable>
            )}
        </View>
    );
}
