import { router, useLocalSearchParams } from 'expo-router';
import { Ban, Check, Hourglass, Package } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { Answer, BottomButton, Items, Note, Page, Top, waitingDays } from '@/components/SlipResult';
import { confirmRelease } from '@/components/StaffOrderActions';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showDone } from '@/lib/done';
import { formatDateTime, formatUnits } from '@/lib/format';
import type { SlipLookup, SpecialistOrder } from '@/lib/types';
import { useLiveReload } from '@/lib/use-live-reload';
import { offlineAction } from '@/lib/no-internet';

/** One order, with the buyer's other orders still waiting for payment or release. */
type OrderDetails = SpecialistOrder & { other_open_orders: SlipLookup['other_open_orders'] };

/**
 * One buyer's order on the Specialist's phone, opened from Orders (new look,
 * 29 Dec 2026, the user's pick "A: the same as the scan result"): the navy
 * top with the order number, the buyer and their ID; the answer card (navy:
 * ready or released; amber: waiting for payment; red: cancelled or expired)
 * with when it was placed, paid and released; a note for the buyer's other
 * open orders; the items with their set; and Release the Items at the
 * bottom, pressable only once the cashier marked it paid (grey otherwise).
 * Release asks first and is final.
 */
export default function StaffOrderScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { request } = useAuth();
    const [order, setOrder] = useState<OrderDetails | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (): Promise<void> => {
        try {
            setOrder(await request<OrderDetails>(`/specialist/orders/${id}`));
            setLoadError(null);
        } catch (caught) {
            setLoadError(
                caught instanceof ApiError && caught.status === 404 ? 'This order was not found.' : loadErrorMessage(caught, 'The order could not be loaded.'),
            );
        }
    }, [id, request]);

    useEffect(() => {
        setOrder(null);
        setError(null);
        void load();
    }, [load]);

    // Up to date by itself while the order is open: once it is paid, released
    // or cancelled elsewhere, the answer and the button change.
    useLiveReload(load, (order?.status === 'placed' || order?.status === 'paid') && !busy);

    const release = async (): Promise<void> => {
        if (!order) {
            return;
        }

        setBusy(true);
        setError(null);

        try {
            await request<{ message: string }>(`/specialist/orders/${order.id}/release`, { method: 'POST' });
            showDone('Items released');
        } catch (caught) {
            if (offlineAction(caught, release)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The items could not be released. Try again.');
        } finally {
            // Someone may have changed it on the website meanwhile.
            await load();
            setBusy(false);
        }
    };

    if (order === null) {
        return (
            <Page top={<Top title="Order" name={loadError ? 'Could not open the order' : 'Opening the order…'} backTo="/staff-orders" />}>
                {loadError ? (
                    <LoadError message={loadError} onRetry={load} className="mx-3.5 mt-6" />
                ) : (
                    <View className="p-3.5">
                        <SkeletonCards />
                    </View>
                )}
            </Page>
        );
    }

    const short = order.items.filter((item) => item.quantity_short > 0);
    const others = order.other_open_orders;
    const pieces = order.items.reduce((sum, item) => sum + item.quantity * item.pieces_per_unit, 0);
    const buyerLine = [order.student_id ? `${order.is_staff ? 'Employee ID' : 'ID'} ${order.student_id}` : null, order.student_section]
        .filter(Boolean)
        .join(' · ');
    const placed: [string, string] = ['Placed on', formatDateTime(order.placed_at)];
    const paidBy = [order.payment_method ?? 'Paid', order.or_number ? `OR# ${order.or_number}` : null].filter(Boolean).join(' · ');

    const answer =
        order.status === 'paid' ? (
            <Answer
                tone="navy"
                icon={Package}
                title="Ready to release"
                amount={order.total_centavos}
                rows={[placed, ['Paid at the cashier', paidBy], ['Paid on', formatDateTime(order.paid_at ?? null)]]}
            />
        ) : order.status === 'placed' ? (
            <Answer
                tone="amber"
                icon={Hourglass}
                title="Waiting for payment"
                amount={order.total_centavos}
                rows={[placed, ['Waiting', waitingDays(order.placed_at)]]}
            />
        ) : order.status === 'picked_up' ? (
            <Answer
                tone="navy"
                icon={Check}
                title="Released"
                amount={order.total_centavos}
                rows={[
                    placed,
                    ...(order.payment_method ? [['Paid at the cashier', paidBy] as [string, string]] : []),
                    ['Released on', formatDateTime(order.picked_up_at)],
                    ['Released by', order.handled_by ?? '—'],
                ]}
            />
        ) : (
            <Answer
                tone="red"
                icon={Ban}
                title={order.expired ? 'Expired' : 'Cancelled'}
                amount={order.total_centavos}
                rows={[
                    placed,
                    [order.expired ? 'Expired on' : 'Cancelled on', formatDateTime(order.cancelled_at)],
                    ...(order.cancel_reason || order.expired ? [['Reason', order.cancel_reason ?? 'Not paid in time'] as [string, string]] : []),
                ]}
            />
        );

    return (
        <Page
            top={<Top title={order.number ?? 'Order'} name={order.student_name} sub={buyerLine} backTo="/staff-orders" />}
            bottom={
                <BottomButton
                    label="Release the Items"
                    icon={Package}
                    busy={busy}
                    disabled={order.status !== 'paid'}
                    error={error}
                    onPress={() => confirmRelease(order, () => void release())}
                />
            }
        >
            <View className="gap-3 p-3.5">
                {answer}
                {order.status === 'paid' && short.length > 0 && (
                    <Note>
                        Not paid for (sold out before payment). Do not hand over:{' '}
                        {short
                            .map(
                                (item) =>
                                    `${formatUnits(item.quantity_short, item.unit_name)} of ${item.product_name}${item.variant_label ? ` (${item.variant_label})` : ''}`,
                            )
                            .join(', ')}
                    </Note>
                )}
                {others.length > 0 && (
                    <Note
                        actions={others.map((other) => (
                            <Pressable
                                key={other.id}
                                onPress={() => router.push(`/staff-order/${other.id}`)}
                                accessibilityRole="button"
                                className="h-9 justify-center rounded-[11px] border border-amber-300 bg-white px-3 active:bg-amber-50"
                            >
                                <Text className="font-sans-bold text-sm text-amber-800">Open {other.number}</Text>
                            </Pressable>
                        ))}
                    >
                        {order.student_name.split(' ')[0]} has {others.length === 1 ? 'another order' : `${others.length} other orders`}:{' '}
                        {others.map((other) => `${other.number} (${other.status_label})`).join(', ')}
                    </Note>
                )}
                <Items
                    pieces={pieces}
                    lines={order.items.map((item) => ({
                        key: String(item.id),
                        name: item.product_name,
                        detail: [item.variant_label, formatUnits(item.quantity * item.pieces_per_unit, 'Piece')].filter(Boolean).join(' · '),
                        set: item.set_name,
                        amount: item.line_total_centavos,
                    }))}
                />
            </View>
        </Page>
    );
}
