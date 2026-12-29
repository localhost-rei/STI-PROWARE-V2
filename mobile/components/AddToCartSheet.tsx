import { CalendarClock, ShoppingCart } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import BottomSheet from '@/components/BottomSheet';
import ChoiceChip from '@/components/ChoiceChip';
import OptionRow from '@/components/OptionRow';
import QuantityStepper from '@/components/QuantityStepper';
import { PiecesLeft } from '@/components/StockLeft';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { buyerLimitMessage, mostPerItem } from '@/lib/buyer-limit';
import { useCart } from '@/lib/cart';
import { formatUnits, unitWord } from '@/lib/format';
import { pickChoice, pickedVariant, startingPicks, type Picked } from '@/lib/option-picker';
import { PREORDER_PRICE_MAY_CHANGE } from '@/lib/preorder-price';
import { typedQuantity } from '@/lib/quantity';
import type { CartView, StorefrontProductDetails } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';

type ProductVariantRow = StorefrontProductDetails['variants'][number];
type BuyPack = StorefrontProductDetails['buy_packs'][number];

/**
 * Add to Cart in the store's new look (22 Dec 2026, the user's design E):
 * "Choose your size", the sizes, how many are left, the quantity and one
 * Add to Cart button; nothing else (the wishlist is the heart on the
 * product page, the total is in the cart). By the piece or by a pack when
 * the item has packs. A sold-out size can still be picked: the button turns
 * into Preorder (the student is notified when it is back), or it says it
 * will not be restocked. The server checks it all again and answers in words.
 */
