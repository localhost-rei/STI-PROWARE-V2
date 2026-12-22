import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
    ArrowLeft,
    Ban,
    CalendarClock,
    CircleCheck,
    Clock,
    Heart,
    ImageIcon,
    Info,
    ShieldCheck,
    ShoppingCart,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Pressable,
    ScrollView,
    Text,
    View,
    useWindowDimensions,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import AddToCartSheet from '@/components/AddToCartSheet';
import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import OptionRow from '@/components/OptionRow';
import PreorderSheet from '@/components/PreorderSheet';
import { saleEndsText } from '@/components/PriceLines';
import { takesPreorders } from '@/components/ProductTile';
import UndoBar, { type BarMessage } from '@/components/UndoBar';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatPeso, formatUnits } from '@/lib/format';
import { pickChoice, pickedVariant, startingPicks, type Picked } from '@/lib/option-picker';
import type { StorefrontPrice, StorefrontProductDetails } from '@/lib/types';

const NAVY = '#0b1f4d';
/** How long a success message stays (a failure stays until closed). */
const BAR_MS = 6000;

const anyVariant = (): boolean => true;
const isSoldOut = (variant: { availability: string }): boolean => variant.availability === 'sold_out';

type Done = 'cart' | 'preorder' | 'wishlist';
type Bar = BarMessage & { done?: Done };

/**
 * One product in the store's new look (22 Dec 2026, the user's design A):
 * the photos fill the top with round Back and heart buttons on them, and a
 * white card slides over them with the name, price and sizes. An item on
 * sale has "23% OFF" on the photo; a Coming Soon item has its two dates in
 * boxes. Tapping a size shows how many are left ("Only 2 left"). Add to
 * Cart or Preorder stays at the bottom and opens its picker; what it did
 * shows in the navy bar with a button to the next step.
 */
