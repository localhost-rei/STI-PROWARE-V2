import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, CalendarClock, ChevronRight, ImageIcon, PackageCheck, PackageSearch, Search, SearchX, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import UnderlineTabs from '@/components/UnderlineTabs';
import { formatUnits } from '@/lib/format';
import { shortDay, sizesLine } from '@/lib/preorders';
import type { PreorderProduct, PreorderTab } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

const NAVY = '#0b1f4d';
const GREEN = '#047857';

/** Rows shown at a time; Show more adds as many again. */
const STEP = 5;

const TABS: { key: PreorderTab; label: string; empty: { icon: LucideIcon; title: string; line: string } }[] = [
    {
        key: 'to_order',
        label: 'To order',
        empty: { icon: PackageCheck, title: 'Nothing to order', line: 'Products show here once their preorders close, until they arrive.' },
    },
    {
        key: 'sold_out',
        label: 'Back Orders',
        empty: { icon: PackageSearch, title: 'No back orders', line: 'Sold-out sizes that students preorder show here.' },
    },
    {
        key: 'open',
        label: 'Taking Preorders',
        empty: { icon: CalendarClock, title: 'No products are taking preorders', line: 'Preorder products show here until their close date.' },
    },
    {
        key: 'arrived',
        label: 'Arrived',
        empty: { icon: PackageCheck, title: 'Nothing has arrived yet', line: 'Preorders show here once they arrive and the students are told.' },
    },
];

const pieces = (count: number): string => formatUnits(count, 'Piece');
const students = (count: number): string => `${count.toLocaleString('en-PH')} ${count === 1 ? 'student' : 'students'}`;

/**
 * The Specialist's Preorders on the phone (29 Dec 2026, the user's design
 * B), the website's Preorders page: the navy top with Back and the search;
 * underlined tabs To order (opens first) | Back Orders | Taking Preorders |
 * Arrived with their products, sliding sideways; one line with the pieces;
 * the products 5 at a time, then Show more. Tapping one opens its sizes and
 * who preordered. Opened from the Dashboard's Preorders card.
 */
