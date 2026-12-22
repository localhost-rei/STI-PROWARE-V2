import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Check, ChevronRight, CircleCheck, ImageIcon, QrCode, ReceiptText, X, XCircle } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import CancelReasonList from '@/components/CancelReasonList';
import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { STUDENT_CANCEL_REASONS, cancelReasonReady } from '@/lib/cancel-reasons';
import { useAuth } from '@/lib/auth';
import { formatDate, formatDateTime, formatPeso, formatUnits } from '@/lib/format';
import { orderStatus } from '@/lib/order-status';
import type { ReceiptLink, StudentOrder } from '@/lib/types';
import { useBackFromOrder } from '@/lib/use-back-from-order';
import { useLiveReload } from '@/lib/use-live-reload';

const NAVY = '#0b1f4d';

/**
 * One order, opened from My Orders: where it is (Placed, Paid, Released)
 * and what to do next, the items at the price they were ordered at, the
 * total, the payment receipt, Cancel while it is Placed, and Show Issuance
 * Slip always at the bottom.
 */
export default function OrderScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [order, setOrder] = useState<(StudentOrder & { receipt?: ReceiptLink | null }) | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);

    const load = useCallback(
        () =>
            request<StudentOrder>(`/orders/${id}`)
                .then((loaded) => {
                    setOrder(loaded);
                    setLoadError(null);
                })
                .catch((caught) =>
                    setLoadError(
                        caught instanceof ApiError && caught.status === 404
                            ? 'This order was not found.'
                            : loadErrorMessage(caught, 'The order could not be loaded.'),
                    ),
                ),
        [id, request],
    );

    useEffect(() => {
        void load();
    }, [load]);

    // Up to date by itself while the order is open: once the office
    // releases it, Cancel goes away without reloading.
    useLiveReload(load, (order?.status === 'placed' || order?.status === 'paid') && !cancelling);

    // Cancel opens a sheet to pick why, like in online shops.
    const [sheetOpen, setSheetOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [note, setNote] = useState('');

    const openCancel = (): void => {
        setReason('');
        setNote('');
        setError(null);
        setSheetOpen(true);
    };

    const cancel = async (current: StudentOrder): Promise<void> => {
        setCancelling(true);
        setError(null);

        try {
            const result = await request<{ message: string; order: StudentOrder }>(`/orders/${current.id}/cancel`, {
                method: 'POST',
                body: { reason, note: note.trim() },
            });

            setOrder(result.order);
            setDone(result.message);
            setSheetOpen(false);
        } catch (caught) {
            setError(caught instanceof ApiError ? caught.message : 'The order could not be cancelled. Try again.');
        } finally {
            setCancelling(false);
        }
    };

    // Released: Back goes to the store (also the phone's back button).
    const released = order?.status === 'picked_up';
    const goBack = useBackFromOrder(released);
    const showSlip = order !== null && order.status !== 'cancelled';

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 px-4 pb-4">
                <Pressable
                    onPress={goBack}
                    accessibilityRole="button"
                    accessibilityLabel={released ? 'Back to the store' : 'Back'}
                    hitSlop={6}
                    className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                    style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                >
                    <ArrowLeft size={20} color="#ffffff" />
                </Pressable>
                <View className="flex-1">
                    <Text className="font-sans-bold text-xl text-white" numberOfLines={1}>
                        {order?.number ? `Order ${order.number}` : 'Order'}
                    </Text>
                    {order && (
                        <Text className="font-sans text-xs text-slate-300">Placed {formatDateTime(order.placed_at)}</Text>
                    )}
                </View>
                {order && (
                    <View className={`rounded-full px-2.5 py-1 ${orderStatus(order).box}`}>
                        <Text className={`font-sans-bold text-xs ${orderStatus(order).word}`}>{orderStatus(order).text}</Text>
                    </View>
                )}
            </View>

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 16, paddingBottom: showSlip ? 110 : insets.bottom + 32, gap: 12 }}
            >
                {loadError && order === null ? (
                    <LoadError message={loadError} onRetry={load} className="" />
                ) : order === null ? (
                    <LoadingState />
                ) : (
                    <>
                        {done && (
                            <View className="flex-row items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                                <CircleCheck size={18} color="#047857" />
                                <Text className="flex-1 font-sans-semibold text-sm text-emerald-800">{done}</Text>
                            </View>
                        )}

                        <ProgressCard order={order} />
                        <ItemsCard order={order} />

                        {order.receipt && (
                            <Pressable
                                onPress={() => router.push(`/receipt/${order.receipt?.id}`)}
                                accessibilityRole="button"
                                className="flex-row items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
                            >
                                <View className="h-9 w-9 items-center justify-center rounded-lg bg-slate-100">
                                    <ReceiptText size={18} color={NAVY} />
                                </View>
                                <View className="flex-1">
                                    <Text className="font-sans-bold text-sm text-slate-900">
                                        Payment Receipt{order.receipt.void ? ' (VOID)' : ''}
                                    </Text>
                                    <Text className="font-sans text-xs text-slate-500">{order.receipt.receipt_number}</Text>
                                </View>
                                <ChevronRight size={18} color="#94a3b8" />
                            </Pressable>
                        )}

                        {error && !sheetOpen && (
                            <View className="rounded-xl border border-red-200 bg-red-50 px-3 py-2">
                                <Text className="font-sans-semibold text-sm text-red-700">{error}</Text>
                            </View>
                        )}

                        {order.can_cancel && (
                            <Pressable
                                onPress={openCancel}
                                disabled={cancelling}
                                accessibilityRole="button"
                                className="h-12 flex-row items-center justify-center gap-2 rounded-xl border border-red-200 bg-white active:bg-red-50"
                                style={{ opacity: cancelling ? 0.6 : 1 }}
                            >
                                {cancelling ? (
                                    <ActivityIndicator size="small" color="#b91c1c" />
                                ) : (
                                    <XCircle size={17} color="#b91c1c" />
                                )}
                                <Text className="font-sans-bold text-sm text-red-700">Cancel Order</Text>
                            </Pressable>
                        )}

                        <BottomSheet
                            open={sheetOpen}
                            onClose={() => setSheetOpen(false)}
                            unsaved={note.trim() !== '' && !cancelling}
                            title={`Cancel order ${order.number}?`}
                            subtitle={`Why are you cancelling? ${formatPeso(order.total_centavos)} · the items go back on sale`}
                            icon={<XCircle size={20} color="#b91c1c" />}
                            footer={
                                <Pressable
                                    onPress={() => cancel(order)}
                                    disabled={cancelling || !cancelReasonReady(reason, note)}
                                    accessibilityRole="button"
                                    className={`flex-row items-center justify-center gap-2 rounded-2xl bg-red-600 py-4 ${cancelling || !cancelReasonReady(reason, note) ? 'opacity-50' : ''}`}
                                >
                                    {cancelling && <ActivityIndicator color="#ffffff" />}
                                    <Text className="font-sans-bold text-base text-white">Cancel order</Text>
                                </Pressable>
                            }
                        >
                            <CancelReasonList
                                reasons={STUDENT_CANCEL_REASONS}
                                reason={reason}
                                note={note}
                                onReason={setReason}
                                onNote={setNote}
                                notePlaceholder="e.g. I will order together with my classmates instead."
                            />
                            {error && <Text className="font-sans-semibold text-sm text-red-600">{error}</Text>}
                        </BottomSheet>
                    </>
                )}
            </ScrollView>

            {showSlip && (
                <View
                    style={{ paddingBottom: insets.bottom + 12 }}
                    className="absolute bottom-0 left-0 right-0 border-t border-slate-100 bg-white px-4 pt-3"
                >
                    <Pressable
                        onPress={() => router.push(`/slip/${order.id}`)}
                        accessibilityRole="button"
                        className="h-[52px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
                        style={{ backgroundColor: NAVY }}
                    >
                        <QrCode size={19} color="#ffffff" />
                        <Text className="font-sans-bold text-base text-white">Show Issuance Slip</Text>
                    </Pressable>
                </View>
            )}
        </View>
    );
}