export default function ProductScreen() {
    // From My Wishlist: open the Add to Cart (or Preorder) sheet at once,
    // with the saved size or color chosen.
    const { id, add, variant: savedVariant } = useLocalSearchParams<{ id: string; add?: string; variant?: string }>();
    const startVariantId = savedVariant ? Number(savedVariant) : null;
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const isFocused = useIsFocused();
    const { user, request } = useAuth();
    const isBuyer = user === null || user.role === 'student' || user.role === 'employee';
    const [product, setProduct] = useState<StorefrontProductDetails | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [photoIndex, setPhotoIndex] = useState(0);
    const [picking, setPicking] = useState(false);
    const [saved, setSaved] = useState(false);
    const [savingHeart, setSavingHeart] = useState(false);
    const [bar, setBar] = useState<Bar | null>(null);
    const [footerHeight, setFooterHeight] = useState(0);
    const barTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const load = useCallback(
        () =>
            request<StorefrontProductDetails>(`/products/${id}`)
                .then((loaded) => {
                    setProduct(loaded);
                    setSaved(loaded.wishlisted === true);
                    setError(null);
                })
                .catch((caught) =>
                    setError(
                        caught instanceof ApiError && caught.status === 404
                            ? 'This item is no longer in the store.'
                            : loadErrorMessage(caught, 'The item could not be loaded.'),
                    ),
                ),
        [id, request],
    );

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => () => {
        if (barTimer.current) {
            clearTimeout(barTimer.current);
        }
    }, []);

    const showBar = (next: Bar): void => {
        if (barTimer.current) {
            clearTimeout(barTimer.current);
        }

        setBar(next);

        if (next.type === 'success') {
            barTimer.current = setTimeout(() => setBar(null), BAR_MS);
        }
    };

    // Opened from My Wishlist's Add to Cart: once the item is loaded.
    const [openedFromWishlist, setOpenedFromWishlist] = useState(false);

    useEffect(() => {
        if (add === '1' && product !== null && user !== null && !openedFromWishlist) {
            setOpenedFromWishlist(true);
            setPicking(true);
        }
    }, [add, product, user, openedFromWishlist]);

    const done = (message: string, kind: Done): void => {
        setPicking(false);
        // The View Cart button says what the server's last sentence says.
        showBar({ type: 'success', message: message.replace(' Open the cart to place the order.', ''), done: kind });

        if (kind === 'wishlist') {
            setSaved(true);
        }

        // The stock may have changed since the page opened.
        void load();
    };

    const toggleHeart = async (): Promise<void> => {
        if (user === null) {
            router.push('/login');

            return;
        }

        if (product === null || savingHeart) {
            return;
        }

        setSavingHeart(true);

        try {
            const result = await request<{ message: string; wishlisted_ids: number[] }>(
                `/products/${product.id}/wishlist-heart`,
                { method: 'POST' },
            );
            const nowSaved = result.wishlisted_ids.includes(product.id);

            setSaved(nowSaved);
            showBar({ type: 'success', message: result.message, done: nowSaved ? 'wishlist' : undefined });
        } catch (caught) {
            showBar({
                type: 'error',
                message: caught instanceof ApiError ? caught.message : 'The wishlist could not be changed. Try again.',
            });
        } finally {
            setSavingHeart(false);
        }
    };

    const comingSoon = product?.status === 'preorder';
    // Coming Soon, or out of stock in every size with sizes to preorder.
    const preorderOnly = product !== null && takesPreorders(product);
    const closed =
        product !== null &&
        ((product.sold_out && !product.accepts_preorders) || (comingSoon && !product.accepts_preorders));
    const photos =
        product === null
            ? []
            : product.photos.length > 0
              ? product.photos
              : product.photo_url
                ? [{ url: product.photo_url, label: null }]
                : [];
    const hasOptions = product !== null && (product.variants.length > 1 || product.options.length > 0);
    // The size or color tapped, to show how many of it are left (an option
    // with one choice counts as tapped).
    const [tapped, setTapped] = useState<Picked>({});
    const picked: Picked = product === null ? {} : { ...startingPicks(product.variants, anyVariant), ...tapped };
    const pickedOne = product === null ? undefined : pickedVariant(product.variants, product.options, picked);
    const percentOff = product === null ? null : salePercent(product.price);
    const optionWord =
        product !== null && product.options.length === 1 ? product.options[0].name.toLowerCase() : 'choice';
    const optionNames =
        product === null ? '' : product.options.map((option) => option.name.toLowerCase()).join(' and ') || 'choice';
    const someCrossedOut = !comingSoon && product !== null && product.variants.some(isSoldOut);
    const crossedCanPreorder = product !== null && product.variants.some((variant) => isSoldOut(variant) && variant.can_preorder);

    const onPhotoSwipe = (event: NativeSyntheticEvent<NativeScrollEvent>): void =>
        setPhotoIndex(Math.round(event.nativeEvent.contentOffset.x / width));

    const backButton = (
        <RoundButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={20} color="#0f172a" />
        </RoundButton>
    );

    if (product === null) {
        return (
            <View className="flex-1 bg-white">
                {isFocused && <StatusBar style="dark" />}
                <View style={{ paddingTop: insets.top + 10 }} className="px-3.5 pb-3">
                    {backButton}
                </View>
                {error ? <LoadError message={error} onRetry={load} /> : <LoadingState />}
            </View>
        );
    }

    return (
        <View className="flex-1 bg-white">
            {isFocused && <StatusBar style="light" />}
            <ScrollView contentContainerStyle={{ paddingBottom: footerHeight + 24 }}>
                <View style={{ width, height: width }} className="bg-slate-100">
                    {photos.length > 0 ? (
                        <ScrollView
                            horizontal
                            pagingEnabled
                            showsHorizontalScrollIndicator={false}
                            onMomentumScrollEnd={onPhotoSwipe}
                        >
                            {photos.map((photo) => (
                                <Image
                                    key={photo.url}
                                    source={{ uri: photo.url }}
                                    accessibilityLabel={photo.label ?? product.name}
                                    style={{ width, height: width, opacity: product.sold_out ? 0.55 : 1 }}
                                    resizeMode="cover"
                                />
                            ))}
                        </ScrollView>
                    ) : (
                        <View className="flex-1 items-center justify-center">
                            <ImageIcon size={48} color="#cbd5e1" />
                        </View>
                    )}

                    {/* A soft shade under the phone's clock and the two buttons. */}
                    <View pointerEvents="none" className="absolute left-0 right-0 top-0">
                        <Svg width={width} height={insets.top + 64}>
                            <Defs>
                                <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
                                    <Stop offset="0" stopColor="#000000" stopOpacity={0.35} />
                                    <Stop offset="1" stopColor="#000000" stopOpacity={0} />
                                </LinearGradient>
                            </Defs>
                            <Rect x={0} y={0} width={width} height={insets.top + 64} fill="url(#shade)" />
                        </Svg>
                    </View>

                    <View
                        style={{ top: insets.top + 8 }}
                        className="absolute left-3.5 right-3.5 flex-row items-center justify-between"
                    >
                        {backButton}
                        {isBuyer && (
                            <RoundButton
                                label={saved ? 'Remove from My Wishlist' : 'Save to My Wishlist'}
                                onPress={() => void toggleHeart()}
                            >
                                {savingHeart ? (
                                    <ActivityIndicator size="small" color="#ec4899" />
                                ) : (
                                    <Heart size={20} color="#ec4899" fill={saved ? '#ec4899' : 'transparent'} />
                                )}
                            </RoundButton>
                        )}
                    </View>

                    {percentOff !== null && (
                        <View className="absolute bottom-8 left-3.5 rounded-lg bg-red-600 px-2.5 py-1">
                            <Text className="font-sans-bold text-[13px] text-white">{percentOff}% OFF</Text>
                        </View>
                    )}
                    {photos.length > 1 && (
                        <View className="absolute bottom-8 right-3.5 rounded-full bg-black/50 px-2.5 py-0.5">
                            <Text className="font-sans-bold text-xs text-white">
                                {photoIndex + 1} / {photos.length}
                            </Text>
                        </View>
                    )}
                </View>

                <View className="-mt-5 rounded-t-[22px] bg-white px-4 pt-[18px]">
                    <StatusChip product={product} comingSoon={comingSoon} onSale={percentOff !== null} />

                    <Text className={`font-sans-bold text-[23px] leading-7 text-slate-900 ${percentOff !== null ? '' : 'mt-2'}`}>
                        {product.name}
                    </Text>

                    <PriceBlock price={product.price} />

                    {percentOff !== null && product.sale_ends_at && (
                        <View className="mt-2 flex-row items-center gap-1.5">
                            <Clock size={14} color="#dc2626" />
                            <Text className="font-sans-semibold text-[12.5px] text-red-600">
                                Sale {saleEndsText(product.sale_ends_at).toLowerCase()}
                            </Text>
                        </View>
                    )}

                    <View className="my-3.5 h-px bg-slate-100" />

                    {comingSoon && (product.preorders_close_on || product.expected_arrival) && (
                        <View className="mb-3 flex-row gap-2.5">
                            {product.preorders_close_on && (
                                <DateBox
                                    label={product.accepts_preorders ? 'Preorder until' : 'Preorders closed on'}
                                    value={formatDate(product.preorders_close_on)}
                                />
                            )}
                            {product.expected_arrival && (
                                <DateBox label="Expected to arrive" value={product.expected_arrival} />
                            )}
                        </View>
                    )}
                    {comingSoon && product.early_bird && (
                        <View className="mb-3 flex-row items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5">
                            <View className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5">
                                <Text className="font-sans-bold text-[11px] text-amber-700">Early bird</Text>
                            </View>
                            <Text className="flex-1 font-sans text-[13px] text-slate-700">
                                {product.early_bird.pieces_left > 0 ? (
                                    <>
                                        <Text className="font-sans-bold text-slate-900">
                                            {formatPeso(product.early_bird.price_centavos)}
                                        </Text>{' '}
                                        each for the first {product.early_bird.pieces} pcs · {product.early_bird.pieces_left} left
                                    </>
                                ) : (
                                    `All ${product.early_bird.pieces} early-bird pieces are taken.`
                                )}
                            </Text>
                        </View>
                    )}

                    <View className="gap-3">
                        {hasOptions &&
                            product.options.map((option) => (
                                <OptionRow
                                    key={option.name}
                                    option={option}
                                    picked={picked}
                                    variants={product.variants}
                                    canPick={anyVariant}
                                    isOut={comingSoon ? undefined : isSoldOut}
                                    navy
                                    onPick={(choice) =>
                                        setTapped(
                                            pickChoice(product.variants, product.options, picked, option.name, choice, anyVariant),
                                        )
                                    }
                                />
                            ))}

                        {/* A sold-out item says so in the grey box below instead. */}
                        {!comingSoon && !product.sold_out && pickedOne && <PiecesLeft variant={pickedOne} />}

                        {product.most_per_buyer != null && (
                            <View className="self-start rounded-lg bg-slate-100 px-3 py-1.5">
                                <Text className="font-sans-bold text-xs text-slate-600">
                                    Limit: {formatUnits(product.most_per_buyer, 'Piece')} per buyer
                                </Text>
                            </View>
                        )}

                        {hasOptions && !closed && (preorderOnly || someCrossedOut) && (
                            <Text className="font-sans text-xs leading-[18px] text-slate-500">
                                {preorderOnly
                                    ? `Choose your ${optionNames} when you tap Preorder.`
                                    : crossedCanPreorder
                                      ? `A crossed-out ${optionWord} has none left; you can preorder it when you tap Add to Cart.`
                                      : `A crossed-out ${optionWord} has none left.`}
                            </Text>
                        )}

                        {product.sold_out && !product.accepts_preorders && (
                            <View className="flex-row gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                                <Info size={17} color="#64748b" />
                                <Text className="flex-1 font-sans text-[12.5px] leading-[18px] text-slate-600">
                                    {product.available_soon
                                        ? 'More are on the way.'
                                        : hasOptions
                                          ? `Every ${optionWord} has been sold and preorders are not open.`
                                          : 'It has been sold out and preorders are not open.'}
                                    {isBuyer ? ' Tap the heart to keep it in your wishlist for later.' : ''}
                                </Text>
                            </View>
                        )}
                    </View>
                </View>
            </ScrollView>

            <View
                onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
                style={{
                    paddingBottom: insets.bottom + 12,
                    shadowColor: '#0f172a',
                    shadowOpacity: 0.06,
                    shadowRadius: 12,
                    shadowOffset: { width: 0, height: -4 },
                    elevation: 8,
                }}
                className="absolute bottom-0 left-0 right-0 border-t border-slate-200 bg-white px-4 pt-3"
            >
                {closed ? (
                    <View
                        accessibilityRole="button"
                        accessibilityState={{ disabled: true }}
                        className="h-[50px] items-center justify-center rounded-xl bg-slate-200"
                    >
                        <Text className="font-sans-bold text-[15px] text-slate-500">
                            {comingSoon ? 'Preorders closed' : product.available_soon ? 'Available soon' : 'Out of stock for now'}
                        </Text>
                    </View>
                ) : (
                    <Pressable
                        // Browsing needs no account; adding or preordering does.
                        // After signing in, the student is back on this item.
                        onPress={() => (user ? setPicking(true) : router.push('/login'))}
                        accessibilityRole="button"
                        className="h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                        style={{ backgroundColor: NAVY }}
                    >
                        {preorderOnly ? (
                            <CalendarClock size={19} color="#ffffff" />
                        ) : (
                            <ShoppingCart size={19} color="#ffffff" />
                        )}
                        <Text className="font-sans-bold text-[15.5px] text-white">
                            {preorderOnly ? 'Preorder' : 'Add to Cart'}
                        </Text>
                    </Pressable>
                )}
            </View>

            {bar && (
                <UndoBar
                    bar={bar}
                    bottom={footerHeight - 4}
                    action={
                        bar.done === undefined
                            ? undefined
                            : {
                                  label:
                                      bar.done === 'preorder'
                                          ? 'See My Preorders'
                                          : bar.done === 'wishlist'
                                            ? 'See My Wishlist'
                                            : 'View Cart',
                                  onPress: () => {
                                      setBar(null);

                                      if (bar.done === 'wishlist') {
                                          router.push('/wishlist');
                                      } else {
                                          router.navigate(bar.done === 'preorder' ? '/orders?show=preorders' : '/cart');
                                      }
                                  },
                              }
                    }
                    onClose={() => setBar(null)}
                />
            )}

            {preorderOnly ? (
                <PreorderSheet
                    product={product}
                    open={picking}
                    onClose={() => setPicking(false)}
                    onPlaced={(message) => done(message, 'preorder')}
                />
            ) : (
                <AddToCartSheet
                    product={product}
                    open={picking}
                    // The size saved in the wishlist, or the one tapped on this page.
                    startVariantId={startVariantId ?? (Object.keys(tapped).length > 0 ? (pickedOne?.id ?? null) : null)}
                    onClose={() => setPicking(false)}
                    onAdded={done}
                />
            )}
        </View>
    );
}

