import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import BottomSheet from '@/components/BottomSheet';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { formatUnits } from '@/lib/format';
import { isOffline, offlineAction } from '@/lib/no-internet';
import type { StockAdjustmentDetails } from '@/lib/types';

const NAVY = '#0b1f4d';
const RED = '#dc2626';
const AMBER = '#b45309';
const GREEN = '#047857';

type Variant = StockAdjustmentDetails['variants'][number];

/** What the server refused of a size or color, until its box is changed. */
type Refused = Record<number, { amount?: string; cost?: string }>;

/** "1 pc is" / "2 pcs are". */
function pieceVerb(count: number): string {
    return `${formatUnits(count, 'Piece')} ${count === 1 ? 'is' : 'are'}`;
}

/** Only a price can be typed: digits and one point with at most 2 decimals. */
function priceInput(typed: string): string {
    const cleaned = typed.replace(/[^\d.]/g, '');
    const [whole, ...rest] = cleaned.split('.');

    return (rest.length === 0 ? whole : `${whole}.${rest.join('').slice(0, 2)}`).slice(0, 9);
}

/**
 * Adjust Stock on the Specialist's phone (29 Dec 2026, design A, as on the
 * website's Stock Adjustments): in the middle of the screen, the Reason as
 * buttons, then a box for each size or color with what is left beside it.
 * Damaged, Lost and Returned to Head Office take pieces out; Recount and
 * Other take the count on the shelf. A number that cannot be saved (more
 * than in stock, pieces held for orders, the same count) is refused here
 * with the website's reason; the server checks again. Save asks first, with
 * the list of changes. Closing with something typed asks first.
 */
export default function AdjustStockSheet({
    productId,
    productName,
    open,
    onClose,
    onSaved,
}: {
    productId: number;
    productName: string;
    open: boolean;
    onClose: () => void;
    /** After the stock is adjusted: the page reloads. */
    onSaved: () => void;
}) {
    const { request } = useAuth();
    const [details, setDetails] = useState<StockAdjustmentDetails | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    const load = (): void => {
        setDetails(null);
        setLoadError(null);

        request<StockAdjustmentDetails>(`/specialist/products/${productId}/adjustments`)
            .then(setDetails)
            .catch((caught) => {
                if (isOffline(caught)) {
                    onClose();
                    offlineAction(caught);

                    return;
                }

                setLoadError(caught instanceof ApiError ? caught.message : 'The stock could not be loaded.');
            });
    };

    /** After a refusal the pieces may have changed meanwhile, so they are read again (what was typed stays). */
    const refresh = (): void => {
        request<StockAdjustmentDetails>(`/specialist/products/${productId}/adjustments`)
            .then(setDetails)
            .catch(() => undefined);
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
                title="Adjust Stock"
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
                            <Text className="mt-2 font-sans text-sm text-slate-500">Loading the stock…</Text>
                        </>
                    )}
                </View>
            </BottomSheet>
        );
    }

    return <AdjustForm key={details.product.id} details={details} open={open} onClose={onClose} onSaved={onSaved} onRefused={refresh} />;
}

