import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, Heart, ImageIcon, Info, QrCode, Receipt, ShoppingCart, Store, Trash2, TriangleAlert } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import QuantityStepper from '@/components/QuantityStepper';
import SignInPrompt from '@/components/SignInPrompt';
import SuccessCheck, { RiseIn } from '@/components/SuccessCheck';
import UndoBar, { type BarMessage } from '@/components/UndoBar';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { buyerLimitMessage } from '@/lib/buyer-limit';
import { useCart } from '@/lib/cart';
import { cartRows, type CartRow } from '@/lib/cart-rows';
import { formatDate, formatPeso, formatUnits, isoDate } from '@/lib/format';
import { quantityProblem, typedQuantity } from '@/lib/quantity';
import type { CartLine, CartView, StudentOrder } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const PINK = '#ec4899';
/** How long a good-news bar (and Undo) stays; a failure stays until closed. */
const BAR_MS = 4000;

/** A message for the navy bar, with Undo when the change can be taken back. */
type Bar = BarMessage & { undo?: () => void };

/** The order just placed, with what the Order placed screen shows about it. */
type Placed = {
    order: StudentOrder;
    /** How many rows (items or sets) were ordered, and how many stayed in the cart. */
    ordered: number;
    left: number;
    /** Each ordered product's photo, from the cart (orders keep no photos). */
    photos: Record<string, string | null>;
};

const plural = (count: number, word: string): string => `${count} ${count === 1 ? word : `${word}s`}`;

/**
 * The Cart tab: the buyer's cart, or Sign in while browsing without an
 * account.
 */
export default function CartTab() {
    const { user } = useAuth();

    return user ? (
        <CartScreen />
    ) : (
        <SignInPrompt
            title="My Cart"
            subtitle="Today's prices · kept once you order"
            heading="Sign in to see your cart"
            icon={<ShoppingCart size={30} color={NAVY} />}
        />
    );
}

/**
 * My Cart in the new look (22 Dec 2026, the user's design C): the navy top,
 * Select all, one white card of rows (tick, photo, price, heart, trash, the
 * − n + box and the line total), and the white panel at the bottom with the
 * total and Place Order. Prices are today's until the order is placed.
 * Removing shows the navy bar with Undo, the same as the Wishlist.
 */