/** The round white buttons on the photo (Back, heart). */
function RoundButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={6}
            className="h-10 w-10 items-center justify-center rounded-full bg-white active:bg-slate-200"
            style={{
                shadowColor: '#0f172a',
                shadowOpacity: 0.18,
                shadowRadius: 10,
                shadowOffset: { width: 0, height: 4 },
                elevation: 5,
            }}
        >
            {children}
        </Pressable>
    );
}

/** The small tag above the name; an item on sale has its label on the photo instead. */
function StatusChip({
    product,
    comingSoon,
    onSale,
}: {
    product: StorefrontProductDetails;
    comingSoon: boolean;
    onSale: boolean;
}) {
    if (onSale) {
        return null;
    }

    const open = product.accepts_preorders;
    const { Icon, text, amber }: { Icon: LucideIcon; text: string; amber: boolean } = comingSoon
        ? { Icon: CalendarClock, text: 'Coming soon', amber: true }
        : product.sold_out
          ? product.available_soon
              ? { Icon: Clock, text: open ? 'Available soon · preorder open' : 'Available soon', amber: open }
              : { Icon: Ban, text: open ? 'Out of stock · preorder open' : 'Out of stock for now', amber: open }
          : { Icon: ShieldCheck, text: 'Official STI merchandise', amber: false };

    return (
        <View className={`flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1 ${amber ? 'bg-amber-50' : 'bg-slate-100'}`}>
            <Icon size={13} color={amber ? '#b45309' : '#475569'} />
            <Text className={`font-sans-bold text-[11.5px] ${amber ? 'text-amber-700' : 'text-slate-600'}`}>{text}</Text>
        </View>
    );
}

