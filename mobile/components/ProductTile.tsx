import { CalendarClock, Clock, Heart, ImageIcon, ShoppingCart } from 'lucide-react-native';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import PriceLines, { saleEndsText } from '@/components/PriceLines';
import { formatDate, formatPeso } from '@/lib/format';
import type { StorefrontTileProduct } from '@/lib/types';

const NAVY = '#0b1f4d';
const INK = '#0f172a';

/**
 * Out of stock with nothing to preorder, or Coming Soon with preorders
 * closed: still shown, greyed, but nothing happens when it is tapped.
 */
export function isUnavailable(product: StorefrontTileProduct): boolean {
    return (product.sold_out || product.status === 'preorder') && !product.accepts_preorders;
}

/** Coming Soon, or out of stock with sizes students can preorder. */
export function takesPreorders(product: StorefrontTileProduct): boolean {
    return (product.status === 'preorder' || product.sold_out) && product.accepts_preorders;
}

/** How much lower the sale price per piece is, e.g. 15 for "SALE −15%". */
function salePercent(product: StorefrontTileProduct): number | null {
    const { piece_centavos: price, sale_centavos: sale } = product.price;

    if (price === null || sale === null || price <= 0 || sale >= price) {
        return null;
    }

    return Math.round(((price - sale) / price) * 100);
}

/** The wishlist heart on a tile's photo: filled pink when the item is saved. */
export type TileHeart = {
    saved: boolean;
    saving: boolean;
    onPress: () => void;
};

/**
 * A merchandise tile in the store's new look (Home, 21 Dec 2026): photo,
 * name, navy price and the button, like the website's. Badges: NEW (3 days
 * after its stock arrived), SALE −N% (and when it ends), PREORDER, "Only 3
 * left", and OUT OF STOCK (greyed; a Preorder button while it can be
 * preordered, otherwise none), or AVAILABLE SOON over a greyed, blurred
 * photo while more is on an uploaded eStore order. The heart saves it to the
 * wishlist. Tapping opens the product, unless it is unavailable.
 */