function CartScreen() {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { request } = useAuth();
    const { cart, refresh, replace } = useCart();
    const [refreshing, setRefreshing] = useState(false);
    const [placing, setPlacing] = useState(false);
    const [tooMany, setTooMany] = useState<string[]>([]);
    const [placed, setPlaced] = useState<Placed | null>(null);
    const [panelHeight, setPanelHeight] = useState(0);

    // Shown only while there is no cart to show at all.
    const [loadError, setLoadError] = useState<string | null>(null);

    const [bar, setBar] = useState<Bar | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = (): void => {
        if (timer.current) {
            clearTimeout(timer.current);
            timer.current = null;
        }
    };

    const closeBar = useCallback((): void => {
        clearTimer();
        setBar(null);
    }, []);

    const showBar = useCallback((next: Bar): void => {
        clearTimer();
        setBar(next);

        if (next.type === 'success') {
            timer.current = setTimeout(() => {
                timer.current = null;
                setBar(null);
            }, BAR_MS);
        }
    }, []);

    useEffect(() => () => clearTimer(), []);

    const load = useCallback(
        () =>
            refresh()
                .then(() => setLoadError(null))
                .catch((caught) => setLoadError(loadErrorMessage(caught, 'The cart could not be loaded.'))),
        [refresh],
    );

    // Prices and stock may have changed since it was last opened.
    useFocusEffect(
        useCallback(() => {
            void load();

            return () => closeBar();
        }, [load, closeBar]),
    );

    const lines = cart?.lines ?? [];
    const rows = cartRows(lines);
    const ticked = rows.filter((row) => row.line.selected);
    const allTicked = rows.length > 0 && ticked.length === rows.length;
    const tickedTooMany = ticked.some((row) => tooMany.includes(row.key));
    const tickedHaveProblems = tickedTooMany || ticked.some((row) => row.line.problem !== null);
    const canPlaceOrder = cart !== null && cart.can_place_order && !tickedTooMany;

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await refresh()
            .then(() => setLoadError(null))
            .catch((caught) => {
                if (!offlineAction(caught, pullToRefresh)) {
                    showBar({ type: 'error', message: loadErrorMessage(caught, 'The cart could not be loaded.') });
                }
            });
        setRefreshing(false);
    };

    const placeOrder = async (): Promise<void> => {
        setPlacing(true);
        closeBar();

        const photos: Record<string, string | null> = {};
        ticked.forEach((row) => row.lines.forEach((line) => (photos[line.product_name] = line.photo_url)));

        try {
            const result = await request<{ message: string; order: StudentOrder }>('/orders', { method: 'POST' });

            setPlaced({ order: result.order, ordered: ticked.length, left: rows.length - ticked.length, photos });
            refresh().catch(() => undefined);
        } catch (caught) {
            if (offlineAction(caught, placeOrder)) {
                return;
            }

            showBar({
                type: 'error',
                message: caught instanceof ApiError ? caught.message : 'The order could not be placed. Try again.',
            });
            // The cart may have changed (for example, an item sold out).
            refresh().catch(() => undefined);
        } finally {
            setPlacing(false);
        }
    };

    // The tick changes at once; the total follows when the server answers.
    // If it cannot be saved, the ticks go back to how they were.
    const selectLines = async (ids: number[], selected: boolean): Promise<void> => {
        const before = cart;

        if (cart) {
            replace({
                ...cart,
                lines: cart.lines.map((line) => (ids.includes(line.id) ? { ...line, selected } : line)),
            });
        }

        try {
            const result = await request<{ cart: CartView }>('/cart-selection', {
                method: 'PATCH',
                body: { cart_item_ids: ids, selected },
            });

            replace(result.cart);
        } catch (caught) {
            if (offlineAction(caught, () => selectLines(ids, selected))) {
                return;
            }

            showBar({
                type: 'error',
                message: caught instanceof ApiError ? caught.message : 'The tick could not be saved. Try again.',
            });

            if (before) {
                replace(before);
            }

            refresh().catch(() => undefined);
        }
    };

    if (placed) {
        return (
            <OrderPlaced
                placed={placed}
                onDone={(next) => {
                    setPlaced(null);

                    if (next === 'slip') {
                        router.navigate('/orders?show=orders');
                        router.push(`/slip/${placed.order.id}`);

                        return;
                    }

                    router.navigate(next === 'orders' ? '/orders?show=orders' : '/');
                }}
            />
        );
    }

    const top = (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
            {isFocused && <StatusBar style="light" />}
            <View className="flex-row items-center gap-3">
                <View className="flex-1">
                    <Text className="font-sans-bold text-2xl text-white">My Cart</Text>
                    <Text className="font-sans text-xs text-slate-300">Today&apos;s prices · kept once you order</Text>
                </View>
                {rows.length > 0 && (
                    <View className="h-8 justify-center rounded-full border border-white/20 bg-white/10 px-3">
                        <Text className="font-sans-bold text-[13px] text-white">{plural(rows.length, 'item')}</Text>
                    </View>
                )}
            </View>
        </View>
    );

    const body =
        cart === null ? (
            loadError ? (
                <LoadError message={loadError} onRetry={load} className="mx-4 mt-4" />
            ) : (
                <LoadingState className="mt-6" />
            )
        ) : rows.length === 0 ? (
            <ScrollView
                contentContainerStyle={{ padding: 16 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                <View className="mt-1 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10">
                    <View className="mb-1 h-14 w-14 items-center justify-center rounded-2xl bg-blue-50">
                        <ShoppingCart size={28} color={NAVY} />
                    </View>
                    <Text className="self-stretch text-center font-sans-bold text-lg text-slate-900">Your cart is empty</Text>
                    <Text className="text-center font-sans text-sm leading-5 text-slate-500">
                        Tap Add to Cart on any item in the store, then order it here.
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
            </ScrollView>
        ) : (
            <ScrollView
                className="flex-1"
                contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: bar ? 96 : 16, gap: 12 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                keyboardShouldPersistTaps="handled"
            >
                <Pressable
                    onPress={() => selectLines(lines.map((line) => line.id), !allTicked)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: allTicked }}
                    className="h-12 flex-row items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 active:bg-slate-50"
                >
                    <TickBox ticked={allTicked} />
                    <Text className="font-sans-bold text-sm text-slate-800">Select all</Text>
                    <Text className="font-sans-semibold text-sm text-slate-500">
                        ({ticked.length} of {rows.length})
                    </Text>
                </Pressable>

                <View className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {rows.map((row, position) => (
                        <CartLineRow
                            key={row.key}
                            row={row}
                            first={position === 0}
                            onChanged={replace}
                            onMessage={showBar}
                            onTooMany={(key, isTooMany) =>
                                setTooMany((keys) =>
                                    isTooMany
                                        ? keys.includes(key)
                                            ? keys
                                            : [...keys, key]
                                        : keys.filter((other) => other !== key),
                                )
                            }
                            onTick={() => selectLines(row.lines.map((line) => line.id), !row.line.selected)}
                        />
                    ))}
                </View>
            </ScrollView>
        );

    return (
        <View className="flex-1 bg-page">
            {top}
            {body}

            {cart !== null && rows.length > 0 && (
                <View
                    onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)}
                    className="gap-2.5 rounded-t-2xl border-t border-slate-200 bg-white px-4 pb-3 pt-3.5"
                    style={{
                        shadowColor: '#0f172a',
                        shadowOpacity: 0.08,
                        shadowRadius: 12,
                        shadowOffset: { width: 0, height: -4 },
                        elevation: 8,
                    }}
                >
                    <View className="flex-row items-end justify-between gap-3">
                        <Text className="font-sans-semibold text-sm text-slate-600">
                            {ticked.length} of {plural(rows.length, 'item')}
                        </Text>
                        <View className="flex-row items-baseline gap-1.5">
                            <Text className="font-sans text-xs text-slate-500">Total</Text>
                            <Text className="font-sans-bold text-2xl" style={{ color: NAVY }}>
                                {formatPeso(cart.total_centavos)}
                            </Text>
                        </View>
                    </View>

                    {ticked.length === 0 ? (
                        <PanelNote tone="slate" text="Tick the items you want to order." />
                    ) : tickedHaveProblems ? (
                        <PanelNote tone="red" text="Fix or untick the items marked in red first." />
                    ) : (
                        <PanelNote tone="steps" text="" />
                    )}

                    <Pressable
                        onPress={placeOrder}
                        disabled={!canPlaceOrder || placing}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canPlaceOrder || placing }}
                        className={`h-12 flex-row items-center justify-center gap-2 rounded-xl ${canPlaceOrder ? 'active:opacity-85' : ''}`}
                        style={{ backgroundColor: canPlaceOrder ? NAVY : '#94a3b8' }}
                    >
                        {placing && <ActivityIndicator color="#ffffff" />}
                        <Text className="font-sans-bold text-base text-white">
                            {placing ? 'Placing Order…' : 'Place Order'}
                        </Text>
                    </Pressable>
                </View>
            )}

            {bar && (
                <UndoBar
                    bar={bar}
                    onUndo={
                        bar.undo
                            ? () => {
                                  const undo = bar.undo;

                                  closeBar();
                                  undo?.();
                              }
                            : undefined
                    }
                    onClose={closeBar}
                    bottom={rows.length > 0 ? panelHeight - 4 : 0}
                />
            )}
        </View>
    );
}

