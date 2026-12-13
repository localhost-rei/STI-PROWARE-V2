import { StatusTag } from '@/components/new-look';
import type { StatusTone } from '@/components/new-look';
import { formatDateOrdered } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
    PreorderProductSummary,
    PreorderRow,
    PreorderStage,
} from '@/types';

/** V1's colours: amber needs action, blue in progress, green good news. */
const stages: Record<PreorderStage, { label: string; tone: StatusTone }> = {
    sold_out: { label: 'Back Order', tone: 'amber' },
    open: { label: 'Taking Preorders', tone: 'blue' },
    to_order: { label: 'To Order', tone: 'amber' },
    arrived: { label: 'Arrived', tone: 'green' },
};

/** "Back Order", "Taking Preorders", "To Order" or "Arrived", as a tag with a coloured dot. */
export default function PreorderStageBadge({
    stage,
}: {
    stage: PreorderStage;
}) {
    return (
        <StatusTag tone={stages[stage].tone} testId="preorder-stage">
            {stages[stage].label}
        </StatusTag>
    );
}

/**
 * What became of one buyer's preorder, in V1's colours: still waiting
 * (blue), paid and ready to pick up or ordered and in which order (green),
 * an old hold that ended or pieces given up (grey, red).
 */
export function PreorderOutcome({ preorder }: { preorder: PreorderRow }) {
    const outcome: { text: string; className: string } = (() => {
        switch (preorder.status) {
            case 'active':
                return { text: 'Waiting', className: 'text-blue-700' };
            case 'held':
                return {
                    text: 'Paid · ready to pick up',
                    className: 'text-green-700',
                };
            case 'ordered':
                return {
                    text: preorder.order_number
                        ? `Ordered · ${preorder.order_number}`
                        : 'Ordered',
                    className: 'text-green-700',
                };
            case 'arrived':
                return { text: 'Notified', className: 'text-green-700' };
            case 'hold_ended':
                return {
                    text: 'Hold ended · not ordered in 24 hours',
                    className: 'text-slate-500',
                };
            case 'gave_up':
                return {
                    text: 'Gave up the pieces',
                    className: 'text-red-700',
                };
            default:
                return {
                    text: preorder.status_label,
                    className: 'text-slate-500',
                };
        }
    })();

    return (
        <span className={cn('text-[13px] font-medium', outcome.className)}>
            {outcome.text}
        </span>
    );
}

/**
 * The date that matters for the stage, in V1's date colours: when preorders
 * close (amber on the last day, blue later), when they closed, when the
 * buyers were told it arrived, or that sizes are out of stock. Stacked: the
 * words over the date (the list); otherwise on one line (a window's top).
 */
export function PreorderWhen({
    product,
    today,
    stacked = false,
}: {
    product: Pick<
        PreorderProductSummary,
        'stage' | 'preorders_close_on' | 'arrived_at'
    >;
    today: string;
    stacked?: boolean;
}) {
    const parts = ((): [string, string, string | null] => {
        if (product.stage === 'sold_out') {
            return ['Sizes out of stock', 'text-red-700', null];
        }

        if (product.stage === 'arrived') {
            return [
                'Buyers notified',
                'text-green-700',
                formatDateOrdered(product.arrived_at),
            ];
        }

        if (product.preorders_close_on === null) {
            return ['No close date', 'text-slate-500', null];
        }

        const date = formatDateOrdered(product.preorders_close_on);

        if (product.stage === 'to_order') {
            return ['Closed', 'text-amber-700', date];
        }

        const days = Math.round(
            (new Date(`${product.preorders_close_on}T00:00:00`).getTime() -
                new Date(`${today}T00:00:00`).getTime()) /
                86_400_000,
        );

        return [
            days === 0
                ? 'Last day today'
                : days === 1
                  ? 'Closes tomorrow'
                  : `Closes in ${days} days`,
            days === 0 ? 'text-amber-700' : 'text-blue-700',
            date,
        ];
    })();
    const [words, tone, date] = parts;

    if (stacked) {
        return (
            <>
                <span className={cn('block font-medium', tone)}>{words}</span>
                {date && (
                    <span className="block text-[13px] text-slate-500">
                        {date}
                    </span>
                )}
            </>
        );
    }

    return (
        <span>
            <span className={cn('font-medium', tone)}>{words}</span>
            {date && <span className="text-slate-500"> · {date}</span>}
        </span>
    );
}
