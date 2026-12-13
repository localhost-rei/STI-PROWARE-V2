import { CircleAlert, Eye, LoaderCircle, RotateCw, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import ChooseDates from '@/components/choose-dates';
import { LINE_BUTTON, SOLID_BUTTON, Tabs } from '@/components/new-look';
import { TableScroll } from '@/components/panel';
import { reportPeriods } from '@/components/report-period-bar';
import type { ReportPeriod } from '@/components/report-period-bar';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatDateOrdered, formatPeso } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Paginated } from '@/types';

/*
 * The parts the four report pages share in the new look (13 Dec 2026, from
 * the approved pictures): the period row, the tables, the View button, the
 * pop-up window and its facts, and the notes above a list.
 */

/** The headings of a report table. */
export const HEAD_ROW =
    'text-left text-[13px] text-slate-500 [&>th]:px-3 [&>th]:py-2.25 [&>th]:font-medium [&>th]:whitespace-nowrap 2xl:[&>th]:px-3.5 [&>th:first-child]:pl-4.5 [&>th:last-child]:pr-4.5';

/** One row of a report table; a click opens it. */
export const BODY_ROW =
    'border-t border-slate-200 transition [&>td]:px-3 [&>td]:py-2.25 2xl:[&>td]:px-3.5 [&>td:first-child]:pl-4.5 [&>td:last-child]:pr-4.5';

export const CLICKABLE_ROW = cn(BODY_ROW, 'cursor-pointer hover:bg-slate-50');

/** The table of a report, with View pinned on the right on a small screen. */
export function ReportTable({
    minWidth = 'min-w-200',
    children,
}: {
    minWidth?: string;
    children: ReactNode;
}) {
    return (
        <TableScroll
            stickyActions
            className="max-h-none [&_tbody_td:last-child]:shadow-none [&_tbody_tr:hover_td:last-child]:bg-slate-50 [&_thead_th]:shadow-none"
        >
            <table className={cn('w-full text-sm tabular-nums', minWidth)}>
                {children}
            </table>
        </TableScroll>
    );
}

/** The dark View button at the end of a row. */
export function ViewButton({
    label,
    onClick,
}: {
    /** What it opens, for screen readers. */
    label: string;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={(event) => {
                event.stopPropagation();
                onClick();
            }}
            aria-label={`View ${label}`}
            className={cn(SOLID_BUTTON, 'h-8 px-3 text-[13px]')}
        >
            <Eye size={14} />
            <span className="hidden sm:inline">View</span>
        </button>
    );
}

/** A product's name, with its variants and Item Code under it. */
export function ProductCell({
    name,
    variants,
    code,
}: {
    name: string;
    variants?: number;
    code?: string | null;
}) {
    const under = [
        variants === undefined
            ? null
            : `${variants} ${variants === 1 ? 'variant' : 'variants'}`,
        code,
    ].filter(Boolean);

    return (
        <>
            <span className="block min-w-36 font-semibold">{name}</span>
            {under.length > 0 && (
                <span className="block text-[13px] whitespace-nowrap text-slate-500">
                    {under.join(' · ')}
                </span>
            )}
        </>
    );
}

/** Gross profit: green, red when it is a loss, a dash without a cost. */
export function profitClass(centavos: number | null): string {
    return centavos === null
        ? 'text-slate-400'
        : centavos < 0
          ? 'text-red-700'
          : 'text-green-700';
}

/** "₱1,200.00", or a dash without a cost. */
export function money(centavos: number | null): string {
    return centavos === null ? '—' : formatPeso(centavos);
}

/** A grey dash for nothing. */
export function Dash() {
    return <span className="text-slate-300">—</span>;
}

/** One small grey line about the list. */
export function ListNote({ children }: { children: ReactNode }) {
    return (
        <p className="border-b border-slate-200 px-4.5 py-2.5 text-[13px] text-slate-500">
            {children}
        </p>
    );
}

/** The list shows a part only: what it is, and a button to show all again. */
export function FilterLine({
    icon: Icon,
    tone,
    text,
    button,
    onClick,
}: {
    icon: LucideIcon;
    tone: 'red' | 'amber';
    text: string;
    button: string;
    onClick: () => void;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4.5 py-2">
            <p
                className={cn(
                    'flex items-center gap-2 text-sm font-medium',
                    tone === 'red' ? 'text-red-700' : 'text-amber-700',
                )}
            >
                <Icon size={16} className="shrink-0" />
                {text}
            </p>
            <button
                type="button"
                data-test="show-all"
                onClick={onClick}
                className={cn(LINE_BUTTON, 'h-8 px-3 text-[13px]')}
            >
                {button}
            </button>
        </div>
    );
}

/**
 * "Showing 1 to 9 of 9 products" when everything fits on one page (the page
 * buttons show it otherwise).
 */
export function OnePageCount<T>({
    rows,
    itemName,
}: {
    rows: Paginated<T>;
    itemName: string;
}) {
    if (rows.last_page > 1 || rows.total === 0) {
        return null;
    }

    return (
        <p className="border-t border-slate-200 px-4.5 py-2.75 text-sm text-slate-500">
            Showing {rows.from ?? 0} to {rows.to ?? 0} of {rows.total}{' '}
            {itemName}
        </p>
    );
}

/** The period of a report: Today … All Time, or the days chosen. */
export function PeriodPicker({
    filters,
    onChange,
}: {
    filters: ReportPeriod;
    onChange: (next: Partial<ReportPeriod>) => void;
}) {
    return (
        <div className="relative flex max-w-full flex-wrap items-center gap-2">
            <Tabs
                label="Period"
                options={reportPeriods}
                value={filters.period === 'custom' ? null : filters.period}
                testId="period"
                onChange={(period) => onChange({ period })}
            />
            <ChooseDates filters={filters} maxDays={null} onChange={onChange} />
        </div>
    );
}