/** The line above Place Order: the steps, what to do first, or what is wrong. */
function PanelNote({ tone, text }: { tone: 'steps' | 'slate' | 'red'; text: string }) {
    if (tone === 'steps') {
        return (
            <View className="flex-row flex-wrap items-center gap-x-1.5">
                <Receipt size={15} color="#64748b" />
                <Text className="font-sans-semibold text-xs text-slate-600">Place order</Text>
                <Text className="font-sans text-xs text-slate-400">→</Text>
                <Text className="font-sans-semibold text-xs text-slate-600">Pay at the cashier</Text>
                <Text className="font-sans text-xs text-slate-400">→</Text>
                <Text className="font-sans-semibold text-xs text-slate-600">Claim at PROWARE</Text>
            </View>
        );
    }

    const red = tone === 'red';

    return (
        <View className="flex-row items-center gap-1.5">
            {red ? <TriangleAlert size={15} color="#dc2626" /> : <Info size={15} color="#64748b" />}
            <Text className={`flex-1 font-sans-semibold text-xs ${red ? 'text-red-600' : 'text-slate-600'}`}>{text}</Text>
        </View>
    );
}

/** A tick box for choosing what to order. */
function TickBox({ ticked }: { ticked: boolean }) {
    return (
        <View
            className="h-6 w-6 items-center justify-center rounded-md border-2"
            style={ticked ? { backgroundColor: NAVY, borderColor: NAVY } : { backgroundColor: '#ffffff', borderColor: '#cbd5e1' }}
        >
            {ticked && <Check size={15} color="#ffffff" strokeWidth={3} />}
        </View>
    );
}

