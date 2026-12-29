import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Boxes, CircleCheck, PackagePlus, Search, SearchX, TriangleAlert, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DraftRestoredNotice from '@/components/DraftRestoredNotice';
import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { formatConversion, formatDate, formatUnits, unitWord } from '@/lib/format';
import type { WaitingDeliveryGroup, WaitingOrderItems } from '@/lib/types';
import { useDraft, useUnsavedChanges } from '@/lib/unsaved-changes';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';

/** An SI # or DR #: letters, numbers, spaces, hyphens and slashes (as the server checks). */
const PAPER_NUMBER = /^[A-Za-z0-9](?:[A-Za-z0-9 /-]*[A-Za-z0-9])?$/;

/** A PO with more items than this gets a search box. */
const SEARCH_FROM = 5;

/** '' counts as 0; anything but digits is not a number (null). */
function wholeNumber(text: string | undefined): number | null {
    const trimmed = (text ?? '').trim();

    if (trimmed === '') {
        return 0;
    }

    return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

const remainingOf = (group: WaitingDeliveryGroup): number => group.rows.reduce((sum, row) => sum + row.quantity_remaining, 0);
const orderedOf = (group: WaitingDeliveryGroup): number => group.rows.reduce((sum, row) => sum + row.quantity_ordered, 0);

/**
 * Stock In, step 2: one eStore order (27 Dec 2026, the user's flow "only
 * what is on the PO", design A). The SI # and DR # (required) in the navy
 * top, an optional Note, and only this order's items, each with how many are
 * still to receive on it; a count can never be more than that, so the
 * delivery never adds up to more than the order. As on the website's Stock In
 * popup: every count is typed ("Everything arrived" was removed, 11 Dec
 * 2026), saving asks first, and what was typed is kept per order until saved.
 */
export default function StockInOrderScreen() {
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const params = useLocalSearchParams<{ id?: string }>();
    const purchaseOrderId = Number(params.id);
    const [waiting, setWaiting] = useState<WaitingOrderItems | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [salesInvoice, setSalesInvoice] = useState('');
    const [deliveryReceipt, setDeliveryReceipt] = useState('');
    const [note, setNote] = useState('');
    const [totals, setTotals] = useState<Record<string, string>>({});
    const [searchText, setSearchText] = useState('');

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<{ type: 'success' | 'warning'; message: string } | null>(null);

    // What was counted is kept per order until saved, and leaving asks first.
    const typed = { salesInvoice, deliveryReceipt, note, totals };
    const draft = useDraft(`delivery-order-${purchaseOrderId}`, typed, (saved) => {
        setSalesInvoice(saved.salesInvoice);
        setDeliveryReceipt(saved.deliveryReceipt);
        setNote(saved.note);
        setTotals(saved.totals);
    });
    const hasTyping = [salesInvoice, deliveryReceipt, note, ...Object.values(totals)].some((value) => value.trim() !== '');
    useUnsavedChanges(hasTyping && !saving && result === null, { discardDraft: draft.discard });

    const load = useCallback(async (): Promise<void> => {
        setLoadError(null);

        try {
            setWaiting(await request<WaitingOrderItems>(`/specialist/purchase-orders/${purchaseOrderId}/waiting-items`));
        } catch (caught) {
            setLoadError(
                caught instanceof ApiError && caught.status === 404
                    ? 'This eStore order was not found.'
                    : loadErrorMessage(caught, 'The order could not be loaded.'),
            );
        }
    }, [purchaseOrderId, request]);

    useEffect(() => {
        void load();
    }, [load]);

    const groups = waiting?.is_open ? waiting.groups : [];
    const orderLabel = waiting?.order_number ? `Order #${waiting.order_number}` : 'No Order #';

    /** How many arrived for a code, in Head Office's unit; null when not a number. */
    const unitsFor = (group: WaitingDeliveryGroup): number | null => wholeNumber(totals[group.item_code]);
    /** The units for a code shared out over its rows on this order, oldest first. */
    const sharesFor = (group: WaitingDeliveryGroup): Map<number, number> => {
        let left = unitsFor(group) ?? 0;
        const shares = new Map<number, number>();

        for (const row of group.rows) {
            const share = Math.min(left, row.quantity_remaining);
            shares.set(row.purchase_order_item_id, share);
            left -= share;
        }

        return shares;
    };

    /** Why a code's number cannot be saved, in the website's words. */
    const problemOf = (group: WaitingDeliveryGroup): string | null => {
        const remaining = remainingOf(group);
        const count = wholeNumber(totals[group.item_code]);

        return count === null
            ? 'Enter a whole number, e.g. 5.'
            : count > remaining
              ? `Only ${remaining.toLocaleString('en-PH')} left to receive for this item.`
              : null;
    };
    const receiving = groups.filter((group) => (unitsFor(group) ?? 0) > 0);
    const problems = groups.filter((group) => problemOf(group) !== null);
    const piecesIntoStock = receiving.reduce((sum, group) => sum + (group.stock_target ? (unitsFor(group) ?? 0) * group.stock_target.pieces_per_unit : 0), 0);
    const notLinked = receiving.filter((group) => group.stock_target === null).length;
    const paperProblem = (value: string, label: 'SI #' | 'DR #', example: string): string | null =>
        value.trim() === '' || PAPER_NUMBER.test(value.trim())
            ? null
            : `The ${label} may have only letters, numbers, spaces, hyphens and slashes, e.g. ${example}.`;
    const salesInvoiceProblem = paperProblem(salesInvoice, 'SI #', 'SI-00123');
    const deliveryReceiptProblem = paperProblem(deliveryReceipt, 'DR #', 'DR-04567');
    const papersMissing = salesInvoice.trim() === '' || deliveryReceipt.trim() === '';
    const papersWrong = salesInvoiceProblem !== null || deliveryReceiptProblem !== null;
    const canSave = !saving && receiving.length > 0 && problems.length === 0 && !papersMissing && !papersWrong;

    const term = searchText.trim().toLowerCase();
    const visible = groups.filter((group) => term === '' || group.item_code.toLowerCase().includes(term) || group.description.toLowerCase().includes(term));
    const itemsToCome = groups.reduce((sum, group) => sum + group.rows.length, 0);

    // Saving adds the stock and serves and notifies waiting buyers at once,
    // and cannot be undone, so it asks first.
    const save = async (): Promise<void> => {
        if (!canSave) {
            return;
        }

        const added = piecesIntoStock > 0 ? `Adds ${formatUnits(piecesIntoStock, 'Piece')} to stock. ` : '';
        const yes = await confirm({
            title: 'Stock in this delivery?',
            message: `${added}Waiting buyers are served first.`,
            cancelLabel: 'Check again',
            confirmLabel: 'Stock in',
        });

        if (yes) {
            void record();
        }
    };

    const record = async (): Promise<void> => {
        setSaving(true);
        setError(null);

        const items = receiving.flatMap((group) =>
            [...sharesFor(group)]
                .filter(([, quantity]) => quantity > 0)
                .map(([purchaseOrderItemId, quantity]) => ({ purchase_order_item_id: purchaseOrderItemId, quantity_received: quantity })),
        );

        try {
            const saved = await request<{ type: 'success' | 'warning'; message: string }>('/specialist/deliveries', {
                method: 'POST',
                body: { sales_invoice_number: salesInvoice.trim(), delivery_receipt_number: deliveryReceipt.trim(), note: note.trim(), items },
            });
            draft.clear();
            setResult(saved);
        } catch (caught) {
            if (offlineAction(caught, record)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The delivery could not be recorded. Try again.');
        } finally {
            setSaving(false);
        }
    };

    /** Back to the Stock In list it was opened from, past the order list. */
    const backToStockIn = (): void => {
        if (router.canDismiss()) {
            router.dismiss(2);
        } else {
            router.back();
        }
    };

    const top = (subtitle: string, withPapers: boolean) => (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
            <View className="flex-row items-center gap-3">
                <Pressable
                    onPress={() => (result ? backToStockIn() : router.back())}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    hitSlop={6}
                    className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                    style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                >
                    <ArrowLeft size={20} color="#ffffff" />
                </Pressable>
                <View className="flex-1">
                    <Text numberOfLines={1} className="font-sans-bold text-xl text-white">
                        {waiting ? `Stock In · ${orderLabel}` : 'Stock In'}
                    </Text>
                    <Text className="font-sans text-xs text-slate-300">{subtitle}</Text>
                </View>
            </View>
            {withPapers && (
                <View className="mt-3.5 flex-row gap-2.5">
                    <PaperField
                        label="SI #"
                        value={salesInvoice}
                        onChange={(value) => {
                            setSalesInvoice(value);
                            setError(null);
                        }}
                        placeholder="e.g. SI-00123"
                        problem={salesInvoiceProblem}
                    />
                    <PaperField
                        label="DR #"
                        value={deliveryReceipt}
                        onChange={(value) => {
                            setDeliveryReceipt(value);
                            setError(null);
                        }}
                        placeholder="e.g. DR-04567"
                        problem={deliveryReceiptProblem}
                    />
                </View>
            )}
        </View>
    );

    if (result) {
        const message = result.message.replace(/^The delivery has been recorded\.\s*/, '');
        const cut = message.indexOf('Not added to stock yet');
        const added = cut === -1 ? message : message.slice(0, cut).trim();
        const notAdded = cut === -1 ? null : message.slice(cut);
        const warning = result.type === 'warning';

        return (
            <View className="flex-1 bg-page">
                <StatusBar style="light" />
                {top(`SI ${salesInvoice.trim()} · DR ${deliveryReceipt.trim()}`, false)}
                <ScrollView contentContainerStyle={{ paddingTop: 56, paddingHorizontal: 26, paddingBottom: 24, alignItems: 'center' }}>
                    <View className="h-[84px] w-[84px] items-center justify-center rounded-full" style={{ backgroundColor: warning ? '#fef3c7' : '#d1fae5' }}>
                        {warning ? <TriangleAlert size={40} color="#b45309" /> : <CircleCheck size={40} color="#047857" />}
                    </View>
                    <Text className="mt-4 font-sans-bold text-[21px] text-slate-900">Delivery recorded</Text>
                    {added !== '' && <Text className="mt-2 text-center font-sans text-sm leading-5 text-slate-600">{added}</Text>}
                    {notAdded && (
                        <Text
                            className="mt-3 self-stretch rounded-xl px-3 py-2.5 font-sans text-[13.5px] leading-5"
                            style={{ backgroundColor: '#fef3c7', color: '#92400e' }}
                        >
                            {notAdded}
                        </Text>
                    )}
                </ScrollView>
                <View style={{ paddingBottom: insets.bottom + 12 }} className="border-t border-slate-200 bg-white px-3.5 pt-3">
                    <Pressable
                        onPress={backToStockIn}
                        accessibilityRole="button"
                        className="h-[52px] items-center justify-center rounded-2xl active:opacity-90"
                        style={{ backgroundColor: NAVY }}
                    >
                        <Text className="font-sans-bold text-base text-white">Back to Stock In</Text>
                    </Pressable>
                </View>
            </View>
        );
    }

    const subtitle = waiting
        ? `Ordered ${formatDate(waiting.date_ordered)} · ${itemsToCome} ${itemsToCome === 1 ? 'item' : 'items'} still to come`
        : 'Count what arrived from Head Office';

    return (
        <KeyboardAvoidingView className="flex-1 bg-page" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <StatusBar style="light" />
            {top(subtitle, waiting !== null && groups.length > 0)}

            <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 9 }} keyboardShouldPersistTaps="handled">
                {loadError ? (
                    <LoadError message={loadError} onRetry={load} className="mt-2" />
                ) : waiting === null ? (
                    <SkeletonCards />
                ) : groups.length === 0 ? (
                    <View className="items-center px-6 pt-16">
                        <View className="h-[72px] w-[72px] items-center justify-center rounded-full bg-slate-200">
                            <Boxes size={32} color="#64748b" strokeWidth={2.2} />
                        </View>
                        <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">Nothing is waiting for {orderLabel}</Text>
                        <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">
                            Everything on this order has arrived, or it was closed.
                        </Text>
                    </View>
                ) : (
                    <>
                        {draft.restored && <DraftRestoredNotice onDiscard={draft.discard} />}
                        <TextInput
                            value={note}
                            onChangeText={setNote}
                            maxLength={500}
                            placeholder="Note (optional), e.g. 1 box slightly damaged"
                            placeholderTextColor="#94a3b8"
                            accessibilityLabel="Note"
                            className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 font-sans text-sm text-slate-900"
                        />
                        {groups.length > SEARCH_FROM && (
                            <View className="h-11 flex-row items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5">
                                <Search size={17} color="#94a3b8" />
                                <TextInput
                                    value={searchText}
                                    onChangeText={setSearchText}
                                    maxLength={120}
                                    placeholder="Item code or name"
                                    placeholderTextColor="#94a3b8"
                                    autoCorrect={false}
                                    accessibilityLabel="Search the items"
                                    className="h-11 flex-1 font-sans-semibold text-sm text-slate-900"
                                />
                                {searchText !== '' && (
                                    <Pressable
                                        onPress={() => setSearchText('')}
                                        accessibilityRole="button"
                                        accessibilityLabel="Clear the search"
                                        hitSlop={8}
                                        className="h-6 w-6 items-center justify-center rounded-full bg-slate-200 active:bg-slate-300"
                                    >
                                        <X size={13} color="#475569" />
                                    </Pressable>
                                )}
                            </View>
                        )}
                        <Text className="mt-0.5 px-0.5 font-sans-bold text-xs uppercase tracking-wide text-slate-500">What arrived ({groups.length})</Text>
                        {visible.length === 0 ? (
                            <View className="items-center px-6 pt-10">
                                <View className="h-[72px] w-[72px] items-center justify-center rounded-full" style={{ backgroundColor: '#e0e7ff' }}>
                                    <SearchX size={32} color={NAVY} strokeWidth={2.2} />
                                </View>
                                <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">
                                    No item on this order matches “{searchText.trim()}”
                                </Text>
                                <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">Check the item code or name.</Text>
                                <Pressable
                                    onPress={() => setSearchText('')}
                                    accessibilityRole="button"
                                    className="mt-5 h-[46px] w-[200px] items-center justify-center rounded-2xl active:opacity-90"
                                    style={{ backgroundColor: NAVY }}
                                >
                                    <Text className="font-sans-bold text-[15px] text-white">Clear Search</Text>
                                </Pressable>
                            </View>
                        ) : (
                            visible.map((group) => (
                                <ItemRow
                                    key={group.item_code}
                                    group={group}
                                    total={totals[group.item_code] ?? ''}
                                    onTotal={(value) => setTotals({ ...totals, [group.item_code]: value.slice(0, 12) })}
                                    units={unitsFor(group) ?? 0}
                                    problem={problemOf(group)}
                                />
                            ))
                        )}
                    </>
                )}
            </ScrollView>

            {waiting !== null && groups.length > 0 && (
                <View style={{ paddingBottom: insets.bottom + 12 }} className="gap-2 border-t border-slate-200 bg-white px-3.5 pt-2.5">
                    {error ? (
                        <Text className="text-center font-sans-bold text-[12.5px] text-red-600">{error}</Text>
                    ) : problems.length > 0 || papersWrong ? (
                        <Text className="text-center font-sans-bold text-[12.5px] text-red-600">Fix the boxes marked in red first.</Text>
                    ) : papersMissing ? (
                        <Text className="text-center font-sans-bold text-[12.5px] text-amber-700">Enter the SI # and DR # from Head Office&apos;s papers.</Text>
                    ) : receiving.length === 0 ? (
                        <Text className="text-center font-sans-bold text-[12.5px] text-amber-700">Type how many arrived.</Text>
                    ) : (
                        <Text className="text-center font-sans text-[12.5px] text-slate-600">
                            {receiving.length} {receiving.length === 1 ? 'item' : 'items'}
                            {piecesIntoStock > 0 && (
                                <Text className="font-sans-bold text-slate-900">{` · ${formatUnits(piecesIntoStock, 'Piece')} into stock`}</Text>
                            )}
                            {notLinked > 0 ? ` · ${notLinked} not linked` : ''}
                        </Text>
                    )}
                    <Pressable
                        onPress={save}
                        disabled={!canSave}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canSave, busy: saving }}
                        className="h-[52px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
                        style={{ backgroundColor: NAVY, opacity: canSave ? 1 : saving ? 0.7 : 0.45 }}
                    >
                        {saving ? <ActivityIndicator color="#ffffff" /> : <PackagePlus size={20} color="#ffffff" strokeWidth={2.2} />}
                        <Text className="font-sans-bold text-base text-white">Stock In</Text>
                    </Pressable>
                </View>
            )}
        </KeyboardAvoidingView>
    );
}

