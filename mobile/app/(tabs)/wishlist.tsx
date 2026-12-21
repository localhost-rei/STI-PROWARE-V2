import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CalendarClock, Heart, ImageIcon, ShoppingCart, Store, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import PriceLines from '@/components/PriceLines';
import SignInPrompt from '@/components/SignInPrompt';
import UndoBar, { type BarMessage } from '@/components/UndoBar';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { WishlistRow } from '@/lib/types';

const NAVY = '#0b1f4d';
const INK = '#0f172a';
const PINK = '#ec4899';
/** How long the bar (and Undo) stays after an item is taken out. */
const UNDO_MS = 4000;
/** Add, Preorder and Remove are the same size on every row (user's request). */
const ACTION_WIDTH = 104;

const TONES: Record<WishlistRow['status_tone'], string> = {
    green: 'text-emerald-700',
    amber: 'text-amber-700',
    red: 'text-red-600',
    blue: 'text-blue-700',
    slate: 'text-slate-500',
};

type Filter = 'all' | 'available' | 'unavailable';

const FILTERS: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'available', label: 'Available' },
    { value: 'unavailable', label: 'Unavailable' },
];

/** An item taken out but not yet sent, so Undo can put it back in its place. */
type Pending = { item: WishlistRow; index: number };

const fullName = (item: WishlistRow): string =>
    item.variant_label ? `${item.product_name} (${item.variant_label})` : item.product_name;

const matches = (item: WishlistRow, filter: Filter): boolean =>
    filter === 'all' || (filter === 'available' ? item.can_buy : !item.can_buy);

/** How much lower the sale price per piece is, e.g. 15 for "SALE −15%". */
function salePercent(item: WishlistRow): number | null {
    const { piece_centavos: price, sale_centavos: sale } = item.price;

    if (!item.on_sale || price === null || sale === null || price <= 0 || sale >= price) {
        return null;
    }

    return Math.round(((price - sale) / price) * 100);
}

/**
 * The Wishlist tab (21 Dec 2026): the buyer's wishlist, or Sign in while
 * browsing without an account.
 */
export default function WishlistTab() {
    const { user } = useAuth();

    return user ? (
        <WishlistScreen />
    ) : (
        <SignInPrompt title="Wishlist" icon={<Heart size={28} color="#2563eb" />}>
            Sign in with your STI email to save items to buy later.
        </SignInPrompt>
    );
}

/**
 * My Wishlist in the new look (21 Dec 2026, the user's compact list): the
 * navy top, All / Available / Unavailable buttons, and one row per item with
 * today's price, how many are left, a pink heart to take it out, and Add,
 * Preorder or Remove (all the same size). Taking an item out shows the navy
 * bar with Undo; it is only sent when the bar closes, so Undo puts it back
 * exactly where it was. Nothing is held for the buyer.
 */
