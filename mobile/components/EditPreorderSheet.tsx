import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { chooseFirstText } from '@/components/AddToCartSheet';
import BottomSheet from '@/components/BottomSheet';
import OptionRow from '@/components/OptionRow';
import QuantityStepper from '@/components/QuantityStepper';
import SheetButton from '@/components/SheetButton';
import { typedQuantity } from '@/lib/quantity';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { mostPerItem } from '@/lib/buyer-limit';
import { formatUnits } from '@/lib/format';
import { pickChoice, pickedVariant, type Picked } from '@/lib/option-picker';
import type { StorefrontProductDetails, StudentPreorder } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

/**
 * Edit a waiting preorder, like the website's: another size or color of the
 * same item (one that can be preordered) and how many. Lowering the quantity
 * keeps its place in line; raising it or changing the size or color moves it
 * to the end of the line, so the buyer is asked first.
 */
export default function EditPreorderSheet({
    preorder,
    onClose,
    onSaved,
}: {
    preorder: StudentPreorder | null;
    onClose: () => void;
    onSaved: (message: string, preorder: StudentPreorder) => void;
}) {
    const { request } = useAuth();
    const [product, setProduct] = useState<StorefrontProductDetails | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [picked, setPicked] = useState<Picked>({});
    const [quantityText, setQuantityText] = useState('1');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Load the item's sizes each time a preorder is opened, starting from its own.
    useEffect(() => {
        if (preorder === null) {
            return;
        }

        let stale = false;

        setProduct(null);
        setLoadFailed(false);
        setError(null);
        setQuantityText(String(preorder.quantity));

        request<StorefrontProductDetails>(`/products/${preorder.product_id}`)
            .then((details) => {
                if (stale) {
                    return;
                }

                setProduct(details);
                setPicked({ ...(details.variants.find((variant) => variant.id === preorder.product_variant_id)?.choices ?? {}) });
            })
            .catch(() => !stale && setLoadFailed(true));

        return () => {
            stale = true;
        };
        // Only when another preorder is opened; `request` is stable enough.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [preorder?.id]);

    const restock = product !== null && product.status !== 'preorder';
    // Its own size can always stay; another one only when it can be preordered.
    const canPick = (variant: { id: number; can_preorder: boolean }): boolean =>
        !restock || variant.can_preorder || variant.id === preorder?.product_variant_id;
    const chosen = product ? pickedVariant(product.variants, product.options, picked) : undefined;
    const variantId = chosen !== undefined && canPick(chosen) ? chosen.id : null;
    const quantity = typedQuantity(quantityText) ?? 0;
    const most = mostPerItem(product?.most_per_item);
    const changed =
        preorder !== null && variantId !== null && (variantId !== preorder.product_variant_id || quantity !== preorder.quantity);
    const movesToEnd =
        preorder !== null && variantId !== null && (variantId !== preorder.product_variant_id || quantity > preorder.quantity);
    const canSave = changed && quantity >= 1 && quantity <= most;

    const send = async (): Promise<void> => {
        if (preorder === null || variantId === null) {
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const result = await request<{ message: string; preorder: StudentPreorder }>(`/preorders/${preorder.id}`, {
                method: 'PATCH',
                body: { product_variant_id: variantId, quantity },
            });

            onSaved(result.message, result.preorder);
        } catch (caught) {
            if (offlineAction(caught, send)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The preorder could not be changed. Try again.');
        } finally {
            setSaving(false);
        }
    };

    const save = async (): Promise<void> => {
        if (!canSave || saving || preorder === null || chosen === undefined) {
            return;
        }

        if (!movesToEnd) {
            void send();

            return;
        }

        // Losing its place cannot be undone, so the buyer answers first.
        const yes = await confirm({
            title: 'Move to the end of the line?',
            message: 'Your place in line starts over.',
            cancelLabel: 'Keep as it is',
            confirmLabel: 'Change',
        });

        if (yes) {
            void send();
        }
    };

    return (
        <BottomSheet
            open={preorder !== null}
            onClose={onClose}
            plain
            title="Change Preorder"
            subtitle={
                preorder
                    ? `${preorder.product_name} · now ${preorder.variant_label ? `${preorder.variant_label} × ${preorder.quantity}` : formatUnits(preorder.quantity, 'Piece')}`
                    : undefined
            }
            footer={
                <SheetButton label="Save Changes" enabled={canSave} busy={saving} error={error} onPress={() => void save()} />
            }
        >
            {loadFailed ? (
                <Text className="py-6 text-center font-sans text-sm text-slate-500">
                    The item could not be loaded. Close this and try again.
                </Text>
            ) : product === null || preorder === null ? (
                <View className="items-center py-8">
                    <ActivityIndicator color="#0b1f4d" />
                </View>
            ) : (
                <>
                    {product.variants.length > 1 &&
                        product.options.map((option) => (
                            <OptionRow
                                key={option.name}
                                option={option}
                                picked={picked}
                                variants={product.variants}
                                canPick={canPick}
                                navy
                                onPick={(choice) =>
                                    setPicked(pickChoice(product.variants, product.options, picked, option.name, choice, canPick))
                                }
                            />
                        ))}

                    <View className="gap-2">
                        <View className="flex-row items-center justify-between gap-3">
                            <Text className="font-sans-bold text-[13.5px] text-slate-700">Quantity</Text>
                            <View className="-mr-2 ml-auto">
                                <QuantityStepper
                                    compact
                                    value={quantityText}
                                    onChange={setQuantityText}
                                    most={most}
                                    showLeft={false}
                                    unitText=""
                                />
                            </View>
                        </View>
                        {product.variants.length > 1 && variantId === null && (
                            <Text className="font-sans text-[13px] text-slate-500">{chooseFirstText(product, picked)}</Text>
                        )}
                        {changed && movesToEnd && (
                            <Text className="font-sans-semibold text-[13px] text-amber-700">
                                This moves your preorder to the end of the line.
                            </Text>
                        )}
                    </View>
                </>
            )}
        </BottomSheet>
    );
}