type Step = { label: string; when: string; state: 'done' | 'now' | 'later' | 'stopped' };

/** Placed, Paid, Released (or Placed, Cancelled), with the dates so far. */
function stepsOf(order: StudentOrder): { steps: Step[]; note: string | null; nowColor: string } {
    const placed: Step = { label: 'Placed', when: formatDate(order.placed_at), state: 'done' };

    if (order.status === 'cancelled') {
        return {
            steps: [
                placed,
                { label: order.expired ? 'Expired' : 'Cancelled', when: formatDate(order.cancelled_at), state: 'stopped' },
            ],
            note: order.expired
                ? `Not released by ${order.pick_up_by ? formatDate(order.pick_up_by) : 'its pick-up date'}, so its items went back on sale.`
                : order.cancel_reason
                  ? `Reason: ${order.cancel_reason}`
                  : null,
            nowColor: '#dc2626',
        };
    }

    if (order.status === 'placed') {
        return {
            steps: [
                placed,
                { label: 'Paid', when: 'Pay at the cashier', state: 'now' },
                { label: 'Released', when: 'Claim at PROWARE', state: 'later' },
            ],
            note: `Pay ${formatPeso(order.total_centavos)} at the cashier with your issuance slip. First to pay, first served.`,
            nowColor: '#d97706',
        };
    }

    const paid: Step = { label: 'Paid', when: order.paid_at ? formatDate(order.paid_at) : 'Paid', state: 'done' };

    if (order.status === 'paid') {
        return {
            steps: [placed, paid, { label: 'Released', when: 'Claim at PROWARE', state: 'now' }],
            note: 'Show your issuance slip at the PROWARE office.',
            nowColor: '#2563eb',
        };
    }

    return {
        steps: [placed, paid, { label: 'Released', when: formatDate(order.picked_up_at), state: 'done' }],
        note: null,
        nowColor: '#2563eb',
    };
}

