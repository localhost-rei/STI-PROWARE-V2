import { BellRing } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import BottomSheet from '@/components/BottomSheet';
import LoadError from '@/components/LoadError';
import { actionError, ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { formatDate, formatDateTime, formatPeso, formatUnits } from '@/lib/format';
import type { AdminDeliveryTab, PurchaseOrderDetails } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** The School Admin's eStore order tabs, in the website's words. */
export const DELIVERY_TABS: { value: AdminDeliveryTab; label: string; hint: string; tone: 'amber' | 'blue' | 'green' }[] = [
    { value: 'coming', label: 'Awaiting Delivery', hint: 'Uploaded by the Specialist; nothing has arrived yet', tone: 'amber' },
    { value: 'ongoing', label: 'Partially Received', hint: 'Some items have arrived; the rest are still coming', tone: 'blue' },
    { value: 'completed', label: 'Completed', hint: 'Everything arrived, or the Specialist closed it with some items missing', tone: 'green' },
];

/**
 * One eStore order for the School Admin (view only, like the website's View
 * Details; new look 27 Dec 2026, the user's choice "E, facts inside the
 * card"): a navy card with what has arrived in yellow and Ordered / Total /
 * Ordered by, then each item and the Delivery History. A late order has
 * Remind Specialist (once a week), which asks first.
 */
export default function PurchaseOrderSheet({
    purchaseOrderId,
    onClose,
    onChanged,
}: {
    purchaseOrderId: number | null;
    onClose: () => void;
    /** The list behind it shows the reminder too. */
    onChanged?: () => void;
}) {
    const { request, user } = useAuth();
    const [order, setOrder] = useState<PurchaseOrderDetails | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [remindError, setRemindError] = useState<string | null>(null);

    const load = useCallback(async (): Promise<void> => {
        if (purchaseOrderId === null) {
            return;
        }

        setError(null);

        try {
            setOrder(await request<PurchaseOrderDetails>(`/admin/purchase-orders/${purchaseOrderId}`));
        } catch (caught) {
            setError(
                caught instanceof ApiError && caught.status === 404
                    ? 'This eStore order was not found.'
                    : loadErrorMessage(caught, 'The order could not be loaded.'),
            );
        }
    }, [purchaseOrderId, request]);

    useEffect(() => {
        setOrder(null);
        setRemindError(null);
        void load();
    }, [load]);

    const label = order?.order_number ? `Order #${order.order_number}` : 'this order';

    const remind = async (): Promise<void> => {
        if (!order) {
            return;
        }

        const yes = await confirm({
            title: 'Remind the Specialist?',
            message: `${label} is ${order.late_days} days late.`,
            confirmLabel: 'Remind',
        });

        if (!yes) {
            return;
        }

        setSending(true);
        setRemindError(null);

        try {
            await request<{ message: string }>(`/admin/purchase-orders/${order.id}/remind-specialist`, { method: 'POST' });
            showDone('Reminder sent');
            await load();
            onChanged?.();
        } catch (caught) {
            if (offlineAction(caught, remind)) {
                return;
            }

            setRemindError(actionError(caught, 'The reminder was not sent. Try again.'));
        } finally {
            setSending(false);
        }
    };

    const isShort = order?.delivery_status === 'completed_short';
    const tag = order?.is_late
        ? { label: 'Late', box: '#fee2e2', text: '#b91c1c' }
        : isShort
          ? { label: 'Some missing', box: '#fef3c7', text: '#b45309' }
          : null;
    const about = order
        ? [
              order.category,
              `uploaded by ${order.uploaded_by}${order.uploaded_at ? `, ${formatDateTime(order.uploaded_at)}` : ''}`,
              order.completed_at
                  ? `completed ${formatDate(order.completed_at)}${order.completed_after_days !== null ? ` (${order.completed_after_days === 0 ? 'the same day' : `${order.completed_after_days} ${order.completed_after_days === 1 ? 'day' : 'days'}`})` : ''}`
                  : null,
          ]
              .filter(Boolean)
              .join(' · ')
        : '';

    return (
        <BottomSheet
            plain
            center
            open={purchaseOrderId !== null}
            onClose={onClose}
            title={order ? (order.order_number ? `Order #${order.order_number}` : 'eStore order') : 'eStore order'}
            footer={
                order?.can_remind ? (
                    <View className="gap-2">
                        {remindError ? (
                            <Text className="text-center font-sans text-[13px] text-red-700">{remindError}</Text>
                        ) : (
                            <Text className="text-center font-sans-bold text-[12.5px] text-red-700">Not complete after {order.late_days} days</Text>
                        )}
                        <Pressable
                            onPress={() => void remind()}
                            disabled={sending}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: sending, busy: sending }}
                            className="h-[50px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
                            style={{ backgroundColor: NAVY, opacity: sending ? 0.7 : 1 }}
                        >
                            {sending ? <ActivityIndicator color="#ffffff" /> : <BellRing size={18} color="#ffffff" />}
                            <Text className="font-sans-bold text-[15.5px] text-white">Remind Specialist</Text>
                        </Pressable>
                    </View>
                ) : (
                    <Pressable
                        onPress={onClose}
                        accessibilityRole="button"
                        className="h-[50px] items-center justify-center rounded-2xl border border-slate-300 bg-white active:bg-slate-50"
                    >
                        <Text className="font-sans-bold text-[15.5px] text-slate-700">Close</Text>
                    </Pressable>
                )
            }
        >
            {error ? (
                <LoadError message={error} onRetry={load} className="" />
            ) : order === null ? (
                <LoadingShapes />
            ) : (
                <View>
                    {/* What has arrived, in the navy card like the Dashboard figures. */}
                    <View className="rounded-2xl px-4 py-3.5" style={{ backgroundColor: NAVY }}>
                        <View className="flex-row items-center justify-between gap-2">
                            <Text className="font-sans-bold text-[13px] text-white">{isShort ? 'Completed' : order.delivery_status_label}</Text>
                            {tag && (
                                <View className="rounded-full px-2.5 py-0.5" style={{ backgroundColor: tag.box }}>
                                    <Text className="font-sans-bold text-xs" style={{ color: tag.text }}>
                                        {tag.label}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <View className="mt-0.5 flex-row flex-wrap items-baseline gap-x-2">
                            <Text className="font-sans-bold text-[28px]" style={{ color: YELLOW }}>
                                {order.quantity_received_total.toLocaleString('en-PH')} of {formatUnits(order.quantity_ordered_total, 'Piece')}
                            </Text>
                            <Text className="font-sans text-[13px]" style={{ color: '#8fa2cc' }}>
                                received · {order.percent_received}%
                            </Text>
                        </View>
                        <View className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}>
                            <View className="h-full rounded-full" style={{ width: `${order.percent_received}%`, backgroundColor: YELLOW }} />
                        </View>
                        <View className="mt-3 flex-row border-t pt-2.5" style={{ borderColor: 'rgba(255,255,255,0.14)' }}>
                            <CardFact label="Ordered" value={formatDate(order.date_ordered)} first />
                            <CardFact label="Total" value={formatPeso(order.total_amount_centavos ?? 0)} />
                            <CardFact label="Ordered by" value={order.ordered_by ?? '—'} />
                        </View>
                    </View>

                    <Text className="mt-2.5 font-sans text-[12.5px] leading-[18px] text-slate-500">{about}</Text>

                    {order.closed_reason && (
                        <Text
                            className="mt-2.5 rounded-xl px-3 py-2 font-sans text-[13px] leading-[18px]"
                            style={{ backgroundColor: '#fef3c7', color: '#92400e' }}
                        >
                            Closed with some items missing{order.closed_by ? ` by ${order.closed_by}` : ''}: &quot;{order.closed_reason}&quot;
                        </Text>
                    )}

                    {order.reminded_at && (
                        <Text className="mt-2 font-sans text-[12.5px] leading-[18px] text-slate-500">
                            {order.reminded_by === user?.name ? 'You reminded' : `${order.reminded_by ?? 'A School Admin'} reminded`} the Specialist on{' '}
                            {formatDateTime(order.reminded_at)}.{order.remind_again_on ? ` You can remind again on ${formatDate(order.remind_again_on)}.` : ''}
                        </Text>
                    )}

                    <SectionTitle text={`Items (${order.items.length})`} />
                    <View className="gap-2">
                        {order.items.map((item, index) => (
                            <View
                                key={`${item.item_code}-${index}`}
                                className="flex-row items-center gap-2.5 rounded-[14px] border border-slate-200 px-3 py-2.5"
                            >
                                <View className="flex-1">
                                    <Text className="font-sans-bold text-sm text-slate-900">{item.description}</Text>
                                    <Text className="font-sans text-[12.5px] text-slate-500">
                                        {item.item_code} ·{' '}
                                        {item.quantity_remaining === 0
                                            ? 'all arrived'
                                            : `${item.quantity_remaining.toLocaleString('en-PH')} ${isShort ? 'missing' : 'still to come'}`}
                                    </Text>
                                </View>
                                <Text className="font-sans-bold text-sm text-slate-900">
                                    {item.quantity_received.toLocaleString('en-PH')} of {item.quantity_ordered.toLocaleString('en-PH')}
                                </Text>
                            </View>
                        ))}
                    </View>

                    <SectionTitle text={`Delivery History (${order.deliveries.length})`} />
                    {order.deliveries.length === 0 ? (
                        <Text className="font-sans text-sm text-slate-500">Nothing has arrived yet.</Text>
                    ) : (
                        <View className="gap-2">
                            {order.deliveries.map((delivery) => {
                                const papers = [
                                    delivery.sales_invoice_number ? `SI ${delivery.sales_invoice_number}` : null,
                                    delivery.delivery_receipt_number ? `DR ${delivery.delivery_receipt_number}` : null,
                                ].filter(Boolean);
                                const pieces = delivery.items.reduce((sum, item) => sum + item.quantity_received, 0);

                                return (
                                    <View key={delivery.id} className="flex-row items-start gap-2.5 rounded-[14px] border border-slate-200 px-3 py-2.5">
                                        <View className="flex-1">
                                            <Text className="font-sans-bold text-sm text-slate-900">Received {formatDate(delivery.received_on)}</Text>
                                            <Text className="font-sans text-[12.5px] text-slate-500">
                                                {papers.length > 0 ? papers.join(' · ') : 'No SI # or DR #'}
                                            </Text>
                                            {delivery.items.map((item) => (
                                                <Text key={item.item_code} className="mt-0.5 font-sans text-[12.5px] text-slate-700">
                                                    {item.quantity_received.toLocaleString('en-PH')} × {item.description}
                                                </Text>
                                            ))}
                                            <Text className="mt-0.5 font-sans text-[11.5px] text-slate-400">
                                                Recorded by {delivery.recorded_by}
                                                {delivery.recorded_at ? ` · ${formatDateTime(delivery.recorded_at)}` : ''}
                                            </Text>
                                        </View>
                                        <Text className="font-sans-bold text-sm text-emerald-700">+{formatUnits(pieces, 'Piece')}</Text>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
            )}
        </BottomSheet>
    );
}

/** One fact in the navy card's bottom row. */
function CardFact({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
    return (
        <View className={`flex-1 ${first ? '' : 'border-l pl-2.5'}`} style={first ? undefined : { borderColor: 'rgba(255,255,255,0.14)' }}>
            <Text className="font-sans text-[11px]" style={{ color: '#8fa2cc' }}>
                {label}
            </Text>
            <Text numberOfLines={1} className="font-sans-bold text-[13px] text-white">
                {value}
            </Text>
        </View>
    );
}

function SectionTitle({ text }: { text: string }) {
    return <Text className="mb-2 mt-4 font-sans-bold text-[13px] uppercase tracking-wide text-slate-500">{text}</Text>;
}

/** Grey shapes in the pop-up's shape while the order loads. */
function LoadingShapes() {
    return (
        <View accessibilityLabel="Loading the order" className="gap-3">
            <View className="h-[150px] rounded-2xl bg-slate-200" />
            {[0, 1, 2].map((key) => (
                <View key={key} className="gap-2 rounded-[14px] border border-slate-200 p-3.5">
                    <View className="h-2.5 w-3/5 rounded bg-slate-200" />
                    <View className="h-2.5 w-2/5 rounded bg-slate-200" />
                </View>
            ))}
        </View>
    );
}