/**
 * One item, or one uniform set (its top and bottom shown together, at the
 * price of the two, changed and removed as one).
 */
function CartLineRow({
    row,
    first,
    onChanged,
    onMessage,
    onTooMany,
    onTick,
}: {
    row: CartRow;
    first: boolean;
    onChanged: (cart: CartView) => void;
    onMessage: (bar: Bar) => void;
    onTooMany: (key: string, isTooMany: boolean) => void;
    onTick: () => void;
}) {
    const line: CartLine = row.line;
    const set = line.set;
    const name = set?.name ?? line.product_name;
    const { request } = useAuth();
    const [quantityText, setQuantityText] = useState(String(line.quantity));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Kept as typed: ".5", "-1" or letters show in red (QuantityStepper) and are not saved.
    const shownQuantity = typedQuantity(quantityText) ?? line.quantity;
    const wrongNumber = quantityProblem(quantityText) !== null;
    const tooMany = line.most_allowed > 0 && (typedQuantity(quantityText) ?? 0) > line.most_allowed;
    const marked = line.selected && (line.problem !== null || tooMany);

    // Follow the server's number (after a save, or when the cart reloads).
    useEffect(() => {
        setQuantityText(String(line.quantity));
    }, [line.quantity]);

    // Place Order waits until a wrong or too-high number is corrected.
    useEffect(() => {
        onTooMany(row.key, tooMany || wrongNumber);

        return () => onTooMany(row.key, false);
    }, [row.key, tooMany, wrongNumber]);

    const save = async (value: number): Promise<void> => {
        setQuantityText(String(value));

        if (value === line.quantity) {
            return;
        }

        setBusy(true);

        try {
            const result = await request<{ cart: CartView }>(`/cart/${line.id}`, {
                method: 'PATCH',
                body: { quantity: value },
            });

            setError(null);
            onChanged(result.cart);
        } catch (caught) {
            if (offlineAction(caught, () => save(value))) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The number could not be changed. Try again.');
            setQuantityText(String(line.quantity));
        } finally {
            setBusy(false);
        }
    };

    const what = set
        ? set.name
        : `${line.product_name}${[line.variant_label, line.unit_name !== 'Piece' ? line.unit_name : null]
              .filter(Boolean)
              .join(', ')
              .replace(/^(.+)$/, ' ($1)')}`;

    // Undo after removing puts it back as it was (the row is gone by then).
    const putBack = async (): Promise<void> => {
        const undo =
            set && set.uniform_set_id !== null && set.top_variant_id !== null && set.bottom_variant_id !== null
                ? {
                      path: `/uniform-sets/${set.uniform_set_id}/cart`,
                      body: { for: set.for, top_variant_id: set.top_variant_id, bottom_variant_id: set.bottom_variant_id },
                  }
                : {
                      path: `/products/${line.product_id}/cart`,
                      body: { product_variant_id: line.product_variant_id, product_pack_id: line.product_pack_id },
                  };

        try {
            const result = await request<{ message: string; cart: CartView }>(undo.path, {
                method: 'POST',
                body: { ...undo.body, quantity: line.quantity, undo_remove: true, selected: line.selected },
            });

            onChanged(result.cart);
            onMessage({ type: 'success', message: 'Put back in cart' });
        } catch (caught) {
            if (offlineAction(caught, putBack)) {
                return;
            }

            onMessage({
                type: 'error',
                message: caught instanceof ApiError ? caught.message : `${what} could not be put back. Add it again from the store.`,
            });
        }
    };

    // Buy it later: it goes to the wishlist and leaves the cart (not for sets).
    const moveToWishlist = async (): Promise<void> => {
        setBusy(true);

        try {
            const result = await request<{ message: string; cart: CartView }>(`/cart/${line.id}/wishlist`, {
                method: 'POST',
            });

            onChanged(result.cart);
            onMessage({ type: 'success', message: 'Moved to wishlist' });
        } catch (caught) {
            if (offlineAction(caught, moveToWishlist)) {
                setBusy(false);

                return;
            }

            setError(caught instanceof ApiError ? caught.message : `${what} could not be moved to your wishlist. Try again.`);
            setBusy(false);
        }
    };

    // Removed at once; the navy bar's Undo puts it back.
    const remove = async (): Promise<void> => {
        setBusy(true);

        try {
            const result = await request<{ cart: CartView }>(`/cart/${line.id}`, { method: 'DELETE' });

            onChanged(result.cart);
            onMessage({
                type: 'success',
                message: 'Removed from cart',
                undo: () => void putBack(),
            });
        } catch (caught) {
            if (offlineAction(caught, remove)) {
                setBusy(false);

                return;
            }

            setError(caught instanceof ApiError ? caught.message : `${what} could not be removed. Try again.`);
            setBusy(false);
        }
    };

    const detail = set
        ? `${set.for_label} · ${row.lines
              .map((item) => `${item.product_name}${item.variant_label ? ` (${item.variant_label})` : ''}`)
              .join(' + ')}`
        : [line.variant_label, line.pieces_per_unit > 1 ? `${line.unit_name} of ${line.pieces_per_unit}` : 'By the piece']
              .filter(Boolean)
              .join(' · ');

    const lineTotal = row.lines.reduce((sum, item) => sum + item.line_total_centavos, 0);
    const faded = line.selected ? 1 : 0.5;

    return (
        <View className={`gap-2.5 px-3 py-3 ${first ? '' : 'border-t border-slate-100'} ${marked ? 'bg-red-50' : 'bg-white'}`}>
            <View className="flex-row items-start gap-3">
                <Pressable
                    onPress={onTick}
                    hitSlop={10}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: line.selected }}
                    accessibilityLabel={`Order ${name}`}
                    className="pt-0.5"
                >
                    <TickBox ticked={line.selected} />
                </Pressable>

                <View
                    className="h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-lg bg-slate-100"
                    style={{ opacity: faded }}
                >
                    {line.photo_url ? (
                        <Image source={{ uri: line.photo_url }} style={{ width: 60, height: 60 }} resizeMode="cover" />
                    ) : (
                        <ImageIcon size={22} color="#cbd5e1" />
                    )}
                    {set && (
                        <View className="absolute bottom-1 left-1 rounded px-1" style={{ backgroundColor: NAVY }}>
                            <Text className="font-sans-bold text-[9px] text-white">SET</Text>
                        </View>
                    )}
                </View>

                <View className="flex-1 gap-0.5" style={{ opacity: faded }}>
                    <Text className="font-sans-bold text-sm text-slate-900" numberOfLines={2}>
                        {name}
                    </Text>
                    {detail !== '' && (
                        <Text className="font-sans text-xs text-slate-500" numberOfLines={2}>
                            {detail}
                        </Text>
                    )}
                    {set && set.price_centavos !== null && (
                        <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                            {formatPeso(set.price_centavos)}
                            <Text className="font-sans text-xs text-slate-400"> / set</Text>
                        </Text>
                    )}
                    {!set && line.unit_price_centavos !== null && (
                        <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                            {formatPeso(line.unit_price_centavos)}
                            <Text className="font-sans text-xs text-slate-400">
                                {' '}
                                / {line.pieces_per_unit > 1 ? line.unit_name : 'pc'}
                            </Text>
                            {line.on_sale ? <Text className="font-sans-bold text-xs text-red-600"> · On sale</Text> : null}
                        </Text>
                    )}
                </View>

                <View className="flex-row gap-2" style={{ opacity: line.selected ? 1 : 0.6 }}>
                    {!set && (
                        <Pressable
                            onPress={() => void moveToWishlist()}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${name} to your wishlist`}
                            className="h-8 w-8 items-center justify-center rounded-lg border border-pink-200 bg-white active:bg-pink-50"
                        >
                            <Heart size={16} color={PINK} />
                        </Pressable>
                    )}
                    <Pressable
                        onPress={() => void remove()}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${name}`}
                        className="h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white active:bg-red-50"
                    >
                        {busy ? <ActivityIndicator size="small" color="#dc2626" /> : <Trash2 size={16} color="#dc2626" />}
                    </Pressable>
                </View>
            </View>

            <View className="flex-row items-center gap-3 pl-[96px]" style={{ opacity: faded }}>
                <View className="flex-1">
                    <QuantityStepper
                        compact
                        value={quantityText}
                        onChange={setQuantityText}
                        onCommit={(quantity) => {
                            if (line.most_allowed > 0 && quantity > line.most_allowed) {
                                setQuantityText(String(quantity));

                                return;
                            }

                            void save(quantity);
                        }}
                        most={Math.max(line.most_allowed, 1)}
                        showLeft={!line.stopped_by_limit && !line.stopped_by_product}
                        keepTyped
                        invalid={tooMany}
                        unitText={
                            !set && line.pieces_per_unit > 1
                                ? `(${formatUnits(shownQuantity * line.pieces_per_unit, 'Piece')})`
                                : ''
                        }
                        disabled={busy}
                    />
                </View>
                <Text className="font-sans-bold text-base text-slate-900">
                    {line.unit_price_centavos !== null ? formatPeso(lineTotal) : '—'}
                </Text>
            </View>

            {(line.problem || tooMany || error) && (
                <View className="gap-1 pl-[96px]">
                    {line.problem && <RowWarning text={line.problem} />}
                    {tooMany && (
                        <RowWarning
                            text={
                                line.stopped_by_product
                                    ? `At most ${formatUnits(line.most_per_buyer ?? 0, 'Piece')} per buyer. Enter ${line.most_allowed} or fewer.`
                                    : line.stopped_by_limit
                                      ? buyerLimitMessage(line.most_allowed)
                                      : `Only ${set ? plural(line.most_allowed, 'set') : formatUnits(line.most_allowed, line.unit_name)} left. Enter ${line.most_allowed} or fewer.`
                            }
                        />
                    )}
                    {error && <RowWarning text={error} />}
                </View>
            )}
        </View>
    );
}

