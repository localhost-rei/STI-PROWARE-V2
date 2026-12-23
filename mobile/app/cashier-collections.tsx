import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, Wallet } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigFigure, SmallFigure } from '@/components/FigureCards';
import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { CARD_FILTERS, chosenCard, DatesSheet, EmptyState, onlyWords, PeriodChips } from '@/components/PaymentFilterParts';
import type { FigureCard } from '@/components/PaymentFilterParts';
import { paymentQuery } from '@/components/PaymentPeriodPicker';
import UnderlineTabs from '@/components/UnderlineTabs';
import { loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatPeso, receiptCount } from '@/lib/format';
import type { CollectionRow, PaymentFilters, PaymentTotals } from '@/lib/types';

const NAVY = '#0b1f4d';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type CollectionsAnswer = { totals: PaymentTotals; cards: PaymentTotals; rows: CollectionRow[]; filters: PaymentFilters };

const START: PaymentFilters = { period: 'all', date_from: '', date_to: '', method: '', type: '', status: '', search: '', group: 'day' };

/** The heading over the rows' amounts, for each card. */
const AMOUNT_HEADING: Record<FigureCard, string> = {
    total: 'TOTAL COLLECTED',
    cash: 'CASH COLLECTED',
    gcash: 'GCASH COLLECTED',
    void: 'AMOUNT VOIDED',
};

/**
 * Collections on the phone (new look, 23 Dec 2026, the user's design A):
 * the money collected, All Time first like the website's Collection Report.
 * By Day | By Month tabs; Today / This Week / This Month / All Time and a
 * calendar button for chosen days; the navy figure cards (Total collected
 * big; Cash, GCash, Voided small) choose what the rows show; one row per day
 * or month, the latest first. Tapping a row opens Payment History for its
 * days. The daily report and the Excel download stay on the website. The
 * School Admin views it too.
 */
