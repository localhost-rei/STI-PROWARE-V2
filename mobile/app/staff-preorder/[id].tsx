import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, CalendarClock } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import LoadError from '@/components/LoadError';
import { DateField } from '@/components/PaymentFilterParts';
import { isRealDay, todayIso } from '@/components/PaymentPeriodPicker';
import SheetButton from '@/components/SheetButton';
import { actionError, ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showDone } from '@/lib/done';
import { formatDate, formatUnits } from '@/lib/format';
import { shortDay } from '@/lib/preorders';
import type { PreorderBuyer, PreorderProductView, PreorderTab, PreorderVariantCount } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const RED = '#dc2626';
const AMBER = '#b45309';

/** Buyers shown at a time; Show more adds as many again. */
const STEP = 5;

/** As on the website: at most this many characters for the reason the buyers see. */
const REASON_MAX = 200;

const TABS: PreorderTab[] = ['to_order', 'sold_out', 'open', 'arrived'];

const pieces = (count: number): string => formatUnits(count, 'Piece');

/** Each preorder's status in PROWARE's colors: blue waiting to arrive, amber set aside, green ordered, red dropped. */
const statusLook: Record<string, { color: string; background: string }> = {
    active: { color: '#1d4ed8', background: '#dbeafe' },
    arrived: { color: AMBER, background: '#fef3c7' },
    held: { color: AMBER, background: '#fef3c7' },
    ordered: { color: '#047857', background: '#d1fae5' },
    hold_ended: { color: '#475569', background: '#f1f5f9' },
    gave_up: { color: RED, background: '#fee2e2' },
    cancelled: { color: RED, background: '#fee2e2' },
    not_paid: { color: RED, background: '#fee2e2' },
    not_restocked: { color: RED, background: '#fee2e2' },
};

/**
 * One preorder product on the Specialist's phone (29 Dec 2026, design B),
 * the website's preorder details: the navy top with Back, the name and its
 * stage; three navy figures (Students, Pieces, Paid); the pieces per size or
 * color with the eStore item code; who preordered with what happened, 5 at
 * a time. A preorder product has Change Dates (Reopen when closed); on Back
 * Orders a sold-out size can be marked as not restocked. Both pop-ups sit in
 * the middle of the screen.
 */
