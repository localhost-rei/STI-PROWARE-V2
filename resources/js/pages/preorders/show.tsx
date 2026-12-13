import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    CalendarClock,
    CalendarDays,
    Package,
    Users,
} from 'lucide-react';
import { useState } from 'react';
import PreorderController from '@/actions/App/Http/Controllers/PreorderController';
import {
    BOX,
    Cards,
    ExportButton,
    FigureCard,
    LINE_BUTTON,
    PageTop,
} from '@/components/new-look';
import Pagination from '@/components/pagination';
import PreorderCloseDateDialog from '@/components/preorder-close-date-dialog';
import PreorderStageBadge, {
    PreorderOutcome,
} from '@/components/preorder-stage-badge';
import {
    BODY_ROW,
    HEAD_ROW,
    OnePageCount,
    ReportTable,
} from '@/components/report-parts';
import { formatDateOrdered, formatDateTime } from '@/lib/format';
import { formatUnits } from '@/lib/units';
import { cn } from '@/lib/utils';
import type { Paginated, PreorderProductSummary, PreorderRow } from '@/types';

/**
 * Who preordered one product (the new look, 13 Dec 2026, from the approved
 * picture): four cards (buyers, pieces, close date, the first day to pay),
 * the pieces per size or color, and every buyer, newest first.
 */
