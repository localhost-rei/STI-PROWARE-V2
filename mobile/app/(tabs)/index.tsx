import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
    Bell,
    CalendarClock,
    CircleCheck,
    Clock,
    Flame,
    House,
    LogIn,
    Search,
    Shirt,
    Store,
    X,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    TextInput,
    View,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import UndoBar, { type BarMessage } from '@/components/UndoBar';
import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import ProductRow from '@/components/ProductRow';
import ProductTile, { type TileHeart } from '@/components/ProductTile';
import StoreBanner from '@/components/StoreBanner';
import StoreSpotlight from '@/components/StoreSpotlight';
import UniformSetSheet from '@/components/UniformSetSheet';
import { actionError, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatPeso } from '@/lib/format';
import { useNotifications } from '@/lib/notifications';
import type { Page, StorefrontHome, StorefrontTileProduct, StorefrontUniformSet } from '@/lib/types';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';
const SIDE = 16;
const GAP = 12;
const MINUTE = 60_000;
const DAY = 86_400_000;

/** Home, or On Sale or Preorder opened on its own from the pills or View all. */
type Mode = 'home' | 'on_sale' | 'preorder';

const PILLS: { mode: Mode; label: string; Icon: typeof House }[] = [
    { mode: 'home', label: 'Home', Icon: House },
    { mode: 'on_sale', label: 'On Sale', Icon: Flame },
    { mode: 'preorder', label: 'Preorder', Icon: Clock },
];

/**
 * Home (new look, 21 Dec 2026): the navy top with the logo, the bell, the
 * search and three pills (Home, On Sale, Preorder), then the banner with its
 * changing cards, On Sale (only while something is on sale), Preorder with
 * its countdown, Uniform Sets and All Merchandise by type. On Sale and
 * Preorder open in full under the same top. The search covers every
 * section; the hearts save items to the wishlist. When the app opens, the
 * store pop-up shows what came back in stock or is on sale (StoreSpotlight).
 */