export default function CashierCollectionsScreen() {
    const insets = useSafeAreaInsets();
    const { request, user } = useAuth();
    const [filters, setFilters] = useState<PaymentFilters>(START);
    const [answer, setAnswer] = useState<CollectionsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [choosingDates, setChoosingDates] = useState(false);
    const latest = useRef(0);

    const load = useCallback(
        async (next: PaymentFilters): Promise<void> => {
            const requestNumber = ++latest.current;
            setFilters(next);
            setLoading(true);

            try {
                const result = await request<CollectionsAnswer>(`/cashier/collections?${paymentQuery(next)}`);

                if (requestNumber === latest.current) {
                    setAnswer(result);
                    setFilters(result.filters);
                    setError(null);
                }
            } catch (caught) {
                if (requestNumber === latest.current) {
                    setError(loadErrorMessage(caught, 'The collections could not be loaded.'));
                }
            } finally {
                if (requestNumber === latest.current) {
                    setLoading(false);
                }
            }
        },
        [request],
    );

    useEffect(() => {
        void load(START);
    }, [load]);

    const show = (next: Partial<PaymentFilters>): void => void load({ ...filters, ...next });

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load(filters);
        setRefreshing(false);
    };

    const card = chosenCard(filters);
    const cards = answer?.cards;
    const rows = answer?.rows ?? null;
    const byMonth = filters.group === 'month';
    const onlyLabel = onlyWords(card);

    /** Payment History for a row's days (a month kept inside the period), with the chosen card. */
    const openRow = (row: CollectionRow): void => {
        let from = row.period;
        let to = row.period;

        if (byMonth) {
            const [year, month] = row.period.split('-').map(Number);
            const first = `${row.period}-01`;
            const last = `${row.period}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
            from = filters.date_from !== '' && filters.date_from > first ? filters.date_from : first;
            to = filters.date_to !== '' && filters.date_to < last ? filters.date_to : last;
        }

        router.push({ pathname: '/cashier-history', params: { period: 'custom', date_from: from, date_to: to, method: filters.method, status: filters.status } });
    };

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back and the title. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace(user?.role === 'school_admin' ? '/admin-payments' : '/cashier'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="flex-1">
                        <Text className="font-sans-bold text-xl text-white">Collections</Text>
                        <Text className="font-sans text-xs text-slate-300">The money collected, by day or by month</Text>
                    </View>
                </View>
            </View>

            <UnderlineTabs
                tabs={[
                    { key: 'day', label: 'By Day', count: undefined },
                    { key: 'month', label: 'By Month', count: undefined },
                ]}
                chosen={filters.group}
                onChoose={(group) => show({ group })}
            />

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 12 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                <PeriodChips filters={filters} onChoose={(period) => show({ period, date_from: '', date_to: '' })} onCalendar={() => setChoosingDates(true)} />

                {/* The period's figures in navy cards; a tapped card keeps only its payments in the rows (yellow outline = shown). */}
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
                    onlyLabel !== null ? (
                        <EmptyState icon={Wallet} title="No payments to show" line={`No ${onlyLabel} payments in this period.`} />
                    ) : filters.period === 'today' ? (
                        <EmptyState icon={Wallet} title="No payments today" line="Money collected today appears here." />
                    ) : (
                        <EmptyState icon={Wallet} title="No payments in this period" line="Choose another period, or All Time." />
                    )
                ) : (
                    <View style={{ opacity: loading ? 0.6 : 1 }}>
                        <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                            <View className="flex-row justify-between px-3.5 py-2.5">
                                <Text className="font-sans-bold text-xs text-slate-500">{byMonth ? 'MONTH' : 'DAY'}</Text>
                                <Text className="font-sans-bold text-xs text-slate-500">{AMOUNT_HEADING[card]}</Text>
                            </View>
                            {rows.map((row) => (
                                <CollectionRowItem key={row.period} row={row} card={card} byMonth={byMonth} onPress={() => openRow(row)} />
                            ))}
                        </View>
                        {onlyLabel !== null && (
                            <Text className="mt-2.5 text-center font-sans text-[12.5px] text-slate-500">Showing only {onlyLabel} payments. Tap Total collected for all.</Text>
                        )}
                    </View>
                )}
            </ScrollView>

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

/** One day or month: its name, how many payments, the amount of the chosen card; voided ones tagged. */
function CollectionRowItem({ row, card, byMonth, onPress }: { row: CollectionRow; card: FigureCard; byMonth: boolean; onPress: () => void }) {
    const [year, month, day] = row.period.split('-').map(Number);
    const title = byMonth ? row.label : formatDate(row.period);
    const weekday = byMonth ? '' : `${WEEKDAYS[new Date(year, month - 1, day).getDay()]} · `;
    const voided = card === 'void';
    const detail = voided
        ? `${weekday}${row.void_count} voided`
        : `${weekday}${receiptCount(row.count)}${card === 'cash' ? ' in cash' : card === 'gcash' ? ' in GCash' : ''}`;
    const amount = voided ? row.void_centavos : row.total_centavos;

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${detail}, ${formatPeso(amount)}. Open these payments in Payment History.`}
            className="flex-row items-center gap-2.5 border-t border-slate-100 px-3.5 py-3 active:bg-slate-50"
        >
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-sm text-slate-900">{title}</Text>
                <Text numberOfLines={1} className="font-sans text-[12.5px] text-slate-500">
                    {detail}
                </Text>
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-[14.5px]" style={{ color: voided ? '#b91c1c' : '#0f172a' }}>
                    {formatPeso(amount)}
                </Text>
                {card === 'total' && row.void_count > 0 && (
                    <View className="mt-0.5 rounded-full px-2 py-px" style={{ backgroundColor: '#fef2f2' }}>
                        <Text className="font-sans-bold text-[11.5px]" style={{ color: '#b91c1c' }}>
                            {row.void_count} voided
                        </Text>
                    </View>
                )}
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}