export default function StaffPreordersScreen() {
    const insets = useSafeAreaInsets();
    const params = useLocalSearchParams<{ tab?: string }>();
    const tab: PreorderTab = TABS.some((option) => option.key === params.tab) ? (params.tab as PreorderTab) : 'to_order';
    const chosen = TABS.find((option) => option.key === tab) ?? TABS[0];
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [shown, setShown] = useState(STEP);
    const [refreshing, setRefreshing] = useState(false);
    const list = useRef<ScrollView>(null);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim()), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    const query = new URLSearchParams({ stage: tab });

    if (search !== '') {
        query.set('search', search);
    }

    const products = usePagedList<PreorderProduct, { total: number; counts: Record<PreorderTab, number>; pieces: number }>(
        `/specialist/preorders?${query.toString()}`,
    );
    const { reload } = products;

    // Another tab or search starts again at the top, with the first 5.
    useEffect(() => {
        setShown(STEP);
        list.current?.scrollTo({ y: 0, animated: false });
    }, [tab, search]);

    // Coming back (after Change Dates or Won't be restocked) loads again.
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
    const piecesInTab = products.extra?.pieces ?? 0;
    const rowCount = products.items?.length ?? 0;
    const firstLoad = products.items === null;

    const showMore = (): void => {
        if (shown + STEP > rowCount) {
            void products.loadMore();
        }

        setShown((current) => current + STEP);
    };

    const caption =
        tab === 'to_order'
            ? `${pieces(piecesInTab)} to order in the eStore`
            : tab === 'sold_out'
              ? `${pieces(piecesInTab)} · sold out, students waiting`
              : tab === 'open'
                ? `${pieces(piecesInTab)} preordered so far`
                : `${total.toLocaleString('en-PH')} ${total === 1 ? 'product' : 'products'} · students were told`;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back, the title and the search. */}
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
                    <Text className="font-sans-bold text-[22px] text-white">Preorders</Text>
                </View>

                <View className="mt-3.5 h-[50px] flex-row items-center gap-2.5 rounded-[14px] bg-white px-3.5">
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
            </View>

            <UnderlineTabs
                slide
                tabs={TABS.map((option) => ({ key: option.key, label: option.label, count: counts?.[option.key] }))}
                chosen={tab}
                onChoose={(next) => router.setParams({ tab: next })}
            />

            <ScrollView
                ref={list}
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 9 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {products.error ? <LoadError message={products.error} onRetry={products.reload} compact={!firstLoad} /> : null}

                {firstLoad ? (
                    products.error ? null : (
                        <SkeletonCards />
                    )
                ) : rowCount === 0 ? (
                    search !== '' ? (
                        <Empty icon={SearchX} title={`No products match "${search}"`} line={`Nothing in ${chosen.label} matches. Try another tab.`} />
                    ) : (
                        <Empty icon={chosen.empty.icon} title={chosen.empty.title} line={chosen.empty.line} />
                    )
                ) : (
                    <View className="gap-[9px]" style={{ opacity: products.loading && !refreshing ? 0.6 : 1 }}>
                        <Text className="mx-0.5 font-sans-bold text-xs uppercase tracking-wide text-slate-500">{caption}</Text>
                        {(products.items ?? []).slice(0, shown).map((product) => (
                            <ProductRow key={product.id} product={product} tab={tab} />
                        ))}
                        {shown < total && (
                            <Pressable
                                onPress={showMore}
                                disabled={products.loadingMore}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: products.loadingMore, busy: products.loadingMore }}
                                className="h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                            >
                                {products.loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                                <Text className="font-sans-bold text-sm text-slate-700">
                                    {products.loadingMore
                                        ? 'Loading…'
                                        : `Show more (${Math.min(shown, rowCount).toLocaleString('en-PH')} of ${total.toLocaleString('en-PH')})`}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}

/**
 * One product: photo, name, its close date (or arrival) and students, the
 * sizes or colors with pieces; the pieces on the right with "all paid" in
 * green when every waiting piece is paid.
 */
function ProductRow({ product, tab }: { product: PreorderProduct; tab: PreorderTab }) {
    const line =
        tab === 'arrived'
            ? `Arrived ${shortDay(product.arrived_at)} · ${students(product.students_count)}`
            : tab === 'sold_out'
              ? `Sold out · ${students(product.students_count)} waiting`
              : product.preorders_close_on === null
                ? `No close date · ${students(product.students_count)}`
                : `${tab === 'open' ? 'Closes' : 'Closed'} ${shortDay(product.preorders_close_on)} · ${students(product.students_count)}`;
    const sizes = sizesLine(product);
    const paid =
        tab === 'arrived' || product.pieces_total === 0
            ? null
            : product.paid_pieces >= product.pieces_total
              ? 'all paid'
              : product.paid_pieces > 0
                ? `${product.paid_pieces.toLocaleString('en-PH')} paid`
                : null;

    return (
        <Pressable
            onPress={() => router.push({ pathname: '/staff-preorder/[id]', params: { id: String(product.id), stage: tab } })}
            accessibilityRole="button"
            accessibilityLabel={`${product.name}, ${line}, ${pieces(product.pieces_total)}${paid ? `, ${paid}` : ''}. Open.`}
            className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 active:bg-slate-50"
        >
            <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
                {product.photo_url ? (
                    <Image source={{ uri: product.photo_url }} style={{ width: 48, height: 48 }} resizeMode="cover" />
                ) : (
                    <ImageIcon size={20} color="#cbd5e1" />
                )}
            </View>
            <View className="min-w-0 flex-1">
                <Text numberOfLines={2} className="font-sans-bold text-[15px] text-slate-900">
                    {product.name}
                </Text>
                <Text numberOfLines={1} className="mt-0.5 font-sans text-[13px] text-slate-500">
                    {line}
                </Text>
                {sizes !== '' && (
                    <Text numberOfLines={1} className="mt-0.5 font-sans-bold text-[12.5px] text-slate-700">
                        {sizes}
                    </Text>
                )}
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-[15px] text-slate-900">{pieces(product.pieces_total)}</Text>
                {paid && (
                    <Text className="font-sans-bold text-[11.5px]" style={{ color: paid === 'all paid' ? GREEN : '#475569' }}>
                        {paid}
                    </Text>
                )}
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Nothing to list: a soft circle, the title and one line. */
function Empty({ icon: Icon, title, line }: { icon: LucideIcon; title: string; line: string }) {
    return (
        <View className="items-center px-6 pt-14">
            <View className="h-[72px] w-[72px] items-center justify-center rounded-full bg-slate-200">
                <Icon size={32} color="#64748b" strokeWidth={2.2} />
            </View>
            <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text>
        </View>
    );
}
