import { confirm } from '@/lib/confirm';
import type { SpecialistOrder } from '@/lib/types';

/**
 * "Release PW-0042 to Juan Dela Cruz?": the items leave the stock and a
 * release is final, so the Specialist answers first, like the website.
 * Asked by the scan result and the order page.
 */
export function confirmRelease(order: SpecialistOrder, onRelease: () => void): void {
    // What was paid for (a line short at payment is not handed over).
    const pieces = order.items.reduce((sum, item) => sum + (item.quantity - item.quantity_short) * item.pieces_per_unit, 0);
    const piecesText = `${pieces} ${pieces === 1 ? 'pc' : 'pcs'}`;
    const first = order.items[0];
    const what =
        order.items.length === 1 && first
            ? `${piecesText} of ${first.product_name}${first.variant_label ? ` (${first.variant_label})` : ''}`
            : `${order.items.length} items (${piecesText})`;

    void confirm({
        title: `Release ${order.number} to ${order.student_name}?`,
        message: `${what}. This cannot be undone.`,
        cancelLabel: 'Check again',
        confirmLabel: 'Release',
    }).then((yes) => yes && onRelease());
}