export default function PreorderShow({
    product,
    preorders,
    today,
}: {
    product: PreorderProductSummary;
    preorders: Paginated<PreorderRow>;
    today: string;
}) {
    const [changing, setChanging] = useState(false);
    const arrived = product.stage === 'arrived';
    const canChange =
        product.status === 'preorder' || product.stage === 'sold_out';
    const oneSize =
        product.variants.length === 1 && product.variants[0].label === null;
    const daysLeft =
        product.preorders_close_on === null
            ? null
            : Math.round(
                  (new Date(
                      `${product.preorders_close_on}T00:00:00`,
                  ).getTime() -
                      new Date(`${today}T00:00:00`).getTime()) /
                      86_400_000,
              );

    return (
        <>
            <Head title={`Preorders · ${product.name}`} />

            <div className="space-y-3.5">
                <PageTop title={product.name}>
                    <div className="flex flex-wrap items-center gap-2">
                        <PreorderStageBadge stage={product.stage} />
                        {!arrived && product.pieces_total > 0 && (
                            <ExportButton
                                href={
                                    PreorderController.export({
                                        query: { product: product.id },
                                    }).url
                                }
                                nothing={null}
                                testId="export-product"
                            />
                        )}
                        {canChange && (
                            <button
                                type="button"
                                data-test="change-dates"
                                onClick={() => setChanging(true)}
                                className={cn(
                                    LINE_BUTTON,
                                    'h-9 px-3.75 text-sm',
                                )}
                            >
                                <CalendarDays size={16} />
                                Change Dates
                            </button>
                        )}
                        <Link
                            href={PreorderController.index()}
                            data-test="back-to-preorders"
                            className={cn(LINE_BUTTON, 'h-9 px-3.75 text-sm')}
                        >
                            <ArrowLeft size={16} />
                            Back to Preorders
                        </Link>
                    </div>
                </PageTop>

                <Cards>
                    <FigureCard
                        label="Buyers"
                        value={product.students_count.toLocaleString('en-PH')}
                        detail={
                            arrived
                                ? 'who preordered it'
                                : 'with a preorder for it'
                        }
                        icon={Users}
                        testId="card-buyers"
                    />
                    <FigureCard
                        label={arrived ? 'Arrived for Them' : 'Preordered'}
                        value={formatUnits(product.pieces_total, 'Piece')}
                        detail={
                            arrived
                                ? `notified ${formatDateOrdered(product.arrived_at)}`
                                : `${product.paid_pieces} paid, order for the paid ones`
                        }
                        icon={Package}
                        testId="card-pieces"
                    />
                    <FigureCard
                        label="Preorders Close"
                        value={
                            product.preorders_close_on
                                ? formatDateOrdered(product.preorders_close_on)
                                : 'No date'
                        }
                        detail={
                            !product.accepts_preorders
                                ? 'closed'
                                : daysLeft === null
                                  ? 'no close date yet'
                                  : daysLeft <= 0
                                    ? 'last day today'
                                    : daysLeft === 1
                                      ? 'closes tomorrow'
                                      : `closes in ${daysLeft} days`
                        }
                        icon={CalendarClock}
                        testId="card-close"
                    />
                    <FigureCard
                        label="Buyers Pay From"
                        value={
                            product.preorder_pay_from
                                ? formatDateOrdered(product.preorder_pay_from)
                                : 'Not set'
                        }
                        detail={
                            product.preorder_pay_from
                                ? 'at the cashier, up to the close date'
                                : 'set the dates so buyers can pay'
                        }
                        icon={CalendarDays}
                        testId="card-pay-from"
                    />
                </Cards>

                <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
                    <section className={cn(BOX, 'overflow-hidden')}>
                        <h2 className="px-4.5 py-3.5 text-[15px] font-semibold">
                            Per size / color
                        </h2>
                        {oneSize ? (
                            <p className="border-t border-slate-200 px-4.5 py-3.5 text-sm">
                                One size ·{' '}
                                {formatUnits(product.pieces_total, 'Piece')} ·{' '}
                                {product.paid_pieces} paid
                            </p>
                        ) : (
                            <ReportTable minWidth="min-w-0">
                                <thead>
                                    <tr className={HEAD_ROW}>
                                        <th>Size / Color</th>
                                        <th className="text-right">Buyers</th>
                                        <th className="text-right">Pieces</th>
                                        <th className="text-right">Paid</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {product.variants.map((variant) => (
                                        <tr
                                            key={variant.id}
                                            className={BODY_ROW}
                                        >
                                            <td className="font-semibold">
                                                {variant.label}
                                            </td>
                                            <td className="text-right">
                                                {variant.students}
                                            </td>
                                            <td
                                                className={cn(
                                                    'text-right whitespace-nowrap',
                                                    variant.pieces > 0
                                                        ? 'font-semibold'
                                                        : 'text-slate-400',
                                                )}
                                            >
                                                {formatUnits(
                                                    variant.pieces,
                                                    'Piece',
                                                )}
                                            </td>
                                            <td className="text-right text-green-700">
                                                {variant.paid_pieces}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr
                                        className={cn(
                                            BODY_ROW,
                                            'bg-slate-50 font-semibold',
                                        )}
                                    >
                                        <td>Total</td>
                                        <td className="text-right">
                                            {product.students_count}
                                        </td>
                                        <td className="text-right whitespace-nowrap">
                                            {formatUnits(
                                                product.pieces_total,
                                                'Piece',
                                            )}
                                        </td>
                                        <td className="text-right text-green-700">
                                            {product.paid_pieces}
                                        </td>
                                    </tr>
                                </tfoot>
                            </ReportTable>
                        )}
                    </section>

                    <section className={cn(BOX, 'overflow-hidden')}>
                        <h2 className="px-4.5 py-3.5 text-[15px] font-semibold">
                            Buyers{' '}
                            <span className="text-[13px] font-normal text-slate-500">
                                ·{' '}
                                {arrived
                                    ? 'newest first. Preorders cancelled before the pieces arrived are not listed.'
                                    : 'newest first. Cancelled preorders are not listed.'}
                            </span>
                        </h2>
                        {preorders.data.length === 0 ? (
                            <p className="border-t border-slate-200 px-6 py-12 text-center text-sm text-slate-500">
                                No buyer has preordered it yet.
                            </p>
                        ) : (
                            <ReportTable minWidth="min-w-150">
                                <thead>
                                    <tr className={HEAD_ROW}>
                                        <th>Buyer</th>
                                        <th>Size / Color</th>
                                        <th className="text-right">How Many</th>
                                        <th>Preordered On</th>
                                        {arrived && <th>What Happened</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {preorders.data.map((preorder) => (
                                        <tr
                                            key={preorder.id}
                                            data-test="buyer-row"
                                            className={BODY_ROW}
                                        >
                                            <td>
                                                <span className="block font-semibold">
                                                    {preorder.student_name}
                                                </span>
                                                <span className="block text-[13px] text-slate-500">
                                                    {preorder.student_email}
                                                </span>
                                            </td>
                                            <td>
                                                {preorder.variant_label ??
                                                    'One size'}
                                            </td>
                                            <td className="text-right font-semibold whitespace-nowrap">
                                                {formatUnits(
                                                    preorder.quantity,
                                                    'Piece',
                                                )}
                                            </td>
                                            <td className="whitespace-nowrap">
                                                {formatDateTime(
                                                    preorder.created_at,
                                                )}
                                            </td>
                                            {arrived && (
                                                <td>
                                                    <PreorderOutcome
                                                        preorder={preorder}
                                                    />
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </ReportTable>
                        )}
                        <OnePageCount rows={preorders} itemName="preorders" />
                        <Pagination
                            pagination={preorders}
                            itemName="preorders"
                        />
                    </section>
                </div>
            </div>

            <PreorderCloseDateDialog
                product={changing ? product : null}
                today={today}
                onClose={() => setChanging(false)}
            />
        </>
    );
}

PreorderShow.layout = { newLook: true };
