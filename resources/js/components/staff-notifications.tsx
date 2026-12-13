import { router } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    ArrowRight,
    Ban,
    Banknote,
    Bell,
    CalendarClock,
    CheckCheck,
    Clock,
    FileUp,
    Lock,
    PackageCheck,
    PackageX,
    ShoppingBag,
    Smartphone,
    Tag,
    Truck,
    Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import NotificationController from '@/actions/App/Http/Controllers/NotificationController';
import { LINE_BUTTON } from '@/components/new-look';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { formatDateOrdered, formatDateTime, formatPeso } from '@/lib/format';
import { formatUnits } from '@/lib/units';
import { cn } from '@/lib/utils';
import type { StaffNotification } from '@/types';

/** The icon box and the label word, in PROWARE's colours. */
const TONES = {
    green: { box: 'bg-green-100 text-green-700', word: 'text-green-700' },
    amber: { box: 'bg-amber-100 text-amber-700', word: 'text-amber-700' },
    blue: { box: 'bg-blue-100 text-blue-700', word: 'text-blue-700' },
    red: { box: 'bg-red-100 text-red-700', word: 'text-red-700' },
    grey: { box: 'bg-slate-100 text-slate-600', word: 'text-slate-600' },
};

type Look = {
    /** "NEW ORDER", in the tone's colour. */
    label: string;
    icon: LucideIcon;
    tone: keyof typeof TONES;
    title: string;
    text: string;
    /** Where opening it goes (the same page as before). */
    button: string;
};

type Role = 'specialist' | 'school_admin' | 'cashier';

const orderOf = (number: string | null) =>
    number ? `Order #${number}` : 'Purchase order';

/**
 * A staff notice in the bell (13 Dec 2026, from the approved pictures, like
 * the buyer's design C): a coloured icon, what kind it is, the order or
 * product and its buyer, one short line, and where opening it goes.
 */