export default function ProductTile({
    product,
    width,
    onOpen,
    heart,
    compact = false,
}: {
    product: StorefrontTileProduct;
    width: number;
    onOpen: (product: StorefrontTileProduct) => void;
    /** Left out where the buyer has no wishlist (PROWARE staff). */
    heart?: TileHeart;
    /** The store's tiles (31 Dec 2026): a shorter photo and tighter spacing. */
    compact?: boolean;
}) {
    const comingSoon = product.status === 'preorder';
    const onSale = product.status === 'on_sale' && !product.sold_out;
    const unavailable = isUnavailable(product);
    const preorderButton = takesPreorders(product);
    const percent = onSale ? salePercent(product) : null;
    const photoHeight = Math.round(width * (compact ? 0.78 : 0.92));
    const buttonPadding = compact ? 'py-2' : 'py-2.5';

    return (
        <Pressable
            onPress={() => onOpen(product)}
            disabled={unavailable}
            accessibilityRole="button"
            accessibilityLabel={unavailable ? `${product.name}, unavailable` : `View ${product.name}`}
            accessibilityState={{ disabled: unavailable }}
            style={{ width }}
            className={`overflow-hidden rounded-xl border border-slate-200 bg-white active:opacity-80 ${unavailable ? 'opacity-70' : ''}`}
        >
            <View style={{ width, height: photoHeight }} className="items-center justify-center bg-slate-100">
                {product.photo_url ? (
                    <Image
                        source={{ uri: product.photo_url }}
                        style={{ width, height: photoHeight }}
                        resizeMode="cover"
                        blurRadius={product.available_soon ? 6 : 0}
                    />
                ) : (
                    <ImageIcon size={32} color="#cbd5e1" />
                )}

                {(product.is_new || onSale || comingSoon) && (
                    <View className="absolute left-2 top-2 flex-row gap-1">
                        {product.is_new && (
                            <View className="rounded-md bg-emerald-500 px-2 py-1">
                                <Text className="font-sans-bold text-[10px] text-white">NEW</Text>
                            </View>
                        )}
                        {onSale && (
                            <View className="rounded-md bg-red-500 px-2 py-1">
                                <Text className="font-sans-bold text-[10px] text-white">
                                    {percent !== null ? `SALE −${percent}%` : 'SALE'}
                                </Text>
                            </View>
                        )}
                        {comingSoon && (
                            <View className="rounded-md bg-amber-100 px-2 py-1">
                                <Text className="font-sans-bold text-[10px] text-amber-700">PREORDER</Text>
                            </View>
                        )}
                    </View>
                )}

                {product.almost_sold_out && product.pieces_left !== null && (
                    <View className="absolute bottom-2 left-2 rounded-md bg-orange-500 px-2 py-1">
                        <Text className="font-sans-bold text-[10px] text-white">Only {product.pieces_left} left</Text>
                    </View>
                )}

                {product.sold_out && (
                    <View
                        style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
                        className="absolute inset-0 items-center justify-center"
                    >
                        {product.available_soon ? (
                            <View className="flex-row items-center gap-1.5 rounded-md bg-white px-3 py-1.5">
                                <Clock size={13} color={INK} />
                                <Text className="font-sans-bold text-xs tracking-wide text-slate-900">AVAILABLE SOON</Text>
                            </View>
                        ) : (
                            <View className="rounded-md bg-slate-900 px-3 py-1.5">
                                <Text className="font-sans-bold text-xs tracking-wide text-white">OUT OF STOCK</Text>
                            </View>
                        )}
                    </View>
                )}

                {heart && (
                    <Pressable
                        onPress={heart.onPress}
                        disabled={heart.saving}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityState={{ selected: heart.saved, busy: heart.saving }}
                        accessibilityLabel={
                            heart.saved
                                ? `Remove ${product.name} from your wishlist`
                                : `Add ${product.name} to your wishlist`
                        }
                        className="absolute right-2 top-2 h-8 w-8 items-center justify-center rounded-lg bg-white shadow-sm shadow-slate-900/30 active:scale-90 active:bg-slate-100"
                    >
                        {heart.saving ? (
                            <ActivityIndicator size="small" color="#ec4899" />
                        ) : (
                            <Heart
                                size={17}
                                color={heart.saved ? '#ec4899' : INK}
                                fill={heart.saved ? '#ec4899' : 'none'}
                            />
                        )}
                    </Pressable>
                )}
            </View>

            {/* grow, not flex-1: in the sideways On Sale / Preorder rows a
                zero starting height let some phones squeeze the price and
                button out of sight under the photo. */}
            <View className={`grow ${compact ? 'gap-1 p-2' : 'gap-1.5 p-2.5'}`}>
                <Text numberOfLines={2} className={`font-sans-bold text-slate-900 ${compact ? 'text-[13px]' : 'text-sm'}`}>
                    {product.name}
                </Text>

                <PriceLines price={product.price} navy />

                {onSale && product.sale_ends_at && (
                    <Text className="font-sans-semibold text-[11px] text-slate-500">
                        {saleEndsText(product.sale_ends_at)}
                    </Text>
                )}
                {product.is_new && (
                    <Text className="font-sans-bold text-[11px] text-emerald-700">New stock is available. Order now.</Text>
                )}
                {comingSoon && product.preorders_close_on && (
                    <Text className="font-sans-bold text-[11px] text-amber-700">
                        {product.accepts_preorders
                            ? `Preorder until ${formatDate(product.preorders_close_on)}`
                            : 'Preorders closed'}
                    </Text>
                )}
                {comingSoon && product.expected_arrival && (
                    <Text className="font-sans-semibold text-[11px] text-slate-500">
                        Expected {product.expected_arrival}
                    </Text>
                )}
                {comingSoon && product.early_bird && (
                    <Text className="font-sans-bold text-[11px] text-red-600">
                        {product.early_bird.pieces_left > 0
                            ? `Early bird ${formatPeso(product.early_bird.price_centavos)} · ${product.early_bird.pieces_left} of ${product.early_bird.pieces} left`
                            : 'Early-bird pieces all taken'}
                    </Text>
                )}
                {product.sold_out && product.accepts_preorders && (
                    <Text className="font-sans-bold text-[11px] text-amber-700">
                        {product.available_soon
                            ? 'Available soon · preorder to be first'
                            : 'Out of stock · preorder to be notified'}
                    </Text>
                )}

                <View className="mt-auto pt-1">
                    {product.sold_out && !product.accepts_preorders ? (
                        <View className={`items-center rounded-lg bg-slate-100 ${buttonPadding}`}>
                            <Text className="font-sans-bold text-xs text-slate-500">
                                {product.available_soon ? 'Available soon' : 'Unavailable for now'}
                            </Text>
                        </View>
                    ) : comingSoon && !product.accepts_preorders ? (
                        <View className={`items-center rounded-lg bg-slate-100 ${buttonPadding}`}>
                            <Text className="font-sans-bold text-xs text-slate-500">Preorders closed</Text>
                        </View>
                    ) : (
                        <View
                            style={{ backgroundColor: preorderButton ? NAVY : INK }}
                            className={`flex-row items-center justify-center gap-1.5 rounded-lg ${buttonPadding}`}
                        >
                            {preorderButton ? (
                                <CalendarClock size={15} color="#ffffff" />
                            ) : (
                                <ShoppingCart size={15} color="#ffffff" />
                            )}
                            <Text className="font-sans-bold text-xs text-white">
                                {preorderButton ? 'Preorder' : 'Add to Cart'}
                            </Text>
                        </View>
                    )}
                </View>
            </View>
        </Pressable>
    );
}