function WishlistScreen() {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { request } = useAuth();
    const [items, setItems] = useState<WishlistRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<Filter>('all');
    const [bar, setBar] = useState<BarMessage | null>(null);
    const [canUndo, setCanUndo] = useState(false);

    const pending = useRef<Pending | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = (): void => {
        if (timer.current) {
            clearTimeout(timer.current);
            timer.current = null;
        }
    };

    const showBar = (next: BarMessage, undo: boolean): void => {
        clearTimer();
        setBar(next);
        setCanUndo(undo);
        timer.current = setTimeout(() => {
            timer.current = null;
            setBar(null);
            setCanUndo(false);
            void send();
        }, UNDO_MS);
    };

    // Puts an item back in its place (Undo, or when taking it out failed).
    const putBack = (taken: Pending): void =>
        setItems((current) => {
            if (current === null || current.some((each) => each.id === taken.item.id)) {
                return current;
            }

            const next = [...current];
            next.splice(Math.min(taken.index, next.length), 0, taken.item);

            return next;
        });

    // Sends the item taken out last. The server's list then replaces ours,
    // without an item that was taken out after it and is still waiting.
    const send = async (): Promise<void> => {
        const taken = pending.current;

        if (taken === null) {
            return;
        }

        pending.current = null;

        try {
            const result = await request<{ message: string; items: WishlistRow[] }>(`/wishlist/${taken.item.id}`, {
                method: 'DELETE',
            });
            const waiting = pending.current as Pending | null;

            setItems(result.items.filter((each) => each.id !== waiting?.item.id));
        } catch (caught) {
            putBack(taken);
            clearTimer();
            setCanUndo(false);
            setBar({
                type: 'error',
                message:
                    caught instanceof ApiError
                        ? caught.message
                        : `${fullName(taken.item)} could not be removed from your wishlist. Try again.`,
            });
        }
    };

    const takeOut = (item: WishlistRow): void => {
        if (items === null) {
            return;
        }

        // One Undo at a time: an earlier item still waiting is sent now.
        void send();

        const index = items.findIndex((each) => each.id === item.id);
        pending.current = { item, index };
        setItems(items.filter((each) => each.id !== item.id));
        showBar({ type: 'success', message: `${fullName(item)} has been removed from your wishlist.` }, true);
    };

    const undo = (): void => {
        const taken = pending.current;

        clearTimer();
        setBar(null);
        setCanUndo(false);

        if (taken !== null) {
            pending.current = null;
            putBack(taken);
        }
    };

    const closeBar = (): void => {
        clearTimer();
        setBar(null);
        setCanUndo(false);
        void send();
    };

    const load = useCallback(
        () =>
            request<{ items: WishlistRow[] }>('/wishlist')
                .then((result) => {
                    setItems(result.items);
                    setError(null);
                })
                .catch((caught) => setError(loadErrorMessage(caught, 'Your wishlist could not be loaded.'))),
        [request],
    );

    // Leaving the tab sends an item still waiting, so the store's hearts
    // show the wishlist as it is.
    const sendRef = useRef(send);
    sendRef.current = send;

    useFocusEffect(
        useCallback(() => {
            void load();

            return () => {
                clearTimer();
                setBar(null);
                setCanUndo(false);
                void sendRef.current();
            };
        }, [load]),
    );

    useEffect(() => () => clearTimer(), []);

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        clearTimer();
        setBar(null);
        await send();
        await load();
        setRefreshing(false);
    };

    const open = (item: WishlistRow, withSheet: boolean): void =>
        router.push({
            pathname: '/product/[id]',
            params: withSheet
                ? { id: String(item.product_id), add: '1', variant: item.product_variant_id ? String(item.product_variant_id) : '' }
                : { id: String(item.product_id) },
        });

    const all = items ?? [];
    const counts: Record<Filter, number> = {
        all: all.length,
        available: all.filter((item) => item.can_buy).length,
        unavailable: all.filter((item) => !item.can_buy).length,
    };
    const shown = all.filter((item) => matches(item, filter));

    const top = (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
            {isFocused && <StatusBar style="light" />}
            <View className="flex-row items-center gap-3">
                <View className="flex-1">
                    <Text className="font-sans-bold text-2xl text-white">My Wishlist</Text>
                    <Text className="font-sans text-xs text-slate-300">Saved to buy later · not held for you</Text>
                </View>
                {items !== null && all.length > 0 && (
                    <View className="h-8 justify-center rounded-full border border-white/20 bg-white/10 px-3">
                        <Text className="font-sans-bold text-[13px] text-white">
                            {all.length === 1 ? '1 item' : `${all.length} items`}
                        </Text>
                    </View>
                )}
            </View>
        </View>
    );

    const buttons = (
        <View className="mx-4 mt-3 flex-row gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
            {FILTERS.map(({ value, label }) => {
                const on = filter === value;

                return (
                    <Pressable
                        key={value}
                        onPress={() => setFilter(value)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`${label}, ${counts[value]}`}
                        className={`h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-lg border ${on ? '' : 'border-slate-200 bg-white active:bg-slate-100'}`}
                        style={on ? { backgroundColor: NAVY, borderColor: NAVY } : { borderBottomWidth: 3 }}
                    >
                        <Text className={`font-sans-bold text-[13px] ${on ? 'text-white' : 'text-slate-700'}`}>{label}</Text>
                        <View
                            className={`h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 ${on ? 'bg-white' : 'bg-slate-100'}`}
                        >
                            <Text className="font-sans-bold text-[11px]" style={{ color: on ? NAVY : '#475569' }}>
                                {counts[value]}
                            </Text>
                        </View>
                    </Pressable>
                );
            })}
        </View>
    );

    const emptyFilter =
        filter === 'available'
            ? 'No saved item is in stock right now. Items you can add to the cart show here.'
            : 'Every saved item can be added to the cart right now.';

    const renderRow = ({ item, index }: { item: WishlistRow; index: number }) => {
        const percent = salePercent(item);
        const gone = !item.can_buy && !item.can_preorder;

        return (
            <Pressable
                onPress={() => open(item, false)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${fullName(item)}`}
                className={`flex-row items-center gap-3 bg-white px-3 py-3 active:bg-slate-50 ${index > 0 ? 'border-t border-slate-100' : ''}`}
            >
                <View className="h-[62px] w-[62px] items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                    {item.photo_url ? (
                        <Image
                            source={{ uri: item.photo_url }}
                            style={{ width: 62, height: 62, opacity: gone ? 0.5 : 1 }}
                            resizeMode="cover"
                        />
                    ) : (
                        <ImageIcon size={22} color="#cbd5e1" />
                    )}
                    {percent !== null && (
                        <View className="absolute left-1 top-1 rounded bg-red-500 px-1">
                            <Text className="font-sans-bold text-[9px] text-white">−{percent}%</Text>
                        </View>
                    )}
                </View>

                <View className="flex-1 gap-0.5">
                    <Text className="font-sans-bold text-sm text-slate-900" numberOfLines={1}>
                        {item.product_name}
                    </Text>
                    {item.variant_label && <Text className="font-sans text-xs text-slate-500">{item.variant_label}</Text>}
                    <PriceLines price={item.price} small navy />
                    <Text className={`font-sans-bold text-xs ${TONES[item.status_tone]}`}>{item.status_text}</Text>
                </View>

                <View className="items-end gap-2.5">
                    <Pressable
                        onPress={() => takeOut(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${fullName(item)} from your wishlist`}
                        hitSlop={8}
                        className="h-8 w-8 items-center justify-center rounded-lg active:bg-pink-50"
                    >
                        <Heart size={21} color={PINK} fill={PINK} />
                    </Pressable>
                    {item.can_buy ? (
                        <Pressable
                            onPress={() => open(item, true)}
                            accessibilityRole="button"
                            accessibilityLabel={`Add ${fullName(item)} to the cart`}
                            className="h-[34px] flex-row items-center justify-center gap-1.5 rounded-lg active:opacity-80"
                            style={{ width: ACTION_WIDTH, backgroundColor: INK }}
                        >
                            <ShoppingCart size={15} color="#ffffff" />
                            <Text className="font-sans-bold text-[13px] text-white">Add</Text>
                        </Pressable>
                    ) : item.can_preorder ? (
                        <Pressable
                            onPress={() => open(item, true)}
                            accessibilityRole="button"
                            accessibilityLabel={`Preorder ${fullName(item)}`}
                            className="h-[34px] flex-row items-center justify-center gap-1.5 rounded-lg active:opacity-80"
                            style={{ width: ACTION_WIDTH, backgroundColor: NAVY }}
                        >
                            <CalendarClock size={15} color="#ffffff" />
                            <Text className="font-sans-bold text-[13px] text-white">Preorder</Text>
                        </Pressable>
                    ) : (
                        <Pressable
                            onPress={() => takeOut(item)}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${fullName(item)} from your wishlist`}
                            className="h-[34px] flex-row items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white active:bg-slate-100"
                            style={{ width: ACTION_WIDTH }}
                        >
                            <Trash2 size={15} color="#64748b" />
                            <Text className="font-sans-bold text-[13px] text-slate-600">Remove</Text>
                        </Pressable>
                    )}
                </View>
            </Pressable>
        );
    };

    const body =
        items === null ? (
            error ? (
                <LoadError message={error} onRetry={load} className="mx-4 mt-4" />
            ) : (
                <LoadingState className="mt-6" />
            )
        ) : all.length === 0 ? (
            <View className="mx-4 mt-5 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10">
                <View className="mb-1 h-14 w-14 items-center justify-center rounded-2xl bg-pink-50">
                    <Heart size={28} color={PINK} />
                </View>
                <Text className="self-stretch text-center font-sans-bold text-lg text-slate-900">Your wishlist is empty</Text>
                <Text className="text-center font-sans text-sm leading-5 text-slate-500">
                    Tap the heart on any item in the store to save it here for later.
                </Text>
                <Pressable
                    onPress={() => router.navigate('/')}
                    accessibilityRole="button"
                    className="mt-2 h-11 flex-row items-center gap-2 rounded-lg px-4 active:opacity-80"
                    style={{ backgroundColor: NAVY }}
                >
                    <Store size={17} color="#ffffff" />
                    <Text className="font-sans-bold text-sm text-white">Browse the Store</Text>
                </Pressable>
            </View>
        ) : null;

    return (
        <View className="flex-1 bg-page">
            {top}
            {body ?? (
                <FlatList
                    className="flex-1"
                    contentContainerStyle={{ paddingBottom: bar ? 96 : 24 }}
                    data={shown}
                    keyExtractor={(item) => String(item.id)}
                    ListHeaderComponent={
                        <View>
                            {buttons}
                            {error && <LoadError message={error} onRetry={load} className="mx-4 mt-3" />}
                        </View>
                    }
                    renderItem={renderRow}
                    CellRendererComponent={({ children, index, style, ...rest }) => (
                        <View
                            {...rest}
                            style={style}
                            className={`mx-4 overflow-hidden border-x border-slate-200 bg-white ${index === 0 ? 'mt-3 rounded-t-xl border-t' : ''} ${index === shown.length - 1 ? 'rounded-b-xl border-b' : ''}`}
                        >
                            {children}
                        </View>
                    )}
                    ListEmptyComponent={
                        <View className="mx-4 mt-3 items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8">
                            <Text className="text-center font-sans-semibold text-sm text-slate-500">{emptyFilter}</Text>
                            <Pressable
                                onPress={() => setFilter('all')}
                                accessibilityRole="button"
                                className="h-10 justify-center rounded-lg border border-slate-200 bg-white px-4 active:bg-slate-100"
                                style={{ borderStyle: 'solid', borderBottomWidth: 3 }}
                            >
                                <Text className="font-sans-bold text-sm text-slate-700">Show All</Text>
                            </Pressable>
                        </View>
                    }
                    ListFooterComponent={
                        shown.length > 0 ? (
                            <Text className="mx-4 mt-3 font-sans text-xs leading-5 text-slate-500">
                                Tap a button to see only those items. Tap the pink heart to take an item out.
                            </Text>
                        ) : null
                    }
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                />
            )}
            {bar && <UndoBar bar={bar} onUndo={canUndo ? undo : undefined} onClose={closeBar} />}
        </View>
    );
}
