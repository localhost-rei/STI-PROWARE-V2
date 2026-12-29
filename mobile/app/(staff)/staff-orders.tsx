import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Inbox, ScanLine, Search, SearchX, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { useAuth } from '@/lib/auth';
import { formatPeso } from '@/lib/format';
import type { SpecialistOrder, SpecialistOrderCounts } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** Orders shown at a time; Show more adds as many again. */
const STEP = 5;

type Show = 'paid' | 'placed' | 'picked_up' | 'cancelled';

/** The four cards in the navy top, as on the website's Orders page. */
const CARDS: { value: Show; label: string; empty: { title: string; line: string } }[] = [
    { value: 'paid', label: 'Ready to Release', empty: { title: 'No orders to release', line: 'Orders paid at the cashier show here.' } },
    {
        value: 'placed',
        label: 'Waiting for Payment',
        empty: { title: 'No orders waiting for payment', line: 'New orders show here until the cashier records the payment.' },
    },
    { value: 'picked_up', label: 'Released', empty: { title: 'No released orders yet', line: 'Orders show here once their items are released.' } },
    {
        value: 'cancelled',
        label: 'Cancelled',
        empty: { title: 'No cancelled orders', line: 'Orders cancelled by the buyer or not paid in time show here.' },
    },
];

/** The tag on each order: green Paid, amber Waiting, grey Released, red Cancelled (the user's pick, 29 Dec 2026). */
const TAGS: Record<SpecialistOrder['status'], { label: string; box: string; text: string }> = {
    paid: { label: 'Paid', box: '#dcfce7', text: '#15803d' },
    placed: { label: 'Waiting', box: '#fef3c7', text: '#b45309' },
    picked_up: { label: 'Released', box: '#e2e8f0', text: '#334155' },
    cancelled: { label: 'Cancelled', box: '#fee2e2', text: '#b91c1c' },
};

/** A slip number typed in full (PW-0151, PR-0054). */
const SLIP_NUMBER = /^(PW|PR)-\d+$/i;

/**
 * Students' orders on the Specialist's phone (new look, 29 Dec 2026, the
 * user's pick "B cards + C order cards"): the navy top with Back, the search
 * (Order #, OR# or name) and the yellow Scan, then four cards that choose
 * the list (Ready to Release first), then the orders 5 at a time.
 * Typing searches the chosen list; Enter on a full slip number opens its
 * slip result. Tapping an order opens it.
 */