/** ₱850.00 ~~₱1,100.00~~ / pc in navy, then each pack students can buy. */
function PriceBlock({ price }: { price: StorefrontPrice }) {
    const [first, ...otherPacks] = price.packs;
    const main =
        price.piece_centavos !== null
            ? { now: price.sale_centavos ?? price.piece_centavos, was: price.sale_centavos !== null ? price.piece_centavos : null, unit: '/ pc' }
            : first
              ? {
                    now: first.sale_price_centavos ?? first.price_centavos,
                    was: first.sale_price_centavos !== null ? first.price_centavos : null,
                    unit: `/ ${first.name} of ${first.pieces}`,
                }
              : null;
    const packs = price.piece_centavos !== null ? price.packs : otherPacks;

    return (
        <View className="mt-1.5 gap-1">
            {main && (
                <View className="flex-row flex-wrap items-baseline gap-x-2">
                    {price.piece_from && <Text className="font-sans text-sm text-slate-500">From</Text>}
                    <Text className="font-sans-bold text-[27px]" style={{ color: NAVY }}>
                        {formatPeso(main.now)}
                    </Text>
                    {main.was !== null && (
                        <Text className="font-sans-semibold text-[15px] text-slate-400 line-through">{formatPeso(main.was)}</Text>
                    )}
                    <Text className="font-sans text-sm text-slate-400">{main.unit}</Text>
                </View>
            )}
            {packs.map((pack) => (
                <View key={pack.name} className="flex-row flex-wrap items-baseline gap-x-1.5">
                    <Text className="font-sans-bold text-[15px]" style={{ color: NAVY }}>
                        {formatPeso(pack.sale_price_centavos ?? pack.price_centavos)}
                    </Text>
                    {pack.sale_price_centavos !== null && (
                        <Text className="font-sans text-xs text-slate-400 line-through">{formatPeso(pack.price_centavos)}</Text>
                    )}
                    <Text className="font-sans text-[13px] text-slate-400">
                        / {pack.name} of {pack.pieces}
                    </Text>
                </View>
            ))}
        </View>
    );
}