export function staffLook(
    data: StaffNotification['data'],
    role: Role,
): Look | null {
    switch (data.kind) {
        case 'order_placed':
            return {
                label: 'NEW ORDER',
                icon: ShoppingBag,
                tone: 'amber',
                title: `${data.order_number} · ${data.student_name}`,
                text: `${data.items_count} ${data.items_count === 1 ? 'item' : 'items'} · ${formatPeso(data.total_centavos)} to pay at the cashier.`,
                button: 'View Order',
            };
        case 'payment_recorded':
            return {
                label: 'PAYMENT RECORDED',
                icon: Banknote,
                tone: 'green',
                title: `${data.number} · ${data.buyer_name}`,
                text: `${formatPeso(data.amount_centavos)} paid. ${data.order_id !== null ? 'Ready to Release.' : 'The items are released once they arrive.'}`,
                button: 'Open Slip',
            };
        case 'payment_undone_staff':
            return {
                label: 'PAYMENT UNDONE',
                icon: Undo2,
                tone: 'red',
                title: `${data.number} · ${data.buyer_name}`,
                text: 'Pending payment again. Release it only once it is paid.',
                button: 'Open Slip',
            };
        case 'order_cancelled_by_student':
            return {
                label: 'CANCELLED BY THE BUYER',
                icon: Ban,
                tone: 'red',
                title: `${data.order_number} · ${data.student_name}`,
                text: `${data.reason ? `“${data.reason.trim().replace(/[.!?]$/, '')}.” ` : ''}Its items are free to sell again.`,
                button: 'View Order',
            };
        case 'preorder_placed':
            return {
                label: 'NEW PREORDER',
                icon: CalendarClock,
                tone: 'amber',
                title: `${data.product_name}${data.variant_label ? ` (${data.variant_label})` : ''} · ${data.student_name}`,
                text: `${formatUnits(data.quantity, 'Piece')} preordered. It is out of stock.`,
                button: 'View Preorder',
            };
        case 'low_stock':
            return {
                label:
                    data.stock_on_hand === 0
                        ? 'OUT OF STOCK'
                        : data.suggested === undefined
                          ? 'LOW STOCK'
                          : 'REORDER NOW',
                icon: PackageX,
                tone: data.stock_on_hand === 0 ? 'red' : 'amber',
                title: data.product_name,
                text:
                    data.suggested === undefined
                        ? `${formatUnits(data.stock_on_hand, 'Piece')} left · you are warned at ${formatUnits(data.alert_at, 'Piece')}.`
                        : `${formatUnits(data.stock_on_hand, 'Piece')} left · Reorder Point ${formatUnits(data.alert_at, 'Piece')}.${data.suggested ? ` Suggested order: ${formatUnits(data.suggested, 'Piece')}.` : ''}`,
                button: 'Stock History',
            };
        case 'sale_ending':
            return {
                label: 'SALE ENDING TOMORROW',
                icon: Tag,
                tone: 'red',
                title: data.product_name,
                text: `Ends ${formatDateTime(data.ends_at)}. Extend it, or let it go back to its normal price.`,
                button: 'View Product',
            };
        case 'sale_ended':
            return {
                label: 'SALE ENDED',
                icon: Tag,
                tone: 'grey',
                title: data.product_name,
                text: `It is back to ${data.normal_price}.`,
                button: 'View Product',
            };
        case 'delivery_recorded':
            return {
                label: 'DELIVERY RECORDED',
                icon: Truck,
                tone: 'green',
                title:
                    data.order_numbers.length > 0
                        ? data.order_numbers
                              .map((number) => `Order #${number}`)
                              .join(', ')
                        : 'Delivery',
                text: `${data.quantity_received.toLocaleString('en-PH')} received · ${data.items_count} ${data.items_count === 1 ? 'item' : 'items'} · ${formatDateOrdered(data.received_on)} · by ${data.recorded_by}.`,
                button: 'View Purchase Order',
            };
        case 'purchase_order_completed':
            return {
                label: 'ORDER COMPLETED',
                icon: PackageCheck,
                tone: 'green',
                title: orderOf(data.order_number),
                text: `Everything arrived (${data.quantity_received.toLocaleString('en-PH')}) ${data.completed_after_days === 0 ? 'the same day' : `after ${data.completed_after_days} ${data.completed_after_days === 1 ? 'day' : 'days'}`} · by ${data.recorded_by}.`,
                button: 'View Purchase Order',
            };
        case 'purchase_order_late':
            return {
                label: 'ORDER LATE',
                icon: Clock,
                tone: 'red',
                title: orderOf(data.order_number),
                text: `Not complete after ${data.late_days} days · ${data.quantity_received.toLocaleString('en-PH')} of ${data.quantity_ordered.toLocaleString('en-PH')} received (${data.percent_received}%).`,
                button: 'View Purchase Order',
            };
        case 'purchase_order_reminder':
            return {
                label: 'REMINDER FROM THE SCHOOL ADMIN',
                icon: Clock,
                tone: 'red',
                title: orderOf(data.order_number),
                text: `${data.quantity_remaining.toLocaleString('en-PH')} of ${data.quantity_ordered.toLocaleString('en-PH')} still to come after ${data.late_days} days. Ask Head Office, and record the delivery when it arrives.`,
                button: 'View Purchase Order',
            };
        case 'purchase_order_closed_short':
            return {
                label: 'COMPLETED, SOME MISSING',
                icon: PackageCheck,
                tone: 'amber',
                title: orderOf(data.order_number),
                text: `${data.percent_received}% received${data.closed_by ? ` · closed by ${data.closed_by}` : ''}. “${data.reason}”`,
                button: 'View Purchase Order',
            };
        case 'account_locked_staff':
            return {
                label: 'ACCOUNT LOCKED',
                icon: Lock,
                tone: 'red',
                title: data.name,
                text: `5 wrong passwords in a row. Locked until ${formatDateTime(data.locked_until)}.${data.locks_today >= 3 ? ` Locked ${data.locks_today} times today: someone may be guessing the password.` : ''}`,
                button: role === 'school_admin' ? 'View Dashboard' : 'Unlock',
            };
        case 'account_locked':
            return {
                label: 'ACCOUNT LOCKED',
                icon: Lock,
                tone: 'red',
                title: 'Your account was locked',
                text: `Locked until ${formatDateTime(data.locked_until)}. If this was not you, change your password.`,
                button: 'Account Settings',
            };
        case 'phone_signed_in':
            return {
                label: 'NEW SIGN-IN',
                icon: Smartphone,
                tone: 'blue',
                title: 'Your account signed in on a phone',
                text: 'If this was not you, change your password.',
                button: 'Account Settings',
            };
        case undefined:
        case 'purchase_order_uploaded':
            return 'uploaded_by' in data
                ? {
                      label: 'PURCHASE ORDER UPLOADED',
                      icon: FileUp,
                      tone: 'blue',
                      title: `${orderOf(data.order_number)}${data.total_amount_centavos !== null ? ` · ${formatPeso(data.total_amount_centavos)}` : ''}`,
                      text: `${data.uploaded_by} uploaded it · dated ${formatDateOrdered(data.date_ordered)} · ${data.items_count} ${data.items_count === 1 ? 'item' : 'items'}.`,
                      button: 'View Purchase Order',
                  }
                : null;
        default:
            return null;
    }
}

/** "Today · 11:00 AM", or "Dec 11 · 1:08 PM" (the year only when not this year). */
function timeOf(createdAt: string | null): string {
    if (createdAt === null) {
        return '';
    }

    const date = new Date(createdAt);
    const time = date.toLocaleTimeString('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
    });

    if (date.toDateString() === new Date().toDateString()) {
        return `Today · ${time}`;
    }

    return `${formatDateOrdered(createdAt).replace(`, ${new Date().getFullYear()}`, '')} · ${time}`;
}

