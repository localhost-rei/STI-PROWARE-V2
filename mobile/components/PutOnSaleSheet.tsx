import { Flame } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import BottomSheet from '@/components/BottomSheet';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { formatDate, formatDateTime, formatPeso, formatUnits } from '@/lib/format';
import { isOffline, offlineAction } from '@/lib/no-internet';
import type { ProductSaleDetails } from '@/lib/types';

const NAVY = '#0b1f4d';
const RED = '#dc2626';
const AMBER = '#b45309';
const GREEN = '#047857';

type SaleForm = {
    sale_price: string;
    /** Sale price by normal price, when the variants' prices differ. */
    group_sale_prices: Record<string, string>;
    pack_sale_prices: Record<string, string>;
    days: string;
};

/** "280" or "279.50" → 27950; anything else → null. */
function toCentavos(pesos: string): number | null {
    const trimmed = pesos.trim();

    return /^\d+(\.\d{1,2})?$/.test(trimmed) ? Math.round(Number(trimmed) * 100) : null;
}

/** Pesos as typed in the form: 28000 → "280", 27950 → "279.50". */
function toPesos(centavos: number | null): string {
    if (centavos === null) {
        return '';
    }

    return centavos % 100 === 0 ? String(centavos / 100) : (centavos / 100).toFixed(2);
}

/** Only a price can be typed: digits and one point with at most 2 decimals. */
function priceInput(typed: string): string {
    const cleaned = typed.replace(/[^\d.]/g, '');
    const [whole, ...rest] = cleaned.split('.');

    return (rest.length === 0 ? whole : `${whole}.${rest.join('').slice(0, 2)}`).slice(0, 9);
}

/** A sale runs until the end of its last day. */
function lastMoment(days: number): Date {
    const end = new Date();
    end.setDate(end.getDate() + days);
    end.setHours(23, 59, 0, 0);

    return end;
}

/** Why a typed sale price is refused, in the website's words; null when fine or still empty. */
function priceProblem(typed: string, normal: number, cost: number | null, unit: string): string | null {
    if (typed.trim() === '') {
        return null;
    }

    const sale = toCentavos(typed);

    if (sale === null) {
        return 'Enter the sale price in pesos, e.g. 280 or 279.50.';
    }

    if (sale <= 0) {
        return 'The sale price must be more than ₱0.';
    }

    if (sale >= normal) {
        return `The sale price must be lower than the normal price, ${formatPeso(normal)}.`;
    }

    return cost !== null && sale < cost
        ? `This price is below the Cost of ${formatPeso(cost)}: PROWARE would lose ${formatPeso(cost - sale)} on each ${unit}. A sale price cannot be lower than the Cost.`
        : null;
}

/** "For all 3 colors: Black 1 pc · Silver 2 pcs · Blue 9 pcs."; nothing for one. */
function variantsLine(variants: ProductSaleDetails['price_groups'][number]['variants'], which: 'all' | 'these'): string | null {
    const names = variants.map((variant) => `${variant.label} ${formatUnits(variant.stock_on_hand, 'Piece')}`).join(' · ');

    if (which === 'these') {
        return `For ${names}.`;
    }

    return variants.length > 1 ? `For all ${variants.length} variants: ${names}.` : null;
}

/**
 * Put on Sale on the Specialist's phone (29 Dec 2026, design C, as on the
 * website): in the middle of the screen, Normal / Cost / Students see, the
 * sale price (one per price when sizes are priced differently, and the
 * packs), how many days, and when it ends. A price that is not lower than
 * the normal one, or below the Cost, is refused here with the website's
 * reason (the server checks again). Change Sale adds End Sale. Closing with
 * something typed asks first.
 */
