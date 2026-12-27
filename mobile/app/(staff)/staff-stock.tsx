import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Boxes, ChevronRight, ImageIcon, PackageCheck, Search, SearchX, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import UnderlineTabs from '@/components/UnderlineTabs';
import { useAuth } from '@/lib/auth';
import { formatUnits } from '@/lib/format';
import type { StockListProduct } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

const NAVY = '#0b1f4d';

type StockTab = 'all' | 'low' | 'out';

/**
 * The stock lookup (new look, 27 Dec 2026, the user's choice "A"): the navy
 * top has the search (Back too for the School Admin, who opens it from her
 * Dashboard; it is a tab for the Specialist); All products | Reorder now |
 * Out of stock tabs with their counts, the same lists and numbers as the
 * website and the Dashboard cards; photo rows A to Z with the pieces on the
 * right: red "N sizes out" when a size has nothing left, amber "Reorder now"
 * when one is at or below its Reorder Point. Tapping one shows each size or
 * color's pieces and the latest changes.
 */
export default function StaffStockScreen() {
    const insets = useSafeAreaInsets();
    const isSchoolAdmin = useAuth().user?.role === 'school_admin';
    // The Dashboard's Out of stock card opens Out of stock; the To-do's link, Reorder now.
    const params = useLocalSearchParams<{ tab?: string }>();
    const tab: StockTab = params.tab === 'low' || params.tab === 'out' ? params.tab : 'all';
    const chooseTab = (next: StockTab): void => router.setParams({ tab: next });
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim()), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    const query = new URLSearchParams();

    if (search !== '') {
        query.set('search', search);
    }

    if (tab !== 'all') {
        query.set('stock', tab);
    }

    const products = usePagedList<StockListProduct, { total: number; counts: { all: number; low: number; out: number } }>(
        `/specialist/stock?${query.toString()}`,
    );
    const { reload } = products;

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

    const counts = products.extra?.counts;
    const total = products.extra?.total ?? 0;
    const hasRows = (products.items?.length ?? 0) > 0;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back (School Admin), the title and the search. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    {isSchoolAdmin && (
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
                    )}
                    <View className="flex-1">
                        <Text className="font-sans-bold text-xl text-white">Stock</Text>
                        <Text className="font-sans text-xs text-slate-300">How many pieces are left, by size or color.</Text>
                    </View>
                </View>
                <View className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={searchText}
                        onChangeText={setSearchText}
                        maxLength={120}
                        placeholder="Search a product"
                        placeholderTextColor="#94a3b8"
                        autoCorrect={false}
                        returnKeyType="search"
                        accessibilityLabel="Search a product"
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
                tabs={[
                    { key: 'all', label: 'All products', count: counts?.all },
                    { key: 'low', label: 'Reorder now', count: counts?.low },
                    { key: 'out', label: 'Out of stock', count: counts?.out },
                ]}
                chosen={tab}
                onChoose={chooseTab}
            />

            <FlatList
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 8 }}
                data={products.items ?? []}
                keyExtractor={(product) => String(product.id)}
                ListHeaderComponent={
                    <View className="gap-2">
                        {products.error && <LoadError message={products.error} onRetry={products.reload} className="" compact={hasRows} />}
                        {hasRows && (
                            <Text className="mx-0.5 font-sans-bold text-xs uppercase tracking-wide text-slate-500">
                                {total.toLocaleString('en-PH')} {total === 1 ? 'product' : 'products'} · A to Z
                            </Text>
                        )}
                    </View>
                }
                renderItem={({ item }) => <ProductRow product={item} tab={tab} />}
                onEndReached={products.loadMore}
                onEndReachedThreshold={0.5}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                ListFooterComponent={products.loadingMore ? <ActivityIndicator color={NAVY} className="py-4" /> : null}
                ListEmptyComponent={
                    products.error ? null : products.items === null ? (
                        <SkeletonCards />
                    ) : search !== '' ? (
                        <Empty
                            icon={SearchX}
                            circle="#e2e8f0"
                            color="#64748b"
                            title={`No product matches "${search}".`}
                            line={
                                tab === 'low'
                                    ? 'It may not need reordering. Check All products, or try another name.'
                                    : tab === 'out'
                                      ? 'It may have pieces left. Check All products, or try another name.'
                                      : 'Try another name, e.g. Polo or Lanyard.'
                            }
                            action={{ label: 'Clear Search', onPress: () => setSearchText('') }}
                        />
                    ) : tab === 'low' ? (
                        <Empty
                            icon={PackageCheck}
                            circle="#dcfce7"
                            color="#16a34a"
                            title="Nothing to reorder"
                            line="Every product is above its Reorder Point."
                        />
                    ) : tab === 'out' ? (
                        <Empty
                            icon={PackageCheck}
                            circle="#dcfce7"
                            color="#16a34a"
                            title="Nothing is out of stock"
                            line="Every size or color in the store has pieces left."
                        />
                    ) : (
                        <Empty icon={Boxes} circle="#e2e8f0" color="#64748b" title="No products yet" line="Products added on the website show here." />
                    )
                }
                keyboardShouldPersistTaps="handled"
            />
        </View>
    );
}

/**
 * One product: photo, name and status; its pieces on the right, red with
 * "N sizes out" when a size has nothing left (first, even if another is low),
 * amber with "Reorder now" when one is at or below its Reorder Point. On the
 * Reorder now tab only that is said, on Out of stock only the sizes out.
 */
function ProductRow({ product, tab }: { product: StockListProduct; tab: StockTab }) {
    const out = product.sold_out_sizes > 0 && tab !== 'low';
    const low = !out && product.is_low && tab !== 'out';
    const note = out ? `${product.sold_out_sizes} ${product.sold_out_sizes === 1 ? 'size' : 'sizes'} out` : low ? 'Reorder now' : null;
    const pieceColor = out ? '#dc2626' : low ? '#b45309' : product.stock_on_hand === 0 ? '#94a3b8' : '#0f172a';

    return (
        <Pressable
            onPress={() => router.push(`/stock/${product.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`${product.name}, ${formatUnits(product.stock_on_hand, 'Piece')}${note ? `, ${note}` : ''}. View stock.`}
            className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 active:bg-slate-50"
        >
            <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
                {product.photo_url ? (
                    <Image source={{ uri: product.photo_url }} style={{ width: 48, height: 48 }} resizeMode="cover" />
                ) : (
                    <ImageIcon size={20} color="#cbd5e1" />
                )}
            </View>
            <View className="flex-1">
                <Text numberOfLines={2} className="font-sans-bold text-sm text-slate-900">
                    {product.name}
                </Text>
                <Text className="mt-0.5 font-sans text-xs text-slate-500">{product.status_label}</Text>
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-[15px]" style={{ color: pieceColor }}>
                    {formatUnits(product.stock_on_hand, 'Piece')}
                </Text>
                {note && (
                    <Text className="font-sans-bold text-[11.5px]" style={{ color: pieceColor }}>
                        {note}
                    </Text>
                )}
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Nothing to list: a soft circle, the title, one line and maybe a button (as on eStore Orders). */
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