export default function StaffPreorderScreen() {
    const params = useLocalSearchParams<{ id: string; stage?: string }>();
    const id = params.id;
    const stage: PreorderTab | 'all' = TABS.includes(params.stage as PreorderTab) ? (params.stage as PreorderTab) : 'all';
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [product, setProduct] = useState<PreorderProductView | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [shown, setShown] = useState(STEP);
    const [datesOpen, setDatesOpen] = useState(false);
    const [notRestocking, setNotRestocking] = useState<PreorderVariantCount | null>(null);

    const stageQuery = stage === 'all' ? '' : `?stage=${stage}`;
    const buyers = usePagedList<PreorderBuyer>(`/specialist/preorders/${id}/buyers${stageQuery}`);
    const reloadBuyers = buyers.reload;

    const load = useCallback(
        () =>
            request<PreorderProductView>(`/specialist/preorders/${id}${stageQuery}`)
                .then((loaded) => {
                    setProduct(loaded);
                    setError(null);
                })
                .catch((caught) =>
                    setError(
                        caught instanceof ApiError && caught.status === 404
                            ? 'This product was not found.'
                            : loadErrorMessage(caught, 'The preorders could not be loaded.'),
                    ),
                ),
        [id, stageQuery, request],
    );

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        void reloadBuyers();
    }, [reloadBuyers]);

    const loadAgain = async (): Promise<void> => {
        await Promise.all([load(), reloadBuyers()]);
    };

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await loadAgain();
        setRefreshing(false);
    };

    const buyerRows = buyers.items ?? [];
    const buyerTotal = product?.buyers_count ?? 0;

    const showMore = (): void => {
        if (shown + STEP > buyerRows.length) {
            void buyers.loadMore();
        }

        setShown((current) => current + STEP);
    };

    const isPreorder = product?.status === 'preorder';
    // As on the website: an arrived product shows when the students were told, not the paid pieces.
    const arrived = product?.stage === 'arrived';
    const oneSize = product !== null && product.variants.length <= 1 && (product.variants[0]?.label ?? null) === null;
    // Only the sizes someone waits for (and those marked not restocked), never rows of 0 pcs.
    const sizesWithPieces = product?.variants.filter((variant) => variant.pieces > 0 || variant.not_restocked) ?? [];
    const canMarkNotRestocked = (variant: PreorderVariantCount): boolean =>
        stage === 'sold_out' && variant.free_to_sell <= 0 && variant.students > 0 && !variant.not_restocked;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/staff-preorders'))}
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
                            {product?.name ?? 'Preorders'}
                        </Text>
                        <Text numberOfLines={1} className="font-sans text-xs text-slate-300">
                            {product === null ? (error ? ' ' : 'Loading…') : stageLine(product, stage)}
                        </Text>
                    </View>
                </View>
            </View>

            {error && product === null ? (
                <LoadError message={error} onRetry={load} className="mx-4 mt-4" />
            ) : product === null ? (
                <View className="items-center pt-16">
                    <ActivityIndicator color={NAVY} />
                </View>
            ) : (
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 8 }}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                >
                    {error && <LoadError message={error} onRetry={load} className="" compact />}

                    <View className="flex-row gap-2">
                        <Figure label="Students" labelColor="#93c5fd" value={product.students_count.toLocaleString('en-PH')} />
                        <Figure label={arrived ? 'Arrived' : 'Pieces'} labelColor="#fcd34d" value={pieces(product.pieces_total)} />
                        {arrived ? (
                            <Figure label="Notified" labelColor="#86efac" value={product.arrived_at ? shortDay(product.arrived_at) : '—'} />
                        ) : (
                            <Figure label="Paid" labelColor="#86efac" value={pieces(product.paid_pieces)} />
                        )}
                    </View>

                    <Text className="mx-0.5 mt-1 font-sans-bold text-xs uppercase tracking-wide text-slate-500">Per size / color</Text>
                    <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        {oneSize ? (
                            <Text className="px-3.5 py-3 font-sans-semibold text-[14.5px] text-slate-800">
                                One size · {pieces(product.pieces_total)} · {product.paid_pieces.toLocaleString('en-PH')} paid
                            </Text>
                        ) : sizesWithPieces.length === 0 ? (
                            <Text className="px-3.5 py-3 font-sans text-[14.5px] text-slate-500">No pieces here yet.</Text>
                        ) : (
                            sizesWithPieces.map((variant, position) => (
                                <VariantLine
                                    key={variant.id}
                                    variant={variant}
                                    first={position === 0}
                                    onNotRestocked={canMarkNotRestocked(variant) ? () => setNotRestocking(variant) : null}
                                />
                            ))
                        )}
                    </View>

                    <Text className="mx-0.5 mt-2 font-sans-bold text-xs uppercase tracking-wide text-slate-500">
                        Who preordered ({buyerTotal.toLocaleString('en-PH')})
                    </Text>
                    {buyers.error ? <LoadError message={buyers.error} onRetry={buyers.reload} compact /> : null}
                    {buyers.items === null ? (
                        buyers.error ? null : (
                            <View className="items-center py-6">
                                <ActivityIndicator color={NAVY} />
                            </View>
                        )
                    ) : buyerRows.length === 0 ? (
                        <Text className="rounded-2xl border border-slate-200 bg-white px-3.5 py-4 text-center font-sans text-sm text-slate-500">
                            No one has preordered it here.
                        </Text>
                    ) : (
                        <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                            {buyerRows.slice(0, shown).map((buyer, position) => (
                                <BuyerLine key={buyer.id} buyer={buyer} first={position === 0} />
                            ))}
                        </View>
                    )}
                    {buyers.items !== null && shown < buyerTotal && (
                        <Pressable
                            onPress={showMore}
                            disabled={buyers.loadingMore}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: buyers.loadingMore, busy: buyers.loadingMore }}
                            className="h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                        >
                            {buyers.loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                            <Text className="font-sans-bold text-sm text-slate-700">
                                {buyers.loadingMore
                                    ? 'Loading…'
                                    : `Show more (${Math.min(shown, buyerRows.length).toLocaleString('en-PH')} of ${buyerTotal.toLocaleString('en-PH')})`}
                            </Text>
                        </Pressable>
                    )}

                    {isPreorder && (
                        <Pressable
                            onPress={() => setDatesOpen(true)}
                            accessibilityRole="button"
                            className="mt-2 h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                            style={{ backgroundColor: NAVY }}
                        >
                            <CalendarClock size={18} color="#ffffff" />
                            <Text className="font-sans-bold text-[15.5px] text-white">
                                {product.accepts_preorders ? 'Change Dates' : 'Reopen / Change Dates'}
                            </Text>
                        </Pressable>
                    )}
                </ScrollView>
            )}

            {product && (
                <>
                    <ChangeDates product={product} open={datesOpen} onClose={() => setDatesOpen(false)} onSaved={loadAgain} />
                    <NotRestocked product={product} variant={notRestocking} onClose={() => setNotRestocking(null)} onSaved={loadAgain} />
                </>
            )}
        </View>
    );
}