/** "23" for ₱850 instead of ₱1,100 (by the piece, or the first pack). */
function salePercent(price: StorefrontPrice): number | null {
    const [was, now] =
        price.piece_centavos !== null
            ? [price.piece_centavos, price.sale_centavos]
            : [price.packs[0]?.price_centavos ?? null, price.packs[0]?.sale_price_centavos ?? null];

    if (was === null || now === null || was <= 0 || now >= was) {
        return null;
    }

    return Math.max(1, Math.round((1 - now / was) * 100));
}

function DateBox({ label, value }: { label: string; value: string }) {
    return (
        <View className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Text className="font-sans-semibold text-[11.5px] text-slate-500">{label}</Text>
            <Text className="mt-0.5 font-sans-bold text-[15px] text-slate-900">{value}</Text>
        </View>
    );
}

/** Straight to the point, for the size tapped: "Only 2 left", "3 left". */
function PiecesLeft({ variant }: { variant: StorefrontProductDetails['variants'][number] }) {
    if (variant.availability === 'sold_out') {
        return (
            <View className="flex-row items-center gap-1.5">
                <Ban size={15} color="#dc2626" />
                <Text className="font-sans-bold text-[13px] text-red-600">
                    {variant.available_soon ? 'None left · available soon' : 'None left'}
                </Text>
            </View>
        );
    }

    const few = variant.availability === 'almost_sold_out';

    return (
        <View className="flex-row items-center gap-1.5">
            {few ? <TriangleAlert size={15} color="#c2410c" /> : <CircleCheck size={15} color="#047857" />}
            <Text className={`font-sans-bold text-[13px] ${few ? 'text-orange-700' : 'text-emerald-700'}`}>
                {few ? `Only ${variant.stock_pieces} left` : `${variant.stock_pieces} left`}
            </Text>
        </View>
    );
}
