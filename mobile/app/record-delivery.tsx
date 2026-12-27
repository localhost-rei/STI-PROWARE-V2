import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Boxes, ChevronRight, Search, SearchX, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { formatDate } from '@/lib/format';
import type { WaitingOrder } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

const NAVY = '#0b1f4d';

/**
 * Stock In, step 1, for the Specialist and the School Admin (27 Dec 2026, the
 * user's flow "place the PO, then only what is on it"): which eStore order
 * arrived. The orders still waiting, the oldest first, searchable by the
 * Order # on the papers, as on the website's Receive Stock. Tapping one opens
 * Stock In for that order only (record-delivery-order).
 */
export default function StockInChooseOrderScreen() {
    const insets = useSafeAreaInsets();
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim().replace(/^#/, '')), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    const query = new URLSearchParams();

    if (search !== '') {
        query.set('search', search);
    }

    const orders = usePagedList<WaitingOrder, { total: number }>(`/specialist/deliveries/waiting-orders?${query.toString()}`);
    const { reload } = orders;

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

    const hasRows = (orders.items?.length ?? 0) > 0;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back, the title and the search by Order #. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => router.back()}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="flex-1">
                        <Text className="font-sans-bold text-xl text-white">Stock In</Text>
                        <Text className="font-sans text-xs text-slate-300">Which eStore order arrived?</Text>
                    </View>
                </View>
                <View className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={searchText}
                        onChangeText={setSearchText}
                        maxLength={40}
                        placeholder="Type the Order # on the papers"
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

            <FlatList
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 24, gap: 8 }}
                data={orders.items ?? []}
                keyExtractor={(order) => String(order.id)}
                renderItem={({ item }) => (
                    <OrderRow order={item} onPress={() => router.push({ pathname: '/record-delivery-order', params: { id: String(item.id) } })} />
                )}
                ListHeaderComponent={
                    <>
                        {orders.error ? <LoadError message={orders.error} onRetry={reload} className="mb-2" compact={hasRows} /> : null}
                        {hasRows && (
                            <Text className="px-0.5 pb-0.5 font-sans-bold text-xs uppercase tracking-wide text-slate-500">
                                Waiting orders ({(orders.extra?.total ?? orders.items?.length ?? 0).toLocaleString('en-PH')}) · oldest first
                            </Text>
                        )}
                    </>
                }
                ListEmptyComponent={
                    orders.items === null ? (
                        orders.error ? null : (
                            <SkeletonCards />
                        )
                    ) : search !== '' ? (
                        <Empty
                            icon={SearchX}
                            circle="#e0e7ff"
                            color={NAVY}
                            title={`No waiting order matches #${search}`}
                            line="Check the Order # on the papers, or clear the search."
                            action={{ label: 'Clear Search', onPress: () => setSearchText('') }}
                        />
                    ) : (
                        <Empty
                            icon={Boxes}
                            circle="#e2e8f0"
                            color="#64748b"
                            title="Nothing is waiting for delivery"
                            line="Every uploaded order has arrived or was closed."
                        />
                    )
                }
                ListFooterComponent={orders.loadingMore ? <ActivityIndicator color={NAVY} className="py-4" /> : null}
                onEndReached={orders.loadMore}
                onEndReachedThreshold={0.5}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                keyboardShouldPersistTaps="handled"
            />
        </View>
    );
}

/** One waiting order: its Order #, when it was ordered, how many items, and the pieces still to come. */
function OrderRow({ order, onPress }: { order: WaitingOrder; onPress: () => void }) {
    const age = order.days_since_ordered === 0 ? 'today' : order.days_since_ordered === 1 ? '1 day ago' : `${order.days_since_ordered} days ago`;
    const items = `${order.items_count} ${order.items_count === 1 ? 'item' : 'items'}`;

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`Order ${order.order_number ?? 'with no number'}, ${order.quantity_remaining} still to come. Stock In.`}
            className="flex-row items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
        >
            <View className="flex-1">
                <Text className="font-sans-bold text-[14.5px] text-slate-900">{order.order_number ? `Order #${order.order_number}` : 'No Order #'}</Text>
                <Text className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                    Ordered {formatDate(order.date_ordered)} · {age} · {items}
                </Text>
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-sm text-slate-900">{order.quantity_remaining.toLocaleString('en-PH')}</Text>
                <Text className="font-sans text-[12.5px] text-slate-500">to come</Text>
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Nothing to list: a soft circle, the title, one line and maybe a button. */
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