/** A day two weeks after the given YYYY-MM-DD, as the close date's example. */
function twoWeeksFrom(day: string): string {
    const [year, month, date] = day.split('-').map(Number);
    const later = new Date(year, month - 1, date + 14);

    return `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`;
}

/** The line under the name: where the product stands. */
function stageLine(product: PreorderProductView, stage: PreorderTab | 'all'): string {
    if (stage === 'arrived' || (stage === 'all' && product.arrived_at !== null && product.status !== 'preorder')) {
        return product.arrived_at ? `Arrived ${formatDate(product.arrived_at)}` : 'Arrived';
    }

    if (product.status !== 'preorder') {
        return `${product.status_label} · sold-out sizes students wait for`;
    }

    if (product.preorders_close_on === null) {
        return 'Preorder · no close date';
    }

    return `Preorder · ${product.accepts_preorders ? 'closes' : 'closed'} ${formatDate(product.preorders_close_on)}`;
}

/** A navy figure (as on the Dashboard and the product page). */
function Figure({ label, labelColor, value }: { label: string; labelColor: string; value: string }) {
    return (
        <View className="flex-1 rounded-2xl px-3 py-2.5" style={{ backgroundColor: NAVY }} accessible accessibilityLabel={`${label}, ${value}`}>
            <Text className="font-sans-bold text-[11.5px]" style={{ color: labelColor }}>
                {label}
            </Text>
            <Text numberOfLines={1} className="mt-0.5 font-sans-bold text-[17px] text-white">
                {value}
            </Text>
        </View>
    );
}

/** One size or color: its eStore item code and buyers; the pieces on the right; on Back Orders, Won't be restocked. */
function VariantLine({ variant, first, onNotRestocked }: { variant: PreorderVariantCount; first: boolean; onNotRestocked: (() => void) | null }) {
    const buyers = `${variant.students.toLocaleString('en-PH')} ${variant.students === 1 ? 'buyer' : 'buyers'}`;

    return (
        <View className={`px-3.5 py-3 ${first ? '' : 'border-t border-slate-100'}`}>
            <View className="flex-row items-center gap-2.5">
                <View className="min-w-0 flex-1">
                    <Text numberOfLines={1} className="font-sans-bold text-[15px] text-slate-900">
                        {variant.label ?? 'One size'}
                    </Text>
                    <Text numberOfLines={1} className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                        {variant.estore_item_code ? `${variant.estore_item_code} · ${buyers}` : buyers}
                    </Text>
                </View>
                {variant.not_restocked ? (
                    <Text className="rounded-full px-2.5 py-1 font-sans-bold text-[11.5px]" style={{ color: RED, backgroundColor: '#fee2e2' }}>
                        Not restocked
                    </Text>
                ) : null}
                <View className="items-end">
                    <Text className="font-sans-bold text-[15px] text-slate-900">{pieces(variant.pieces)}</Text>
                    {variant.pieces > 0 && variant.paid_pieces > 0 && (
                        <Text className="font-sans-bold text-[11.5px]" style={{ color: variant.paid_pieces >= variant.pieces ? '#047857' : '#475569' }}>
                            {variant.paid_pieces >= variant.pieces ? 'all paid' : `${variant.paid_pieces.toLocaleString('en-PH')} paid`}
                        </Text>
                    )}
                </View>
            </View>
            {onNotRestocked && (
                <Pressable
                    onPress={onNotRestocked}
                    accessibilityRole="button"
                    accessibilityLabel={`Won't be restocked: ${variant.label ?? 'this size'}`}
                    className="mt-2.5 h-10 items-center justify-center rounded-xl border bg-white active:bg-red-50"
                    style={{ borderColor: RED }}
                >
                    <Text className="font-sans-bold text-sm" style={{ color: RED }}>
                        Won&apos;t be restocked
                    </Text>
                </Pressable>
            )}
        </View>
    );
}