function AdjustForm({
    details,
    open,
    onClose,
    onSaved,
    onRefused,
}: {
    details: StockAdjustmentDetails;
    open: boolean;
    onClose: () => void;
    onSaved: () => void;
    onRefused: () => void;
}) {
    const { request } = useAuth();
    const [reasonValue, setReasonValue] = useState('');
    const [note, setNote] = useState('');
    const [amounts, setAmounts] = useState<Record<number, string>>({});
    const [costs, setCosts] = useState<Record<number, string>>({});
    const [refused, setRefused] = useState<Refused>({});
    const [noteRefused, setNoteRefused] = useState<string | null>(null);
    const [serverLine, setServerLine] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const reason = details.reasons.find((option) => option.value === reasonValue);
    const takesOut = reason?.removes_pieces !== false;

    // The sizes with a number, in the order they are sent (refusals come back by that order).
    const typed = details.variants.filter((variant) => (amounts[variant.id] ?? '') !== '');

    const rows = details.variants.map((variant) => {
        const text = amounts[variant.id] ?? '';
        let after: number | null = null;
        let problem: string | null = null;

        if (reason && text !== '') {
            const amount = Number(text);
            const stock = variant.stock_on_hand;
            const held = variant.held_pieces;

            if (reason.removes_pieces) {
                if (amount < 1) {
                    problem = 'Take out at least 1 piece.';
                } else if (amount > stock) {
                    problem = `Only ${pieceVerb(stock)} in stock.`;
                } else if (stock - amount < held) {
                    problem =
                        held >= stock
                            ? `${pieceVerb(held)} held for orders, so it cannot be taken out.`
                            : `${pieceVerb(held)} held for orders, so at most ${formatUnits(stock - held, 'Piece')} can be taken out.`;
                } else {
                    after = stock - amount;
                }
            } else if (amount === stock) {
                problem = `The stock is already ${formatUnits(stock, 'Piece')}, so nothing would change.`;
            } else if (amount < held) {
                problem = `${pieceVerb(held)} held for orders, so the count cannot be below ${held}.`;
            } else {
                after = amount;
            }
        }

        const addsPieces = after !== null && after > variant.stock_on_hand;
        // Added pieces take the size's last eStore price; one never delivered asks for it.
        const asksCost = addsPieces && variant.last_piece_cost_centavos === null;
        const costMissing = asksCost && !(Number(costs[variant.id]) > 0);

        return {
            variant,
            text,
            after,
            addsPieces,
            asksCost,
            costMissing,
            problem: problem ?? refused[variant.id]?.amount ?? null,
            costProblem: refused[variant.id]?.cost ?? null,
        };
    });

    const toAdjust = rows.filter((row) => row.after !== null);
    const hasProblems = rows.some((row) => row.problem !== null || row.costProblem !== null);
    // Other asks what happened; a count that goes up asks why there are more pieces (at least 5 characters).
    const goesUp = toAdjust.some((row) => row.addsPieces);
    const asksNote = reasonValue === 'other' || goesUp;
    const trimmedNote = note.trim();
    const noteTooShort = asksNote && trimmedNote !== '' && trimmedNote.length < 5;

    // Why Save is faded: red for something wrong, amber for something missing.
    const missing: { text: string; color: string } | null =
        reason === undefined
            ? { text: 'Choose the reason first.', color: AMBER }
            : hasProblems || noteTooShort
              ? { text: 'Fix the boxes marked in red first.', color: RED }
              : toAdjust.length === 0
                ? { text: takesOut ? 'Enter how many pieces to take out.' : 'Enter the count on the shelf.', color: AMBER }
                : rows.some((row) => row.costMissing)
                  ? { text: 'Enter the eStore price per piece.', color: AMBER }
                  : asksNote && trimmedNote === ''
                    ? { text: goesUp ? 'Write why there are more pieces.' : 'Describe what happened.', color: AMBER }
                    : null;
    const line = serverLine ? { text: serverLine, color: RED } : missing;
    const dirty = reasonValue !== '' || note !== '' || typed.length > 0;

    const accept = (variantId: number): void => {
        setRefused((current) => {
            const rest = { ...current };
            delete rest[variantId];

            return rest;
        });
        setServerLine(null);
    };

    const send = async (): Promise<void> => {
        setSaving(true);
        setServerLine(null);

        try {
            await request<{ message: string }>(`/specialist/products/${details.product.id}/adjustments`, {
                method: 'POST',
                body: {
                    reason: reasonValue,
                    note: asksNote ? note : null,
                    items: typed.map((variant) => ({
                        product_variant_id: variant.id,
                        amount: amounts[variant.id],
                        unit_cost: costs[variant.id] ?? null,
                    })),
                },
            });

            onClose();
            showDone('Stock adjusted');
            onSaved();
        } catch (caught) {
            if (offlineAction(caught, send)) {
                return;
            }

            if (caught instanceof ApiError && Object.keys(caught.fieldErrors).length > 0) {
                const errors = caught.fieldErrors;
                setRefused(
                    Object.fromEntries(
                        typed.map((variant, index) => [variant.id, { amount: errors[`items.${index}.amount`], cost: errors[`items.${index}.unit_cost`] }]),
                    ),
                );
                setNoteRefused(errors.note ?? null);
                // A reason not under a box (e.g. the stock changed meanwhile) goes above the button.
                const elsewhere = Object.entries(errors).find(([field]) => field !== 'note' && !/^items\.\d+\.(amount|unit_cost)$/.test(field));
                setServerLine(elsewhere ? elsewhere[1] : null);
            } else {
                setServerLine(caught instanceof ApiError ? caught.message : 'The stock could not be adjusted. Try again.');
            }

            onRefused();
        } finally {
            setSaving(false);
        }
    };

    const save = async (): Promise<void> => {
        if (missing !== null || saving || reason === undefined) {
            return;
        }

        const yes = await confirm({
            title: `Adjust the stock of ${details.product.name}?`,
            message: `Reason: ${reason.label}${asksNote ? ` (${trimmedNote})` : ''}. It is kept in the Stock History with your name. This cannot be undone.`,
            cancelLabel: 'Go Back',
            confirmLabel: 'Save Adjustment',
            lines: toAdjust.map((row) => ({
                label: row.variant.label,
                from: formatUnits(row.variant.stock_on_hand, 'Piece'),
                to: formatUnits(row.after ?? 0, 'Piece'),
                toColor: row.addsPieces ? GREEN : RED,
            })),
        });

        if (yes) {
            await send();
        }
    };

    const canSave = missing === null && !saving;

    return (
        <BottomSheet
            center
            open={open}
            onClose={onClose}
            unsaved={dirty && !saving}
            title="Adjust Stock"
            subtitle={`${details.product.name} · ${formatUnits(details.product.stock_on_hand, 'Piece')} in stock`}
            footer={
                <View className="gap-2.5">
                    {line && (
                        <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px]" style={{ color: line.color }}>
                            {line.text}
                        </Text>
                    )}
                    <Pressable
                        onPress={() => void save()}
                        disabled={!canSave}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canSave, busy: saving }}
                        className="h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                        style={{ backgroundColor: NAVY, opacity: canSave || saving ? 1 : 0.4 }}
                    >
                        {saving && <ActivityIndicator color="#ffffff" />}
                        <Text className="font-sans-bold text-[15.5px] text-white">{saving ? 'Saving…' : 'Save Adjustment'}</Text>
                    </Pressable>
                </View>
            }
        >
            <View className="gap-3.5 pb-1">
                <View>
                    <Label text="Reason" required={reason === undefined} />
                    <View className="flex-row flex-wrap gap-2">
                        {details.reasons.map((option) => {
                            const chosen = option.value === reasonValue;

                            return (
                                <Pressable
                                    key={option.value}
                                    onPress={() => {
                                        setReasonValue(option.value);
                                        setRefused({});
                                        setNoteRefused(null);
                                        setServerLine(null);
                                    }}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: chosen }}
                                    className="h-10 flex-row items-center gap-1.5 rounded-xl border px-3.5 active:opacity-85"
                                    style={{ backgroundColor: chosen ? NAVY : '#ffffff', borderColor: chosen ? NAVY : '#cbd5e1' }}
                                >
                                    {chosen && <Check size={15} color="#ffffff" strokeWidth={3} />}
                                    <Text className="font-sans-bold text-[14px]" style={{ color: chosen ? '#ffffff' : '#334155' }}>
                                        {option.label}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                </View>

                <View>
                    <Text className="font-sans-bold text-[13px] text-slate-700">{takesOut ? 'Pieces to take out' : 'Count on the shelf'}</Text>
                    {rows.map((row, index) => (
                        <VariantRow
                            key={row.variant.id}
                            row={row}
                            first={index === 0}
                            disabled={reason === undefined}
                            takesOut={takesOut}
                            cost={costs[row.variant.id] ?? ''}
                            onAmount={(value) => {
                                setAmounts((current) => ({ ...current, [row.variant.id]: value }));
                                accept(row.variant.id);
                            }}
                            onCost={(value) => {
                                setCosts((current) => ({ ...current, [row.variant.id]: value }));
                                accept(row.variant.id);
                            }}
                        />
                    ))}
                </View>

                {asksNote && (
                    <View>
                        <Label text={goesUp ? 'Why are there more pieces?' : 'Describe what happened'} required />
                        <TextInput
                            value={note}
                            onChangeText={(text) => {
                                setNote(text.slice(0, 200));
                                setNoteRefused(null);
                                setServerLine(null);
                            }}
                            placeholder={goesUp ? 'e.g. Found 1 in the back room' : 'e.g. Found 2 mixed up with another size'}
                            placeholderTextColor="#94a3b8"
                            accessibilityLabel={`${goesUp ? 'Why are there more pieces' : 'Describe what happened'}, required`}
                            className="h-12 rounded-xl border bg-white px-3 font-sans text-[15px] text-slate-900"
                            style={{ borderColor: noteTooShort || noteRefused ? '#f87171' : '#e2e8f0' }}
                        />
                        {noteTooShort ? <Problem message="Write at least 5 characters." /> : noteRefused ? <Problem message={noteRefused} /> : null}
                    </View>
                )}
            </View>
        </BottomSheet>
    );
}

