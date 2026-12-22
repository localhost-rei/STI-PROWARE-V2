import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CalendarClock, ChevronRight, ImageIcon, Package, Pencil, Receipt, Store, XCircle } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    Pressable,
    RefreshControl,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import BottomSheet from '@/components/BottomSheet';
import CenteredToast, { type ToastMessage } from '@/components/CenteredToast';
import EditPreorderSheet from '@/components/EditPreorderSheet';
import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import SignInPrompt from '@/components/SignInPrompt';
import { formatDate, formatPeso, formatUnits } from '@/lib/format';
import type { StudentOrder, StudentPreorder } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

type Show = 'orders' | 'preorders';

const NAVY = '#0b1f4d';

/**
 * The Orders tab: the student's orders and preorders, or Sign in while
 * browsing without an account.
 */
export default function OrdersTab() {
    const { user } = useAuth();

    return user ? (
        <OrdersScreen />
    ) : (
        <SignInPrompt title="Orders" icon={<Package size={28} color="#2563eb" />}>
            Sign in with your STI email to see your orders, issuance slips and preorders.
        </SignInPrompt>
    );
}

/**
 * My Orders and My Preorders, with a switch between them. My Orders shows
 * Active Orders (the most urgent pick-up date first) or Order History, as
 * the website names them, each
 * one short row (number, status, total, pick-up date); tapping it opens the
 * order with its issuance slip, items and Cancel.
 */
