import { ImageIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Pressable, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { formatPeso } from '@/lib/format';
import type { StorefrontTileProduct } from '@/lib/types';

const NAVY = '#0b1f4d';
const YELLOW = '#facc15';
const CHANGE_EVERY_MS = 3500;
/** After a swipe or a tap the cards wait this long before moving again. */
const WAIT_AFTER_TOUCH_MS = 3000;
const CARD_WIDTH = 78;
const CARD_PHOTO = 78;

/**
 * The store banner on Home (21 Dec 2026, like the website's; 31 Dec 2026, the
 * approved app storefront): Shop STI merch online, Shop Now, and five
 * products fanned out like a hand of cards: the front one with its name and
 * price, two tilted on each side. Every few
 * seconds the next product comes to the front; a swipe moves them too, and
 * they do not move by themselves for people who turned off animations.
 * Tapping a card opens that product.
 */
export default function StoreBanner({
    deck,
    onOpen,
    onShopNow,
}: {
    deck: StorefrontTileProduct[];
    onOpen: (product: StorefrontTileProduct) => void;
    onShopNow: () => void;
}) {
    const count = deck.length;
    const [front, setFront] = useState(0);
    const [reduceMotion, setReduceMotion] = useState(false);
    const [waitUntil, setWaitUntil] = useState(0);
    // The colour is drawn at the banner's measured size, so it still fills
    // the banner after the cards arrive and make it taller.
    const [size, setSize] = useState({ width: 0, height: 0 });
    const touchStartX = useRef<number | null>(null);

    useEffect(() => {
        AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
    }, []);

    // A new list (pull to refresh) starts again from the first card.
    useEffect(() => setFront(0), [count]);

    useEffect(() => {
        if (reduceMotion || count < 2) {
            return;
        }

        const timer = setInterval(() => {
            if (Date.now() >= waitUntil) {
                setFront((current) => (current + 1) % count);
            }
        }, CHANGE_EVERY_MS);

        return () => clearInterval(timer);
    }, [reduceMotion, count, waitUntil]);

    const move = (step: number): void => {
        setWaitUntil(Date.now() + WAIT_AFTER_TOUCH_MS);
        setFront((current) => (current + step + count) % count);
    };

    return (
        <View className="gap-2.5">
            <View
                className="overflow-hidden rounded-[14px]"
                style={{ backgroundColor: NAVY, height: 178 }}
                onLayout={(event) => {
                    const { width, height } = event.nativeEvent.layout;
                    setSize((current) =>
                        current.width === width && current.height === height ? current : { width, height },
                    );
                }}
            >
                {size.height > 0 && (
                    <Svg width={size.width} height={size.height} style={{ position: 'absolute', top: 0, left: 0 }}>
                        <Defs>
                            <LinearGradient id="banner" x1="0" y1="0" x2="1" y2="1">
                                <Stop offset="0" stopColor={NAVY} />
                                <Stop offset="1" stopColor="#1d4ed8" />
                            </LinearGradient>
                        </Defs>
                        <Rect x="0" y="0" width={size.width} height={size.height} fill="url(#banner)" />
                    </Svg>
                )}

                <View className="flex-1 flex-row">
                    <View className="z-10 pl-4 pt-[18px]" style={{ width: count > 0 ? '58%' : '100%' }}>
                        <Text className="font-sans-bold text-[11px] tracking-wide" style={{ color: YELLOW }}>
                            OFFICIAL STI STORE
                        </Text>
                        <Text className="mt-1 font-sans-bold text-xl leading-6 text-white">Shop STI merch online</Text>
                        <Text numberOfLines={1} className="mt-1 font-sans text-[13px] text-slate-300">
                            Uniforms, shirts and more
                        </Text>
                        <Pressable
                            onPress={onShopNow}
                            accessibilityRole="button"
                            className="mt-3 self-start rounded-lg bg-white px-3.5 py-2.5 active:bg-slate-200"
                        >
                            <Text className="font-sans-bold text-[13px]" style={{ color: NAVY }}>
                                Shop Now
                            </Text>
                        </Pressable>
                    </View>

                    {count > 0 && (
                        <View
                            accessibilityRole="adjustable"
                            accessibilityLabel="Popular items"
                            className="flex-1 items-center"
                            onTouchStart={(event) => {
                                touchStartX.current = event.nativeEvent.pageX;
                            }}
                            onTouchEnd={(event) => {
                                const distance = event.nativeEvent.pageX - (touchStartX.current ?? event.nativeEvent.pageX);
                                touchStartX.current = null;

                                if (Math.abs(distance) > 30 && count > 1) {
                                    move(distance < 0 ? 1 : -1);
                                }
                            }}
                        >
                            {deck.map((product, index) => {
                                // -2 and -1 on the left, 0 in front, 1 and 2 on the right; the rest wait hidden.
                                const half = Math.floor(count / 2);
                                const from = count === 1 ? 0 : ((index - front + count + half) % count) - half;

                                return (
                                    <DeckCard
                                        key={product.id}
                                        product={product}
                                        from={Math.max(-3, Math.min(3, from))}
                                        animate={!reduceMotion}
                                        onPress={() => {
                                            setWaitUntil(Date.now() + WAIT_AFTER_TOUCH_MS);
                                            onOpen(product);
                                        }}
                                    />
                                );
                            })}
                        </View>
                    )}
                </View>
            </View>

            {count > 1 && (
                <View className="flex-row justify-center gap-1.5" importantForAccessibility="no-hide-descendants">
                    {deck.map((product, index) => (
                        <View
                            key={product.id}
                            className={`h-1.5 rounded-sm ${index === front ? 'w-[18px]' : 'w-1.5 bg-slate-300'}`}
                            style={index === front ? { backgroundColor: NAVY } : undefined}
                        />
                    ))}
                </View>
            )}
        </View>
    );
}

function DeckCard({
    product,
    from,
    animate,
    onPress,
}: {
    product: StorefrontTileProduct;
    /** Its place: 0 in front, -2 to 2 fanned out beside it, -3 and 3 hidden. */
    from: number;
    animate: boolean;
    onPress: () => void;
}) {
    const place = useRef(new Animated.Value(from)).current;

    useEffect(() => {
        if (!animate) {
            place.setValue(from);

            return;
        }

        Animated.timing(place, { toValue: from, duration: 600, useNativeDriver: true }).start();
    }, [from, animate, place]);

    const inFront = from === 0;
    const hidden = Math.abs(from) > 2;

    return (
        <Animated.View
            pointerEvents={inFront ? 'auto' : 'none'}
            style={{
                position: 'absolute',
                bottom: 10,
                width: CARD_WIDTH,
                zIndex: 4 - Math.abs(from),
                opacity: place.interpolate({ inputRange: [-3, -2, 0, 2, 3], outputRange: [0, 1, 1, 1, 0] }),
                transform: [
                    {
                        translateX: place.interpolate({
                            inputRange: [-3, -2, -1, 0, 1, 2, 3],
                            outputRange: [-76, -58, -30, 0, 30, 58, 76],
                        }),
                    },
                    {
                        translateY: place.interpolate({
                            inputRange: [-2, -1, 0, 1, 2],
                            outputRange: [16, 6, 0, 6, 16],
                            extrapolate: 'clamp',
                        }),
                    },
                    {
                        rotate: place.interpolate({
                            inputRange: [-3, -2, -1, 0, 1, 2, 3],
                            outputRange: ['-20deg', '-16deg', '-8deg', '0deg', '8deg', '16deg', '20deg'],
                        }),
                    },
                    {
                        scale: place.interpolate({
                            inputRange: [-3, -2, -1, 0, 1, 2, 3],
                            outputRange: [0.7, 0.82, 0.9, 1, 0.9, 0.82, 0.7],
                        }),
                    },
                ],
            }}
            importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        >
            <Pressable
                onPress={onPress}
                accessibilityRole="button"
                accessibilityLabel={`View ${product.name}`}
                className="rounded-[10px] bg-white p-1 shadow-lg shadow-black/40 active:scale-95"
            >
                <View
                    className="items-center justify-center overflow-hidden rounded-lg bg-slate-100"
                    style={{ height: CARD_PHOTO }}
                >
                    {product.photo_url ? (
                        <Image
                            source={{ uri: product.photo_url }}
                            style={{ width: CARD_WIDTH - 8, height: CARD_PHOTO }}
                            resizeMode="cover"
                        />
                    ) : (
                        <ImageIcon size={24} color="#cbd5e1" />
                    )}
                </View>
                <View className="px-1 pb-0.5 pt-1" style={{ opacity: inFront ? 1 : 0 }}>
                    <Text numberOfLines={1} className="font-sans-bold text-[10px] text-slate-900">
                        {product.name}
                    </Text>
                    <Text numberOfLines={1} className="font-sans-bold text-[11px]" style={{ color: NAVY }}>
                        {deckPrice(product)}
                    </Text>
                </View>
            </Pressable>
        </Animated.View>
    );
}

/** One short price: per piece (the sale price when on sale), else the first pack's. */
function deckPrice({ price }: StorefrontTileProduct): string {
    const pack = price.packs[0];

    return price.piece_centavos !== null
        ? `${price.piece_from ? 'From ' : ''}${formatPeso(price.sale_centavos ?? price.piece_centavos)}`
        : pack
          ? `${formatPeso(pack.sale_price_centavos ?? pack.price_centavos)} / ${pack.name}`
          : '';
}