/** One student's preorder: name, size and pieces, when; what happened as a colored tag. */
function BuyerLine({ buyer, first }: { buyer: PreorderBuyer; first: boolean }) {
    const look = statusLook[buyer.status] ?? statusLook.hold_ended;
    const tag = buyer.status === 'ordered' && buyer.order_number ? `Ordered ${buyer.order_number}` : buyer.status_label;
    const what = [buyer.variant_label, pieces(buyer.quantity), buyer.created_at ? formatDate(buyer.created_at) : null].filter(Boolean).join(' · ');

    return (
        <View className={`flex-row items-center gap-2.5 px-3.5 py-3 ${first ? '' : 'border-t border-slate-100'}`}>
            <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-[14.5px] text-slate-900">
                    {buyer.student_name}
                </Text>
                <Text numberOfLines={1} className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                    {what}
                </Text>
            </View>
            <Text
                numberOfLines={1}
                className="max-w-[48%] rounded-full px-2.5 py-1 font-sans-bold text-[11.5px]"
                style={{ color: look.color, backgroundColor: look.background }}
            >
                {tag}
            </Text>
        </View>
    );
}

/**
 * Change Dates (Reopen when closed), as on the website: the first day buyers
 * can pay and the last day to pay and to preorder. A start date that has
 * passed starts at today. Missing dates in amber, wrong ones in red, above
 * the button.
 */
function ChangeDates({ product, open, onClose, onSaved }: { product: PreorderProductView; open: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
    const { request } = useAuth();
    const [payFrom, setPayFrom] = useState('');
    const [closeOn, setCloseOn] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const today = todayIso();
    const savedFrom = product.preorder_pay_from?.slice(0, 10) ?? '';
    const savedClose = product.preorders_close_on?.slice(0, 10) ?? '';

    useEffect(() => {
        if (open) {
            setPayFrom(savedFrom !== '' && savedFrom > today ? savedFrom : today);
            setCloseOn(savedClose !== '' && savedClose >= today ? savedClose : '');
            setError(null);
        }
    }, [open, savedFrom, savedClose, today]);

    const problem: { text: string; color: string } | null =
        payFrom.trim() === ''
            ? { text: 'Choose the first day buyers can pay.', color: AMBER }
            : !isRealDay(payFrom.trim())
              ? { text: 'Choose a valid start date.', color: RED }
              : payFrom.trim() < today
                ? { text: 'The start date cannot be in the past.', color: RED }
                : closeOn.trim() === ''
                  ? { text: 'Choose the last day to pay.', color: AMBER }
                  : !isRealDay(closeOn.trim())
                    ? { text: 'Choose a valid close date.', color: RED }
                    : closeOn.trim() < payFrom.trim()
                      ? { text: 'The close date cannot be before the start date.', color: RED }
                      : null;

    const save = async (): Promise<void> => {
        setBusy(true);
        setError(null);

        try {
            const saved = await request<{ message: string }>(`/specialist/preorders/${product.id}/payment-dates`, {
                method: 'PATCH',
                body: { preorder_pay_from: payFrom.trim(), preorders_close_on: closeOn.trim() },
            });
            onClose();
            showDone(saved.message);
            await onSaved();
        } catch (caught) {
            if (offlineAction(caught, save)) {
                return;
            }

            setError(actionError(caught, 'The dates could not be saved. Try again.'));
        } finally {
            setBusy(false);
        }
    };

    const shownMessage = error ?? problem?.text ?? null;

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            plain
            center
            unsaved={payFrom !== (savedFrom > today ? savedFrom : today) || closeOn !== (savedClose >= today ? savedClose : '')}
            title={product.accepts_preorders ? 'Change Dates' : 'Reopen / Change Dates'}
            subtitle={product.name}
            footer={
                <View className="gap-2.5">
                    {shownMessage && (
                        <Text
                            accessibilityRole="alert"
                            className="text-center font-sans-bold text-[13.5px]"
                            style={{ color: error ? RED : (problem?.color ?? RED) }}
                        >
                            {shownMessage}
                        </Text>
                    )}
                    <SheetButton label="Save Dates" enabled={problem === null} busy={busy} onPress={save} />
                </View>
            }
        >
            <View className="gap-3 pb-1">
                <View className="flex-row gap-2.5">
                    <DateField label="Start date" value={payFrom} onChange={setPayFrom} example={today} />
                    <DateField label="Close date" value={closeOn} onChange={setCloseOn} example={twoWeeksFrom(today)} />
                </View>
                <Text className="font-sans text-[13px] leading-5 text-slate-600">
                    Buyers can pay from the start date. The close date is the last day to pay and to preorder.
                </Text>
            </View>
        </BottomSheet>
    );
}

