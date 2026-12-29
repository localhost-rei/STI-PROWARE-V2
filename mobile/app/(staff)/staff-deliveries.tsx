import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Boxes, ChevronRight, PackagePlus, Search, SearchX, Truck, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { formatDate, formatUnits } from '@/lib/format';
import type { RecordedDelivery, WaitingOrder } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** Rows shown at a time; Show more adds as many again. */
const STEP = 5;

type Show = 'waiting' | 'recorded';

/** The two cards in the navy top. */
const CARDS: { value: Show; label: string; empty: { icon: LucideIcon; title: string; line: string } }[] = [
    {
        value: 'waiting',
        label: 'Waiting for Delivery',
        empty: { icon: Boxes, title: 'Nothing is waiting for delivery', line: 'eStore orders show here once uploaded, until everything arrives.' },
    },
    {
        value: 'recorded',
        label: 'Deliveries Recorded',
        empty: { icon: Truck, title: 'No deliveries recorded yet', line: 'Deliveries show here once they are stocked in.' },
    },
];

/**
 * Stock In on the Specialist's phone (new look, 29 Dec 2026, the user's pick
 * "B", Stock In kept at the bottom): the navy top with Back, the search
 * (Order #, SI # or DR #) and two cards that choose the list. Waiting for
 * Delivery lists the eStore orders still to arrive, oldest first, with how
 * much came in; tapping one opens Stock In for it. Deliveries Recorded lists
 * what arrived, under the day it arrived. 5 at a time, then Show more.
 */
