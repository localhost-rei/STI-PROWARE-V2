/*
 * Money, dates and quantities written the same way as on the PROWARE
 * website. PROWARE stores money in centavos (₱350.00 = 35000).
 */

/** 35000 -> "₱350.00", written by hand so it works on every phone. */
export function formatPeso(centavos: number | null): string {
    if (centavos === null) {
        return '—';
    }

    const [whole, cents] = (centavos / 100).toFixed(2).split('.');

    return `₱${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * How long a slip has waited for payment, by calendar day on this phone,
 * like the website's: "waiting 1 day", "waiting 3 days", or "came in today".
 */
export function waitingText(since: string | null, now: Date = new Date()): string {
    if (!since) {
        return '';
    }

    const placed = since.length > 10 ? new Date(since) : new Date(`${since}T00:00:00`);
    const days = Math.max(
        0,
        Math.round(
            (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
                new Date(placed.getFullYear(), placed.getMonth(), placed.getDate()).getTime()) /
                86_400_000,
        ),
    );

    return days === 0 ? 'came in today' : `waiting ${days} ${days === 1 ? 'day' : 'days'}`;
}

/** "2026-12-23T16:32:00+08:00" -> "4:32 PM", in the phone's time. */
export function formatClock(value: string | null): string {
    if (!value) {
        return '';
    }

    const date = new Date(value);

    return `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** "2026-10-06" (or a longer value starting with it) -> "Oct 6, 2026". */
export function formatDate(value: string | null): string {
    if (!value) {
        return '—';
    }

    const [year, month, day] = value.slice(0, 10).split('-').map(Number);

    return `${MONTHS[month - 1]} ${day}, ${year}`;
}

/**
 * How long ago a notice came, in the phone's time: "Just now", "10 min ago",
 * "2 h ago" (today), "Yesterday, 3:42 PM", "Dec 18, 1:19 PM", and the year
 * when it is not this year.
 */
export function formatWhen(value: string | null, now: Date = new Date()): string {
    if (!value) {
        return '';
    }

    const date = new Date(value);
    const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    const clock = `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    if (minutes < 1) {
        return 'Just now';
    }

    if (minutes < 60) {
        return `${minutes} min ago`;
    }

    if (date.getTime() >= startOfToday) {
        return `${Math.floor(minutes / 60)} h ago`;
    }

    if (date.getTime() >= startOfToday - 86400000) {
        return `Yesterday, ${clock}`;
    }

    return `${MONTHS[date.getMonth()]} ${date.getDate()}${date.getFullYear() === now.getFullYear() ? '' : `, ${date.getFullYear()}`}, ${clock}`;
}

/** An ISO moment -> "Oct 6, 2026, 2:05 PM" in the phone's time. */
export function formatDateTime(value: string | null): string {
    if (!value) {
        return '—';
    }

    const date = new Date(value);
    const hours = date.getHours() % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, '0');

    return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}, ${hours}:${minutes} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
}

/**
 * How close a due date ("2026-10-07") is, by calendar day on this phone,
 * for the date colors used across PROWARE: red overdue, amber today, blue
 * later.
 */
export function dueDateTier(value: string): 'overdue' | 'today' | 'later' {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    const due = new Date(year, month - 1, day).getTime();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return due < today ? 'overdue' : due === today ? 'today' : 'later';
}

/** "Pack" -> "Packs", "Box" -> "Boxes". */
function plural(name: string): string {
    return /(s|x|z|ch|sh)$/i.test(name) ? `${name}es` : `${name}s`;
}

/** The unit word alone: "pc", "pcs", "Pack", "Packs". */
export function unitWord(quantity: number, unitName: string): string {
    if (unitName === 'Piece') {
        return quantity === 1 ? 'pc' : 'pcs';
    }

    return quantity === 1 ? unitName : plural(unitName);
}

/** "1 pc", "450 pcs", "2 Packs". */
export function formatUnits(quantity: number, unitName: string): string {
    return `${quantity.toLocaleString('en-PH')} ${unitWord(quantity, unitName)}`;
}

/**
 * A product's sizes or colors counted by its option's name: "1 size",
 * "2 colors"; "3 variants" when it has several options (Size + Color).
 */
export function countOptions(count: number, optionName: string | null | undefined): string {
    const word = optionName ?? 'variant';

    return `${count.toLocaleString('en-PH')} ${count === 1 ? word : `${word}s`}`;
}

/** "2 Boxes × 12 = 24 pcs", or "24 pcs" when sent by the piece (as on the website). */
export function formatConversion(units: number, unitName: string, piecesPerUnit: number): string {
    const pieces = formatUnits(units * piecesPerUnit, 'Piece');

    return piecesPerUnit === 1 ? pieces : `${formatUnits(units, unitName)} × ${piecesPerUnit.toLocaleString('en-PH')} = ${pieces}`;
}

/** "2026-10-04" for a day on this phone. */
export function isoDate(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${date.getFullYear()}-${month}-${day}`;
}

/** A number of payments in words: "1 payment", "3 payments". */
export function receiptCount(count: number): string {
    return `${count} ${count === 1 ? 'payment' : 'payments'}`;
}

/**
 * How the cashier names a payment: its OR# ("OR# 0012345"), or the old
 * receipt number for one recorded before OR#s were typed (25 Nov 2026).
 */
export function paymentReference(row: { or_number?: string | null; receipt_number: string | null }): string {
    return row.or_number ? `OR# ${row.or_number}` : (row.receipt_number ?? '—');
}

/** The first and last word's first letters ("Juan Dela Cruz" becomes "JC", "Cashier 1" becomes "C1"). */
export function initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
        return '';
    }

    return (words.length === 1 ? words[0].charAt(0) : words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
}