/** One size or color: its stock and held pieces, the box, and what is left (After). */
function VariantRow({
    row,
    first,
    disabled,
    takesOut,
    cost,
    onAmount,
    onCost,
}: {
    row: {
        variant: Variant;
        text: string;
        after: number | null;
        addsPieces: boolean;
        asksCost: boolean;
        problem: string | null;
        costProblem: string | null;
    };
    first: boolean;
    disabled: boolean;
    takesOut: boolean;
    cost: string;
    onAmount: (value: string) => void;
    onCost: (value: string) => void;
}) {
    const { variant, text, after, problem } = row;
    const afterColor = after === null ? '#0f172a' : row.addsPieces ? GREEN : RED;

    return (
        <View className={`py-2.5 ${first ? '' : 'border-t border-slate-100'}`} style={{ opacity: disabled ? 0.45 : 1 }}>
            <View className="flex-row items-center gap-2.5">
                <View className="min-w-0 flex-1">
                    <Text className="font-sans-bold text-[15px] text-slate-900">{variant.label}</Text>
                    <Text className="font-sans text-[12.5px] text-slate-500">
                        In stock {formatUnits(variant.stock_on_hand, 'Piece')}
                        {variant.held_pieces > 0 ? ` · ${variant.held_pieces} held for orders` : ''}
                    </Text>
                </View>
                <TextInput
                    value={text}
                    editable={!disabled}
                    onChangeText={(typed) => onAmount(typed.replace(/\D/g, '').slice(0, 7))}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor="#cbd5e1"
                    accessibilityLabel={`${takesOut ? 'Pieces to take out' : 'Count on the shelf'} of ${variant.label}`}
                    className="h-11 w-[74px] rounded-xl border px-3 text-right font-sans-bold text-[16px] text-slate-900"
                    style={{ borderColor: problem ? '#f87171' : text !== '' ? NAVY : '#cbd5e1', backgroundColor: disabled ? '#f1f5f9' : '#ffffff' }}
                />
                <View className="w-[54px] items-end">
                    <Text className="font-sans-bold text-[11.5px] text-slate-500">After</Text>
                    <Text className="font-sans-bold text-[16px]" style={{ color: problem ? '#cbd5e1' : afterColor }}>
                        {problem ? '—' : (after ?? variant.stock_on_hand)}
                    </Text>
                </View>
            </View>
            {problem ? <Problem message={problem} /> : null}
            {row.asksCost && !problem && (
                <View className="mt-2">
                    <Label text="eStore price per piece" required={!(Number(cost) > 0)} />
                    <View
                        className="h-11 flex-row items-center rounded-xl border bg-white px-3"
                        style={{ borderColor: row.costProblem ? '#f87171' : '#e2e8f0' }}
                    >
                        <Text className="mr-1.5 font-sans text-[15px] text-slate-500">₱</Text>
                        <TextInput
                            value={cost}
                            onChangeText={(typed) => onCost(priceInput(typed))}
                            keyboardType="decimal-pad"
                            placeholder="0.00"
                            placeholderTextColor="#cbd5e1"
                            accessibilityLabel={`eStore price per piece of ${variant.label}, required`}
                            className="h-11 flex-1 font-sans-bold text-[15px] text-slate-900"
                        />
                    </View>
                    {row.costProblem ? (
                        <Problem message={row.costProblem} />
                    ) : (
                        <Text className="mt-1 font-sans text-[12.5px] text-slate-500">This one was never delivered, so its price is asked.</Text>
                    )}
                </View>
            )}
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

function Problem({ message }: { message: string }) {
    return (
        <Text accessibilityRole="alert" className="mt-1.5 font-sans-bold text-[12.5px] leading-[18px] text-red-600">
            {message}
        </Text>
    );
}
