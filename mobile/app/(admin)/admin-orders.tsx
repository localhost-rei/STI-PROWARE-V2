import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, Package, Search, SearchX, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import PurchaseOrderSheet, { DELIVERY_TABS } from '@/components/PurchaseOrderSheet';
import UnderlineTabs from '@/components/UnderlineTabs';
import { loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { AdminDeliveryTab, AdminOrderRow, AdminOverview } from '@/lib/types';

const NAVY = '#0b1f4d';

/** Short tab names, so the three fit across the phone. */
const tabLabel: Record<AdminDeliveryTab, string> = { coming: 'Awaiting', ongoing: 'Partially Received', completed: 'Completed' };

const emptyText: Record<AdminDeliveryTab, { title: string; line: string }> = {
    coming: {
        title: 'No order is awaiting delivery',
        line: 'An order shows here as soon as the Specialist uploads it, until its first items arrive.',
    },
    ongoing: {
        title: 'No order is partially received',
        line: 'An order shows here once its first items arrive, until the rest arrive.',
    },
    completed: {
        title: 'No order is completed yet',
        line: 'An order shows here once everything arrived, or when the Specialist closes it with some items missing.',
    },
};

/**
 * The eStore orders the Specialist uploaded, on the School Admin's phone
 * (new look, 27 Dec 2026, the user's choice "C, tabs, short rows"): the
 * navy top has Back and the search by Order #; Awaiting | Partially
 * Received | Completed tabs with their counts (they follow the search);
 * short rows, 5 at a time with Show more. Tapping a row opens its details
 * with Remind Specialist when it is late. A notice about an order opens it here.
 */
export default function AdminOrdersScreen() {
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const params = useLocalSearchParams<{ tab?: string; view?: string }>();
    const [tab, setTab] = useState<AdminDeliveryTab>(
        DELIVERY_TABS.some((option) => option.value === params.tab) ? (params.tab as AdminDeliveryTab) : 'ongoing',
    );
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [answer, setAnswer] = useState<AdminOverview['deliveries'] | null>(null);
    const [rows, setRows] = useState<AdminOrderRow[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [viewing, setViewing] = useState<number | null>(null);
    const latest = useRef(0);

    // A tab or a notice chosen from elsewhere (the Dashboard, Notifications).
    useEffect(() => {
        if (DELIVERY_TABS.some((option) => option.value === params.tab)) {
            setTab(params.tab as AdminDeliveryTab);
        }

        const view = Number(params.view);

        if (Number.isInteger(view) && view > 0) {
            setViewing(view);
        }
    }, [params.tab, params.view]);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim().replace(/^#/, '')), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    const load = useCallback(
        async (page = 1): Promise<void> => {
            const call = ++latest.current;

            if (page > 1) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }

            try {
                const query = new URLSearchParams({ tab, page: String(page) });

                if (search !== '') {
                    query.set('search', search);
                }

                const result = await request<AdminOverview>(`/admin/overview?${query.toString()}`);

                if (call === latest.current) {
                    setAnswer(result.deliveries);
                    setRows((current) => (page === 1 ? result.deliveries.orders.data : [...current, ...result.deliveries.orders.data]));
                    setError(null);
                }
            } catch (caught) {
                if (call === latest.current) {
                    setError(loadErrorMessage(caught, 'The eStore orders could not be loaded.'));
                }
            } finally {
                if (call === latest.current) {
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        },
        [request, search, tab],
    );

    useFocusEffect(
        useCallback(() => {
            void load(1);
        }, [load]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load(1);
        setRefreshing(false);
    };

    const counts = answer?.counts;
    const orders = answer?.orders;
    const otherTabs = counts ? DELIVERY_TABS.filter((option) => option.value !== tab && counts[option.value] > 0) : [];
    const shownTab = answer?.tab === tab;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back, the title and the search. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin-home'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="flex-1">
                        <Text className="font-sans-bold text-xl text-white">eStore Orders</Text>
                        <Text className="font-sans text-xs text-slate-300">Every order uploaded, by what has arrived</Text>
                    </View>
                </View>
                <View className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={searchText}
                        onChangeText={setSearchText}
                        maxLength={40}
                        placeholder="Type the Order #"
                        placeholderTextColor="#94a3b8"
                        keyboardType="number-pad"
                        autoCorrect={false}
                        accessibilityLabel="Search by Order #"
                        className="h-12 flex-1 font-sans-semibold text-[15px] text-slate-900"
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
            </View>

            <UnderlineTabs
                tabs={DELIVERY_TABS.map((option) => ({ key: option.value, label: tabLabel[option.value], count: counts?.[option.value] }))}
                chosen={tab}
                onChoose={setTab}
            />

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 10 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {error ? <LoadError message={error} onRetry={() => load(1)} className="mt-2" compact={answer !== null && shownTab} /> : null}

                {answer === null || !shownTab ? (
                    error ? null : (
                        <SkeletonCards />
                    )
                ) : rows.length === 0 ? (
                    search !== '' ? (
                        <Empty
                            icon={SearchX}
                            circle="#e0e7ff"
                            color={NAVY}
                            title={`No ${DELIVERY_TABS.find((option) => option.value === tab)?.label} order matches #${search}`}
                            line={
                                otherTabs.length > 0
                                    ? `It is in ${otherTabs.map((option) => tabLabel[option.value]).join(' and ')}.`
                                    : 'Check the Order #, or clear the search.'
                            }
                            action={{ label: 'Clear Search', onPress: () => setSearchText('') }}
                        />
                    ) : (
                        <Empty icon={Package} circle="#e2e8f0" color="#64748b" title={emptyText[tab].title} line={emptyText[tab].line} />
                    )
                ) : (
                    <View className="gap-2.5" style={{ opacity: loading ? 0.6 : 1 }}>
                        {rows.map((row) => (
                            <OrderRow key={row.id} row={row} onPress={() => setViewing(row.id)} />
                        ))}
                        {orders && orders.current_page < orders.last_page && (
                            <Pressable
                                onPress={() => void load(orders.current_page + 1)}
                                disabled={loadingMore}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: loadingMore, busy: loadingMore }}
                                className="h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                            >
                                {loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                                <Text className="font-sans-bold text-sm text-slate-700">
                                    {loadingMore ? 'Loading…' : `Show more (${rows.length} of ${orders.total.toLocaleString('en-PH')})`}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </ScrollView>

            <PurchaseOrderSheet
                purchaseOrderId={viewing}
                onClose={() => {
                    setViewing(null);
                    router.setParams({ view: undefined });
                }}
                onChanged={() => void load(1)}
            />
        </View>
    );
}

/** The tag beside the Order #: Late (red), Some missing (amber) or Completed (green). */
function rowTag(row: AdminOrderRow): { label: string; box: string; text: string } | null {
    if (row.is_late) {
        return { label: 'Late', box: '#fee2e2', text: '#b91c1c' };
    }

    if (row.status === 'completed_short') {
        return { label: 'Some missing', box: '#fef3c7', text: '#b45309' };
    }

    if (row.status === 'completed') {
        return { label: 'Completed', box: '#d1fae5', text: '#047857' };
    }

    return null;
}

/** One order: the Order # and its tag, when, how many items, the pieces received and a thin bar. Tap for its details. */
function OrderRow({ row, onPress }: { row: AdminOrderRow; onPress: () => void }) {
    const tag = rowTag(row);
    const items = `${row.items_count} ${row.items_count === 1 ? 'item' : 'items'}`;
    const when = row.completed_at ? `Done ${formatDate(row.completed_at)}` : `Ordered ${formatDate(row.date_ordered)}`;

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`Order ${row.order_number ?? ''}, ${tag ? `${tag.label}, ` : ''}${row.quantity_received} of ${row.quantity_ordered} pieces received. View details.`}
            className="rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
        >
            <View className="flex-row items-center gap-2.5">
                <View className="flex-1">
                    <View className="flex-row flex-wrap items-center gap-2">
                        <Text className="font-sans-bold text-[14.5px] text-slate-900">{row.order_number ? `Order #${row.order_number}` : 'No Order #'}</Text>
                        {tag && (
                            <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: tag.box }}>
                                <Text className="font-sans-bold text-[11px]" style={{ color: tag.text }}>
                                    {tag.label}
                                </Text>
                            </View>
                        )}
                    </View>
                    <Text numberOfLines={1} className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                        {when} · {items}
                    </Text>
                </View>
                <View className="items-end">
                    <Text className="font-sans-bold text-sm text-slate-900">
                        {row.quantity_received.toLocaleString('en-PH')} of {row.quantity_ordered.toLocaleString('en-PH')}
                    </Text>
                    <Text className="font-sans text-[12.5px] text-slate-500">pcs · {row.percent_received}%</Text>
                </View>
                <ChevronRight size={18} color="#94a3b8" />
            </View>
            <View className="mt-2 h-1 overflow-hidden rounded-full bg-slate-200">
                <View style={{ width: `${Math.max(row.percent_received, 2)}%`, backgroundColor: NAVY }} className="h-full rounded-full" />
            </View>
        </Pressable>
    );
}

/** Nothing to list: a soft circle, the title, one line and maybe a button (as on Pending Payment). */
function Empty({
    icon: Icon,
    circle,
    color,
    title,
    line,
    action,
}: {
    icon: LucideIcon;
    circle: string;
    color: string;
    title: string;
    line: string;
    action?: { label: string; onPress: () => void };
}) {
    return (
        <View className="items-center px-6 pt-16">
            <View className="h-[72px] w-[72px] items-center justify-center rounded-full" style={{ backgroundColor: circle }}>
                <Icon size={32} color={color} strokeWidth={2.2} />
            </View>
            <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text>
            {action && (
                <Pressable
                    onPress={action.onPress}
                    accessibilityRole="button"
                    className="mt-5 h-[46px] w-[200px] items-center justify-center rounded-2xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <Text className="font-sans-bold text-[15px] text-white">{action.label}</Text>
                </Pressable>
            )}
        </View>
    );
}