/**
 * Won't be restocked?, as on the website: what is closed, an optional reason
 * the buyers see, then Keep Waiting or the red Not Restocked.
 */
function NotRestocked({
    product,
    variant,
    onClose,
    onSaved,
}: {
    product: PreorderProductView;
    variant: PreorderVariantCount | null;
    onClose: () => void;
    onSaved: () => Promise<void>;
}) {
    const { request } = useAuth();
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (variant) {
            setReason('');
            setError(null);
        }
    }, [variant]);

    const save = async (): Promise<void> => {
        if (variant === null) {
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const saved = await request<{ message: string }>(`/specialist/preorders/variants/${variant.id}/not-restocked`, {
                method: 'POST',
                body: { reason: reason.trim() === '' ? null : reason.trim() },
            });
            onClose();
            showDone(saved.message);
            await onSaved();
        } catch (caught) {
            if (offlineAction(caught, save)) {
                return;
            }

            setError(actionError(caught, 'It could not be marked as not restocked. Try again.'));
        } finally {
            setBusy(false);
        }
    };

    const facts: [string, string][] = variant
        ? [
              ['Product', product.name],
              ['Size / color', variant.label ?? 'One size'],
              ['Buyers waiting', `${variant.students.toLocaleString('en-PH')} · ${pieces(variant.pieces)}`],
          ]
        : [];

    return (
        <BottomSheet
            open={variant !== null}
            onClose={onClose}
            plain
            center
            unsaved={reason.trim() !== ''}
            title="Won't be restocked?"
            footer={
                <View className="gap-2.5">
                    {error && (
                        <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px]" style={{ color: RED }}>
                            {error}
                        </Text>
                    )}
                    <View className="flex-row gap-2.5">
                        <Pressable
                            onPress={onClose}
                            disabled={busy}
                            accessibilityRole="button"
                            className="h-[50px] flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                        >
                            <Text className="font-sans-bold text-[15.5px] text-slate-700">Keep Waiting</Text>
                        </Pressable>
                        <View className="flex-1">
                            <SheetButton label="Not Restocked" tone="red" enabled busy={busy} onPress={save} />
                        </View>
                    </View>
                </View>
            }
        >
            <View className="gap-3 pb-1">
                <View className="overflow-hidden rounded-xl border border-slate-200">
                    {facts.map(([label, value], position) => (
                        <View key={label} className={`flex-row justify-between gap-3 px-3.5 py-2.5 ${position === 0 ? '' : 'border-t border-slate-100'}`}>
                            <Text className="font-sans text-[13.5px] text-slate-500">{label}</Text>
                            <Text numberOfLines={2} className="flex-1 text-right font-sans-bold text-[13.5px] text-slate-900">
                                {value}
                            </Text>
                        </View>
                    ))}
                </View>
                <View>
                    <Text className="mb-1.5 font-sans-bold text-[12.5px] text-slate-700">Reason the buyers see (optional)</Text>
                    <TextInput
                        value={reason}
                        onChangeText={setReason}
                        maxLength={REASON_MAX}
                        multiline
                        placeholder="e.g. Head Office no longer makes this size."
                        placeholderTextColor="#94a3b8"
                        accessibilityLabel="Reason the buyers see, optional"
                        className="min-h-[72px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-sans text-[14.5px] text-slate-900"
                        style={{ textAlignVertical: 'top' }}
                    />
                    <Text className="mt-1 text-right font-sans text-[11.5px] text-slate-400">
                        {reason.length}/{REASON_MAX}
                    </Text>
                </View>
                <Text className="font-sans text-[13px] leading-5 text-slate-600">
                    Every preorder waiting for it is closed and each buyer is notified. Buyers will no longer be able to preorder it while it is out of stock.
                </Text>
            </View>
        </BottomSheet>
    );
}