/** "Sep 29, 2026 to Dec 13, 2026", or one day. */
export function periodText(filters: ReportPeriod): string {
    return filters.date_from === filters.date_to
        ? formatDateOrdered(filters.date_from)
        : `${formatDateOrdered(filters.date_from)} to ${formatDateOrdered(filters.date_to)}`;
}

/**
 * A report's pop-up window: an icon, the title (with a status tag) and a
 * line under it, the facts in one row, the body, and the buttons at the
 * bottom. While it loads, or when it could not be loaded, it says so.
 */
export function ReportWindow({
    open,
    onClose,
    icon: Icon,
    title,
    tag,
    description,
    size = 'sm:max-w-4xl',
    state = 'ready',
    onRetry,
    facts,
    buttons,
    children,
}: {
    open: boolean;
    onClose: () => void;
    icon: LucideIcon;
    title: ReactNode;
    tag?: ReactNode;
    description: ReactNode;
    size?: string;
    /** Loading, could not be loaded, or ready. */
    state?: 'loading' | 'failed' | 'ready';
    onRetry?: () => void;
    facts?: [string, ReactNode][];
    /** More buttons beside Close. */
    buttons?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent
                className={cn(
                    'flex max-h-[94vh] flex-col gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 [&>button:last-child]:hidden',
                    size,
                )}
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4.5">
                    <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                            <Icon size={21} />
                        </span>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <DialogTitle className="text-lg font-semibold break-words">
                                    {title}
                                </DialogTitle>
                                {tag}
                            </div>
                            <DialogDescription className="text-sm text-slate-500">
                                {description}
                            </DialogDescription>
                        </div>
                    </div>
                    <DialogClose className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                        <X size={20} />
                        <span className="sr-only">Close</span>
                    </DialogClose>
                </div>

                <div className="min-h-0 overflow-y-auto">
                    {state === 'loading' ? (
                        <div
                            role="status"
                            className="flex items-center justify-center gap-2 px-6 py-16 text-sm text-slate-500"
                        >
                            <LoaderCircle size={18} className="animate-spin" />
                            Loading…
                        </div>
                    ) : state === 'failed' ? (
                        <div role="alert" className="px-6 py-14 text-center">
                            <CircleAlert
                                size={32}
                                className="mx-auto text-red-500"
                            />
                            <p className="mt-3 text-base font-semibold">
                                The details could not be loaded
                            </p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                                Check your internet connection and try again.
                            </p>
                            {onRetry && (
                                <button
                                    type="button"
                                    data-test="try-again"
                                    onClick={onRetry}
                                    className={cn(
                                        LINE_BUTTON,
                                        'mt-4 h-9 px-3.75 text-sm',
                                    )}
                                >
                                    <RotateCw size={15} />
                                    Try again
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {facts && facts.length > 0 && (
                                <WindowFacts facts={facts} />
                            )}
                            {children}
                        </>
                    )}
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-6 py-3.5">
                    <DialogClose
                        className={cn(LINE_BUTTON, 'h-9.5 px-4 text-sm')}
                    >
                        Close
                    </DialogClose>
                    {state === 'ready' && buttons}
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** The key facts in one row across the top of a window. */
export function WindowFacts({ facts }: { facts: [string, ReactNode][] }) {
    return (
        <dl
            className={cn(
                'grid grid-cols-2 border-b border-slate-200 max-sm:[&>div:nth-child(n+3)]:border-t',
                facts.length === 3
                    ? 'sm:grid-cols-3'
                    : facts.length >= 4
                      ? 'sm:grid-cols-4'
                      : '',
            )}
        >
            {facts.map(([label, value], index) => (
                <div
                    key={label}
                    className={cn(
                        'min-w-0 border-slate-200 px-4.5 py-2.75 sm:first:pl-6',
                        index > 0 && 'sm:border-l',
                        index % 2 === 1 && 'max-sm:border-l',
                    )}
                >
                    <dt className="text-[13px] text-slate-500">{label}</dt>
                    <dd className="text-base leading-6 font-semibold break-words">
                        {value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** A small title over a part of a window. */
export function WindowLabel({ children }: { children: ReactNode }) {
    return (
        <h3 className="px-6 pt-3.5 pb-2 text-sm font-semibold">{children}</h3>
    );
}

/** Label and value lines down a window. */
export function WindowList({ rows }: { rows: [string, ReactNode][] }) {
    return (
        <dl className="px-6 py-1.5 text-sm">
            {rows.map(([label, value], index) => (
                <div
                    key={label}
                    className={cn(
                        'flex items-start justify-between gap-5 py-2.25',
                        index > 0 && 'border-t border-slate-100',
                    )}
                >
                    <dt className="shrink-0 text-slate-500">{label}</dt>
                    <dd className="text-right font-semibold break-words">
                        {value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** A table inside a window, its first and last columns lined up with the window's edges. */
export function WindowTable({
    minWidth = 'min-w-160',
    children,
}: {
    minWidth?: string;
    children: ReactNode;
}) {
    return (
        <div className="overflow-x-auto">
            <table
                className={cn(
                    'w-full text-sm tabular-nums [&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6',
                    minWidth,
                )}
            >
                {children}
            </table>
        </div>
    );
}

/** The headings of a table in a window. */
export const WINDOW_HEAD =
    'bg-slate-50 text-left text-[13px] text-slate-500 [&>th]:px-3.5 [&>th]:py-2.25 [&>th]:font-medium [&>th]:whitespace-nowrap';

/** A row of a table in a window. */
export const WINDOW_ROW =
    'border-t border-slate-200 align-top [&>td]:px-3.5 [&>td]:py-2.25';
