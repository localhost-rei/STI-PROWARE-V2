import { CircleCheck, Flame, ImageIcon, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, Text, View, useWindowDimensions } from 'react-native';

import { formatPeso } from '@/lib/format';
import type { StorefrontPrice, StorefrontSpotlightItem, StorefrontTileProduct } from '@/lib/types';

const NAVY = '#0b1f4d';

/** How long each item shows before the next one slides in. */
const SLIDE_MS = 4000;

/** Shown once each time the app is opened, not each time Home comes back. */
let shownThisLaunch = false;

/**
 * The store pop-up, like an ad, in the confirm box's look (new look 23 Dec
 * 2026: one fixed size for On Sale and Back in Stock alike): the first time Home loads after the app
 * opens, it shows the products that came back in stock or are on sale, one
 * at a time with a big photo, moving to the next by itself (a sideways swipe
 * on the photo and the dots switch too). View Item opens the product; X, Maybe Later, Back or tapping outside
 * hides it until the app is opened again. Nothing shows when there is
 * nothing back in stock or on sale.
 */
export default function StoreSpotlight({
    items,
    onOpen,
}: {
    items: StorefrontSpotlightItem[] | null;
    onOpen: (product: StorefrontTileProduct) => void;
}) {
    const { width } = useWindowDimensions();
    const [open, setOpen] = useState(false);
    const [index, setIndex] = useState(0);

    useEffect(() => {
        if (items !== null && items.length > 0 && !shownThisLaunch) {
            shownThisLaunch = true;
            setOpen(true);
        }
    }, [items]);

    const count = items?.length ?? 0;
    const countRef = useRef(count);
    countRef.current = count;

    // A sideways swipe on the photo goes to the next or previous item; a tap
    // still opens it (only a clearly sideways move takes the touch).
    const swipe = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponderCapture: (_, move) =>
                countRef.current > 1 && Math.abs(move.dx) > 12 && Math.abs(move.dx) > Math.abs(move.dy),
            onPanResponderRelease: (_, move) => {
                const total = countRef.current;

                if (total > 1 && Math.abs(move.dx) >= 40) {
                    setIndex((current) => (current + (move.dx < 0 ? 1 : -1) + total) % total);
                }
            },
        }),
    ).current;

    useEffect(() => {
        if (!open || count < 2) {
            return;
        }

        const timer = setInterval(() => setIndex((current) => (current + 1) % count), SLIDE_MS);

        return () => clearInterval(timer);
    }, [open, count, index]);

    const item = items?.[Math.min(index, count - 1)];

    if (!item) {
        return null;
    }

    const { product } = item;
    const backInStock = item.reason === 'back_in_stock';
    const cardWidth = Math.min(width - 52, 400);
    const view = (): void => {
        setOpen(false);
        onOpen(product);
    };

    return (
        <Modal
            visible={open}
            transparent
            animationType="fade"
            onRequestClose={() => setOpen(false)}
            statusBarTranslucent
        >
            <View className="flex-1 items-center justify-center">
                <Pressable
                    onPress={() => setOpen(false)}
                    accessibilityLabel="Close"
                    className="absolute inset-0 bg-slate-900/45"
                />
                <View style={{ width: cardWidth }} className="overflow-hidden rounded-[20px] bg-white">
                    <View {...swipe.panHandlers}>
                        <Pressable
                            onPress={view}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${product.name}`}
                            accessibilityHint={count > 1 ? 'Swipe left or right for the other items.' : undefined}
                            className="h-[250px] items-center justify-center bg-slate-100"
                        >
                            {product.photo_url ? (
                                <Image source={{ uri: product.photo_url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                            ) : (
                                <ImageIcon size={40} color="#cbd5e1" />
                            )}
                        </Pressable>
                        <View
                            className="absolute left-3.5 top-3.5 h-[26px] flex-row items-center gap-1 rounded-full px-2.5"
                            style={{ backgroundColor: backInStock ? '#059669' : '#dc2626' }}
                        >
                            {backInStock ? <CircleCheck size={14} color="#ffffff" /> : <Flame size={14} color="#ffffff" />}
                            <Text className="font-sans-bold text-xs text-white">{backInStock ? 'Back in Stock' : 'On Sale'}</Text>
                        </View>
                        <Pressable
                            onPress={() => setOpen(false)}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            hitSlop={8}
                            className="absolute right-3 top-3 h-[34px] w-[34px] items-center justify-center rounded-full active:opacity-80"
                            style={{ backgroundColor: 'rgba(255,255,255,0.92)' }}
                        >
                            <X size={18} color="#475569" />
                        </Pressable>
                    </View>

                    <View className="p-4">
                        <Text className="font-sans-bold text-lg text-slate-900" numberOfLines={1}>
                            {product.name}
                        </Text>
                        <SpotPrice price={product.price} />
                        <Text
                            className="mt-1 h-[18px] font-sans-bold text-[13px]"
                            style={{ color: backInStock ? '#059669' : '#dc2626' }}
                            numberOfLines={1}
                        >
                            {backInStock ? backText(item.back_in_stock) : offText(product.price)}
                        </Text>

                        <View className="mt-3.5 h-1.5 flex-row items-center justify-center gap-1.5">
                            {count > 1 &&
                                items?.map((entry, dot) => (
                                    <Pressable
                                        key={entry.product.id}
                                        onPress={() => setIndex(dot)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Show ${entry.product.name}`}
                                        hitSlop={8}
                                        className="h-1.5 rounded-full"
                                        style={{ width: dot === index ? 18 : 6, backgroundColor: dot === index ? NAVY : '#cbd5e1' }}
                                    />
                                ))}
                        </View>

                        <View className="mt-3.5 flex-row gap-2.5">
                            <Pressable
                                onPress={() => setOpen(false)}
                                accessibilityRole="button"
                                className="h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white active:bg-slate-50"
                            >
                                <Text className="font-sans-bold text-[15px] text-slate-900">Maybe Later</Text>
                            </Pressable>
                            <Pressable
                                onPress={view}
                                accessibilityRole="button"
                                className="h-11 flex-1 items-center justify-center rounded-xl active:opacity-90"
                                style={{ backgroundColor: NAVY }}
                            >
                                <Text className="font-sans-bold text-[15px] text-white">View Item</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