export default function HomeScreen() {
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const isFocused = useIsFocused();
    const { user, request } = useAuth();
    const { unreadCount, refresh: refreshNotifications } = useNotifications();
    const isBuyer = user === null || user.role === 'student' || user.role === 'employee';

    const tileWidth = Math.floor((width - SIDE * 2 - GAP) / 2);

    const [mode, setMode] = useState<Mode>('home');
    const [home, setHome] = useState<StorefrontHome | null>(null);
    // On Sale or Preorder opened on its own: every one of them.
    const [fullList, setFullList] = useState<StorefrontTileProduct[] | null>(null);
    const [items, setItems] = useState<StorefrontTileProduct[]>([]);
    const [total, setTotal] = useState<number | null>(null);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [search, setSearch] = useState('');
    const [type, setType] = useState<string | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [buyingSet, setBuyingSet] = useState<StorefrontUniformSet | null>(null);
    const [setNotice, setSetNotice] = useState<string | null>(null);
    const [saved, setSaved] = useState<number[]>([]);
    const [saving, setSaving] = useState<number[]>([]);
    const [bar, setBar] = useState<BarMessage | null>(null);
    // The countdowns move on every minute.
    const [now, setNow] = useState(() => Date.now());
    const latestRequest = useRef(0);
    const latestSections = useRef(0);
    const latestFull = useRef(0);
    const list = useRef<FlatList<StorefrontTileProduct>>(null);
    const merchandiseY = useRef(0);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), MINUTE);

        return () => clearInterval(timer);
    }, []);

    const closeBar = useCallback(() => setBar(null), []);

    // A heart's message goes after 3 s; a failure stays until closed.
    useEffect(() => {
        if (bar?.type !== 'success') {
            return;
        }

        const timer = setTimeout(() => setBar(null), 3000);

        return () => clearTimeout(timer);
    }, [bar]);

    const query = (values: Record<string, string | null>): string => {
        const params = new URLSearchParams();

        Object.entries(values).forEach(([key, value]) => {
            if (value !== null && value.trim() !== '') {
                params.set(key, value.trim());
            }
        });

        const text = params.toString();

        return text === '' ? '' : `?${text}`;
    };

    // The banner, On Sale, Preorder and Uniform Sets: what matches the search.
    const loadSections = useCallback(
        async (term: string) => {
            const requestNumber = ++latestSections.current;
            const sections = await request<StorefrontHome>(`/storefront${query({ search: term })}`);

            if (requestNumber === latestSections.current) {
                setHome(sections);
                setSaved(sections.wishlisted_ids ?? []);
            }
        },
        [request],
    );

    // On Sale or Preorder opened on its own.
    const loadFull = useCallback(
        async (view: Exclude<Mode, 'home'>, term: string) => {
            const requestNumber = ++latestFull.current;
            const sections = await request<StorefrontHome>(`/storefront${query({ view, search: term })}`);

            if (requestNumber === latestFull.current) {
                setFullList(view === 'on_sale' ? sections.on_sale : sections.coming_soon);
                setSaved(sections.wishlisted_ids ?? []);
            }
        },
        [request],
    );

    const loadMerchandise = useCallback(
        async (pageToLoad: number, term: string, chosenType: string | null) => {
            const requestNumber = ++latestRequest.current;
            const result = await request<Page<StorefrontTileProduct>>(
                `/merchandise${query({ page: String(pageToLoad), search: term, type: chosenType })}`,
            );

            // An older search answering late must not replace a newer one.
            if (requestNumber !== latestRequest.current) {
                return;
            }

            setItems((current) => (pageToLoad === 1 ? result.data : [...current, ...result.data]));
            setPage(result.current_page);
            setLastPage(result.last_page);
            setTotal(result.total);
        },
        [request],
    );

    const failed = (caught: unknown): void =>
        setError(caught instanceof ApiError ? caught.message : 'The store could not be loaded. Try again.');

    // Reloading everything uses the search, type and pill of the moment.
    const searchNow = useRef(search);
    searchNow.current = search;
    const typeNow = useRef(type);
    typeNow.current = type;
    const modeNow = useRef(mode);
    modeNow.current = mode;

    const loadAll = useCallback(async () => {
        setError(null);

        const term = searchNow.current;
        const view = modeNow.current;

        try {
            await Promise.all([
                loadSections(term),
                loadMerchandise(1, term, typeNow.current),
                view === 'home' ? Promise.resolve() : loadFull(view, term),
            ]);
        } catch (caught) {
            failed(caught);
        }
    }, [loadSections, loadMerchandise, loadFull]);

    useEffect(() => {
        void loadAll();
    }, [loadAll]);

    // Coming back to Home (from a product, the Cart, Orders) shows On Sale,
    // Preorder and the hearts as they are now, without losing the buyer's
    // place in All Merchandise. The first visit is loadAll's.
    const firstFocus = useRef(true);

    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false;

                return;
            }

            loadSections(searchNow.current).catch(() => undefined);

            if (modeNow.current !== 'home') {
                loadFull(modeNow.current, searchNow.current).catch(() => undefined);
            }

            if (user) {
                refreshNotifications().catch(() => undefined);
            }
        }, [user, loadSections, loadFull, refreshNotifications]),
    );

    // Search every section as the buyer types, after a short pause; the type
    // is only for All Merchandise.
    const firstSearch = useRef(true);
    const searchedSections = useRef(search);

    useEffect(() => {
        if (firstSearch.current) {
            firstSearch.current = false;

            return;
        }

        const timer = setTimeout(() => {
            const loads = [loadMerchandise(1, search, type)];

            if (searchedSections.current !== search) {
                searchedSections.current = search;
                loads.push(loadSections(search));

                if (mode !== 'home') {
                    loads.push(loadFull(mode, search));
                }
            }

            Promise.all(loads)
                .then(() => setError(null))
                .catch(() => setError('The search could not be done. Try again.'));
        }, 400);

        return () => clearTimeout(timer);
        // The pill loads its own list when it is tapped.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, type, loadMerchandise, loadSections, loadFull]);

    const choose = (next: Mode): void => {
        if (next === mode) {
            list.current?.scrollToOffset({ offset: 0, animated: true });

            return;
        }

        setMode(next);
        setFullList(null);
        list.current?.scrollToOffset({ offset: 0, animated: false });

        if (next !== 'home') {
            loadFull(next, search).catch(failed);
        }
    };

    const toAllMerchandise = (): void => {
        setType(null);

        if (mode !== 'home') {
            setMode('home');
            setFullList(null);
            setTimeout(() => list.current?.scrollToOffset({ offset: merchandiseY.current, animated: true }), 350);

            return;
        }

        list.current?.scrollToOffset({ offset: merchandiseY.current, animated: true });
    };

    const refresh = async (): Promise<void> => {
        setRefreshing(true);
        await loadAll();
        setRefreshing(false);
    };

    const loadMore = async (): Promise<void> => {
        if (mode !== 'home' || loadingMore || page >= lastPage) {
            return;
        }

        setLoadingMore(true);

        try {
            await loadMerchandise(page + 1, search, type);
        } catch {
            // Scrolling again will retry.
        } finally {
            setLoadingMore(false);
        }
    };

    const open = (product: StorefrontTileProduct): void => {
        router.push(`/product/${product.id}`);
    };

    const toggleHeart = async (product: StorefrontTileProduct): Promise<void> => {
        if (user === null) {
            router.push('/login');

            return;
        }

        setSaving((current) => [...current, product.id]);

        try {
            const result = await request<{ message: string; wishlisted_ids: number[] }>(
                `/products/${product.id}/wishlist-heart`,
                { method: 'POST' },
            );

            setSaved(result.wishlisted_ids);
            setBar({ type: 'success', message: result.wishlisted_ids.includes(product.id) ? 'Added to wishlist' : 'Removed from wishlist' });
        } catch (caught) {
            setBar({ type: 'error', message: actionError(caught, 'The wishlist could not be changed. Try again.') });
        } finally {
            setSaving((current) => current.filter((id) => id !== product.id));
        }
    };

    const heartFor = (product: StorefrontTileProduct): TileHeart | undefined =>
        isBuyer
            ? {
                  saved: saved.includes(product.id),
                  saving: saving.includes(product.id),
                  onPress: () => void toggleHeart(product),
              }
            : undefined;

    const isSearching = search.trim() !== '';
    const onSale = home?.on_sale ?? [];
    const preorders = home?.coming_soon ?? [];
    const closing = soonestClose(mode === 'preorder' && fullList ? fullList : preorders, now);
    const daysLeftTag = closing ? daysLeftText(closing.at - now) : null;

    // The navy top: logo, bell, search and the three pills.
    const top = (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-3.5">
            {isFocused && <StatusBar style="light" />}
            <View className="flex-row items-center gap-2.5">
                <View className="h-[42px] w-[42px] items-center justify-center overflow-hidden rounded-[10px]" style={{ backgroundColor: YELLOW }}>
                    <Image source={require('../../assets/sti-logo.png')} style={{ width: 37, height: 38 }} resizeMode="contain" />
                </View>
                <View className="flex-1">
                    <Text className="font-sans-bold text-lg leading-6 text-white">
                        STI <Text style={{ color: YELLOW }}>PROWARE</Text>
                    </Text>
                    <Text className="font-sans text-xs text-slate-300">Official STI Merchandise</Text>
                </View>
                {user === null ? (
                    <Pressable
                        onPress={() => router.push('/login')}
                        accessibilityRole="button"
                        className="flex-row items-center gap-1.5 rounded-lg bg-white px-3 py-2 active:bg-slate-200"
                    >
                        <LogIn size={16} color={NAVY} />
                        <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                            Sign in
                        </Text>
                    </Pressable>
                ) : (
                    <Pressable
                        onPress={() => router.push('/notifications')}
                        accessibilityRole="button"
                        accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:bg-white/15"
                    >
                        <Bell size={23} color="#ffffff" />
                        {unreadCount > 0 && (
                            <View
                                className="absolute right-0 top-0 min-w-[18px] items-center rounded-full border-2 bg-red-500 px-1"
                                style={{ borderColor: NAVY }}
                            >
                                <Text className="font-sans-bold text-[10px] text-white">
                                    {unreadCount > 99 ? '99+' : unreadCount}
                                </Text>
                            </View>
                        )}
                    </Pressable>
                )}
            </View>

            {/* The search covers every section, so it sits above them. */}
            <View className="mt-3 h-11 flex-row items-center gap-2.5 rounded-[10px] bg-white px-3.5">
                <Search size={18} color={NAVY} />
                <TextInput
                    value={search}
                    onChangeText={setSearch}
                    maxLength={120}
                    placeholder="Search merchandise"
                    placeholderTextColor="#94a3b8"
                    autoCorrect={false}
                    returnKeyType="search"
                    accessibilityLabel="Search merchandise"
                    className="flex-1 py-2 font-sans-medium text-sm text-slate-900"
                />
                {search !== '' && (
                    <Pressable onPress={() => setSearch('')} accessibilityLabel="Clear search" hitSlop={10}>
                        <X size={18} color="#64748b" />
                    </Pressable>
                )}
            </View>

            <View className="mt-3 flex-row gap-2">
                {PILLS.map(({ mode: pill, label, Icon }) => {
                    const on = mode === pill;

                    return (
                        <Pressable
                            key={pill}
                            onPress={() => choose(pill)}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: on }}
                            className={`h-[38px] flex-1 flex-row items-center justify-center gap-1.5 rounded-lg border ${on ? 'border-white bg-white' : 'border-white/20 bg-white/10 active:bg-white/20'}`}
                        >
                            <Icon size={15} color={on ? NAVY : '#ffffff'} />
                            <Text className={`font-sans-bold text-[13px] ${on ? '' : 'text-white'}`} style={on ? { color: NAVY } : undefined}>
                                {label}
                            </Text>
                            {pill === 'preorder' && daysLeftTag && (
                                <View
                                    className="absolute -right-1 -top-2 rounded border-2 px-1.5"
                                    style={{ backgroundColor: YELLOW, borderColor: NAVY }}
                                >
                                    <Text className="font-sans-bold text-[10px]" style={{ color: NAVY }}>
                                        {daysLeftTag}
                                    </Text>
                                </View>
                            )}
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );

    const homeHeader = (
        <View className="gap-6 pb-1">
            {error && <LoadError message={error} onRetry={loadAll} className="mx-4" shape="grid" compact={home !== null} />}

            {/* One loading look for the whole store, not one per section. */}
            {home === null && !error && <LoadingState className="mx-4" shape="grid" />}

            {!isSearching && home !== null && (
                <View className="px-4">
                    <StoreBanner deck={home.deck ?? []} onOpen={open} onShopNow={toAllMerchandise} />
                </View>
            )}

            {onSale.length > 0 && (
                <View>
                    <SectionTitle
                        icon={<Flame size={18} color="#dc2626" />}
                        iconClass="bg-red-50"
                        title="On Sale"
                        description="Lower prices for a short time"
                        onViewAll={() => choose('on_sale')}
                    />
                    <ProductRow products={onSale} width={width} onOpen={open} heartFor={heartFor} />
                </View>
            )}

            {home !== null && !(isSearching && preorders.length === 0) && (
                <View>
                    <SectionTitle
                        icon={<Clock size={18} color={NAVY} />}
                        iconClass="bg-indigo-50"
                        title="Preorder"
                        countdown={closing ? countdownParts(closing.at - now) : null}
                        onViewAll={preorders.length > 0 ? () => choose('preorder') : undefined}
                    />
                    {preorders.length === 0 ? (
                        <View className="px-4">
                            <EmptyNote>No preorders right now. New items appear here before they arrive.</EmptyNote>
                        </View>
                    ) : (
                        <ProductRow products={preorders} width={width} onOpen={open} heartFor={heartFor} />
                    )}
                </View>
            )}

            {home !== null && home.uniform_sets.length > 0 && (
                <View className="px-4">
                    <SectionTitle
                        icon={<Shirt size={18} color={NAVY} />}
                        iconClass="bg-indigo-50"
                        title="Uniform Sets"
                        description="The whole uniform in one go, in your sizes"
                        flush
                    />
                    {setNotice && (
                        <View className="mb-3 gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                            <View className="flex-row items-start gap-2">
                                <CircleCheck size={18} color="#047857" />
                                <Text className="flex-1 font-sans-semibold text-sm text-emerald-800">{setNotice}</Text>
                            </View>
                            <Pressable
                                onPress={() => router.navigate('/cart')}
                                accessibilityRole="button"
                                className="self-start rounded-lg border border-emerald-300 bg-white px-4 py-2 active:bg-emerald-100"
                            >
                                <Text className="font-sans-bold text-sm text-emerald-800">View Cart</Text>
                            </Pressable>
                        </View>
                    )}
                    <View className="gap-2.5">
                        {home.uniform_sets.map((set) => (
                            <View key={set.id} className="flex-row items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                                <View className="h-16 w-16 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                                    {set.photo_url ? (
                                        <Image source={{ uri: set.photo_url }} style={{ width: 64, height: 64 }} resizeMode="cover" />
                                    ) : (
                                        <Shirt size={22} color="#cbd5e1" />
                                    )}
                                </View>
                                <View className="flex-1 gap-0.5">
                                    <Text className="font-sans-bold text-sm text-slate-900">{set.name}</Text>
                                    <Text className="font-sans text-xs text-slate-500">
                                        {set.options
                                            .map((item) => `${item.label}: ${item.top.kind} + ${item.bottoms.map((piece) => piece.kind).join(' or ')}`)
                                            .join(' · ')}
                                    </Text>
                                    <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                                        {set.price_from ? <Text className="font-sans text-xs text-slate-500">From </Text> : null}
                                        {formatPeso(set.price_centavos)}
                                        <Text className="font-sans text-xs text-slate-500"> / set</Text>
                                    </Text>
                                </View>
                                <Pressable
                                    onPress={() => {
                                        if (user === null) {
                                            router.push('/login');

                                            return;
                                        }

                                        setSetNotice(null);
                                        setBuyingSet(set);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Buy the ${set.name}`}
                                    className="rounded-lg px-3 py-2.5 active:opacity-80"
                                    style={{ backgroundColor: NAVY }}
                                >
                                    <Text className="font-sans-bold text-xs text-white">Buy the Set</Text>
                                </Pressable>
                            </View>
                        ))}
                    </View>
                </View>
            )}

            <View onLayout={(event) => (merchandiseY.current = event.nativeEvent.layout.y)}>
                <SectionTitle
                    icon={<Store size={18} color={NAVY} />}
                    iconClass="bg-indigo-50"
                    title="All Merchandise"
                    description="Uniforms, clothing and more"
                    count={total !== null ? itemsText(total) : undefined}
                />
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, paddingHorizontal: SIDE }}
                >
                    {[{ value: null, label: 'All' }, ...(home?.types ?? [])].map((chip) => {
                        const on = type === chip.value;

                        return (
                            <Pressable
                                key={chip.label}
                                onPress={() => setType(chip.value)}
                                accessibilityRole="button"
                                accessibilityState={{ selected: on }}
                                className={`h-9 justify-center rounded-lg border px-3.5 ${on ? '' : 'border-slate-200 bg-white active:bg-slate-100'}`}
                                style={on ? { backgroundColor: NAVY, borderColor: NAVY } : undefined}
                            >
                                <Text className={`font-sans-bold text-[13px] ${on ? 'text-white' : 'text-slate-600'}`}>{chip.label}</Text>
                            </Pressable>
                        );
                    })}
                </ScrollView>
            </View>
        </View>
    );

    const fullHeader =
        mode === 'on_sale' ? (
            <View className="gap-3 pb-1">
                {error && <LoadError message={error} onRetry={loadAll} className="mx-4" shape="grid" compact={fullList !== null} />}
                <SectionTitle
                    icon={<Flame size={18} color="#dc2626" />}
                    iconClass="bg-red-50"
                    title="On Sale"
                    description="Lower prices for a short time"
                    count={fullList ? itemsText(fullList.length) : undefined}
                />
            </View>
        ) : (
            <View className="gap-1 pb-1">
                {error && <LoadError message={error} onRetry={loadAll} className="mx-4 mb-2" shape="grid" compact={fullList !== null} />}
                {closing && (
                    <View className="mx-4 mt-1 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                        <View className="flex-row items-center gap-2.5">
                            <View className="h-10 w-10 items-center justify-center rounded-lg bg-amber-100">
                                <CalendarClock size={20} color="#b45309" />
                            </View>
                            <View className="flex-1">
                                <Text className="font-sans-bold text-base text-slate-900">
                                    Preorders close on {formatDate(closing.date)}
                                </Text>
                                {closing.expected && (
                                    <Text className="font-sans-semibold text-xs text-amber-800">
                                        Expected to arrive {closing.expected}
                                    </Text>
                                )}
                            </View>
                        </View>
                        <View className="mt-3 flex-row gap-2">
                            {countdownParts(closing.at - now).map((part) => (
                                <View key={part.unit} className="flex-1 items-center rounded-lg py-2" style={{ backgroundColor: NAVY }}>
                                    <Text className="font-sans-bold text-xl text-white">{part.value}</Text>
                                    <Text className="font-sans text-[11px] text-slate-300">{part.long}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}
                <SectionTitle
                    icon={<Clock size={18} color={NAVY} />}
                    iconClass="bg-indigo-50"
                    title="Preorder"
                    description="Order now, claim it when it arrives"
                    count={fullList ? itemsText(fullList.length) : undefined}
                />
            </View>
        );

    const fullEmpty =
        mode === 'on_sale' ? (
            <EmptyState
                icon={<Flame size={28} color="#dc2626" />}
                iconClass="bg-red-50"
                title={isSearching ? 'No sale items match your search' : 'Nothing is on sale right now'}
                text={
                    isSearching
                        ? 'Try another name, or clear the search.'
                        : 'Items with lower prices will show here as soon as the PROWARE office puts them on sale.'
                }
                onBrowse={toAllMerchandise}
            />
        ) : (
            <EmptyState
                icon={<Clock size={28} color="#b45309" />}
                iconClass="bg-amber-50"
                title={isSearching ? 'No preorders match your search' : 'No preorders right now'}
                text={
                    isSearching
                        ? 'Try another name, or clear the search.'
                        : 'New items show here before they arrive at the PROWARE office.'
                }
                onBrowse={toAllMerchandise}
            />
        );

    const typeLabel = home?.types.find((chip) => chip.value === type)?.label;

    return (
        <View className="flex-1 bg-white">
            {top}
            <FlatList
                ref={list}
                className="flex-1"
                data={mode === 'home' ? items : (fullList ?? [])}
                keyExtractor={(product) => String(product.id)}
                numColumns={2}
                columnWrapperStyle={{ gap: GAP, paddingHorizontal: SIDE }}
                contentContainerStyle={{ gap: GAP, paddingTop: 14, paddingBottom: 32 }}
                ListHeaderComponent={mode === 'home' ? homeHeader : fullHeader}
                renderItem={({ item }) => (
                    <ProductTile product={item} width={tileWidth} onOpen={open} heart={heartFor(item)} />
                )}
                ListEmptyComponent={
                    mode !== 'home' ? (
                        fullList === null ? (
                            error ? null : <LoadingState className="mx-4 mt-2" shape="grid" />
                        ) : (
                            fullEmpty
                        )
                    ) : home === null ? null : (
                        <View className="gap-3 px-4">
                            <EmptyNote>
                                {isSearching && type === null && onSale.length + preorders.length + home.uniform_sets.length > 0
                                    ? `No other merchandise matches “${search.trim()}”. The matches are above.`
                                    : isSearching
                                      ? 'No merchandise matches your search. Try another name, or choose All.'
                                      : typeLabel
                                        ? `No ${typeLabel} to show right now.`
                                        : 'No merchandise yet. New items appear here as soon as they arrive at the PROWARE store.'}
                            </EmptyNote>
                            {(isSearching || type !== null) && (
                                <Pressable
                                    onPress={() => {
                                        setSearch('');
                                        setType(null);
                                    }}
                                    accessibilityRole="button"
                                    className="flex-row items-center gap-2 self-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 active:bg-slate-100"
                                >
                                    <X size={16} color="#334155" />
                                    <Text className="font-sans-bold text-sm text-slate-700">Show all merchandise</Text>
                                </Pressable>
                            )}
                        </View>
                    )
                }
                ListFooterComponent={
                    loadingMore ? (
                        <View className="items-center py-4">
                            <ActivityIndicator color={NAVY} />
                        </View>
                    ) : null
                }
                onEndReached={loadMore}
                onEndReachedThreshold={0.5}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
                keyboardShouldPersistTaps="handled"
            />
            <StoreSpotlight items={home?.spotlight ?? null} onOpen={open} />
            <UniformSetSheet
                set={buyingSet}
                mostPerItem={home?.most_per_item}
                onClose={() => setBuyingSet(null)}
                onAdded={(message) => {
                    setBuyingSet(null);
                    setSetNotice(message);
                    // The stock may have changed since the page opened.
                    void loadAll();
                }}
            />
            {bar && <UndoBar bar={bar} onClose={closeBar} />}
        </View>
    );
}

/**
 * When the first open preorder closes (the end of its closing day, on this
 * phone), and when it is expected; null when no preorder is open.
 */
function soonestClose(
    products: StorefrontTileProduct[],
    now: number,
): { at: number; date: string; expected: string | null } | null {
    const open = products
        .filter((product) => product.accepts_preorders && product.preorders_close_on)
        .map((product) => {
            const [year, month, day] = (product.preorders_close_on as string).slice(0, 10).split('-').map(Number);

            return {
                at: new Date(year, month - 1, day, 23, 59, 59).getTime(),
                date: product.preorders_close_on as string,
                expected: product.expected_arrival,
            };
        })
        .filter((close) => close.at > now)
        .sort((a, b) => a.at - b.at);

    return open[0] ?? null;
}

/** "2 days", "1 day" or "Today", on the Preorder pill. */
function daysLeftText(remaining: number): string {
    const days = Math.floor(remaining / DAY);

    return days >= 2 ? `${days} days` : days === 1 ? '1 day' : 'Today';
}

function countdownParts(remaining: number): { unit: string; long: string; value: string }[] {
    const minutes = Math.max(0, Math.floor(remaining / MINUTE));
    const pad = (value: number): string => String(value).padStart(2, '0');

    return [
        { unit: 'd', long: 'days', value: pad(Math.floor(minutes / 1440)) },
        { unit: 'h', long: 'hours', value: pad(Math.floor((minutes % 1440) / 60)) },
        { unit: 'm', long: 'minutes', value: pad(minutes % 60) },
    ];
}

function itemsText(count: number): string {
    return `${count} ${count === 1 ? 'item' : 'items'}`;
}

function SectionTitle({
    icon,
    iconClass,
    title,
    description,
    count,
    countdown,
    onViewAll,
    flush = false,
}: {
    icon: React.ReactNode;
    iconClass: string;
    title: string;
    description?: string;
    count?: string;
    countdown?: { unit: string; value: string }[] | null;
    onViewAll?: () => void;
    /** Already inside a padded box (Uniform Sets). */
    flush?: boolean;
}) {
    return (
        <View className={`mb-3 flex-row items-center gap-2.5 ${flush ? '' : 'px-4'}`}>
            <View className={`h-9 w-9 items-center justify-center rounded-lg ${iconClass}`}>{icon}</View>
            <View className="flex-1 flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
                <View className={countdown ? '' : 'flex-1'}>
                    <Text className="font-sans-bold text-lg leading-6 text-slate-900">{title}</Text>
                    {description && <Text className="font-sans text-xs text-slate-500">{description}</Text>}
                </View>
                {countdown && (
                    <View
                        className="flex-row gap-1"
                        accessibilityLabel={`Closes in ${countdown.map((part) => `${Number(part.value)}${part.unit}`).join(' ')}`}
                    >
                        {countdown.map((part) => (
                            <View key={part.unit} className="flex-row items-baseline rounded px-1.5 py-0.5" style={{ backgroundColor: NAVY }}>
                                <Text className="font-sans-bold text-[13px] text-white">{part.value}</Text>
                                <Text className="font-sans-bold text-[10px] text-white">{part.unit}</Text>
                            </View>
                        ))}
                    </View>
                )}
            </View>
            {count && <Text className="font-sans text-[13px] text-slate-500">{count}</Text>}
            {onViewAll && (
                <Pressable
                    onPress={onViewAll}
                    accessibilityRole="button"
                    accessibilityLabel={`View all: ${title}`}
                    className="h-9 justify-center rounded-lg border border-slate-300 bg-white px-3 active:bg-slate-100"
                >
                    <Text className="font-sans-bold text-[13px] text-slate-900">View all</Text>
                </Pressable>
            )}
        </View>
    );
}

function EmptyState({
    icon,
    iconClass,
    title,
    text,
    onBrowse,
}: {
    icon: React.ReactNode;
    iconClass: string;
    title: string;
    text: string;
    onBrowse: () => void;
}) {
    return (
        <View className="mx-4 items-center gap-2 rounded-xl border border-dashed border-slate-300 px-6 py-10">
            <View className={`mb-1.5 h-[60px] w-[60px] items-center justify-center rounded-[14px] ${iconClass}`}>{icon}</View>
            <Text className="text-center font-sans-bold text-base text-slate-900">{title}</Text>
            <Text className="mb-2 text-center font-sans text-[13px] leading-5 text-slate-500">{text}</Text>
            <Pressable
                onPress={onBrowse}
                accessibilityRole="button"
                className="flex-row items-center gap-2 rounded-lg px-4 py-3 active:opacity-80"
                style={{ backgroundColor: NAVY }}
            >
                <Store size={16} color="#ffffff" />
                <Text className="font-sans-bold text-sm text-white">Browse All Merchandise</Text>
            </Pressable>
        </View>
    );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
    return (
        <View className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6">
            <Text className="text-center font-sans-semibold text-sm text-slate-500">{children}</Text>
        </View>
    );
}