/** Where the order is, as steps joined by a line, and what to do next. */
function ProgressCard({ order }: { order: StudentOrder }) {
    const { steps, note, nowColor } = stepsOf(order);

    return (
        <View className="rounded-xl border border-slate-200 bg-white px-2 pb-3.5 pt-4">
            <View className="flex-row">
                {steps.map((step, position) => {
                    const lineDone = step.state === 'done' && steps[position + 1]?.state === 'done';

                    return (
                        <View key={step.label} className="flex-1 items-center gap-1.5">
                            {position < steps.length - 1 && (
                                <View
                                    className="absolute top-[13px] h-[3px] rounded-full"
                                    style={{ left: '50%', right: '-50%', backgroundColor: lineDone || (step.state === 'done' && steps[position + 1]?.state === 'stopped') ? '#059669' : '#e2e8f0' }}
                                />
                            )}
                            <StepDot state={step.state} color={nowColor} />
                            <Text
                                className="font-sans-bold text-xs"
                                style={{ color: step.state === 'later' ? '#94a3b8' : step.state === 'done' ? '#0f172a' : nowColor }}
                            >
                                {step.label}
                            </Text>
                            <Text className="text-center font-sans text-[11px] text-slate-500">{step.when}</Text>
                        </View>
                    );
                })}
            </View>
            {note && <Text className="mt-3 px-3 text-center font-sans text-[13px] leading-5 text-slate-600">{note}</Text>}
        </View>
    );
}

function StepDot({ state, color }: { state: Step['state']; color: string }) {
    if (state === 'done') {
        return (
            <View className="h-7 w-7 items-center justify-center rounded-full bg-emerald-600">
                <Check size={16} color="#ffffff" strokeWidth={3} />
            </View>
        );
    }

    if (state === 'stopped') {
        return (
            <View className="h-7 w-7 items-center justify-center rounded-full bg-red-600">
                <X size={16} color="#ffffff" strokeWidth={3} />
            </View>
        );
    }

    return (
        <View
            className="h-7 w-7 rounded-full border-[3px] bg-white"
            style={{ borderColor: state === 'now' ? color : '#e2e8f0' }}
        />
    );
}

/**
 * The items with their photo, size and how many, at the price when ordered,
 * and the total: to pay at the cashier, paid, or the order's total once
 * cancelled.
 */
function ItemsCard({ order }: { order: StudentOrder }) {
    return (
        <View className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <Text className="px-3.5 pt-3 font-sans-bold text-xs uppercase tracking-wider text-slate-500">Items</Text>
            {order.items.map((item, position) => (
                <View
                    key={item.id}
                    className={`flex-row items-center gap-3 px-3.5 py-3 ${position === 0 ? '' : 'border-t border-slate-100'}`}
                >
                    <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                        {item.photo_url ? (
                            <Image source={{ uri: item.photo_url }} style={{ width: 48, height: 48 }} resizeMode="cover" />
                        ) : (
                            <ImageIcon size={18} color="#cbd5e1" />
                        )}
                    </View>
                    <View className="flex-1">
                        <Text className="font-sans-bold text-sm text-slate-900" numberOfLines={2}>
                            {item.product_name}
                        </Text>
                        <Text className="font-sans text-xs text-slate-500">
                            {item.variant_label ? `${item.variant_label} · ` : ''}
                            {formatUnits(item.quantity, item.unit_name)}
                            {item.pieces_per_unit > 1 ? ` (${formatUnits(item.quantity * item.pieces_per_unit, 'Piece')})` : ''}
                            {item.quantity > 1 ? ` × ${formatPeso(item.unit_price_centavos)}` : ''}
                        </Text>
                        {item.set_name && (
                            <Text className="font-sans-bold text-xs text-blue-700">Part of {item.set_name}</Text>
                        )}
                        {(item.quantity_short ?? 0) > 0 && (
                            <Text className="font-sans-bold text-xs text-red-600">
                                {formatUnits(item.quantity_short, item.unit_name)} short: sold to buyers who paid first
                            </Text>
                        )}
                    </View>
                    <Text className="font-sans-bold text-sm text-slate-900">{formatPeso(item.line_total_centavos)}</Text>
                </View>
            ))}
            <View className="flex-row items-center justify-between border-t border-slate-100 px-3.5 py-3">
                <Text className="font-sans-semibold text-[13px] text-slate-500">
                    {order.status === 'picked_up' || order.status === 'paid'
                        ? 'Total · paid at the cashier'
                        : order.status === 'cancelled'
                          ? 'Order total'
                          : 'Total · to pay at the cashier'}
                </Text>
                <Text className="font-sans-bold text-lg" style={{ color: NAVY }}>
                    {formatPeso(order.total_centavos)}
                </Text>
            </View>
        </View>
    );
}