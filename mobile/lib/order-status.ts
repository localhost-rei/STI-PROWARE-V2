import type { StudentOrder } from '@/lib/types';

/** The short status words and V1 colors: amber waiting, blue paid, green released, red cancelled. */
export function orderStatus(order: Pick<StudentOrder, 'status'> & { expired?: boolean }): { text: string; box: string; word: string } {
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