function RowWarning({ text }: { text: string }) {
    return (
        <View className="flex-row items-start gap-1.5">
            <TriangleAlert size={14} color="#dc2626" style={{ marginTop: 1 }} />
            <Text className="flex-1 font-sans-bold text-xs text-red-600">{text}</Text>
        </View>
    );
}

/** The ordered items, a uniform set's top and bottom shown as one row. */
function orderedRows(order: StudentOrder) {
    const rows: { key: string; name: string; detail: string; product: string; quantity: number; total: number }[] = [];

    order.items.forEach((item) => {
        const last = rows[rows.length - 1];
        const option = item.variant_label ? ` (${item.variant_label})` : '';

        if (item.set_name && last && last.key === `set:${item.set_name}`) {
            last.detail = `${last.detail} + ${item.product_name}${option}`;
            last.total += item.line_total_centavos;

            return;
        }

        rows.push({
            key: item.set_name ? `set:${item.set_name}` : `item:${item.id}`,
            name: item.set_name ?? item.product_name,
            detail: item.set_name
                ? `${item.product_name}${option}`
                : [item.variant_label, item.pieces_per_unit > 1 ? `${item.unit_name} of ${item.pieces_per_unit}` : 'By the piece']
                      .filter(Boolean)
                      .join(' · '),
            product: item.product_name,
            quantity: item.quantity,
            total: item.line_total_centavos,
        });
    });

    return rows;
}
/**
 * Order placed (22 Dec 2026): the navy top with the order number, the white
 * card with the animated check and the total, Show Issuance Slip, the items,
 * and See My Orders / Back to the Store. The slip says how to pay and claim.
 */
