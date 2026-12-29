import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
    ArrowLeft,
    Ban,
    Bell,
    BellRing,
    CalendarClock,
    CalendarX,
    CheckCheck,
    CircleCheck,
    CircleX,
    ClipboardCheck,
    ClipboardList,
    Clock,
    FileUp,
    Lock,
    type LucideIcon,
    Package,
    PackageCheck,
    PackageX,
    Receipt,
    ShoppingBag,
    Smartphone,
    Sparkles,
    Store,
    Tag,
    TriangleAlert,
    Truck,
    Undo2,
    Wallet,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import UndoBar, { type BarMessage } from '@/components/UndoBar';
import { actionError, ApiError } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { useAuth } from '@/lib/auth';
import { formatDate, formatDateTime, formatPeso, formatUnits, formatWhen } from '@/lib/format';
import { noticeTarget } from '@/lib/notice-target';
import { useNotifications } from '@/lib/notifications';
import { heldPriceText } from '@/lib/preorder-price';
import type { StudentNotification, StudentNotificationData } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const BAR_MS = 4000;

/** V1's colours on the icon and the label (never an edge strip). */
type Tone = 'green' | 'amber' | 'red' | 'blue' | 'slate';

const TONES: Record<Tone, { text: string; tile: string; icon: string }> = {
    green: { text: 'text-emerald-700', tile: 'bg-emerald-100', icon: '#047857' },
    amber: { text: 'text-amber-700', tile: 'bg-amber-100', icon: '#b45309' },
    red: { text: 'text-red-600', tile: 'bg-red-100', icon: '#dc2626' },
    blue: { text: 'text-blue-700', tile: 'bg-blue-100', icon: '#1d4ed8' },
    slate: { text: 'text-slate-600', tile: 'bg-slate-100', icon: '#475569' },
};

type Notice = {
    /** What happened, in the notice's colour: "Ready for pickup". */
    label: string;
    /** What it is about, in bold: the items, the product, the order. */
    what: string;
    body: string;
    tone: Tone;
    icon: LucideIcon;
};

const withOption = (name: string, option: string | null | undefined): string => (option ? `${name} (${option})` : name);
const orderNumber = (number: string | null | undefined): string => (number ? `Order #${number}` : '');

/**
 * What a notice says, in the website bell's words and V1's colours: green
 * good news (ready, paid), red cancelled or urgent, amber waiting (preorder,
 * low stock), blue in progress (new order, sign-in).
 */