export default function AddToCartSheet({
    product,
    open,
    startVariantId = null,
    onClose,
    onAdded,
}: {
    product: StorefrontProductDetails;
    open: boolean;
    /** A size or color to start with (the one saved in the wishlist, or tapped on the page). */
    startVariantId?: number | null;
    onClose: () => void;
    onAdded: (message: string, kind: 'cart' | 'preorder' | 'wishlist') => void;
}) {
    const { request } = useAuth();
    const { replace: replaceCart } = useCart();

    const soldByPiece = product.variants.some((variant) => variant.buy_price_centavos !== null);
    // Every size can be picked; sold-out ones are crossed out and preordered.
    const anyVariant = (): boolean => true;
    const soldOut = (item: { stock_pieces: number }): boolean => item.stock_pieces === 0;
    const firstPack = (): number | null => (soldByPiece ? null : (product.buy_packs[0]?.id ?? null));

    const [picked, setPicked] = useState<Picked>(() => startingPicks(product.variants, anyVariant));
    const [packId, setPackId] = useState<number | null>(firstPack);
    const [quantityText, setQuantityText] = useState('1');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Start fresh every time it opens (with the size to start with, if any).
    useEffect(() => {
        if (open) {
            const startWith = product.variants.find((item) => item.id === startVariantId);

            setPicked(startWith ? { ...startWith.choices } : startingPicks(product.variants, anyVariant));
            setPackId(firstPack());
            setQuantityText('1');
            setError(null);
        }
        // Only on opening; the choices are read from the product then.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const variant = pickedVariant(product.variants, product.options, picked);
    const pack = product.buy_packs.find((item) => item.id === packId);
    const piecesPerUnit = pack?.pieces ?? 1;
    const unitName = pack?.name ?? 'Piece';
    // Sold in this unit at all (a size may have no price by the piece).
    const unitPrice = pack ? pack.price_centavos : (variant?.buy_price_centavos ?? null);
    // The chosen size is sold out: preorder it (by the piece) instead.
    const preordering = variant !== undefined && soldOut(variant);

    // The most of one item this buyer can get (BuyerLimit on the server).
    const limit = mostPerItem(product.most_per_item);
    // The product's Most per buyer: pieces this buyer can still get, all
    // sizes together (null: no limit).
    const perBuyerLeft = product.per_buyer_left ?? null;
    const productMostFor = (itemPack: BuyPack | undefined): number =>
        perBuyerLeft === null ? Number.POSITIVE_INFINITY : Math.floor(Math.max(0, perBuyerLeft) / (itemPack?.pieces ?? 1));
    const stockMostFor = (item: ProductVariantRow | undefined, itemPack: BuyPack | undefined): number =>
        item === undefined ? 0 : Math.floor(item.stock_pieces / (itemPack?.pieces ?? 1));

    const most = preordering
        ? Math.min(limit, productMostFor(undefined))
        : Math.min(limit, stockMostFor(variant, pack), productMostFor(pack));
    // The product's Most per buyer stops it before the stock and the limit.
    const stoppedByProduct =
        variant !== undefined &&
        productMostFor(preordering ? undefined : pack) < Math.min(limit, preordering ? limit : stockMostFor(variant, pack));
    // The buyer's limit stops it before the stock does.
    const stoppedByLimit = !preordering && !stoppedByProduct && variant !== undefined && stockMostFor(variant, pack) > limit;
    const perBuyerText =
        product.most_per_buyer == null
            ? ''
            : `Each buyer can get at most ${formatUnits(product.most_per_buyer, 'Piece')} of this item`;
    const quantity = typedQuantity(quantityText) ?? 0;
    // More typed than is left: kept as typed, flagged in red, not added.
    const tooMany = !preordering && variant !== undefined && most > 0 && quantity > most;
    const unitChoices = (soldByPiece ? 1 : 0) + product.buy_packs.length;
    const optionNames = product.options.map((option) => option.name.toLowerCase()).join(' and ');
    const canAdd =
        !saving && variant !== undefined && !preordering && unitPrice !== null && quantity >= 1 && quantity <= most;
    const canPreorder = preordering && !saving && variant.can_preorder && quantity >= 1 && quantity <= most;
    const wontRestock = preordering && !variant.can_preorder;

    const addToCart = async (): Promise<void> => {
        if (!canAdd || variant === undefined) {
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const result = await request<{ message: string; cart: CartView }>(`/products/${product.id}/cart`, {
                method: 'POST',
                body: { items: [{ product_variant_id: variant.id, product_pack_id: packId, quantity }] },
            });

            replaceCart(result.cart);
            onAdded(result.message, 'cart');
        } catch (caught) {
            if (offlineAction(caught, addToCart)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'It could not be added. Try again.');
        } finally {
            setSaving(false);
        }
    };

    const preorder = async (): Promise<void> => {
        if (!canPreorder || variant === undefined) {
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const result = await request<{ message: string }>(`/products/${product.id}/preorder`, {
                method: 'POST',
                body: { product_variant_id: variant.id, quantity },
            });

            onAdded(result.message, 'preorder');
        } catch (caught) {
            if (offlineAction(caught, preorder)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The preorder could not be placed. Try again.');
        } finally {
            setSaving(false);
        }
    };

    const enabled = preordering ? canPreorder : canAdd;

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            plain
            title={product.options.length > 0 ? `Choose your ${optionNames}` : product.name}
            footer={
                wontRestock ? (
                    <View
                        accessibilityRole="button"
                        accessibilityState={{ disabled: true }}
                        className="h-[50px] items-center justify-center rounded-xl bg-slate-200"
                    >
                        <Text className="font-sans-bold text-[15px] text-slate-500">Will not be restocked</Text>
                    </View>
                ) : (
                    <View className="gap-2.5">
                        {/* What went wrong: plain, centered, just above the button. */}
                        {error && (
                            <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px] text-red-600">
                                {error}
                            </Text>
                        )}
                        <Pressable
                            onPress={() => void (preordering ? preorder() : addToCart())}
                            disabled={!enabled}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !enabled }}
                            className={`h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90 ${enabled ? '' : 'opacity-40'}`}
                            style={{ backgroundColor: NAVY }}
                        >
                            {saving ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : preordering ? (
                                <CalendarClock size={19} color="#ffffff" />
                            ) : (
                                <ShoppingCart size={19} color="#ffffff" />
                            )}
                            <Text className="font-sans-bold text-[15.5px] text-white">{preordering ? 'Preorder' : 'Add to Cart'}</Text>
                        </Pressable>
                    </View>
                )
            }
        >
            {product.options.length > 0 && (
                <View className="gap-2.5">
                    {product.options.map((option) => (
                        <OptionRow
                            key={option.name}
                            option={option}
                            picked={picked}
                            variants={product.variants}
                            canPick={anyVariant}
                            isOut={soldOut}
                            navy
                            // One option: "Choose your size" above already names it.
                            bare={product.options.length === 1}
                            onPick={(choice) => {
                                setPicked(pickChoice(product.variants, product.options, picked, option.name, choice, anyVariant));
                                setQuantityText('1');
                                setError(null);
                            }}
                        />
                    ))}
                    {variant ? (
                        <PiecesLeft
                            variant={variant}
                            after={preordering ? (variant.can_preorder ? 'you can preorder it' : 'it will not be restocked') : undefined}
                        />
                    ) : (
                        <Text className="font-sans text-[13px] text-slate-500">{chooseFirstText(product, picked)}</Text>
                    )}
                </View>
            )}

            {product.options.length === 0 && variant && <PiecesLeft variant={variant} after={preordering ? (variant.can_preorder ? 'you can preorder it' : 'it will not be restocked') : undefined} />}

            {!preordering && unitChoices > 1 && (
                <View className="gap-2.5">
                    <Text className="font-sans-bold text-[13.5px] text-slate-700">Buy by</Text>
                    <View className="flex-row flex-wrap gap-2">
                        {soldByPiece && (
                            <ChoiceChip
                                label="Piece"
                                navy
                                chosen={packId === null}
                                disabled={variant !== undefined && variant.buy_price_centavos === null}
                                onPress={() => {
                                    setPackId(null);
                                    setQuantityText('1');
                                }}
                            />
                        )}
                        {product.buy_packs.map((item) => (
                            <ChoiceChip
                                key={item.id}
                                label={`${item.name} of ${item.pieces}`}
                                navy
                                chosen={item.id === packId}
                                disabled={variant !== undefined && variant.stock_pieces < item.pieces}
                                onPress={() => {
                                    setPackId(item.id);
                                    setQuantityText('1');
                                }}
                            />
                        ))}
                    </View>
                </View>
            )}

            {!wontRestock && (
                <View className="gap-2">
                    <View className="flex-row items-center justify-between gap-3">
                        <Text className="font-sans-bold text-[13.5px] text-slate-700">Quantity</Text>
                        <View className="-mr-2 ml-auto">
                            <QuantityStepper
                                compact
                                value={quantityText}
                                onChange={setQuantityText}
                                keepTyped={!preordering}
                                invalid={tooMany}
                                showLeft={false}
                                most={variant ? Math.max(preordering ? 1 : 0, most) : limit}
                                unitText=""
                            />
                        </View>
                    </View>
                    {piecesPerUnit > 1 && (
                        <Text className="text-right font-sans text-xs text-slate-500">
                            {`${unitWord(quantity, unitName)} (${formatUnits(quantity * piecesPerUnit, 'Piece')})`}
                        </Text>
                    )}
                    {tooMany && (
                        <Text className="font-sans-semibold text-[13px] text-red-600">
                            {stoppedByProduct
                                ? `${perBuyerText}.${most * piecesPerUnit < (product.most_per_buyer ?? 0) ? ` You can add ${formatUnits(most, unitName)} more.` : ''} Enter ${most} or fewer.`
                                : stoppedByLimit
                                  ? buyerLimitMessage(limit)
                                  : `Only ${formatUnits(most, unitName)} left. Enter ${most} or fewer.`}
                        </Text>
                    )}
                    {!tooMany && stoppedByProduct && most > 0 && quantity === most && (
                        <Text className="font-sans-semibold text-[13px] text-amber-700">
                            {`${perBuyerText}: ${formatUnits(most, unitName)} more is the most you can add.`}
                        </Text>
                    )}
                    {variant && most === 0 && (stoppedByProduct || !preordering) && (
                        <Text className="font-sans-semibold text-[13px] text-amber-700">
                            {stoppedByProduct
                                ? `${perBuyerText}. You have reached it with your cart, orders or preorders.`
                                : `Not enough left for 1 ${unitName}.`}
                        </Text>
                    )}
                    {preordering && (
                        <Text className="font-sans text-xs leading-[18px] text-slate-500">{PREORDER_PRICE_MAY_CHANGE}</Text>
                    )}
                </View>
            )}
        </BottomSheet>
    );
}

/**
 * "Choose a size first.", "Choose a capacity and color first." or, once the
 * capacity is chosen, "Choose a color first."
 */
export function chooseFirstText(product: StorefrontProductDetails, picked: Picked = {}): string {
    const names = product.options
        .filter((option) => !picked[option.name])
        .map((option) => option.name.toLowerCase());

    return names.length > 0 ? `Choose a ${names.join(' and ')} first.` : 'Choose one first.';
}