function OrderPlaced({ placed, onDone }: { placed: Placed; onDone: (next: 'slip' | 'orders' | 'store') => void }) {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { order } = placed;
    const day = order.placed_at ? formatDate(isoDate(new Date(order.placed_at))) : formatDate(isoDate(new Date()));

    return (
        <View className="flex-1 bg-page">
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
                {isFocused && <StatusBar style="light" />}
                <Text className="font-sans-bold text-2xl text-white">Order placed</Text>
                <Text className="font-sans text-xs text-slate-300">
                    {order.number ? `Order ${order.number} · ` : ''}
                    {day}
                </Text>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 12, gap: 12 }}>
                <View className="items-center gap-1 rounded-xl border border-slate-200 bg-white px-4 py-5">
                    <SuccessCheck />
                    <RiseIn delay={600}>
                        <Text className="mt-2 text-center font-sans-bold text-lg text-slate-900">Your order has been placed</Text>
                    </RiseIn>
                    <RiseIn delay={700}>
                        <Text className="font-sans-bold text-3xl" style={{ color: NAVY }}>
                            {formatPeso(order.total_centavos)}
                        </Text>
                    </RiseIn>
                    <RiseIn delay={800}>
                        <Text className="text-center font-sans text-xs text-slate-500">
                            {plural(placed.ordered, 'item')}
                            {placed.left > 0 ? ' · the unticked items stay in your cart' : ''}
                        </Text>
                    </RiseIn>
                </View>

                <Pressable
                    onPress={() => onDone('slip')}
                    accessibilityRole="button"
                    className="h-12 flex-row items-center justify-center gap-2 rounded-xl active:opacity-85"
                    style={{ backgroundColor: NAVY }}
                >
                    <QrCode size={18} color="#ffffff" />
                    <Text className="font-sans-bold text-base text-white">Show Issuance Slip</Text>
                </Pressable>

                <View className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {orderedRows(order).map((row, position) => {
                        const photo = placed.photos[row.product];

                        return (
                            <View
                                key={row.key}
                                className={`flex-row items-center gap-3 px-3 py-2.5 ${position === 0 ? '' : 'border-t border-slate-100'}`}
                            >
                                <View className="h-11 w-11 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                                    {photo ? (
                                        <Image source={{ uri: photo }} style={{ width: 44, height: 44 }} resizeMode="cover" />
                                    ) : (
                                        <ImageIcon size={18} color="#cbd5e1" />
                                    )}
                                </View>
                                <View className="flex-1">
                                    <Text className="font-sans-bold text-sm text-slate-900" numberOfLines={1}>
                                        {row.name}
                                    </Text>
                                    <Text className="font-sans text-xs text-slate-500" numberOfLines={2}>
                                        {row.detail}
                                    </Text>
                                </View>
                                <View className="items-end">
                                    <Text className="font-sans-bold text-sm text-slate-900">{formatPeso(row.total)}</Text>
                                    <Text className="font-sans text-xs text-slate-500">× {row.quantity}</Text>
                                </View>
                            </View>
                        );
                    })}
                </View>

                <View className="flex-row gap-3">
                    {(
                        [
                            ['orders', 'See My Orders'],
                            ['store', 'Back to the Store'],
                        ] as const
                    ).map(([next, label]) => (
                        <Pressable
                            key={next}
                            onPress={() => onDone(next)}
                            accessibilityRole="button"
                            className="h-12 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white active:bg-slate-100"
                            style={{ borderBottomWidth: 3 }}
                        >
                            <Text className="font-sans-bold text-sm text-slate-700">{label}</Text>
                        </Pressable>
                    ))}
                </View>
            </ScrollView>
        </View>
    );
}