export default function StaffDeliveriesScreen() {
    const insets = useSafeAreaInsets();
    const [show, setShow] = useState<Show>('waiting');
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [shown, setShown] = useState(STEP);
    const [refreshing, setRefreshing] = useState(false);
    /** Each list's full count (without a search), for the cards. */
    const [totals, setTotals] = useState<Record<Show, number | undefined>>({ waiting: undefined, recorded: undefined });
    const list = useRef<ScrollView>(null);

    // Search after a short pause in typing.
    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim().replace(/^#/, '')), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    // The search applies to the chosen card's list only.
    const searchFor = (card: Show): string => (show === card && search !== '' ? `?search=${encodeURIComponent(search)}` : '');
    const waiting = usePagedList<WaitingOrder, { total: number }>(`/specialist/deliveries/waiting-orders${searchFor('waiting')}`);
    const recorded = usePagedList<RecordedDelivery, { total: number }>(`/specialist/deliveries${searchFor('recorded')}`);
    const reloadWaiting = waiting.reload;
    const reloadRecorded = recorded.reload;

    const waitingSearched = searchFor('waiting') !== '';
    const recordedSearched = searchFor('recorded') !== '';
    const waitingTotal = waiting.extra?.total;
    const recordedTotal = recorded.extra?.total;

    useEffect(() => {
        if (!waitingSearched && waitingTotal !== undefined) {
            setTotals((current) => ({ ...current, waiting: waitingTotal }));
        }
    }, [waitingSearched, waitingTotal]);

    useEffect(() => {
        if (!recordedSearched && recordedTotal !== undefined) {
            setTotals((current) => ({ ...current, recorded: recordedTotal }));
        }
    }, [recordedSearched, recordedTotal]);

    // Another card or search starts again at the top, with the first 5.
    useEffect(() => {
        setShown(STEP);
        list.current?.scrollTo({ y: 0, animated: false });
    }, [show, search]);

    // A new search loads again, and so does coming back here (after a Stock In).
    useFocusEffect(
        useCallback(() => {
            void reloadWaiting();
        }, [reloadWaiting]),
    );
    useFocusEffect(
        useCallback(() => {
            void reloadRecorded();
        }, [reloadRecorded]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await Promise.all([reloadWaiting(), reloadRecorded()]);
        setRefreshing(false);
    };

    const chosen = show === 'waiting' ? waiting : recorded;
    const rowCount = chosen.items?.length ?? 0;
    const total = chosen.extra?.total ?? 0;
    const firstLoad = chosen.items === null;
    const card = CARDS.find((option) => option.value === show) ?? CARDS[0];

    const showMore = (): void => {
        if (shown + STEP > rowCount) {
            void chosen.loadMore();
        }

        setShown((current) => current + STEP);
    };

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back and the title, the search, then the two cards. */}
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
                    <Text className="font-sans-bold text-[22px] text-white">Stock In</Text>
                </View>

                <View className="mt-3.5 h-[50px] flex-row items-center gap-2.5 rounded-[14px] bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={searchText}
                        onChangeText={setSearchText}
                        maxLength={40}
                        placeholder="Order #, SI # or DR #"
                        placeholderTextColor="#94a3b8"
                        autoCorrect={false}
                        autoCapitalize="none"
                        returnKeyType="search"
                        accessibilityLabel="Search by Order #, SI # or DR #"
                        className="h-[50px] flex-1 font-sans-semibold text-[15.5px] text-slate-900"
                    />
                    {searchText !== '' && (
                        <Pressable
                            onPress={() => setSearchText('')}
                            accessibilityRole="button"
                            accessibilityLabel="Clear the search"
                            hitSlop={8}
                            className="h-[26px] w-[26px] items-center justify-center rounded-full bg-slate-200 active:bg-slate-300"
                        >
                            <X size={15} color="#475569" />
                        </Pressable>
                    )}
                </View>

                <View className="mt-3.5 flex-row gap-2.5">
                    {CARDS.map((option) => {
                        const isChosen = option.value === show;
                        const count = totals[option.value];

                        return (
                            <Pressable
                                key={option.value}
                                onPress={() => setShow(option.value)}
                                accessibilityRole="button"
                                accessibilityState={{ selected: isChosen }}
                                accessibilityLabel={`${option.label}, ${count ?? 'loading'}`}
                                className="flex-1 rounded-2xl px-3.5 py-2.5 active:opacity-80"
                                style={{
                                    backgroundColor: isChosen ? '#ffffff' : 'rgba(255,255,255,0.10)',
                                    borderWidth: 1,
                                    borderColor: isChosen ? '#ffffff' : 'rgba(255,255,255,0.18)',
                                }}
                            >
                                <Text
                                    className="font-sans-bold text-[26px]"
                                    style={{ color: count === undefined ? (isChosen ? '#cbd5e1' : 'rgba(255,255,255,0.25)') : isChosen ? NAVY : YELLOW }}
                                >
                                    {count === undefined ? '–' : count.toLocaleString('en-PH')}
                                </Text>
                                <Text numberOfLines={1} className="font-sans-bold text-sm" style={{ color: isChosen ? NAVY : '#e2e8f0' }}>
                                    {option.label}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>
            </View>

            <ScrollView
                ref={list}
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 12 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {chosen.error ? <LoadError message={chosen.error} onRetry={chosen.reload} compact={!firstLoad} /> : null}

                {firstLoad ? (
                    chosen.error ? null : (
                        <SkeletonCards />
                    )
                ) : rowCount === 0 ? (
                    search !== '' ? (
                        <Empty icon={SearchX} title={`No orders match "${search}"`} line={`Nothing in ${card.label} matches. Try the other card.`} />
                    ) : (
                        <Empty icon={card.empty.icon} title={card.empty.title} line={card.empty.line} />
                    )
                ) : (
                    <View className="gap-3" style={{ opacity: chosen.loading && !refreshing ? 0.6 : 1 }}>
                        {show === 'waiting' ? (
                            (waiting.items ?? []).slice(0, shown).map((order) => <WaitingCard key={order.id} order={order} />)
                        ) : (
                            <RecordedByDay deliveries={(recorded.items ?? []).slice(0, shown)} />
                        )}
                        {shown < total && (
                            <Pressable
                                onPress={showMore}
                                disabled={chosen.loadingMore}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: chosen.loadingMore, busy: chosen.loadingMore }}
                                className="h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                            >
                                {chosen.loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                                <Text className="font-sans-bold text-sm text-slate-700">
                                    {chosen.loadingMore
                                        ? 'Loading…'
                                        : `Show more (${Math.min(shown, rowCount).toLocaleString('en-PH')} of ${total.toLocaleString('en-PH')})`}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </ScrollView>

            {/* Stock In stays at the bottom, as on the School Admin's page. */}
            <View className="border-t border-slate-200 bg-white px-3.5 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
                <Pressable
                    onPress={() => router.push('/record-delivery')}
                    accessibilityRole="button"
                    accessibilityLabel="Stock In: record a delivery"
                    className="h-[52px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <PackagePlus size={20} color="#ffffff" strokeWidth={2.2} />
                    <Text className="font-sans-bold text-base text-white">Stock In</Text>
                </Pressable>
            </View>
        </View>
    );
}

/** One order still waiting: its Order #, how many pieces came in, when it was ordered, and a bar. Tap to Stock In for it. */
function WaitingCard({ order }: { order: WaitingOrder }) {
    const percent = Math.max(0, Math.min(100, order.percent_received));
    const items = `${order.items_count} ${order.items_count === 1 ? 'item' : 'items'}`;
    const number = order.order_number ? `Order #${order.order_number}` : 'No Order #';

    return (
        <Pressable
            onPress={() => router.push({ pathname: '/record-delivery-order', params: { id: String(order.id) } })}
            accessibilityRole="button"
            accessibilityLabel={`${number}, ${order.quantity_received_total} of ${order.quantity_ordered_total} pieces arrived. Stock In.`}
            className="rounded-[18px] border border-slate-200 bg-white px-4 py-3.5 active:bg-slate-50"
        >
            <View className="flex-row items-center justify-between gap-2">
                <Text numberOfLines={1} className="shrink font-sans-bold text-[17px] text-slate-900">
                    {number}
                </Text>
                <Text className="font-sans-bold text-[15px] text-slate-900">
                    {order.quantity_received_total.toLocaleString('en-PH')} of {formatUnits(order.quantity_ordered_total, 'Piece')}
                </Text>
            </View>
            <View className="mt-1 flex-row items-center justify-between gap-2">
                <Text numberOfLines={1} className="shrink font-sans text-[13.5px] text-slate-500">
                    Ordered {formatDate(order.date_ordered)} · {items}
                </Text>
                <Text className="font-sans-semibold text-[13.5px] text-slate-500">{percent}%</Text>
            </View>
            <View className="mt-2.5 flex-row items-center gap-2">
                <View className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <View className="h-2 rounded-full" style={{ width: `${percent}%`, backgroundColor: NAVY }} />
                </View>
                <ChevronRight size={18} color="#94a3b8" />
            </View>
        </Pressable>
    );
}

/** The deliveries already recorded, each day once above its deliveries, newest first. */
function RecordedByDay({ deliveries }: { deliveries: RecordedDelivery[] }) {
    const days: { day: string; deliveries: RecordedDelivery[] }[] = [];

    for (const delivery of deliveries) {
        const last = days[days.length - 1];

        if (last && last.day === delivery.received_on) {
            last.deliveries.push(delivery);
        } else {
            days.push({ day: delivery.received_on, deliveries: [delivery] });
        }
    }

    return (
        <>
            {days.map((group) => (
                <View key={group.day} className="gap-2.5">
                    <Text className="px-0.5 pt-1 font-sans-bold text-[13px] uppercase tracking-wide text-slate-500">{formatDate(group.day)}</Text>
                    {group.deliveries.map((delivery) => (
                        <RecordedCard key={delivery.id} delivery={delivery} />
                    ))}
                </View>
            ))}
        </>
    );
}

/** One delivery: the order it was for, its SI # and DR #, the pieces added to stock and how many items. */
function RecordedCard({ delivery }: { delivery: RecordedDelivery }) {
    const papers = [
        delivery.sales_invoice_number ? `SI ${delivery.sales_invoice_number}` : null,
        delivery.delivery_receipt_number ? `DR ${delivery.delivery_receipt_number}` : null,
    ].filter(Boolean);
    const orders = delivery.order_numbers.length > 0 ? `Order #${delivery.order_numbers.join(', #')}` : 'No Order #';
    const items = `${delivery.items_count} ${delivery.items_count === 1 ? 'item' : 'items'}`;

    return (
        <View
            accessible
            accessibilityLabel={`${orders}, ${formatUnits(delivery.pieces_added_to_stock, 'Piece')} added to stock, ${items}`}
            className="flex-row items-center gap-3 rounded-[18px] border border-slate-200 bg-white px-4 py-3.5"
        >
            <View className="flex-1">
                <View className="flex-row flex-wrap items-center gap-2">
                    <Text numberOfLines={1} className="font-sans-bold text-[16px] text-slate-900">
                        {orders}
                    </Text>
                    {delivery.items_not_in_stock > 0 && (
                        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: '#fef3c7' }}>
                            <Text className="font-sans-bold text-[12px]" style={{ color: '#b45309' }}>
                                {delivery.items_not_in_stock} not in stock yet
                            </Text>
                        </View>
                    )}
                </View>
                <Text numberOfLines={1} className="mt-0.5 font-sans text-[13.5px] text-slate-500">
                    {papers.length > 0 ? papers.join(' · ') : 'No SI # or DR #'}
                </Text>
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-[15px] text-emerald-700">+{formatUnits(delivery.pieces_added_to_stock, 'Piece')}</Text>
                <Text className="font-sans text-[13.5px] text-slate-500">{items}</Text>
            </View>
        </View>
    );
}

/** Nothing to list: a soft circle, the title and one line. */
function Empty({ icon: Icon, title, line }: { icon: LucideIcon; title: string; line: string }) {
    return (
        <View className="items-center px-6 pt-10">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-slate-200">
                <Icon size={28} color="#475569" strokeWidth={2.2} />
            </View>
            <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-[15px] leading-5 text-slate-500">{line}</Text>
        </View>
    );
}