export default function StaffOrdersScreen() {
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [show, setShow] = useState<Show>('paid');
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [shown, setShown] = useState(STEP);
    const [refreshing, setRefreshing] = useState(false);
    const [opening, setOpening] = useState(false);
    const list = useRef<ScrollView>(null);

    // Search after a short pause in typing.
    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim()), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    const query = new URLSearchParams({ show });

    if (search !== '') {
        query.set('search', search);
    }

    const orders = usePagedList<SpecialistOrder, { counts: SpecialistOrderCounts; total: number }>(`/specialist/orders?${query.toString()}`);
    const { reload } = orders;
    const counts = orders.extra?.counts;
    const total = orders.extra?.total ?? 0;
    const rows = orders.items ?? [];

    // Another card or search starts again at the top, with the first 5.
    useEffect(() => {
        setShown(STEP);
        list.current?.scrollTo({ y: 0, animated: false });
    }, [show, search]);

    // A new card or search loads again, and so does coming back here.
    useFocusEffect(
        useCallback(() => {
            void reload();
        }, [reload]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await reload();
        setRefreshing(false);
    };

    const showMore = (): void => {
        if (shown + STEP > rows.length) {
            void orders.loadMore();
        }

        setShown((current) => current + STEP);
    };

    /** Enter: a full slip number (or the one order of a typed OR#) opens its slip result. */
    const openTyped = async (): Promise<void> => {
        const typed = searchText.trim();

        if (typed === '' || opening) {
            return;
        }

        if (SLIP_NUMBER.test(typed)) {
            setOpening(true);

            try {
                await request(`/specialist/slips/${encodeURIComponent(typed)}`);
                router.push({ pathname: '/slip-check', params: { code: typed.toUpperCase() } });
            } catch (caught) {
                if (offlineAction(caught, openTyped)) {
                    return;
                }

                // Not a slip: the list below says nothing matches.
            } finally {
                setOpening(false);
            }

            return;
        }

        const byOrNumber = rows.filter((order) => order.or_number === typed);

        if (byOrNumber.length === 1 && byOrNumber[0].number) {
            router.push({ pathname: '/slip-check', params: { code: byOrNumber[0].number } });
        }
    };

    const card = CARDS.find((option) => option.value === show) ?? CARDS[0];
    const visible = rows.slice(0, shown);
    const firstLoad = orders.items === null;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back and the title, the search and Scan, then the four cards. */}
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
                    <Text className="font-sans-bold text-[22px] text-white">Orders</Text>
                </View>

                <View className="mt-3.5 flex-row gap-2.5">
                    <View className="h-[50px] flex-1 flex-row items-center gap-2.5 rounded-[14px] bg-white px-3.5">
                        <Search size={19} color="#94a3b8" />
                        <TextInput
                            value={searchText}
                            onChangeText={setSearchText}
                            onSubmitEditing={() => void openTyped()}
                            maxLength={120}
                            placeholder="Order #, OR# or name"
                            placeholderTextColor="#94a3b8"
                            autoCorrect={false}
                            autoCapitalize="none"
                            returnKeyType="search"
                            accessibilityLabel="Search by Order #, OR# or name"
                            className="h-[50px] flex-1 font-sans-semibold text-[15.5px] text-slate-900"
                        />
                        {opening ? (
                            <ActivityIndicator size="small" color={NAVY} />
                        ) : (
                            searchText !== '' && (
                                <Pressable
                                    onPress={() => setSearchText('')}
                                    accessibilityRole="button"
                                    accessibilityLabel="Clear the search"
                                    hitSlop={8}
                                    className="h-[26px] w-[26px] items-center justify-center rounded-full bg-slate-200 active:bg-slate-300"
                                >
                                    <X size={15} color="#475569" />
                                </Pressable>
                            )
                        )}
                    </View>
                    <Pressable
                        onPress={() => router.push('/scan-slip')}
                        accessibilityRole="button"
                        accessibilityLabel="Scan a slip"
                        className="h-[50px] w-[50px] items-center justify-center rounded-[14px] active:opacity-80"
                        style={{ backgroundColor: YELLOW }}
                    >
                        <ScanLine size={22} color={NAVY} strokeWidth={2.3} />
                    </Pressable>
                </View>

                <View className="mt-3.5 flex-row flex-wrap gap-2.5">
                    {CARDS.map((option) => {
                        const chosen = option.value === show;
                        const count = counts?.[option.value];

                        return (
                            <Pressable
                                key={option.value}
                                onPress={() => setShow(option.value)}
                                accessibilityRole="button"
                                accessibilityState={{ selected: chosen }}
                                accessibilityLabel={`${option.label}, ${count ?? 'loading'}`}
                                className="rounded-2xl px-3.5 py-2.5 active:opacity-80"
                                style={{
                                    width: '48.5%',
                                    backgroundColor: chosen ? '#ffffff' : 'rgba(255,255,255,0.10)',
                                    borderWidth: 1,
                                    borderColor: chosen ? '#ffffff' : 'rgba(255,255,255,0.18)',
                                }}
                            >
                                <Text
                                    className="font-sans-bold text-[26px]"
                                    style={{ color: count === undefined ? (chosen ? '#cbd5e1' : 'rgba(255,255,255,0.25)') : chosen ? NAVY : YELLOW }}
                                >
                                    {count === undefined ? '–' : count.toLocaleString('en-PH')}
                                </Text>
                                <Text numberOfLines={1} className="font-sans-bold text-sm" style={{ color: chosen ? NAVY : '#e2e8f0' }}>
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
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 12 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {orders.error ? <LoadError message={orders.error} onRetry={reload} compact={!firstLoad} /> : null}

                {firstLoad ? (
                    orders.error ? null : (
                        <SkeletonCards />
                    )
                ) : rows.length === 0 ? (
                    search !== '' ? (
                        <Empty icon={SearchX} title={`No orders match "${search}"`} line={`Nothing in ${card.label} matches. Try another card.`} />
                    ) : (
                        <Empty icon={Inbox} title={card.empty.title} line={card.empty.line} />
                    )
                ) : (
                    <View className="gap-3" style={{ opacity: orders.loading && !refreshing ? 0.6 : 1 }}>
                        {visible.map((order) => (
                            <OrderCard key={order.id} order={order} />
                        ))}
                        {shown < total && (
                            <Pressable
                                onPress={showMore}
                                disabled={orders.loadingMore}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: orders.loadingMore, busy: orders.loadingMore }}
                                className="h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                            >
                                {orders.loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                                <Text className="font-sans-bold text-sm text-slate-700">
                                    {orders.loadingMore
                                        ? 'Loading…'
                                        : `Show more (${Math.min(shown, rows.length).toLocaleString('en-PH')} of ${total.toLocaleString('en-PH')})`}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}

/** "Nov 25" in the phone's time; the year only when it is not this year. */
function shortDay(value: string | null | undefined): string {
    if (!value) {
        return '—';
    }

    const date = new Date(value);

    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    });
}

/** "Nov 25, 11:25 AM" in the phone's time. */
function shortWhen(value: string | null | undefined): string {
    if (!value) {
        return '—';
    }

    const date = new Date(value);
    const hours = date.getHours() % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, '0');

    return `${shortDay(value)}, ${hours}:${minutes} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** When the order got to where it is: paid, placed, released or cancelled. */
function whenLine(order: SpecialistOrder): string {
    switch (order.status) {
        case 'paid':
            return shortWhen(order.paid_at);
        case 'placed':
            return `Placed ${shortDay(order.placed_at)}`;
        case 'picked_up':
            return shortWhen(order.picked_up_at);
        default:
            return shortWhen(order.cancelled_at);
    }
}

/** One order: number and tag, the buyer (and why it was cancelled), then items, date and amount. Tap to open it. */
function OrderCard({ order }: { order: SpecialistOrder }) {
    const tag = order.expired ? { ...TAGS.cancelled, label: 'Expired' } : TAGS[order.status];
    const itemCount = order.items.length;
    const reason = order.status === 'cancelled' ? (order.expired ? 'Not paid in time' : order.cancel_reason) : null;

    return (
        <Pressable
            onPress={() => router.push(`/staff-order/${order.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Order ${order.number ?? ''} for ${order.student_name}, ${tag.label}, ${formatPeso(order.total_centavos)}. Open it.`}
            className="rounded-[18px] border border-slate-200 bg-white px-4 py-3.5 active:bg-slate-50"
        >
            <View className="flex-row items-center justify-between gap-2">
                <Text className="font-sans-bold text-[17px] text-slate-900">{order.number}</Text>
                <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: tag.box }}>
                    <Text className="font-sans-bold text-[13px]" style={{ color: tag.text }}>
                        {tag.label}
                    </Text>
                </View>
            </View>
            <Text numberOfLines={1} className="mt-1.5 font-sans text-[15px] text-slate-700">
                {order.student_name}
            </Text>
            {reason ? (
                <Text numberOfLines={1} className="mt-0.5 font-sans text-sm text-red-700">
                    {reason}
                </Text>
            ) : null}
            <View className="mt-2 flex-row items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <Text numberOfLines={1} className="shrink font-sans text-[13.5px] text-slate-500">
                    {itemCount} {itemCount === 1 ? 'item' : 'items'} · {whenLine(order)}
                </Text>
                <Text className="font-sans-bold text-[16.5px] text-slate-900">{formatPeso(order.total_centavos)}</Text>
            </View>
        </Pressable>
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