function describe(data: StudentNotificationData): Notice {
    switch (data.kind) {
        case 'order_ready':
            return {
                label: 'Ready for pickup',
                what: data.items,
                body: `Pay ${formatPeso(data.total_centavos)} at the cashier, then show the receipt and the issuance slip at the PROWARE office${data.pick_up_by ? ` by ${formatDate(data.pick_up_by)}` : ''}.`,
                tone: 'green',
                icon: PackageCheck,
            };
        case 'order_paid':
            return {
                label: 'Payment received',
                what: data.items,
                body: `${formatPeso(data.total_centavos)} has been received${data.receipt_number ? ` (${data.or_number ? `OR# ${data.or_number}, ` : ''}Payment Receipt ${data.receipt_number})` : ''}. Present your issuance slip at the PROWARE office to claim your items.${data.short ? ` Not charged (sold out before your payment): ${data.short}.` : ''}`,
                tone: 'green',
                icon: Receipt,
            };
        case 'order_released':
            return {
                label: 'Released to you',
                what: data.items,
                body: data.short ? `Not charged (sold out before your payment): ${data.short}.` : 'Thank you for your order.',
                tone: 'green',
                icon: CircleCheck,
            };
        case 'order_last_day':
            return {
                label: 'Last day to get your order',
                what: data.items,
                body: `Pay ${formatPeso(data.total_centavos)} at the cashier and show the receipt and the issuance slip at the PROWARE office today. After today it expires and the items go back on sale.`,
                tone: 'red',
                icon: CalendarX,
            };
        case 'order_cancelled':
            return {
                label: 'Order cancelled',
                what: data.items,
                body: data.reason ?? 'Ask the PROWARE office.',
                tone: 'red',
                icon: CircleX,
            };
        case 'preorder_arrived':
            return {
                label: data.variant_label ? 'Back in stock' : 'Your preordered item is here',
                what: withOption(data.product_name, data.variant_label),
                body: 'You can now add it to your cart and order it. It is not held for you, so order soon.',
                tone: 'amber',
                icon: Package,
            };
        case 'preorder_ready':
            return {
                label: 'Ready to pick up',
                what: withOption(data.product_name, data.variant_label),
                body: `${formatUnits(data.pieces, 'Piece')} ${data.pieces === 1 ? 'is' : 'are'} ready. Show your preorder slip at the PROWARE office.`,
                tone: 'green',
                icon: PackageCheck,
            };
        case 'preorder_pay_by':
            return {
                label: 'Pay for your preorder',
                what: data.product_name,
                body: `Pay ${formatPeso(data.amount_centavos)} at the cashier with your preorder slip from ${formatDate(data.pay_from)} to ${formatDate(data.pay_until)}. If not paid by then, it is dropped.`,
                tone: 'amber',
                icon: Wallet,
            };
        case 'preorder_not_paid':
            return {
                label: 'Preorder dropped',
                what: data.product_name,
                body: `It was not paid by ${formatDate(data.closed_on)}, so it was dropped.`,
                tone: 'red',
                icon: CircleX,
            };
        case 'preorder_paid':
            return {
                label: 'Preorder paid',
                what: data.product_name,
                body: data.receipt_number
                    ? `${formatPeso(data.paid_centavos ?? 0)} paid (${data.or_number ? `OR# ${data.or_number}, ` : ''}Payment Receipt ${data.receipt_number}). Keep your preorder slip and receipt as proof of payment.`
                    : `${formatPeso(data.paid_centavos ?? 0)} paid. Keep your preorder slip as proof of payment.`,
                tone: 'green',
                icon: Receipt,
            };
        case 'product_announced': {
            const price =
                data.price_from_centavos === null
                    ? ''
                    : data.price_from_centavos === data.price_to_centavos
                      ? ` at ${formatPeso(data.price_from_centavos)}`
                      : ` from ${formatPeso(data.price_from_centavos)}`;

            return {
                label: 'New in the store',
                what: data.product_name,
                body: `It is in stock now${price}.${data.note ? ` ${data.note}` : ''}`,
                tone: 'blue',
                icon: Sparkles,
            };
        }
        case 'preorder_received': {
            const many = data.lines.length > 1 || (data.lines[0]?.quantity ?? 0) > 1;

            return {
                label: 'Preorder received',
                what: data.product_name,
                body: `${data.lines
                    .map((line) =>
                        line.variant_label === null ? formatUnits(line.quantity, 'Piece') : `${line.quantity} × ${line.variant_label}`,
                    )
                    .join(', ')} ${many ? 'are' : 'is'} in My Preorders. You will be notified when ${many ? 'they are' : 'it is'}${data.sold_out ? ' back in stock.' : ' here.'}`,
                tone: 'amber',
                icon: CalendarClock,
            };
        }
        case 'preorder_held':
            return {
                label: 'Your preorder has arrived',
                what: withOption(data.product_name, data.variant_label),
                body: `Held for you until ${formatDateTime(data.held_until)}. ${data.held === data.preordered ? `Order the ${formatUnits(data.held, 'Piece')}` : `Order the ${data.held} of your ${formatUnits(data.preordered, 'Piece')} that arrived`} in My Preorders before then.${heldPriceText(data.price_centavos, data.early_bird_pieces, data.early_bird_price_centavos)}`,
                tone: 'green',
                icon: Clock,
            };
        case 'preorder_hold_ended':
            return {
                label: 'Your hold has ended',
                what: withOption(data.product_name, data.variant_label),
                body:
                    `The ${formatUnits(data.held, 'Piece')} held for you were not ordered within 24 hours, so they went to the next buyer.` +
                    ((data.rest_closed ?? 0) > 0
                        ? ` The other ${formatUnits(data.rest_closed ?? 0, 'Piece')} of this preorder will not be held for you either.`
                        : ''),
                tone: 'slate',
                icon: Clock,
            };
        case 'preorder_arrival_changed':
            return {
                label: 'New expected arrival',
                what: data.product_name,
                body: `Your preorder is now expected to arrive ${data.expected_arrival}.${data.before ? ` It was expected ${data.before}.` : ''}`,
                tone: 'amber',
                icon: CalendarClock,
            };
        case 'preorder_not_restocked':
            return {
                label: 'Not restocked',
                what: withOption(data.product_name, data.variant_label),
                body: `It will not be restocked, so your preorder has been closed.${data.reason ? ` Reason: ${data.reason}` : ''}`,
                tone: 'red',
                icon: PackageX,
            };
        case 'preorder_placed':
            return {
                label: 'New preorder',
                what: withOption(data.product_name, data.variant_label),
                body: `${data.student_name} preordered ${formatUnits(data.quantity, 'Piece')}. It is out of stock. Order more in the eStore, or mark it as not restocked on the website's Preorders page.`,
                tone: 'amber',
                icon: CalendarClock,
            };
        case 'ordering_paused':
            return {
                label: 'Ordering is paused',
                what: `Until ${formatDate(data.paused_until)}`,
                body: `${data.expired_orders} of your orders expired without being picked up, so you cannot place orders until then. Ask the PROWARE office if this is a mistake.`,
                tone: 'red',
                icon: Ban,
            };
        case 'order_cancelled_by_student':
            return {
                label: 'Cancelled by the buyer',
                what: `Order ${data.order_number} · ${data.student_name}`,
                body: `${data.reason ?? 'No reason given.'} Its items are free to sell again.`,
                tone: 'red',
                icon: CircleX,
            };
        case 'ordering_resumed':
            return {
                label: 'You can order again',
                what: '',
                body: 'The PROWARE office lifted your ordering pause. You can place orders now.',
                tone: 'green',
                icon: CircleCheck,
            };
        case 'account_locked':
            return {
                label: 'Your account was locked',
                what: '',
                body: `5 wrong passwords were typed for your account, so it is locked until ${formatDateTime(data.locked_until)} and signed out everywhere. If this was not you, change your password.`,
                tone: 'red',
                icon: Lock,
            };
        case 'phone_signed_in':
            return {
                label: 'New sign-in on a phone',
                what: '',
                body: `Your account was signed in on a phone on ${formatDateTime(data.signed_in_at)}. If this was not you, change your password.`,
                tone: 'blue',
                icon: Smartphone,
            };
        // The Specialist's notices, in the bell's words.
        case 'account_locked_staff':
            return {
                label: 'Account locked',
                what: data.name,
                body: `5 wrong passwords in a row. Locked until ${formatDateTime(data.locked_until)}.${data.locks_today >= 3 ? ` Locked ${data.locks_today} times today: someone may be guessing the password.` : ''} Tap to unlock it if they ask you.`,
                tone: 'red',
                icon: Lock,
            };
        case 'order_placed':
            return {
                label: 'New order',
                what: `${data.order_number} · ${data.student_name}`,
                body: `${data.items_count} ${data.items_count === 1 ? 'item' : 'items'} · ${formatPeso(data.total_centavos)} to pay at the cashier. It can be released once the payment is recorded.`,
                tone: 'blue',
                icon: ShoppingBag,
            };
        case 'payment_recorded':
            return {
                label: 'Paid',
                what: `${data.number} · ${data.buyer_name}`,
                body: `${formatPeso(data.amount_centavos)} paid. ${data.order_id !== null ? 'Ready for release.' : 'The items are released once they arrive.'}`,
                tone: 'blue',
                icon: Receipt,
            };
        case 'payment_undone_staff':
            return {
                label: 'Awaiting payment again',
                what: `${data.number} · ${data.buyer_name}`,
                body: 'Its payment was undone at the cashier. Release it only once it is paid.',
                tone: 'red',
                icon: Undo2,
            };
        case 'payment_undone':
            return {
                label: 'Payment undone',
                what: data.items,
                body: `The cashier undid your ${formatPeso(data.amount_centavos)} payment${data.or_number ? ` (OR# ${data.or_number} is void)` : data.receipt_number ? ` (Payment Receipt ${data.receipt_number} is void)` : ''}: ${data.reason} ${data.order_id !== null ? 'Pay at the cashier again to claim your items.' : 'Pay at the cashier again with your preorder slip.'}`,
                tone: 'red',
                icon: Undo2,
            };
        case 'low_stock':
            return {
                // Notices sent before the Reorder Point (no suggested order) keep their words.
                label: data.stock_on_hand === 0 ? 'Out of stock' : data.suggested === undefined ? 'Low stock' : 'Reorder now',
                what: data.product_name,
                body:
                    data.suggested === undefined
                        ? `${formatUnits(data.stock_on_hand, 'Piece')} left · you are warned at ${formatUnits(data.alert_at, 'Piece')}. Order more in the eStore.`
                        : `${formatUnits(data.stock_on_hand, 'Piece')} left · Reorder Point ${formatUnits(data.alert_at, 'Piece')}.${data.suggested ? ` Suggested order: ${formatUnits(data.suggested, 'Piece')}.` : ''} Order more in the eStore.`,
                tone: data.stock_on_hand === 0 ? 'red' : 'amber',
                icon: TriangleAlert,
            };
        case 'sale_ending':
            return {
                label: 'Sale ending tomorrow',
                what: data.product_name,
                body: `Ends ${formatDateTime(data.ends_at)}. Extend it on the website, or let it go back to its normal price.`,
                tone: 'red',
                icon: Tag,
            };
        case 'sale_ended':
            return {
                label: 'Sale ended',
                what: data.product_name,
                body: `It is back to ${data.normal_price}.`,
                tone: 'slate',
                icon: Tag,
            };
        case 'purchase_order_reminder':
            return {
                label: 'Reminder from the School Admin',
                what: orderNumber(data.order_number),
                body: `Not complete after ${data.late_days} days (ordered ${formatDate(data.date_ordered)}): ${data.quantity_remaining} of ${data.quantity_ordered} still to come. Why is it not delivered yet? Ask Head Office and record the delivery when it arrives. From ${data.reminded_by}.`,
                tone: 'red',
                icon: BellRing,
            };
        case 'purchase_order_uploaded':
            return {
                label: 'New purchase order uploaded',
                what: orderNumber(data.order_number),
                body: `${data.uploaded_by} uploaded an order dated ${formatDate(data.date_ordered)} · ${formatPeso(data.total_amount_centavos ?? 0)} · ${data.items_count} ${data.items_count === 1 ? 'item' : 'items'}`,
                tone: 'blue',
                icon: FileUp,
            };
        case 'purchase_order_completed':
            return {
                label: 'Order completed',
                what: orderNumber(data.order_number),
                body: `Everything arrived (${data.quantity_received.toLocaleString('en-PH')} as ordered on the eStore) · ordered ${formatDate(data.date_ordered)}${data.completed_at ? `, completed ${formatDateTime(data.completed_at)}` : ''} (${data.completed_after_days === 0 ? 'the same day' : `${data.completed_after_days} ${data.completed_after_days === 1 ? 'day' : 'days'}`}) · by ${data.recorded_by}`,
                tone: 'green',
                icon: ClipboardCheck,
            };
        case 'purchase_order_late':
            return {
                label: 'Order late',
                what: orderNumber(data.order_number),
                body: `Not complete after ${data.late_days} days · ordered ${formatDate(data.date_ordered)} · ${data.quantity_received.toLocaleString('en-PH')} of ${data.quantity_ordered.toLocaleString('en-PH')} received (${data.percent_received}%)`,
                tone: 'red',
                icon: Clock,
            };
        case 'purchase_order_closed_short':
            return {
                label: 'Completed (some missing)',
                what: orderNumber(data.order_number),
                body: `${data.reason ? `"${data.reason}" · ` : ''}${data.percent_received}% received${data.closed_by ? ` · by ${data.closed_by}` : ''}`,
                tone: 'amber',
                icon: ClipboardList,
            };
        case 'delivery_recorded':
            return {
                label: 'Delivery recorded',
                what: data.order_numbers.length > 0 ? `Order ${data.order_numbers.map((number) => `#${number}`).join(', ')}` : '',
                body: `${data.quantity_received.toLocaleString('en-PH')} received (as ordered on the eStore) · ${data.items_count} ${data.items_count === 1 ? 'item' : 'items'} · received ${formatDate(data.received_on)}${data.sales_invoice_number ? ` · SI # ${data.sales_invoice_number}` : ''}${data.delivery_receipt_number ? ` · DR # ${data.delivery_receipt_number}` : ''} · by ${data.recorded_by}`,
                tone: 'green',
                icon: Truck,
            };
        default:
            return { label: 'Notice from the PROWARE office', what: '', body: '', tone: 'slate', icon: Bell };
    }
}

type Filter = 'all' | 'unread';

/**
 * The signed-in user's notices in the new look (21 Dec 2026, the user's
 * design A "one clean list"): the navy top with Back and Mark all read,
 * All / Unread buttons, and every notice in one white list with a coloured
 * icon and label, unread ones light blue with a dot. Tapping one marks it
 * read and opens what it is about when the phone has a screen for it;
 * otherwise it shows the whole message.
 */
export default function NotificationsScreen() {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { request, user } = useAuth();
    const { unreadCount, setUnreadCount } = useNotifications();
    const [filter, setFilter] = useState<Filter>('all');
    const notices = usePagedList<StudentNotification, { all_count: number; unread_count: number }>(
        filter === 'unread' ? '/notifications?unread=1' : '/notifications',
    );
    const [refreshing, setRefreshing] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [bar, setBar] = useState<BarMessage | null>(null);
    const barTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const { reload, extra } = notices;
    const items = notices.items;

    useFocusEffect(
        useCallback(() => {
            void reload();
        }, [reload]),
    );

    // The bell's number follows what the server just said.
    useEffect(() => {
        if (extra) {
            setUnreadCount(extra.unread_count);
        }
    }, [extra, setUnreadCount]);

    useEffect(
        () => () => {
            if (barTimer.current) {
                clearTimeout(barTimer.current);
            }
        },
        [],
    );

    const showBar = (next: BarMessage): void => {
        if (barTimer.current) {
            clearTimeout(barTimer.current);
        }

        setBar(next);

        // A failure stays until it is closed, like on the Wishlist.
        if (next.type === 'success') {
            barTimer.current = setTimeout(() => setBar(null), BAR_MS);
        }
    };

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await reload();
        setRefreshing(false);
    };

    const open = (notice: StudentNotification): void => {
        if (!notice.read) {
            notices.replaceItem({ ...notice, read: true });
            request<{ unread_count: number }>(`/notifications/${notice.id}/read`, { method: 'POST' })
                .then((result) => setUnreadCount(result.unread_count))
                .catch(() => undefined);
        }

        // A locked buyer: unlock it here, after a check, when they ask.
        if (notice.data.kind === 'account_locked_staff') {
            void askUnlock(notice.data.user_id, notice.data.name);

            return;
        }

        const target = noticeTarget(notice.data, user?.role);

        if (target) {
            router.push(target);

            return;
        }

        // Nothing to open: show (or fold) the whole message here.
        setExpanded((current) => {
            const next = new Set(current);

            if (next.has(notice.id)) {
                next.delete(notice.id);
            } else {
                next.add(notice.id);
            }

            return next;
        });
    };

    const askUnlock = async (userId: number, name: string): Promise<void> => {
        const yes = await confirm({
            title: `Unlock ${name}?`,
            message: 'Check that it is really them first.',
            cancelLabel: 'Keep locked',
            confirmLabel: 'Unlock',
        });

        if (!yes) {
            return;
        }

        try {
            const result = await request<{ unlocked: boolean; message: string }>(
                `/${user?.role === 'school_admin' ? 'admin' : 'specialist'}/locked-accounts/${userId}/unlock`,
                { method: 'POST' },
            );

            showDone(result.unlocked ? 'Account unlocked' : 'Already unlocked');
        } catch (caught) {
            if (offlineAction(caught, () => askUnlock(userId, name))) {
                return;
            }

            setBar({ type: 'error', message: actionError(caught, 'The account was not unlocked. Try again.') });
        }
    };

    const markAllRead = async (): Promise<void> => {
        setMarkingAll(true);

        try {
            await request('/notifications/read-all', { method: 'POST' });
            setUnreadCount(0);
            await reload();
            showBar({ type: 'success', message: 'All notifications have been marked as read.' });
        } catch (caught) {
            if (offlineAction(caught, markAllRead)) {
                return;
            }

            showBar({
                type: 'error',
                message: caught instanceof ApiError ? caught.message : 'The notifications could not be marked as read. Try again.',
            });
        } finally {
            setMarkingAll(false);
        }
    };

    const allCount = extra ? extra.all_count : null;
    const buyer = user?.role === 'student' || user?.role === 'employee';

    const top = (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
            {isFocused && <StatusBar style="light" />}
            <View className="flex-row items-center gap-3">
                <Pressable
                    onPress={() => router.back()}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    className="h-10 w-10 items-center justify-center rounded-[10px] border border-white/20 bg-white/10 active:bg-white/20"
                >
                    <ArrowLeft size={20} color="#ffffff" />
                </Pressable>
                <View className="flex-1">
                    <Text className="font-sans-bold text-2xl text-white">Notifications</Text>
                    <Text className="font-sans text-xs text-slate-300">
                        {unreadCount > 0 ? `${unreadCount} unread` : 'All read'}
                    </Text>
                </View>
                {unreadCount > 0 && (
                    <Pressable
                        onPress={markAllRead}
                        disabled={markingAll}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: markingAll, busy: markingAll }}
                        className={`h-9 flex-row items-center gap-1.5 rounded-lg bg-white px-3 active:bg-slate-200 ${markingAll ? 'opacity-60' : ''}`}
                    >
                        {markingAll ? <ActivityIndicator size="small" color={NAVY} /> : <CheckCheck size={16} color={NAVY} />}
                        <Text className="font-sans-bold text-[13px]" style={{ color: NAVY }}>
                            Mark all read
                        </Text>
                    </Pressable>
                )}
            </View>
        </View>
    );

    const buttons = (
        <View className="mx-4 mt-3 flex-row gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
            {(
                [
                    ['all', 'All', allCount],
                    ['unread', 'Unread', unreadCount],
                ] as const
            ).map(([value, label, count]) => {
                const on = filter === value;

                return (
                    <Pressable
                        key={value}
                        onPress={() => setFilter(value)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={count === null ? label : `${label}, ${count}`}
                        className={`h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-lg border ${on ? '' : 'border-slate-200 bg-white active:bg-slate-100'}`}
                        style={on ? { backgroundColor: NAVY, borderColor: NAVY } : { borderBottomWidth: 3 }}
                    >
                        <Text className={`font-sans-bold text-[13px] ${on ? 'text-white' : 'text-slate-700'}`}>{label}</Text>
                        {count !== null && (
                            <View
                                className={`h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 ${on ? 'bg-white' : 'bg-slate-100'}`}
                            >
                                <Text className="font-sans-bold text-[11px]" style={{ color: on ? NAVY : '#475569' }}>
                                    {count}
                                </Text>
                            </View>
                        )}
                    </Pressable>
                );
            })}
        </View>
    );

    const noneAtAll = filter === 'all' && items !== null && items.length === 0 && !notices.error;

    const empty = noneAtAll ? (
        <View className="mx-4 mt-5 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10">
            <View className="mb-1 h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50">
                <Bell size={28} color={NAVY} />
            </View>
            <Text className="self-stretch text-center font-sans-bold text-lg text-slate-900">No notifications yet</Text>
            <Text className="text-center font-sans text-sm leading-5 text-slate-500">
                {buyer
                    ? 'You will be notified here when your payment is received, your items are released, an order is cancelled, or a preordered item arrives.'
                    : 'You will be notified here when a new order comes in, a payment is recorded at the cashier, or stock runs low.'}
            </Text>
            {buyer && (
                <Pressable
                    onPress={() => router.navigate('/')}
                    accessibilityRole="button"
                    className="mt-2 h-11 flex-row items-center gap-2 rounded-lg px-4 active:opacity-80"
                    style={{ backgroundColor: NAVY }}
                >
                    <Store size={17} color="#ffffff" />
                    <Text className="font-sans-bold text-sm text-white">Browse the Store</Text>
                </Pressable>
            )}
        </View>
    ) : null;

    const renderRow = ({ item, index }: { item: StudentNotification; index: number }) => {
        const text = describe(item.data);
        const tone = TONES[text.tone];
        const Icon = text.icon;
        const open_ = expanded.has(item.id);

        return (
            <Pressable
                onPress={() => open(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.read ? '' : 'Unread. '}${text.label}${text.what ? `: ${text.what}` : ''}`}
                className={`flex-row gap-3 px-3 py-3 active:bg-slate-100 ${index > 0 ? 'border-t border-slate-100' : ''}`}
                style={{ backgroundColor: item.read ? '#ffffff' : '#f5f8ff' }}
            >
                <View className={`h-10 w-10 items-center justify-center rounded-[11px] ${tone.tile}`}>
                    <Icon size={20} color={tone.icon} />
                </View>
                <View className="flex-1">
                    <View className="flex-row items-center gap-1.5">
                        <Text className={`flex-1 font-sans-bold text-xs ${tone.text}`} numberOfLines={1}>
                            {text.label}
                        </Text>
                        <Text className="font-sans text-[11px] text-slate-400">{formatWhen(item.created_at)}</Text>
                        {!item.read && <View className="h-2.5 w-2.5 rounded-full bg-blue-600" />}
                    </View>
                    {text.what !== '' && <Text className="mt-0.5 font-sans-bold text-sm text-slate-900">{text.what}</Text>}
                    {text.body !== '' && (
                        <Text className="mt-0.5 font-sans text-[13px] leading-5 text-slate-600" numberOfLines={open_ ? undefined : 2}>
                            {text.body}
                        </Text>
                    )}
                </View>
            </Pressable>
        );
    };

    const rows = items ?? [];

    return (
        <View className="flex-1 bg-page">
            {top}
            <FlatList
                className="flex-1"
                contentContainerStyle={{ paddingBottom: insets.bottom + (bar ? 96 : 32) }}
                data={noneAtAll ? [] : rows}
                keyExtractor={(notice) => notice.id}
                ListHeaderComponent={
                    noneAtAll ? (
                        empty
                    ) : (
                        <View>
                            {buttons}
                            {notices.error && <LoadError message={notices.error} onRetry={reload} className="mx-4 mt-3" compact={(notices.items?.length ?? 0) > 0} />}
                        </View>
                    )
                }
                renderItem={renderRow}
                CellRendererComponent={({ children, index, style, ...rest }) => (
                    <View
                        {...rest}
                        style={style}
                        className={`mx-4 overflow-hidden border-x border-slate-200 bg-white ${index === 0 ? 'mt-3 rounded-t-xl border-t' : ''} ${index === rows.length - 1 ? 'rounded-b-xl border-b' : ''}`}
                    >
                        {children}
                    </View>
                )}
                onEndReached={notices.loadMore}
                onEndReachedThreshold={0.5}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                ListFooterComponent={notices.loadingMore ? <ActivityIndicator color={NAVY} className="py-4" /> : null}
                ListEmptyComponent={
                    noneAtAll ? null : items === null ? (
                        notices.error ? null : <LoadingState className="mt-6" />
                    ) : (
                        <View className="mx-4 mt-3 items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8">
                            <Text className="text-center font-sans-semibold text-sm text-slate-500">
                                Every notification has been read.
                            </Text>
                            <Pressable
                                onPress={() => setFilter('all')}
                                accessibilityRole="button"
                                className="h-10 justify-center rounded-lg border border-slate-200 bg-white px-4 active:bg-slate-100"
                                style={{ borderStyle: 'solid', borderBottomWidth: 3 }}
                            >
                                <Text className="font-sans-bold text-sm text-slate-700">Show All</Text>
                            </Pressable>
                        </View>
                    )
                }
            />
            {bar && <UndoBar bar={bar} onClose={() => setBar(null)} bottom={insets.bottom} />}
        </View>
    );
}
