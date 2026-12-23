import type { PaymentFilters } from '@/lib/types';

/**
 * The period helpers of Payment History and Collections on the phone: the
 * days checked before they are used (the server checks them again), the
 * filters a link carries, and the query the server reads. The chips and the
 * Choose Dates sheet are in PaymentFilterParts.
 */
const PERIODS: { value: PaymentFilters['period']; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This week' },
    { value: 'month', label: 'This month' },
    { value: 'custom', label: 'Custom' },
];

/** Today as "YYYY-MM-DD" on this phone. */
export function todayIso(): string {
    const now = new Date();

    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** A real calendar day written as YYYY-MM-DD (not 2026-02-30). */
export function isRealDay(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);

    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/**
 * What is wrong with typed From / To days, or null: a real day, not after
 * today, To not before From, at most one year (the server checks again).
 */
export function datesProblem(from: string, to: string): string | null {
    const today = todayIso();

    return !isRealDay(from)
        ? 'Enter the "From" date as YYYY-MM-DD, e.g. 2026-11-01.'
        : !isRealDay(to)
          ? 'Enter the "To" date as YYYY-MM-DD, e.g. 2026-11-30.'
          : from > today
            ? 'The "From" date cannot be after today.'
            : to > today
              ? 'The "To" date cannot be after today.'
              : to < from
                ? 'The "To" date cannot be before the "From" date.'
                : (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 + 1 > 366
                  ? 'Choose a period of at most one year.'
                  : null;
}

/** The filters a card sent to Payment History; anything unknown is left out. */
export function filtersFromLink(
    start: PaymentFilters,
    params: { period?: string | string[]; date_from?: string | string[]; date_to?: string | string[]; method?: string | string[]; status?: string | string[] },
): PaymentFilters {
    const read = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));
    const period = read(params.period);
    const method = read(params.method);
    const status = read(params.status);
    const custom = period === 'custom' && isRealDay(read(params.date_from)) && isRealDay(read(params.date_to));

    return {
        ...start,
        period: (period === 'all' || PERIODS.some((option) => option.value === period)) && (period !== 'custom' || custom) ? (period as PaymentFilters['period']) : start.period,
        date_from: custom ? read(params.date_from) : '',
        date_to: custom ? read(params.date_to) : '',
        method: method === 'cash' || method === 'gcash' ? method : '',
        status: status === 'paid' || status === 'void' ? status : '',
    };
}

/** The filters as the address query the server reads. */
export function paymentQuery(filters: PaymentFilters, page = 1): string {
    const query = new URLSearchParams({ period: filters.period });

    if (filters.period === 'custom') {
        query.set('date_from', filters.date_from);
        query.set('date_to', filters.date_to);
    }

    for (const key of ['method', 'type', 'status', 'search'] as const) {
        if (filters[key] !== '') {
            query.set(key, filters[key]);
        }
    }

    query.set('group', filters.group);
    query.set('page', String(page));

    return query.toString();
}