/** The SI # or DR # box in the navy top, with a red * while empty and the reason under it when wrong. */
function PaperField({
    label,
    value,
    onChange,
    placeholder,
    problem,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    problem: string | null;
}) {
    return (
        <View className="flex-1">
            <Text className="mb-1 font-sans-bold text-[11.5px] text-slate-300">
                {label}
                {value.trim() === '' && <Text className="text-red-400"> *</Text>}
            </Text>
            <TextInput
                value={value}
                onChangeText={onChange}
                maxLength={40}
                placeholder={placeholder}
                placeholderTextColor="#94a3b8"
                autoCapitalize="characters"
                autoCorrect={false}
                accessibilityLabel={label}
                className="h-[46px] rounded-xl bg-white px-3 font-sans-bold text-[14.5px] text-slate-900"
                style={problem ? { borderWidth: 2, borderColor: '#f87171' } : undefined}
            />
            {problem && <Text className="mt-1 font-sans-semibold text-[11.5px] leading-4 text-red-300">{problem}</Text>}
        </View>
    );
}

/** One item on this order: its name, code and what is left to receive on it, and the count box. */
function ItemRow({
    group,
    total,
    onTotal,
    units,
    problem,
}: {
    group: WaitingDeliveryGroup;
    total: string;
    onTotal: (value: string) => void;
    units: number;
    problem: string | null;
}) {
    const target = group.stock_target;
    const remaining = remainingOf(group);
    const unit = target ? ` ${unitWord(orderedOf(group), target.unit_name)}` : '';

    return (
        <View className="flex-row items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5">
            <View className="flex-1">
                <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text className="font-sans-bold text-sm text-slate-900">{group.description}</Text>
                    {!target && (
                        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: '#fef3c7' }}>
                            <Text className="font-sans-bold text-[11px]" style={{ color: '#b45309' }}>
                                Not linked
                            </Text>
                        </View>
                    )}
                </View>
                <Text className="mt-0.5 font-sans text-xs text-slate-500">
                    {group.item_code} · <Text className="font-sans-bold text-slate-900">{remaining.toLocaleString('en-PH')}</Text> of{' '}
                    {orderedOf(group).toLocaleString('en-PH')}
                    {unit} left to receive
                    {target && target.pieces_per_unit > 1 ? ` · ${target.pieces_per_unit} pcs each` : ''}
                </Text>
                {problem ? (
                    <Text className="mt-0.5 font-sans-bold text-xs text-red-600">{problem}</Text>
                ) : units > 0 ? (
                    <Text className="mt-0.5 font-sans-bold text-xs text-emerald-700">
                        {target ? `Into stock: ${formatConversion(units, target.unit_name, target.pieces_per_unit)}` : 'Recorded, not added to stock yet'}
                    </Text>
                ) : null}
            </View>
            <TextInput
                value={total}
                // Kept as typed: a wrong number shows in red and blocks Stock In.
                onChangeText={onTotal}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor="#94a3b8"
                accessibilityLabel={`How many ${group.item_code} arrived`}
                className="h-11 w-[76px] rounded-xl bg-white px-2.5 text-right font-sans-bold text-[16px] text-slate-900"
                style={{
                    borderWidth: problem || units > 0 ? 2 : 1,
                    borderColor: problem ? '#dc2626' : units > 0 ? NAVY : '#cbd5e1',
                    paddingVertical: 0,
                    textAlignVertical: 'center',
                    includeFontPadding: false,
                }}
            />
        </View>
    );
}
