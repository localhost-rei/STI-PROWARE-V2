import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, PackagePlus, Search, SearchX, Truck, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import PurchaseOrderSheet from '@/components/PurchaseOrderSheet';
import { formatDate, formatUnits } from '@/lib/format';
import type { RecordedDelivery } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

const NAVY = '#0b1f4d';

type Entry = { kind: 'day'; key: string; day: string } | { kind: 'delivery'; key: string; delivery: RecordedDelivery };

/**
 * Stock In on the School Admin's phone (new look, 27 Dec 2026, the user's
 * choice "C, bottom button, by day"): the navy top has Back and the search
 * by Order #, SI # or DR #; the deliveries already recorded, grouped under
 * the day they arrived, newest first, more as you scroll; tapping one opens
 * the order it was for. Stock In at the bottom records a delivery (since 24
 * Nov 2026).
 */
export default function AdminStockInScreen() {
    const insets = useSafeAreaInsets();
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [refreshing, setRefreshing] = useState(false);
    const [viewing, setViewing] = useState<number | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim().replace(/^#/, '')), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    const query = new URLSearchParams();

    if (search !== '') {
        query.set('search', search);
    }

    const deliveries = usePagedList<RecordedDelivery>(`/admin/deliveries?${query.toString()}`);
    const { reload } = deliveries;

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

    // Each day once, above its deliveries.
    const entries = useMemo<Entry[]>(() => {
        const list: Entry[] = [];
        let lastDay: string | null = null;

        for (const delivery of deliveries.items ?? []) {
            if (delivery.received_on !== lastDay) {
                lastDay = delivery.received_on;
                list.push({ kind: 'day', key: `day-${lastDay}`, day: lastDay });
            }

            list.push({ kind: 'delivery', key: `delivery-${delivery.id}`, delivery });
        }

        return list;
    }, [deliveries.items]);

    const hasRows = (deliveries.items?.length ?? 0) > 0;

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
                        <Text className="font-sans-bold text-xl text-white">Stock In</Text>
                        <Text className="font-sans text-xs text-slate-300">Deliveries from Head Office, newest first</Text>
                    </View>
                </View>
                <View className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={searchText}
                        onChangeText={setSearchText}
                        maxLength={40}
                        placeholder="Order #, SI # or DR #"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="search"
                        accessibilityLabel="Search by Order #, SI # or DR #"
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
                contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 8 }}
                data={entries}
                keyExtractor={(entry) => entry.key}
                renderItem={({ item }) =>
                    item.kind === 'day' ? (
                        <Text className="px-0.5 pt-1.5 font-sans-bold text-xs uppercase tracking-wide text-slate-500">{formatDate(item.day)}</Text>
                    ) : (
                        <StockInRow delivery={item.delivery} onPress={item.delivery.orders[0] ? () => setViewing(item.delivery.orders[0].id) : undefined} />
                    )
                }
                ListHeaderComponent={
                    deliveries.error ? <LoadError message={deliveries.error} onRetry={deliveries.reload} className="mb-2" compact={hasRows} /> : null
                }
                ListEmptyComponent={
                    deliveries.items === null ? (
                        deliveries.error ? null : (
                            <SkeletonCards />
                        )
                    ) : search !== '' ? (
                        <Empty
                            icon={SearchX}
                            circle="#e0e7ff"
                            color={NAVY}
                            title={`No delivery matches “${search}”`}
                            line="Check the Order #, SI # or DR #."
                            action={{ label: 'Clear Search', onPress: () => setSearchText('') }}
                        />
                    ) : (
                        <Empty
                            icon={Truck}
                            circle="#e2e8f0"
                            color="#64748b"
                            title="No deliveries recorded yet"
                            line="Tap Stock In below when Head Office delivers."
                        />
                    )
                }
                ListFooterComponent={deliveries.loadingMore ? <ActivityIndicator color={NAVY} className="py-4" /> : null}
                onEndReached={deliveries.loadMore}
                onEndReachedThreshold={0.5}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                keyboardShouldPersistTaps="handled"
            />

            {/* Stock In stays at the bottom, where the thumb is. */}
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

            <PurchaseOrderSheet purchaseOrderId={viewing} onClose={() => setViewing(null)} onChanged={() => void reload()} />
        </View>
    );
}

/** One delivery: the order it was for, its SI # and DR #, the pieces added to stock and how many items. Tap for the order. */
function StockInRow({ delivery, onPress }: { delivery: RecordedDelivery; onPress?: () => void }) {
    const papers = [
        delivery.sales_invoice_number ? `SI ${delivery.sales_invoice_number}` : null,
        delivery.delivery_receipt_number ? `DR ${delivery.delivery_receipt_number}` : null,
    ].filter(Boolean);
    const orders = delivery.order_numbers.length > 0 ? `Order #${delivery.order_numbers.join(', #')}` : 'No Order #';
    const items = `${delivery.items_count} ${delivery.items_count === 1 ? 'item' : 'items'}`;

    return (
        <Pressable
            onPress={onPress}
            disabled={onPress === undefined}
            accessibilityRole="button"
            accessibilityLabel={`${orders}, ${formatUnits(delivery.pieces_added_to_stock, 'Piece')} added to stock. View the order.`}
            className="flex-row items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
        >
            <View className="flex-1">
                <View className="flex-row flex-wrap items-center gap-2">
                    <Text numberOfLines={1} className="font-sans-bold text-[14.5px] text-slate-900">
                        {orders}
                    </Text>
                    {delivery.items_not_in_stock > 0 && (
                        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: '#fef3c7' }}>
                            <Text className="font-sans-bold text-[11px]" style={{ color: '#b45309' }}>
                                {delivery.items_not_in_stock} not in stock yet
                            </Text>
                        </View>
                    )}
                </View>
                <Text numberOfLines={1} className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                    {papers.length > 0 ? papers.join(' · ') : 'No SI # or DR #'}
                </Text>
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-sm text-emerald-700">+{formatUnits(delivery.pieces_added_to_stock, 'Piece')}</Text>
                <Text className="font-sans text-[12.5px] text-slate-500">{items}</Text>
            </View>
            {onPress && <ChevronRight size={18} color="#94a3b8" />}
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