/** The normal price and the sale price, or the pack price for items sold only by the pack. */
function pricesOf(price: StorefrontPrice): { normal: number | null; sale: number | null; unit: string } {
    const pack = price.packs[0];

    return {
        normal: price.piece_centavos ?? pack?.price_centavos ?? null,
        sale: price.piece_centavos !== null ? price.sale_centavos : (pack?.sale_price_centavos ?? null),
        unit: price.piece_centavos !== null || !pack ? '/ pc' : `/ ${pack.name} of ${pack.pieces}`,
    };
}

/** The price row, always one line high so every item's box is the same size. */
function SpotPrice({ price }: { price: StorefrontPrice }) {
    const { normal, sale, unit } = pricesOf(price);

    return (
        <View className="mt-1 h-7 flex-row items-baseline gap-2">
            {normal !== null && (
                <>
                    {price.piece_from && <Text className="font-sans text-xs text-slate-400">From</Text>}
                    {sale !== null && <Text className="font-sans text-sm text-slate-400 line-through">{formatPeso(normal)}</Text>}
                    <Text className="font-sans-bold text-[21px]" style={{ color: NAVY }}>
                        {formatPeso(sale ?? normal)}
                    </Text>
                    <Text className="font-sans text-[13px] text-slate-400">{unit}</Text>
                </>
            )}
        </View>
    );
}

/** "₱70.00 off" for an item on sale. */
function offText(price: StorefrontPrice): string {
    const { normal, sale } = pricesOf(price);

    return normal !== null && sale !== null && normal > sale ? `${formatPeso(normal - sale)} off` : 'On sale now';
}

/** "M and L are back", "M is back", or "Back in stock" when no size is named. */
function backText(sizes: string[]): string {
    if (sizes.length === 0) {
        return 'Back in stock';
    }

    if (sizes.length === 1) {
        return `${sizes[0]} is back`;
    }

    return `${sizes.slice(0, -1).join(', ')} and ${sizes[sizes.length - 1]} are back`;
}