const EMPTY: Record<Role, string> = {
    specialist:
        'You will be notified here about new orders and payments, low stock, new preorders and sales ending.',
    school_admin:
        'You will be notified here when the Specialist uploads a purchase order or records a delivery, or when an order is late.',
    cashier:
        'You will be notified here when your account signs in on a new phone, or is locked after wrong passwords.',
};

/**
 * The bell's list for the Specialist, the Cashier and the School Admin (13
 * Dec 2026): how many are new, Mark all as read, and each notice with where
 * it opens. Opening one marks it read.
 */
export default function StaffNotifications({
    role,
    unreadCount,
    recent,
    fallback,
}: {
    role: Role;
    unreadCount: number;
    recent: StaffNotification[];
    /** Words for a notice of a kind not listed above. */
    fallback: (data: StaffNotification['data']) => ReactNode;
}) {
    return (
        <div className="flex max-h-[min(640px,calc(100vh-6rem))] flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
                <span className="flex items-center gap-2">
                    <span className="text-base font-semibold text-[#0b1f4d]">
                        Notifications
                    </span>
                    {unreadCount > 0 ? (
                        <span
                            data-test="bell-new"
                            className="rounded-full bg-[#FFD400] px-2 py-px text-xs font-bold text-[#0b1f4d]"
                        >
                            {unreadCount > 99 ? '99+' : unreadCount} new
                        </span>
                    ) : (
                        <span className="text-[13px] text-slate-500">
                            All caught up
                        </span>
                    )}
                </span>
                {unreadCount > 0 && (
                    <button
                        type="button"
                        data-test="mark-all-read"
                        onClick={() =>
                            router.post(
                                NotificationController.readAll().url,
                                {},
                                { preserveScroll: true },
                            )
                        }
                        className={cn(LINE_BUTTON, 'h-7.5 px-2.5 text-[13px]')}
                    >
                        <CheckCheck size={15} />
                        Mark all as read
                    </button>
                )}
            </div>

            {recent.length === 0 ? (
                <div
                    data-test="bell-empty"
                    className="px-7 pt-10 pb-11 text-center"
                >
                    <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-slate-100 text-[#0b1f4d]">
                        <Bell size={20} />
                    </span>
                    <p className="mt-2.5 text-[15px] font-semibold">
                        No notifications yet
                    </p>
                    <p className="mt-1 text-[13px] leading-4.75 text-slate-500">
                        {EMPTY[role]}
                    </p>
                </div>
            ) : (
                <div className="min-h-0 space-y-0.5 overflow-y-auto p-1.5">
                    {recent.map((notification) => {
                        const look = staffLook(notification.data, role);
                        const tone = TONES[look?.tone ?? 'grey'];
                        const Icon = look?.icon ?? Bell;

                        return (
                            <DropdownMenuItem
                                key={notification.id}
                                data-test="staff-notification"
                                onSelect={() =>
                                    router.post(
                                        NotificationController.open(
                                            notification.id,
                                        ).url,
                                    )
                                }
                                className={cn(
                                    'flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.75',
                                    notification.read
                                        ? 'focus:bg-slate-50'
                                        : 'bg-[#eef4ff] focus:bg-[#e2ecff]',
                                )}
                            >
                                <span
                                    className={cn(
                                        'flex size-9 shrink-0 items-center justify-center rounded-[10px]',
                                        tone.box,
                                    )}
                                >
                                    <Icon size={18} />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-center justify-between gap-2.5">
                                        <span
                                            className={cn(
                                                'text-[11px] font-bold tracking-wider',
                                                tone.word,
                                            )}
                                        >
                                            {look?.label ?? 'NOTICE'}
                                        </span>
                                        <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-500">
                                            {timeOf(notification.created_at)}
                                            {!notification.read && (
                                                <span className="size-2 rounded-full bg-[#16397f]" />
                                            )}
                                        </span>
                                    </span>
                                    {look ? (
                                        <>
                                            <span className="mt-0.5 block text-sm font-semibold text-slate-950">
                                                {look.title}
                                            </span>
                                            <span className="mt-px block text-[13px] leading-4.5 text-slate-600">
                                                {look.text}
                                            </span>
                                            <span
                                                className={cn(
                                                    LINE_BUTTON,
                                                    'mt-1.75 h-7 px-2.5 text-[12.5px]',
                                                )}
                                            >
                                                {look.button}
                                                <ArrowRight size={13} />
                                            </span>
                                        </>
                                    ) : (
                                        <span className="mt-0.5 block">
                                            {fallback(notification.data)}
                                        </span>
                                    )}
                                </span>
                            </DropdownMenuItem>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