function OrdersScreen() {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    // Kept in the address, so "See My Preorders" elsewhere opens that side.
    const params = useLocalSearchParams<{ show?: Show }>();
    const show: Show = params.show === 'preorders' ? 'preorders' : 'orders';
    const setShow = (next: Show): void => router.setParams({ show: next });
    // My Orders: Active Orders (not released yet) first, or Order History.
    const [ordersTab, setOrdersTab] = useState<'waiting' | 'past'>('waiting');
    const orders = usePagedList<StudentOrder, { counts: { waiting: number; past: number } }>(
        `/orders?show=${ordersTab}`,
    );
    const counts = orders.extra?.counts;
    // My Preorders: Active (waiting, ready or arrived) or History.
    const [preordersTab, setPreordersTab] = useState<'active' | 'history'>('active');
    const preorders = usePagedList<StudentPreorder, { counts: { active: number; history: number } }>(
        `/preorders?show=${preordersTab}`,
    );
    const preorderCounts = preorders.extra?.counts;
    const [refreshing, setRefreshing] = useState(false);
    // The press of Preorder whose details are open (rows kept up to date).
    const [openBatch, setOpenBatch] = useState<string | null>(null);
    const batches = batchesOf(preorders.items ?? []);
    const openRows = batches.find((batch) => batch.key === openBatch)?.rows ?? null;
    // The preorder being changed, and what happened after.
    const [editing, setEditing] = useState<StudentPreorder | null>(null);
    const [toast, setToast] = useState<ToastMessage | null>(null);
    const closeToast = useCallback(() => setToast(null), []);

    const active = show === 'orders' ? orders : preorders;
    const { reload } = active;

    // Coming back here shows what changed meanwhile (for example, Ready).
    useFocusEffect(
        useCallback(() => {
            void reload();
        }, [reload]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await reload();
        setRefreshing(false);
    };

    const top = (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
            {isFocused && <StatusBar style="light" />}
            <Text className="font-sans-bold text-2xl text-white">Orders</Text>
            <Text className="font-sans text-xs text-slate-300">
                {show === 'orders'
                    ? 'Pay at the cashier, then claim at PROWARE'
                    : 'Pay with the preorder slip · notified when it arrives'}
            </Text>
            <View className="mt-3 flex-row rounded-xl border border-white/15 bg-white/10 p-1">
                <SwitchButton chosen={show === 'orders'} onPress={() => setShow('orders')}>
                    My Orders
                </SwitchButton>
                <SwitchButton chosen={show === 'preorders'} onPress={() => setShow('preorders')}>
                    My Preorders
                </SwitchButton>
            </View>
        </View>
    );

    // Active / History: underlined tabs right under the navy top.
    const orderTabs = (
        <UnderlineTabs
            tabs={[
                { key: 'waiting', label: 'Active Orders', count: counts?.waiting },
                { key: 'past', label: 'Order History', count: counts?.past },
            ]}
            chosen={ordersTab}
            onChoose={setOrdersTab}
        />
    );
    const preorderTabs = (
        <UnderlineTabs
            tabs={[
                { key: 'active', label: 'Active', count: preorderCounts?.active },
                { key: 'history', label: 'History', count: preorderCounts?.history },
            ]}
            chosen={preordersTab}
            onChoose={setPreordersTab}
        />
    );
    const common = {
        className: 'flex-1',
        contentContainerStyle: { paddingTop: 12, paddingBottom: 32, paddingHorizontal: 16 },
        ListHeaderComponent: active.error ? (
            <LoadError message={active.error} onRetry={active.reload} className="mb-3" />
        ) : null,
        onEndReachedThreshold: 0.5,
        refreshControl: <RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />,
        ListFooterComponent: active.loadingMore ? <ActivityIndicator color={NAVY} className="py-4" /> : null,
    };

    return (
        <View className="flex-1 bg-page">
            {top}
            {show === 'orders' ? (
                <>
                    {orderTabs}
                    <FlatList
                        {...common}
                        key={`orders-${ordersTab}`}
                        data={orders.items ?? []}
                        keyExtractor={(order) => String(order.id)}
                        renderItem={({ item, index }) => (
                            <OrderRow
                                order={item}
                                first={index === 0}
                                last={index === (orders.items?.length ?? 0) - 1}
                            />
                        )}
                        onEndReached={orders.loadMore}
                        ListEmptyComponent={
                            orders.error || orders.items === null ? (
                                orders.error ? null : <LoadingState />
                            ) : (
                                <EmptyBox
                                    icon={<Package size={28} color={NAVY} />}
                                    title={ordersTab === 'waiting' ? 'No active orders' : 'No order history yet'}
                                    text={
                                        ordersTab === 'waiting'
                                            ? 'Add items to your cart, then tap Place Order.'
                                            : 'Released and cancelled orders show here.'
                                    }
                                />
                            )
                        }
                    />
                </>
            ) : (
                <>
                    {preorderTabs}
                    <FlatList
                        {...common}
                        key={`preorders-${preordersTab}`}
                        data={batches}
                        keyExtractor={(batch) => batch.key}
                        renderItem={({ item, index }) => (
                            <PreorderBatchRow
                                rows={item.rows}
                                first={index === 0}
                                last={index === batches.length - 1}
                                onPress={() => setOpenBatch(item.key)}
                            />
                        )}
                        onEndReached={preorders.loadMore}
                        ListEmptyComponent={
                            preorders.error || preorders.items === null ? (
                                preorders.error ? null : <LoadingState />
                            ) : (
                                <EmptyBox
                                    icon={<CalendarClock size={28} color={NAVY} />}
                                    title={preordersTab === 'active' ? 'No active preorders' : 'No preorder history yet'}
                                    text={
                                        preordersTab === 'active'
                                            ? 'Tap Preorder on an item under Coming Soon to reserve it.'
                                            : 'Ordered, cancelled and closed preorders show here.'
                                    }
                                />
                            )
                        }
                    />
                    <PreorderDetailSheet
                        rows={openRows}
                        onClose={() => setOpenBatch(null)}
                        onCancelled={(message, changed) => {
                            setOpenBatch(null);
                            preorders.replaceItem(changed);
                            setToast({ type: 'success', message });
                            // The counts and early-bird pieces may have moved too.
                            void preorders.reload();
                        }}
                        onEdit={(preorder) => {
                            setOpenBatch(null);
                            // One sheet closes before the next opens.
                            setTimeout(() => setEditing(preorder), 350);
                        }}
                    />
                    <EditPreorderSheet
                        preorder={editing}
                        onClose={() => setEditing(null)}
                        onSaved={(message, changed) => {
                            setEditing(null);
                            preorders.replaceItem(changed);
                            setToast({ type: 'success', message });
                            // Early-bird pieces of the other preorders may have moved too.
                            void preorders.reload();
                        }}
                    />
                    <CenteredToast toast={toast} onClose={closeToast} />
                </>
            )}
        </View>
    );
}

/** The short status words and V1 colors: amber waiting, blue paid, green released, red cancelled. */
function orderStatus(order: StudentOrder): { text: string; box: string; word: string } {
    switch (order.status) {
        case 'placed':
            return { text: 'Waiting for payment', box: 'bg-amber-100', word: 'text-amber-700' };
        case 'paid':
            return { text: 'Ready for pickup', box: 'bg-blue-100', word: 'text-blue-700' };
        case 'picked_up':
            return { text: 'Released', box: 'bg-emerald-100', word: 'text-emerald-700' };
        default:
            return { text: order.expired ? 'Expired' : 'Cancelled', box: 'bg-red-100', word: 'text-red-700' };
    }
}

/**
 * "STI Backpack", or "STI PE T-Shirt + 1 more"; the items of one uniform
 * set count as one.
 */
function orderItemsText(order: StudentOrder): { name: string; more: number } {
    const groups: string[] = [];

    for (const item of order.items) {
        const key = item.set_name ?? `item-${item.id}`;

        if (!groups.includes(key)) {
            groups.push(key);
        }
    }

    const first = order.items[0];
    const name = first ? (first.set_name ?? first.product_name) : '';
    const more = Math.max(0, groups.length - 1);

    return { name: more > 0 ? `${name} + ${more} more` : name, more };
}

/**
 * One order in the list (the user's design B, 22 Dec 2026): the first item's
 * photo, the number and item name, the total and status on the right. The
 * rows share one white box, like the Cart; tapping opens the order.
 */
function OrderRow({ order, first, last }: { order: StudentOrder; first: boolean; last: boolean }) {
    const status = orderStatus(order);
    const { name, more } = orderItemsText(order);

    return (
        <Pressable
            onPress={() => router.push(`/order/${order.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Order ${order.number}, ${status.text}`}
            className={`flex-row items-center gap-3 border-x border-slate-200 bg-white px-3 py-3 active:bg-slate-50 ${first ? 'rounded-t-xl border-t' : 'border-t border-t-slate-100'} ${last ? 'rounded-b-xl border-b' : ''}`}
        >
            <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-[10px] bg-slate-100">
                {order.preview_photo_url ? (
                    <Image source={{ uri: order.preview_photo_url }} style={{ width: 56, height: 56 }} resizeMode="cover" />
                ) : (
                    <ImageIcon size={20} color="#cbd5e1" />
                )}
                {more > 0 && (
                    <View className="absolute bottom-1 right-1 rounded-md px-1.5" style={{ backgroundColor: 'rgba(15,23,42,0.72)' }}>
                        <Text className="font-sans-bold text-[10px] text-white">+{more}</Text>
                    </View>
                )}
            </View>
            <View className="flex-1">
                <Text className="font-sans-bold text-[14.5px] text-slate-900">{order.number}</Text>
                <Text className="font-sans text-[12.5px] text-slate-500" numberOfLines={1}>
                    {name}
                </Text>
            </View>
            <View className="items-end gap-1.5">
                <Text className="font-sans-bold text-[14.5px]" style={{ color: NAVY }}>
                    {formatPeso(order.total_centavos)}
                </Text>
                <View className={`h-6 justify-center rounded-full px-2.5 ${status.box}`}>
                    <Text className={`font-sans-bold text-[11.5px] ${status.word}`}>{status.text}</Text>
                </View>
            </View>
            <ChevronRight size={18} color="#cbd5e1" />
        </Pressable>
    );
}
/** Preorders placed with one press of Preorder, one after another in the list. */
function batchesOf(preorders: StudentPreorder[]): { key: string; rows: StudentPreorder[] }[] {
    const batches: { key: string; rows: StudentPreorder[] }[] = [];

    for (const preorder of preorders) {
        const key = preorder.batch ?? `preorder-${preorder.id}`;
        const last = batches[batches.length - 1];

        if (last && last.key === key) {
            last.rows.push(preorder);
        } else {
            batches.push({ key, rows: [preorder] });
        }
    }

    return batches;
}

type Pill = { text: string; box: string; word: string };

const AMBER: Omit<Pill, 'text'> = { box: 'border-amber-200 bg-amber-50', word: 'text-amber-700' };
const GREEN: Omit<Pill, 'text'> = { box: 'border-emerald-200 bg-emerald-50', word: 'text-emerald-700' };
const BLUE: Omit<Pill, 'text'> = { box: 'border-blue-200 bg-blue-50', word: 'text-blue-700' };
const GREY: Omit<Pill, 'text'> = { box: 'border-slate-200 bg-slate-50', word: 'text-slate-500' };
const RED: Omit<Pill, 'text'> = { box: 'border-red-200 bg-red-50', word: 'text-red-700' };

/** Each status's short words and V1 colors, as a small pill. */
function statusPill(preorder: StudentPreorder): Pill {
    switch (preorder.status) {
        case 'held':
            return { text: 'Ready to pick up', ...GREEN };
        case 'arrived':
            return { text: 'Arrived', ...GREEN };
        case 'ordered':
            return preorder.order_status === 'cancelled'
                ? { text: 'Order cancelled', ...GREY }
                : { text: 'Ordered', ...BLUE };
        case 'cancelled':
            return { text: 'Cancelled', ...GREY };
        case 'hold_ended':
            return { text: 'Hold ended', ...GREY };
        case 'not_restocked':
            return { text: 'Not restocked', ...RED };
        case 'not_paid':
            return { text: 'Not paid in time', ...RED };
        default:
            if (!preorder.slip_paid) {
                return { text: 'Waiting for payment', ...AMBER };
            }

            return { text: preorder.waiting_for_restock ? 'Waiting for restock' : 'Waiting to arrive', ...AMBER };
    }
}

/** "Dec 27" (the year is left out on the short list). */
function shortDate(value: string): string {
    return formatDate(value).replace(/, \d{4}$/, '');
}

/**
 * One press of Preorder in a few words: the most urgent status (ready, then
 * waiting, then arrived, then how it ended) and a small note under it.
 */
function batchSummary(rows: StudentPreorder[]): { pill: Pill; note: string | null } {
    const held = rows.find((row) => row.status === 'held');
    const waiting = rows.find((row) => row.status === 'active');
    const arrived = rows.find((row) => row.status === 'arrived');

    if (held) {
        return { pill: statusPill(held), note: 'Show your slip' };
    }

    if (waiting) {
        if (!waiting.slip_paid) {
            return { pill: statusPill(waiting), note: waiting.pay_until ? `Pay by ${shortDate(waiting.pay_until)}` : 'Pay at the cashier' };
        }

        return { pill: statusPill(waiting), note: 'Paid' };
    }

    if (arrived) {
        return { pill: statusPill(arrived), note: 'Tap to buy it' };
    }

    return { pill: statusPill(rows.find((row) => row.status !== 'cancelled') ?? rows[0]), note: null };
}

/** "M × 1, L × 1", or "3 pcs" for an item without sizes. */
function sizesText(rows: StudentPreorder[]): string {
    return rows
        .map((row) => (row.variant_label ? `${row.variant_label} × ${row.quantity}` : formatUnits(row.quantity, 'Piece')))
        .join(', ');
}

/**
 * One press of Preorder as one short row, in one white box like My Orders:
 * the photo, name, sizes, status and a small note. Tapping it opens the
 * details with the slip and buttons.
 */
function PreorderBatchRow({
    rows,
    first,
    last,
    onPress,
}: {
    rows: StudentPreorder[];
    first: boolean;
    last: boolean;
    onPress: () => void;
}) {
    const top = rows[0];
    const { pill, note } = batchSummary(rows);

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${top.product_name}, ${pill.text}`}
            className={`flex-row items-center gap-3 border-x border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50 ${first ? 'rounded-t-xl border-t' : 'border-t border-t-slate-100'} ${last ? 'rounded-b-xl border-b' : ''}`}
        >
            <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                {top.photo_url ? (
                    <Image source={{ uri: top.photo_url }} style={{ width: 48, height: 48 }} resizeMode="cover" />
                ) : (
                    <ImageIcon size={18} color="#cbd5e1" />
                )}
            </View>
            <View className="flex-1">
                <Text className="font-sans-bold text-sm text-slate-900" numberOfLines={1}>
                    {top.product_name}
                </Text>
                <Text className="font-sans text-xs text-slate-500" numberOfLines={1}>
                    {sizesText(rows)}
                </Text>
            </View>
            <View className="items-end gap-1">
                <View className={`rounded-full border px-2 py-0.5 ${pill.box}`}>
                    <Text className={`font-sans-bold text-[11px] ${pill.word}`}>{pill.text}</Text>
                </View>
                {note && <Text className="font-sans-semibold text-[11px] text-slate-500">{note}</Text>}
            </View>
            <ChevronRight size={16} color="#94a3b8" />
        </Pressable>
    );
}

/**
 * The details of one press of Preorder: one line per size with its status
 * and buttons (Change, Cancel), and at the bottom the slip (what to pay and
 * by when, or Paid, with View Slip), or Buy it once it arrived.
 */
function PreorderDetailSheet({
    rows,
    onClose,
    onCancelled,
    onEdit,
}: {
    rows: StudentPreorder[] | null;
    onClose: () => void;
    onCancelled: (message: string, preorder: StudentPreorder) => void;
    onEdit: (preorder: StudentPreorder) => void;
}) {
    const top = rows?.[0];
    const waiting = rows?.some((row) => row.status === 'active' || row.status === 'held') ?? false;
    const arrived = rows?.some((row) => row.status === 'arrived') ?? false;

    const footer = !top ? null : waiting && top.slip_id != null ? (
        <View className="flex-row items-center gap-3">
            <View className="flex-1">
                <Text className={`font-sans-bold text-sm ${top.slip_paid ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {top.slip_paid
                        ? `Paid ${formatPeso(top.slip_amount_centavos ?? 0)}`
                        : `Pay ${formatPeso(top.slip_amount_centavos ?? 0)}${top.pay_until ? ` by ${shortDate(top.pay_until)}` : ''}`}
                </Text>
                <Text className="font-sans text-xs text-slate-500">
                    {top.slip_paid ? `Slip ${top.slip_number}` : `At the cashier with slip ${top.slip_number}`}
                </Text>
            </View>
            <Pressable
                onPress={() => {
                    onClose();
                    router.push(`/preorder-slip/${top.slip_id}`);
                }}
                accessibilityRole="button"
                className="h-11 flex-row items-center justify-center gap-2 rounded-xl px-5 active:opacity-90"
                style={{ backgroundColor: NAVY }}
            >
                <Receipt size={16} color="#ffffff" />
                <Text className="font-sans-bold text-sm text-white">View Slip</Text>
            </Pressable>
        </View>
    ) : (
        <Pressable
            onPress={() => {
                onClose();
                router.push(`/product/${top.product_id}`);
            }}
            accessibilityRole="button"
            className="h-11 flex-row items-center justify-center gap-2 rounded-xl border active:opacity-90"
            style={arrived ? { backgroundColor: NAVY, borderColor: NAVY } : { backgroundColor: '#ffffff', borderColor: '#cbd5e1' }}
        >
            <Store size={16} color={arrived ? '#ffffff' : NAVY} />
            <Text className="font-sans-bold text-sm" style={{ color: arrived ? '#ffffff' : NAVY }}>
                {arrived ? 'Buy it' : 'View Item'}
            </Text>
        </Pressable>
    );

    return (
        <BottomSheet
            plain
            open={rows !== null}
            onClose={onClose}
            title={top?.product_name ?? ''}
            subtitle={top ? `Preordered ${formatDate(top.created_at)}` : undefined}
            icon={
                top?.photo_url ? (
                    <Image source={{ uri: top.photo_url }} style={{ width: 40, height: 40 }} resizeMode="cover" />
                ) : undefined
            }
            footer={footer}
        >
            {rows?.map((row) => (
                <PreorderLine key={row.id} preorder={row} onCancelled={onCancelled} onEdit={onEdit} />
            ))}
        </BottomSheet>
    );
}

/**
 * One size or color in the details: size and how many with its status,
 * then its buttons side by side, all the same size.
 */
function PreorderLine({
    preorder,
    onCancelled,
    onEdit,
}: {
    preorder: StudentPreorder;
    onCancelled: (message: string, preorder: StudentPreorder) => void;
    onEdit: (preorder: StudentPreorder) => void;
}) {
    const { request } = useAuth();
    const [cancelling, setCancelling] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // A paid preorder's pieces that arrived are ready to pick up with the slip.
    const ready = preorder.status === 'held' && preorder.slip_paid === true;
    const pill = statusPill(preorder);
    const hasButtons = preorder.can_edit === true || preorder.can_cancel;

    const cancel = (): void => {
        // It cannot be undone, so the alert says what will happen.
        Alert.alert(
            `Cancel your preorder for ${preorder.product_name}${preorder.variant_label ? ` (${preorder.variant_label})` : ''}?`,
            'You lose your place in line and any early-bird price. Preordering again puts you at the end of the line. This cannot be undone.',
            [
                { text: 'Keep it', style: 'cancel' },
                {
                    text: 'Cancel preorder',
                    style: 'destructive',
                    onPress: async () => {
                        setCancelling(true);
                        setError(null);

                        try {
                            const result = await request<{ message: string; preorder: StudentPreorder }>(
                                `/preorders/${preorder.id}`,
                                { method: 'DELETE' },
                            );

                            onCancelled(result.message, result.preorder);
                        } catch (caught) {
                            setError(
                                caught instanceof ApiError ? caught.message : 'The preorder could not be cancelled. Try again.',
                            );
                        } finally {
                            setCancelling(false);
                        }
                    },
                },
            ],
        );
    };

    return (
        <View className={`gap-2.5 ${preorder.status === 'cancelled' ? 'opacity-60' : ''}`}>
            <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 font-sans-bold text-[15px] text-slate-900" numberOfLines={1}>
                    {preorder.variant_label ?? formatUnits(preorder.quantity, 'Piece')}
                    {preorder.variant_label && (
                        <Text className="font-sans-semibold text-slate-500"> × {preorder.quantity}</Text>
                    )}
                </Text>
                <View className={`rounded-full border px-2 py-0.5 ${pill.box}`}>
                    <Text className={`font-sans-bold text-[11px] ${pill.word}`}>{pill.text}</Text>
                </View>
            </View>

            {error && (
                <View className="rounded-xl border border-red-200 bg-red-50 px-3 py-2">
                    <Text className="font-sans-semibold text-sm text-red-700">{error}</Text>
                </View>
            )}

            {ready && (
                <Text className="font-sans text-xs leading-5 text-emerald-800">
                    {formatUnits(preorder.quantity, 'Piece')} ready. Show preorder slip {preorder.slip_number} at the PROWARE
                    office to get {preorder.quantity === 1 ? 'it' : 'them'}.
                </Text>
            )}
            {hasButtons && (
                <View className="flex-row gap-2">
                    {preorder.can_edit && (
                        <Pressable
                            onPress={() => onEdit(preorder)}
                            accessibilityRole="button"
                            className={PREORDER_BUTTON}
                            style={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1' }}
                        >
                            <Pencil size={15} color="#334155" />
                            <Text className="font-sans-bold text-sm text-slate-700">Change</Text>
                        </Pressable>
                    )}
                    {preorder.can_cancel && (
                        <Pressable
                            onPress={cancel}
                            disabled={cancelling}
                            accessibilityRole="button"
                            className={PREORDER_BUTTON}
                            style={{ backgroundColor: '#ffffff', borderColor: '#fecaca', opacity: cancelling ? 0.6 : 1 }}
                        >
                            {cancelling ? (
                                <ActivityIndicator size="small" color="#b91c1c" />
                            ) : (
                                <XCircle size={15} color="#b91c1c" />
                            )}
                            <Text className="font-sans-bold text-sm text-red-700">Cancel</Text>
                        </Pressable>
                    )}
                </View>
            )}
        </View>
    );
}

/** Every button on a preorder line: they share the width, the same height and text size. */
const PREORDER_BUTTON = 'h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border active:opacity-80';
/** Underlined tabs with a count each, right under the navy top. */
function UnderlineTabs<Key extends string>({
    tabs,
    chosen,
    onChoose,
}: {
    tabs: { key: Key; label: string; count: number | undefined }[];
    chosen: Key;
    onChoose: (key: Key) => void;
}) {
    return (
        <View className="flex-row border-b border-slate-200 bg-white">
            {tabs.map((tab) => {
                const isChosen = chosen === tab.key;

                return (
                    <Pressable
                        key={tab.key}
                        onPress={() => onChoose(tab.key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: isChosen }}
                        className="h-[46px] flex-1 flex-row items-center justify-center gap-2 border-b-[3px] active:bg-slate-50"
                        style={{ borderBottomColor: isChosen ? NAVY : 'transparent' }}
                    >
                        <Text className="font-sans-bold text-[13.5px]" style={{ color: isChosen ? NAVY : '#64748b' }}>
                            {tab.label}
                        </Text>
                        {tab.count != null && (
                            <View
                                className="h-5 min-w-[22px] items-center justify-center rounded-full px-1.5"
                                style={{ backgroundColor: isChosen ? NAVY : '#f1f5f9' }}
                            >
                                <Text className="font-sans-bold text-[11.5px]" style={{ color: isChosen ? '#ffffff' : '#475569' }}>
                                    {tab.count}
                                </Text>
                            </View>
                        )}
                    </Pressable>
                );
            })}
        </View>
    );
}

/** My Orders / My Preorders inside the navy top: the chosen one is white. */
function SwitchButton({
    chosen,
    onPress,
    children,
}: {
    chosen: boolean;
    onPress: () => void;
    children: ReactNode;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: chosen }}
            className="h-9 flex-1 items-center justify-center rounded-[9px] active:opacity-80"
            style={{ backgroundColor: chosen ? '#ffffff' : 'transparent' }}
        >
            <Text className="font-sans-bold text-[13.5px]" style={{ color: chosen ? NAVY : '#c7d2ea' }}>
                {children}
            </Text>
        </Pressable>
    );
}

/** Nothing to show yet, in the Cart's look, with a way to the store. */
function EmptyBox({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
    return (
        <View className="items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10">
            <View className="mb-1 h-14 w-14 items-center justify-center rounded-2xl bg-blue-50">{icon}</View>
            <Text className="self-stretch text-center font-sans-bold text-lg text-slate-900">{title}</Text>
            <Text className="self-stretch text-center font-sans text-sm text-slate-500">{text}</Text>
            <Pressable
                onPress={() => router.navigate('/')}
                accessibilityRole="button"
                className="mt-3 h-11 flex-row items-center justify-center gap-2 rounded-xl px-6 active:opacity-90"
                style={{ backgroundColor: NAVY }}
            >
                <Store size={17} color="#ffffff" />
                <Text className="font-sans-bold text-sm text-white">Browse the Store</Text>
            </Pressable>
        </View>
    );
}