export default function PutOnSaleSheet({
    productId,
    productName,
    onSale,
    open,
    onClose,
    onSaved,
}: {
    productId: number;
    productName: string;
    onSale: boolean;
    open: boolean;
    onClose: () => void;
    /** After a sale is started, changed or ended: the page reloads. */
    onSaved: () => void;
}) {
    const { request } = useAuth();
    const [details, setDetails] = useState<ProductSaleDetails | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    const load = (): void => {
        setDetails(null);
        setLoadError(null);

        request<ProductSaleDetails>(`/specialist/products/${productId}/sale`)
            .then(setDetails)
            .catch((caught) => {
                if (isOffline(caught)) {
                    onClose();
                    offlineAction(caught);

                    return;
                }

                setLoadError(caught instanceof ApiError ? caught.message : 'The prices could not be loaded.');
            });
    };

    useEffect(() => {
        if (open) {
            load();
        }
        // Load each time it opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, productId]);

    if (details === null) {
        return (
            <BottomSheet
                center
                open={open}
                onClose={onClose}
                title={onSale ? 'Change Sale' : 'Put on Sale'}
                subtitle={productName}
                footer={
                    loadError ? (
                        <Pressable
                            onPress={load}
                            accessibilityRole="button"
                            className="h-[50px] items-center justify-center rounded-xl active:opacity-90"
                            style={{ backgroundColor: NAVY }}
                        >
                            <Text className="font-sans-bold text-[15.5px] text-white">Try again</Text>
                        </Pressable>
                    ) : null
                }
            >
                <View className="items-center py-6">
                    {loadError ? (
                        <Text className="text-center font-sans-bold text-[14px] text-red-600">{loadError}</Text>
                    ) : (
                        <>
                            <ActivityIndicator color={NAVY} />
                            <Text className="mt-2 font-sans text-sm text-slate-500">Loading the prices…</Text>
                        </>
                    )}
                </View>
            </BottomSheet>
        );
    }

    return <SaleForm key={details.id} details={details} open={open} onClose={onClose} onSaved={onSaved} />;
}

function SaleForm({ details, open, onClose, onSaved }: { details: ProductSaleDetails; open: boolean; onClose: () => void; onSaved: () => void }) {
    const { request } = useAuth();
    const runningDays = details.sale?.ends_at
        ? Math.max(1, Math.round((new Date(details.sale.ends_at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000))
        : 7;

    // Variants with different normal prices get a sale price per price.
    const byPrice = details.sold_by_piece && details.price_groups.length > 1;
    const onePrice = details.sold_by_piece && !byPrice ? details.piece_price_centavos : null;

    const [start] = useState<SaleForm>(() => ({
        sale_price: toPesos(details.sale?.sale_price_centavos ?? details.price_groups[0]?.sale_price_centavos ?? null),
        group_sale_prices: Object.fromEntries(details.price_groups.map((group) => [String(group.price_centavos), toPesos(group.sale_price_centavos)])),
        pack_sale_prices: Object.fromEntries(details.packs.map((pack) => [String(pack.id), toPesos(pack.sale_price_centavos)])),
        days: String(runningDays),
    }));
    const [data, setData] = useState<SaleForm>(start);
    const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
    const [serverLine, setServerLine] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [ending, setEnding] = useState(false);

    const change = (next: Partial<SaleForm>): void => {
        setData((current) => ({ ...current, ...next }));
        setServerErrors({});
        setServerLine(null);
    };

    const dirty = JSON.stringify(data) !== JSON.stringify(start);
    const days = Number(data.days);
    const daysFit = data.days.trim() !== '' && Number.isInteger(days) && days >= 1 && days <= details.max_days;
    const endsAt = daysFit ? lastMoment(days) : null;
    const cost = details.cost_per_piece_centavos;
    const pieceSale = toCentavos(data.sale_price);

    // Every price that can be typed, with what is wrong with it.
    const pieceProblem = onePrice === null ? null : priceProblem(data.sale_price, onePrice, cost, 'piece');
    const groups = (byPrice ? details.price_groups : []).map((group) => {
        const key = String(group.price_centavos);
        const typed = data.group_sale_prices[key] ?? '';

        return { ...group, key, typed, problem: priceProblem(typed, group.price_centavos, cost, 'piece') };
    });
    const packs = details.packs.map((pack) => {
        const key = String(pack.id);
        const typed = data.pack_sale_prices[key] ?? '';
        const packCost = cost === null ? null : cost * pack.pieces;

        return { ...pack, key, typed, cost: packCost, problem: priceProblem(typed, pack.price_centavos, packCost, pack.name) };
    });

    const typedPrices = [...(onePrice === null ? [] : [data.sale_price]), ...groups.map((group) => group.typed), ...packs.map((pack) => pack.typed)];
    const onlyPrice = typedPrices.length === 1;
    const noPrice = typedPrices.every((typed) => typed.trim() === '');
    const hasProblem = pieceProblem !== null || groups.some((group) => group.problem !== null) || packs.some((pack) => pack.problem !== null);
    // Why the button is faded: red for a wrong price, amber for something missing.
    const missing: { text: string; color: string } | null = hasProblem
        ? { text: 'Fix the price marked in red first.', color: RED }
        : noPrice
          ? { text: 'Enter the sale price.', color: AMBER }
          : !daysFit
            ? { text: 'Enter how many days the sale lasts.', color: AMBER }
            : null;
    const line = serverLine ? { text: serverLine, color: RED } : missing;

    const save = async (): Promise<void> => {
        if (missing !== null || saving) {
            return;
        }

        setSaving(true);
        setServerErrors({});
        setServerLine(null);

        try {
            await request<{ message: string }>(`/specialist/products/${details.id}/sale`, {
                method: 'POST',
                body: {
                    sale_price: onePrice === null ? '' : data.sale_price,
                    group_sale_prices: byPrice ? data.group_sale_prices : {},
                    pack_sale_prices: data.pack_sale_prices,
                    days: data.days,
                },
            });

            onClose();
            showDone(details.sale ? 'Sale changed' : 'Sale started');
            onSaved();
        } catch (caught) {
            if (offlineAction(caught, save)) {
                return;
            }

            if (caught instanceof ApiError && Object.keys(caught.fieldErrors).length > 0) {
                setServerErrors(caught.fieldErrors);
                // A reason not under a price box (e.g. Set it to Available first) goes above the button.
                const shownUnderBox = ['sale_price', ...groups.map((group) => `group_sale_prices.${group.key}`), ...packs.map((pack) => `pack_sale_prices.${pack.key}`)];
                const elsewhere = Object.entries(caught.fieldErrors).find(([field]) => !shownUnderBox.includes(field));
                setServerLine(elsewhere ? elsewhere[1] : null);
            } else {
                setServerLine(caught instanceof ApiError ? caught.message : 'The sale could not be saved. Try again.');
            }
        } finally {
            setSaving(false);
        }
    };

    const endSale = async (): Promise<void> => {
        const yes = await confirm({
            title: 'End the sale now?',
            message: `${details.name} goes back to Available at its normal price. You can put it on sale again any time.`,
            cancelLabel: 'Keep the sale',
            confirmLabel: 'End Sale',
            tone: 'red',
        });

        if (!yes) {
            return;
        }

        setEnding(true);
        setServerLine(null);

        try {
            await request<{ message: string }>(`/specialist/products/${details.id}/sale`, { method: 'DELETE' });
            onClose();
            showDone('Sale ended');
            onSaved();
        } catch (caught) {
            if (offlineAction(caught, endSale)) {
                return;
            }

            setServerLine(caught instanceof ApiError ? caught.message : 'The sale could not be ended. Try again.');
        } finally {
            setEnding(false);
        }
    };

    const canSave = missing === null && !saving && !ending;

    return (
        <BottomSheet
            center
            open={open}
            onClose={onClose}
            unsaved={dirty && !saving}
            title={details.sale ? 'Change Sale' : 'Put on Sale'}
            subtitle={`${details.name} · ${formatUnits(details.stock_on_hand, 'Piece')} in stock${details.sale?.ends_at ? ` · on sale until ${formatDate(details.sale.ends_at)}` : ''}`}
            footer={
                <View className="gap-2.5">
                    {line && (
                        <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px]" style={{ color: line.color }}>
                            {line.text}
                        </Text>
                    )}
                    <View className="flex-row gap-2.5">
                        {details.sale && (
                            <Pressable
                                onPress={() => void endSale()}
                                disabled={saving || ending}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: saving || ending, busy: ending }}
                                className="h-[50px] flex-1 flex-row items-center justify-center gap-2 rounded-xl border bg-white active:bg-red-50"
                                style={{ borderColor: '#fca5a5' }}
                            >
                                {ending && <ActivityIndicator color={RED} />}
                                <Text className="font-sans-bold text-[15.5px]" style={{ color: RED }}>
                                    End Sale
                                </Text>
                            </Pressable>
                        )}
                        <Pressable
                            onPress={() => void save()}
                            disabled={!canSave}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !canSave, busy: saving }}
                            className="h-[50px] flex-1 flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                            style={{ backgroundColor: NAVY, opacity: missing === null ? 1 : 0.4 }}
                        >
                            {saving ? <ActivityIndicator color="#ffffff" /> : details.sale ? null : <Flame size={18} color="#ffffff" />}
                            <Text className="font-sans-bold text-[15.5px] text-white">{details.sale ? 'Save Changes' : 'Put on Sale'}</Text>
                        </Pressable>
                    </View>
                </View>
            }
        >
            <View className="gap-3.5 pb-1">
                {details.sold_by_piece && (
                    <Facts
                        normal={details.price_groups.map((group) => group.price_centavos)}
                        cost={cost}
                        sale={onePrice !== null && pieceSale !== null && pieceSale > 0 && pieceSale < onePrice && pieceProblem === null ? pieceSale : null}
                        showsSale={onePrice !== null}
                    />
                )}

                {onePrice !== null && (
                    <PriceField
                        label="Sale price per piece"
                        required={packs.length === 0}
                        value={data.sale_price}
                        problem={pieceProblem ?? serverErrors.sale_price}
                        note={variantsLine(details.price_groups[0]?.variants ?? [], 'all')}
                        onChange={(value) => change({ sale_price: value })}
                    />
                )}

                {byPrice && (
                    <View className="gap-2.5">
                        <View>
                            <Label text="Sale price per piece" required={packs.length === 0 && noPrice} />
                            <Text className="font-sans text-[12.5px] leading-[18px] text-slate-500">
                                These variants have different prices, so each price gets its own sale price. Leave one empty to keep those variants at their
                                normal price.
                            </Text>
                        </View>
                        {groups.map((group) => (
                            <View key={group.key} className="rounded-xl border border-slate-200 px-3 py-2.5">
                                <PriceField
                                    label={`Normally ${formatPeso(group.price_centavos)} / pc`}
                                    value={group.typed}
                                    problem={group.problem ?? serverErrors[`group_sale_prices.${group.key}`]}
                                    note={variantsLine(group.variants, 'these')}
                                    onChange={(value) => change({ group_sale_prices: { ...data.group_sale_prices, [group.key]: value } })}
                                />
                            </View>
                        ))}
                        {serverErrors.sale_price ? <Problem message={serverErrors.sale_price} /> : null}
                    </View>
                )}

                {packs.map((pack) => (
                    <PriceField
                        key={pack.key}
                        label={`Sale price per ${pack.name} of ${pack.pieces}${onlyPrice ? '' : ' (optional)'}`}
                        required={onlyPrice}
                        value={pack.typed}
                        problem={pack.problem ?? serverErrors[`pack_sale_prices.${pack.key}`]}
                        note={`Normal price ${formatPeso(pack.price_centavos)}${pack.cost !== null ? ` · Cost ${formatPeso(pack.cost)}` : ''}${onlyPrice ? '' : '. Leave it empty to keep the normal price.'}`}
                        onChange={(value) => change({ pack_sale_prices: { ...data.pack_sale_prices, [pack.key]: value } })}
                    />
                ))}

                <View>
                    <Label text="How many days?" required={data.days.trim() === ''} />
                    <View className="flex-row items-center gap-2.5">
                        <TextInput
                            value={data.days}
                            onChangeText={(typed) => change({ days: typed.replace(/\D/g, '').slice(0, 3) })}
                            keyboardType="number-pad"
                            accessibilityLabel="How many days, required"
                            className="h-12 w-24 rounded-xl border bg-white px-3 font-sans-bold text-[16px] text-slate-900"
                            style={{ borderColor: serverErrors.days ? '#f87171' : '#e2e8f0' }}
                        />
                        <Text className="font-sans text-sm text-slate-500">days (1–{details.max_days})</Text>
                    </View>
                    {serverErrors.days ? (
                        <Problem message={serverErrors.days} />
                    ) : endsAt ? (
                        <Text className="mt-1.5 font-sans text-[12.5px] leading-[18px] text-slate-500">
                            Ends <Text className="font-sans-bold text-slate-900">{formatDateTime(endsAt.toISOString())}</Text>, then it goes back to its normal price
                            by itself.
                        </Text>
                    ) : null}
                </View>
            </View>
        </BottomSheet>
    );
}

