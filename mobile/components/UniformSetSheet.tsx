import { ShoppingCart } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import BottomSheet from '@/components/BottomSheet';
import ChoiceChip from '@/components/ChoiceChip';
import QuantityStepper from '@/components/QuantityStepper';
import SheetButton from '@/components/SheetButton';
import { typedQuantity } from '@/lib/quantity';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { buyerLimitMessage, mostPerItem } from '@/lib/buyer-limit';
import { useCart } from '@/lib/cart';
import type { CartView, StorefrontSetPiece, StorefrontUniformSet } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

/**
 * Buy the Set, like the website's picker: for boys or girls, the top's
 * size, the bottom (for girls: ladies' pants or skirt) and its size, and
 * how many sets. In the Add to Cart sheet's look (23 Dec 2026): navy sizes,
 * the Quantity row and one Add to Cart button. Sold-out sizes are crossed
 * out; they are preordered on the item itself. The server checks it all
 * again and answers in words.
 */
export default function UniformSetSheet({
    set,
    mostPerItem: mostFromServer,
    onClose,
    onAdded,
}: {
    set: StorefrontUniformSet | null;
    /** The most sets this buyer can add at once (BuyerLimit on the server). */
    mostPerItem?: number;
    onClose: () => void;
    onAdded: (message: string) => void;
}) {
    const { request } = useAuth();
    const { replace: replaceCart } = useCart();
    const [forWho, setForWho] = useState<string | null>(null);
    const [topId, setTopId] = useState<number | null>(null);
    const [bottomProductId, setBottomProductId] = useState<number | null>(null);
    const [bottomId, setBottomId] = useState<number | null>(null);
    const [quantityText, setQuantityText] = useState('1');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Start fresh every time a set is opened.
    useEffect(() => {
        if (set) {
            setForWho(set.options.length === 1 ? set.options[0].for : null);
            setTopId(null);
            setBottomProductId(null);
            setBottomId(null);
            setQuantityText('1');
            setError(null);
        }
    }, [set]);

    const option = set?.options.find((item) => item.for === forWho);
    const bottom =
        option?.bottoms.length === 1
            ? option.bottoms[0]
            : option?.bottoms.find((item) => item.product_id === bottomProductId);
    const topSize = option?.top.sizes.find((size) => size.variant_id === topId);
    const bottomSize = bottom?.sizes.find((size) => size.variant_id === bottomId);
    const limit = mostPerItem(mostFromServer);
    const most = Math.min(limit, topSize?.stock_pieces ?? limit, bottomSize?.stock_pieces ?? limit);
    const quantity = typedQuantity(quantityText) ?? 0;
    const tooMany = quantity > most;
    const missing = [
        !option && 'who it is for',
        option && !topSize && `the ${option.top.kind.toLowerCase()} size`,
        option && !bottom && 'the bottom',
        bottom && !bottomSize && `the ${bottom.kind.toLowerCase()} size`,
    ].filter(Boolean);
    const canAdd = missing.length === 0 && quantity >= 1 && !tooMany;

    const add = async (): Promise<void> => {
        if (!canAdd || saving || set === null || topSize === undefined || bottomSize === undefined) {
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const result = await request<{ message: string; cart: CartView }>(`/uniform-sets/${set.id}/cart`, {
                method: 'POST',
                body: {
                    for: forWho,
                    top_variant_id: topSize.variant_id,
                    bottom_variant_id: bottomSize.variant_id,
                    quantity,
                },
            });

            replaceCart(result.cart);
            onAdded(result.message);
        } catch (caught) {
            if (offlineAction(caught, add)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The set could not be added. Try again.');
        } finally {
            setSaving(false);
        }
    };

    const pickAgain = (): void => {
        setQuantityText('1');
        setError(null);
    };

    return (
        <BottomSheet
            open={set !== null}
            onClose={onClose}
            plain
            title="Buy the Set"
            subtitle={set?.name ?? ''}
            footer={
                <SheetButton
                    label="Add to Cart"
                    icon={<ShoppingCart size={19} color="#ffffff" />}
                    enabled={canAdd}
                    busy={saving}
                    error={error}
                    onPress={() => void add()}
                />
            }
        >
            {set && set.options.length > 1 && (
                <ChipRow label="Who is it for?">
                    {set.options.map((item) => (
                        <ChoiceChip
                            key={item.for}
                            label={item.label}
                            chosen={forWho === item.for}
                            navy
                            onPress={() => {
                                setForWho(item.for);
                                setTopId(null);
                                setBottomProductId(null);
                                setBottomId(null);
                                pickAgain();
                            }}
                        />
                    ))}
                </ChipRow>
            )}

            {option && (
                <SizeRow
                    piece={option.top}
                    chosen={topId}
                    onPick={(id) => {
                        setTopId(id);
                        pickAgain();
                    }}
                />
            )}

            {option && option.bottoms.length > 1 && (
                <ChipRow label="Bottom">
                    {option.bottoms.map((item) => (
                        <ChoiceChip
                            key={item.product_id}
                            label={item.kind}
                            chosen={bottom?.product_id === item.product_id}
                            navy
                            onPress={() => {
                                setBottomProductId(item.product_id);
                                setBottomId(null);
                                pickAgain();
                            }}
                        />
                    ))}
                </ChipRow>
            )}

            {bottom && (
                <SizeRow
                    piece={bottom}
                    chosen={bottomId}
                    onPick={(id) => {
                        setBottomId(id);
                        pickAgain();
                    }}
                />
            )}

            <View className="gap-1.5">
                <View className="flex-row items-center">
                    <Text className="font-sans-bold text-[13.5px] text-slate-700">Quantity</Text>
                    <View className="-mr-2 ml-auto">
                        <QuantityStepper
                            compact
                            value={quantityText}
                            onChange={(text) => {
                                setQuantityText(text);
                                setError(null);
                            }}
                            keepTyped
                            invalid={tooMany}
                            showLeft={false}
                            most={Math.max(most, 1)}
                            unitText=""
                        />
                    </View>
                </View>
                {tooMany && (
                    <Text className="font-sans-semibold text-[13px] text-red-600">
                        {most < limit ? `Only ${most} left. Enter ${most} or fewer.` : buyerLimitMessage(limit)}
                    </Text>
                )}
                {missing.length > 0 && (
                    <Text className="font-sans text-[13px] text-slate-500">Choose {missing.join(' and ')} first.</Text>
                )}
            </View>
        </BottomSheet>
    );
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <View className="gap-2">
            <Text className="font-sans-bold text-[13.5px] text-slate-700">{label}</Text>
            <View className="flex-row flex-wrap gap-2">{children}</View>
        </View>
    );
}

/** "Polo size": the piece's sizes; sold-out ones are crossed out. */
function SizeRow({
    piece,
    chosen,
    onPick,
}: {
    piece: StorefrontSetPiece;
    chosen: number | null;
    onPick: (variantId: number) => void;
}) {
    return (
        <ChipRow label={`${piece.kind} size`}>
            {piece.sizes.map((size) => (
                <ChoiceChip
                    key={size.variant_id}
                    label={size.label}
                    chosen={chosen === size.variant_id}
                    disabled={size.stock_pieces === 0}
                    navy
                    onPress={() => onPick(size.variant_id)}
                />
            ))}
        </ChipRow>
    );
}
