import { CalendarClock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { chooseFirstText } from '@/components/AddToCartSheet';
import BottomSheet from '@/components/BottomSheet';
import ChoiceChip from '@/components/ChoiceChip';
import OptionRow from '@/components/OptionRow';
import QuantityStepper from '@/components/QuantityStepper';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { mostPerItem } from '@/lib/buyer-limit';
import { pickChoice, pickedVariant, startingPicks, type Picked } from '@/lib/option-picker';
import { PREORDER_PRICE_MAY_CHANGE } from '@/lib/preorder-price';
import { typedQuantity } from '@/lib/quantity';
import type { StorefrontProductDetails } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';

type PreorderLine = { variantId: number; quantity: string };

/** "2 pcs", "1 pc". */
function piecesText(pieces: number): string {
    return `${pieces} ${pieces === 1 ? 'pc' : 'pcs'}`;
}

/**
 * Preorder in the store's new look (22 Dec 2026, the user's design D): like
 * the Add to Cart sheet, but more than one size can be tapped; each tapped
 * size gets its own quantity and one Preorder button sends them all
 * ("Preorder 3 pcs"). Tapping a chosen size again takes it out. An item with
 * two options (capacity and color) is preordered one combination at a time.
 * Nothing is paid now; it tells the PROWARE office how many to order. For an
 * item for sale that is out of stock, only its sizes that can be preordered
 * are offered, and the student is notified when it is back in stock.
 */
export default function PreorderSheet({
    product,
    open,
    startVariantId = null,
    onClose,
    onPlaced,
}: {
    product: StorefrontProductDetails;
    open: boolean;
    /** A size to start with (the one tapped on the page). */
    startVariantId?: number | null;
    onClose: () => void;
    onPlaced: (message: string) => void;
}) {
    // The most of one size this buyer can preorder in all (BuyerLimit on the server).
    const most = mostPerItem(product.most_per_item);
    const { request } = useAuth();
    // An item for sale that is out of stock: only its sizes that can be
    // preordered. A Coming Soon product: any size, nothing is in stock yet.
    const restock = product.status !== 'preorder';
    const anyVariant = (variant: { can_preorder: boolean }): boolean => !restock || variant.can_preorder;
    // One option (Size): sizes are tapped on and off, several at once.
    const oneOption = product.options.length === 1 ? product.options[0] : null;
    const twoOptions = product.options.length > 1;

    const startingLines = (): PreorderLine[] => {
        const start = product.variants.find((variant) => variant.id === startVariantId && anyVariant(variant));
        const open = product.variants.filter(anyVariant);

        if (start) {
            return [{ variantId: start.id, quantity: '1' }];
        }

        // Only one to choose from (no sizes, or one size): it is chosen.
        return open.length === 1 && !twoOptions ? [{ variantId: open[0].id, quantity: '1' }] : [];
    };

    const [lines, setLines] = useState<PreorderLine[]>(startingLines);
    const [picked, setPicked] = useState<Picked>(() => startingPicks(product.variants, anyVariant));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Start fresh every time it opens.
    useEffect(() => {
        if (open) {
            const start = product.variants.find((variant) => variant.id === startVariantId);

            setLines(startingLines());
            setPicked(start && twoOptions ? { ...start.choices } : startingPicks(product.variants, anyVariant));
            setError(null);
        }
        // Only on opening; the choices are read from the product then.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    // Two options: the one combination chosen is the only line.
    const chosenCombination = twoOptions ? pickedVariant(product.variants, product.options, picked) : undefined;

    useEffect(() => {
        if (twoOptions) {
            setLines(
                chosenCombination !== undefined && anyVariant(chosenCombination)
                    ? [{ variantId: chosenCombination.id, quantity: lines[0]?.quantity ?? '1' }]
                    : [],
            );
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chosenCombination?.id]);

    const variantFor = (choice: string) =>
        oneOption === null ? undefined : product.variants.find((variant) => variant.choices[oneOption.name] === choice);
    const labelOf = (id: number): string => product.variants.find((variant) => variant.id === id)?.label ?? '';
    // Shown in the order of the sizes, not of tapping.
    const orderedLines = [...lines].sort(
        (first, second) =>
            product.variants.findIndex((variant) => variant.id === first.variantId) -
            product.variants.findIndex((variant) => variant.id === second.variantId),
    );

    // The product's Most per buyer: pieces this buyer can still get, all sizes
    // together, less the other sizes in this preorder (null: no limit).
    const perBuyerLeft = product.per_buyer_left ?? null;
    const mostFor = (line: PreorderLine): number =>
        perBuyerLeft === null
            ? most
            : Math.min(
                  most,
                  Math.max(
                      0,
                      perBuyerLeft -
                          lines
                              .filter((other) => other.variantId !== line.variantId)
                              .reduce((sum, other) => sum + (typedQuantity(other.quantity) ?? 0), 0),
                  ),
              );
    const perBuyerText =
        product.most_per_buyer == null ? '' : `Each buyer can get at most ${piecesText(product.most_per_buyer)} of this item`;
    const totalPieces = lines.reduce((sum, line) => sum + (typedQuantity(line.quantity) ?? 0), 0);
    const reachedLimit = perBuyerLeft !== null && perBuyerLeft <= 0;
    const atLimit = perBuyerLeft !== null && !reachedLimit && totalPieces >= perBuyerLeft;
    const canPlace =
        !saving &&
        lines.length > 0 &&
        lines.every((line) => {
            const pieces = typedQuantity(line.quantity) ?? 0;

            return pieces >= 1 && pieces <= mostFor(line);
        });

    const toggleSize = (variantId: number): void => {
        setError(null);
        setLines(
            lines.some((line) => line.variantId === variantId)
                ? lines.filter((line) => line.variantId !== variantId)
                : [...lines, { variantId, quantity: '1' }],
        );
    };

    const changeLine = (variantId: number, value: string): void =>
        setLines(lines.map((line) => (line.variantId === variantId ? { ...line, quantity: value } : line)));

    const place = async (): Promise<void> => {
        if (!canPlace) {
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const result = await request<{ message: string }>(`/products/${product.id}/preorder`, {
                method: 'POST',
                body: {
                    items: orderedLines.map((line) => ({
                        product_variant_id: line.variantId,
                        quantity: typedQuantity(line.quantity) ?? 0,
                    })),
                },
            });

            onPlaced(result.message);
        } catch (caught) {
            if (offlineAction(caught, place)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The preorder could not be placed. Try again.');
        } finally {
            setSaving(false);
        }
    };

    const optionNames = product.options.map((option) => option.name.toLowerCase()).join(' and ');

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            plain
            title={product.options.length > 0 ? `Choose your ${optionNames}` : product.name}
            footer={
                <View className="gap-2.5">
                    {/* What went wrong: plain, centered, just above the button. */}
                    {error && (
                        <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px] text-red-600">
                            {error}
                        </Text>
                    )}
                    <Pressable
                        onPress={() => void place()}
                        disabled={!canPlace}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canPlace }}
                        className={`h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90 ${canPlace ? '' : 'opacity-40'}`}
                        style={{ backgroundColor: NAVY }}
                    >
                        {saving ? <ActivityIndicator color="#ffffff" /> : <CalendarClock size={19} color="#ffffff" />}
                        <Text className="font-sans-bold text-[15.5px] text-white">
                            {lines.length > 1 ? `Preorder ${piecesText(totalPieces)}` : 'Preorder'}
                        </Text>
                    </Pressable>
                </View>
            }
        >
            {oneOption !== null && (
                <View className="gap-2.5">
                    <View className="flex-row flex-wrap gap-2">
                        {oneOption.choices.map((choice) => {
                            const variant = variantFor(choice);
                            const canChoose = variant !== undefined && anyVariant(variant);

                            return (
                                <ChoiceChip
                                    key={choice}
                                    label={choice}
                                    navy
                                    chosen={variant !== undefined && lines.some((line) => line.variantId === variant.id)}
                                    disabled={!canChoose}
                                    onPress={() => variant && toggleSize(variant.id)}
                                />
                            );
                        })}
                    </View>
                    {oneOption.choices.length > 1 && (
                        <Text className="font-sans text-[13px] text-slate-500">
                            {lines.length === 0
                                ? chooseFirstText(product)
                                : `Tap more than one ${oneOption.name.toLowerCase()} to preorder them together.`}
                        </Text>
                    )}
                </View>
            )}

            {twoOptions && (
                <View className="gap-2.5">
                    {product.options.map((option) => (
                        <OptionRow
                            key={option.name}
                            option={option}
                            picked={picked}
                            variants={product.variants}
                            canPick={anyVariant}
                            navy
                            onPick={(choice) =>
                                setPicked(pickChoice(product.variants, product.options, picked, option.name, choice, anyVariant))
                            }
                        />
                    ))}
                    {lines.length === 0 && (
                        <Text className="font-sans text-[13px] text-slate-500">{chooseFirstText(product, picked)}</Text>
                    )}
                </View>
            )}

            {orderedLines.length > 0 && (
                <View className="gap-3">
                    {orderedLines.map((line) => (
                        <View key={line.variantId} className="flex-row items-center justify-between gap-3">
                            <Text className="font-sans-bold text-[13.5px] text-slate-700">
                                {orderedLines.length > 1 ? (
                                    <>
                                        {labelOf(line.variantId)}
                                        <Text className="font-sans-semibold text-[12.5px] text-slate-500">  Quantity</Text>
                                    </>
                                ) : (
                                    'Quantity'
                                )}
                            </Text>
                            <View className="-mr-2 ml-auto">
                                <QuantityStepper
                                    compact
                                    value={line.quantity}
                                    onChange={(value) => changeLine(line.variantId, value)}
                                    most={Math.max(1, mostFor(line))}
                                    showLeft={false}
                                    unitText=""
                                />
                            </View>
                        </View>
                    ))}
                </View>
            )}

            {perBuyerText !== '' && (reachedLimit || atLimit) && (
                <Text className={`font-sans-semibold text-[13px] ${reachedLimit ? 'text-red-600' : 'text-amber-700'}`}>
                    {reachedLimit
                        ? `${perBuyerText}. You have reached it with your cart, orders or preorders.`
                        : `${perBuyerText}: this preorder is the most you can add.`}
                </Text>
            )}

            <Text className="font-sans text-xs leading-[18px] text-slate-500">{PREORDER_PRICE_MAY_CHANGE}</Text>
        </BottomSheet>
    );
}