/** Normal, Cost and what students will see, side by side. */
function Facts({ normal, cost, sale, showsSale }: { normal: number[]; cost: number | null; sale: number | null; showsSale: boolean }) {
    const lowest = normal[0] ?? null;
    const highest = normal.at(-1) ?? null;

    return (
        <View className="flex-row gap-2">
            <Fact label="Normal" value={lowest === highest ? formatPeso(lowest) : `${formatPeso(lowest)}–${formatPeso(highest)}`} />
            {cost !== null && <Fact label="Cost" value={formatPeso(cost)} />}
            {showsSale && <Fact label="Students see" value={sale === null ? '—' : formatPeso(sale)} color={sale === null ? '#94a3b8' : GREEN} />}
        </View>
    );
}

function Fact({ label, value, color = '#0f172a' }: { label: string; value: string; color?: string }) {
    return (
        <View className="flex-1 rounded-xl border border-slate-200 px-2.5 py-2">
            <Text className="font-sans-bold text-[11.5px] text-slate-500">{label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit className="font-sans-bold text-[15px]" style={{ color }}>
                {value}
            </Text>
        </View>
    );
}

function Label({ text, required = false }: { text: string; required?: boolean }) {
    return (
        <Text className="mb-1.5 font-sans-bold text-[13px] text-slate-700">
            {text}
            {required ? <Text style={{ color: RED }}> *</Text> : null}
        </Text>
    );
}

/** One sale price box: ₱ in front, what is wrong under it in red, else a grey line about it. */
function PriceField({
    label,
    required = false,
    value,
    problem,
    note,
    onChange,
}: {
    label: string;
    required?: boolean;
    value: string;
    problem?: string | null;
    note?: string | null;
    onChange: (value: string) => void;
}) {
    return (
        <View>
            <Label text={label} required={required && value.trim() === ''} />
            <View className="h-12 flex-row items-center rounded-xl border bg-white px-3" style={{ borderColor: problem ? '#f87171' : '#e2e8f0' }}>
                <Text className="mr-1.5 font-sans text-[15px] text-slate-500">₱</Text>
                <TextInput
                    value={value}
                    onChangeText={(typed) => onChange(priceInput(typed))}
                    keyboardType="decimal-pad"
                    accessibilityLabel={required ? `${label}, required` : label}
                    className="h-12 flex-1 font-sans-bold text-[16px] text-slate-900"
                />
            </View>
            {problem ? <Problem message={problem} /> : note ? <Text className="mt-1.5 font-sans text-[12.5px] leading-[18px] text-slate-500">{note}</Text> : null}
        </View>
    );
}

function Problem({ message }: { message: string }) {
    return (
        <Text accessibilityRole="alert" className="mt-1.5 font-sans-bold text-[12.5px] leading-[18px] text-red-600">
            {message}
        </Text>
    );
}
