import { Head, router, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    CalendarClock,
    Download,
    ImageIcon,
    PackageCheck,
    PackageSearch,
    Search,
    SearchX,
    ShoppingCart,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import PreorderController from '@/actions/App/Http/Controllers/PreorderController';
import InputError from '@/components/input-error';
import {
    BOX,
    Cards,
    ExportButton,
    FigureCard,
    LINE_BUTTON,
    NothingHere,
    PageTop,
    SearchBar,
    SOLID_BUTTON,
} from '@/components/new-look';
import NotRestockedDialog from '@/components/not-restocked-dialog';
import type { NotRestockedTarget } from '@/components/not-restocked-dialog';
import Pagination from '@/components/pagination';
import PreorderCloseDateDialog from '@/components/preorder-close-date-dialog';
import type { CloseDateTarget } from '@/components/preorder-close-date-dialog';
import PreorderDetailsDialog from '@/components/preorder-details-dialog';
import PreorderStageBadge, {
    PreorderWhen,
} from '@/components/preorder-stage-badge';
import {
    CLICKABLE_ROW,
    HEAD_ROW,
    OnePageCount,
    ReportTable,
    ViewButton,
} from '@/components/report-parts';
import { formatUnits } from '@/lib/units';
import { cn, isSameSearch } from '@/lib/utils';
import type {
    Paginated,
    PreorderDetails,
    PreorderProductSummary,
    PreorderStage,
    PreorderStageNumbers,
} from '@/types';

type Stage = 'all' | PreorderStage;

/** The cards, which choose the list; the chosen one clicked again shows All. */
const cards: {
    value: PreorderStage;
    label: string;
    detail: string;
    icon: LucideIcon;
    valueText: (summary: Record<PreorderStage, PreorderStageNumbers>) => string;
}[] = [
    {
        value: 'to_order',
        label: 'To Order in eStore',
        detail: 'preorders closed, order them',
        icon: ShoppingCart,
        valueText: (summary) => formatUnits(summary.to_order.pieces, 'Piece'),
    },
    {
        value: 'sold_out',
        label: 'Back Orders',
        detail: 'sold-out sizes buyers wait for',
        icon: PackageSearch,
        valueText: (summary) => formatUnits(summary.sold_out.pieces, 'Piece'),
    },
    {
        value: 'open',
        label: 'Taking Preorders',
        detail: 'closing soonest first',
        icon: CalendarClock,
        valueText: (summary) => productCount(summary.open.products),
    },
    {
        value: 'arrived',
        label: 'Arrived',
        detail: 'buyers notified',
        icon: PackageCheck,
        valueText: (summary) => productCount(summary.arrived.products),
    },
];

function productCount(count: number): string {
    return `${count.toLocaleString('en-PH')} ${count === 1 ? 'product' : 'products'}`;
}

/** One line above the table on what it shows. */
const notes: Record<Stage, string> = {
    all: 'Every preorder product: to order and back orders first, then those taking preorders (closing soonest), then arrived.',
    to_order:
        'Preorders closed. Order these pieces in the eStore, then set the product to Available when they arrive.',
    sold_out:
        'Sold-out sizes buyers wait for. They are told when a delivery restocks them.',
    open: 'These can still be preordered. Closing soonest first.',
    arrived:
        'For sale now. The buyers who preordered were notified; nothing is held for them.',
};

/** What an empty list says, card by card. */
const empty: Record<
    PreorderStage,
    { title: string; detail: string; icon: LucideIcon }
> = {
    to_order: {
        title: 'Nothing to order in the eStore',
        detail: 'Products show here when their preorders close.',
        icon: ShoppingCart,
    },
    sold_out: {
        title: 'No back orders',
        detail: 'Buyers can preorder a sold-out size; it shows here until it is restocked.',
        icon: PackageSearch,
    },
    open: {
        title: 'No product is taking preorders',
        detail: 'Set a product to Preorder (with a close date) on its Edit Product page.',
        icon: CalendarClock,
    },
    arrived: {
        title: 'Nothing has arrived yet',
        detail: 'Preorder products show here once they are set to Available.',
        icon: PackageCheck,
    },
};

/**
 * The Specialist's Preorders page (the new look, 13 Dec 2026, from the
 * approved pictures, laid out as Orders): Export to Excel (what to order in
 * the eStore) on top; 4 cards that choose the list (To Order in eStore by
 * default, Back Orders, Taking Preorders, Arrived; the chosen one clicked
 * again shows All); then one box with the search, one line on what the list
 * shows (for Back Orders also Export Back Orders and a line with what waits
 * for stock and how earlier back orders ended), and the table, whose View
 * shows what to order, who preordered, changes the dates or marks a size as
 * not restocked.
 */
export default function PreordersIndex({
    products,
    filters,
    summary,
    backOrders,
    details,
    today,
}: {
    products: Paginated<PreorderProductSummary>;
    filters: { search: string | null; stage: Stage };
    summary: Record<PreorderStage, PreorderStageNumbers>;
    /** Back orders by status (panel revision A2). */
    backOrders: Record<
        'pending' | 'filled' | 'cancelled' | 'not_restocked',
        { label: string; pieces: number; buyers: number; sizes: number }
    >;
    details?: PreorderDetails | null;
    today: string;
}) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [viewing, setViewing] = useState<PreorderProductSummary | null>(null);
    const [detailsFailed, setDetailsFailed] = useState(false);
    const [changing, setChanging] = useState<CloseDateTarget | null>(null);
    const [notRestocking, setNotRestocking] =
        useState<NotRestockedTarget | null>(null);
    const [loading, setLoading] = useState(false);
    const firstRender = useRef(true);
    const piecesToOrder = summary.to_order.pieces + summary.sold_out.pieces;

    const showList = (stage: Stage, term: string) =>
        router.get(
            PreorderController.index().url,
            {
                // To order in eStore is the default, so it stays out of the address.
                ...(stage === 'to_order' ? {} : { stage }),
                ...(term.trim() === '' ? {} : { search: term.trim() }),
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );

    // Search as the Specialist types, after a short pause.
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;

            return;
        }

        if (isSameSearch(search, filters.search)) {
            return;
        }

        const timer = window.setTimeout(
            () => showList(filters.stage, search),
            400,
        );

        return () => window.clearTimeout(timer);
        // Only the typed search starts a new search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    // The window opens at once with the row and fills in when its details
    // arrive; offline or a server error says so, with Try again.
    const openDetails = (product: PreorderProductSummary) => {
        const fail = () => {
            setDetailsFailed(true);

            return false;
        };

        setViewing(product);
        setDetailsFailed(false);
        router.reload({
            data: { details: product.id },
            only: ['details'],
            onHttpException: fail,
            onNetworkError: fail,
        });
    };

    // After a size was marked or allowed again: the open window is refreshed.
    const refreshDetails = () => {
        if (viewing !== null) {
            router.reload({
                data: { details: viewing.id },
                only: ['details', 'products', 'summary', 'backOrders'],
            });
        }
    };

    // Another product's details (from before) count as loading.
    const shownDetails =
        details === null || details?.id === viewing?.id ? details : undefined;

    return (
        <>
            <Head title="Preorders" />

            <div className="space-y-3.5">
                <PageTop title="Preorders">
                    <ExportButton
                        href={PreorderController.export().url}
                        nothing={
                            piecesToOrder > 0 ? null : 'Nothing to order yet.'
                        }
                        testId="export-to-order"
                    />
                </PageTop>

                <Cards>
                    {cards.map((card) => {
                        const active = filters.stage === card.value;

                        return (
                            <FigureCard
                                key={card.value}
                                label={card.label}
                                value={card.valueText(summary)}
                                detail={card.detail}
                                icon={card.icon}
                                active={active}
                                testId={`card-${card.value}`}
                                // The chosen card clicked again shows every product.
                                onClick={() =>
                                    showList(
                                        active ? 'all' : card.value,
                                        search,
                                    )
                                }
                            />
                        );
                    })}
                </Cards>

                <section className={BOX}>
                    <div className="px-4.5 py-3">
                        <SearchBar
                            value={search}
                            onChange={setSearch}
                            loading={loading}
                            found={
                                isSameSearch(search, filters.search)
                                    ? products.total
                                    : null
                            }
                            maxLength={120}
                            placeholder="Search by product name"
                            label="Search by product name"
                        />
                        <InputError message={errors.search} className="mt-2" />
                    </div>

                    <div
                        aria-busy={loading}
                        className={cn(
                            'overflow-hidden rounded-b-[21px] border-t border-slate-200 transition-opacity',
                            loading && 'pointer-events-none opacity-50',
                        )}
                    >
                        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 px-4.5 py-2">
                            <p
                                data-test="list-note"
                                className="text-[13px] text-slate-500"
                            >
                                {notes[filters.stage]}
                            </p>
                            {filters.stage === 'sold_out' && (
                                <a
                                    href={
                                        PreorderController.exportBackOrders()
                                            .url
                                    }
                                    data-test="export-back-orders"
                                    className={cn(
                                        LINE_BUTTON,
                                        'h-8 px-3 text-[13px]',
                                    )}
                                >
                                    <Download size={15} />
                                    Export Back Orders
                                </a>
                            )}
                            {filters.stage === 'all' && (
                                <p className="text-[13px] text-slate-500">
                                    Select a card to see one list only.
                                </p>
                            )}
                        </div>

                        {filters.stage === 'sold_out' && (
                            <BackOrderLine backOrders={backOrders} />
                        )}

                        {products.data.length === 0 ? (
                            filters.search ? (
                                <NothingHere
                                    icon={SearchX}
                                    title="No product found"
                                    detail={
                                        filters.stage === 'all'
                                            ? `Nothing matches "${filters.search}". Try another product name.`
                                            : `Nothing in this list matches "${filters.search}". It may be in another list.`
                                    }
                                >
                                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                                        <button
                                            type="button"
                                            data-test="clear-search"
                                            // Emptying the box searches again by itself.
                                            onClick={() => setSearch('')}
                                            className={cn(
                                                LINE_BUTTON,
                                                'h-9 px-3.75 text-sm',
                                            )}
                                        >
                                            <X size={16} />
                                            Clear search
                                        </button>
                                        {filters.stage !== 'all' && (
                                            <button
                                                type="button"
                                                data-test="search-all"
                                                onClick={() =>
                                                    showList('all', search)
                                                }
                                                className={cn(
                                                    SOLID_BUTTON,
                                                    'h-9 px-3.75 text-sm',
                                                )}
                                            >
                                                <Search size={16} />
                                                Search all preorders
                                            </button>
                                        )}
                                    </div>
                                </NothingHere>
                            ) : filters.stage === 'all' ? (
                                <NothingHere
                                    icon={CalendarClock}
                                    title="No preorder products yet"
                                    detail="Set a product to Preorder (with a close date) on its Edit Product page. It shows under Preorder in the store, and students and STI staff can preorder it."
                                />
                            ) : (
                                <NothingHere
                                    icon={empty[filters.stage].icon}
                                    title={empty[filters.stage].title}
                                    detail={empty[filters.stage].detail}
                                >
                                    <button
                                        type="button"
                                        data-test="show-all"
                                        onClick={() => showList('all', '')}
                                        className={cn(
                                            LINE_BUTTON,
                                            'mt-4 h-9 px-3.75 text-sm',
                                        )}
                                    >
                                        Show all preorders
                                    </button>
                                </NothingHere>
                            )
                        ) : (
                            <ReportTable minWidth="min-w-225">
                                <thead>
                                    <tr className={HEAD_ROW}>
                                        <th>Product</th>
                                        <th>Stage</th>
                                        <th>Date</th>
                                        <th>Per Size / Color</th>
                                        <th className="text-right">Buyers</th>
                                        <th className="text-right">Pieces</th>
                                        <th>
                                            <span className="sr-only">
                                                View
                                            </span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {products.data.map((product) => (
                                        <PreorderTableRow
                                            key={product.id}
                                            product={product}
                                            today={today}
                                            onView={() => openDetails(product)}
                                        />
                                    ))}
                                </tbody>
                            </ReportTable>
                        )}
                        <OnePageCount rows={products} itemName="products" />
                        <Pagination pagination={products} itemName="products" />
                    </div>
                </section>
            </div>

            <PreorderDetailsDialog
                product={viewing}
                details={shownDetails}
                failed={detailsFailed}
                today={today}
                onRetry={() => viewing && openDetails(viewing)}
                onClose={() => setViewing(null)}
                onChangeDate={(product) => {
                    setViewing(null);
                    setChanging(product);
                }}
                onMarkNotRestocked={setNotRestocking}
                onChanged={refreshDetails}
            />

            <PreorderCloseDateDialog
                product={changing}
                today={today}
                onClose={() => setChanging(null)}
            />

            <NotRestockedDialog
                target={notRestocking}
                onClose={() => setNotRestocking(null)}
                onDone={() => {
                    setNotRestocking(null);
                    refreshDetails();
                }}
            />
        </>
    );
}

PreordersIndex.layout = { newLook: true };

/**
 * Back Orders only (panel revision A2): what waits for stock now, then how
 * earlier back orders ended.
 */
function BackOrderLine({
    backOrders,
}: {
    backOrders: Record<
        'pending' | 'filled' | 'cancelled' | 'not_restocked',
        { pieces: number; buyers: number; sizes: number }
    >;
}) {
    const ended: {
        key: 'filled' | 'cancelled' | 'not_restocked';
        word: string;
        tone: string;
    }[] = [
        { key: 'filled', word: 'filled', tone: 'text-green-700' },
        { key: 'cancelled', word: 'cancelled', tone: 'text-red-700' },
        { key: 'not_restocked', word: 'not restocked', tone: 'text-slate-950' },
    ];

    return (
        <div
            data-test="back-order-line"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 bg-slate-50 px-4.5 py-2.25 text-[13px] text-slate-500"
        >
            <span className="text-amber-700">
                Waiting for stock:{' '}
                <b className="font-semibold">
                    {formatUnits(backOrders.pending.pieces, 'Piece')}
                </b>
            </span>
            <span className="h-3.5 w-px bg-slate-300" aria-hidden />
            <span>Earlier back orders:</span>
            {ended.map((outcome) => (
                <span key={outcome.key}>
                    <b className={cn('font-semibold', outcome.tone)}>
                        {backOrders[outcome.key].pieces.toLocaleString('en-PH')}
                    </b>{' '}
                    {outcome.word}
                </span>
            ))}
        </div>
    );
}

/** One product: photo and name, stage, its date, sizes, totals, View. */
function PreorderTableRow({
    product,
    today,
    onView,
}: {
    product: PreorderProductSummary;
    today: string;
    onView: () => void;
}) {
    const withPreorders = product.variants.filter(
        (variant) => variant.pieces > 0,
    );
    const oneSize =
        product.variants.length === 1 && product.variants[0].label === null;

    return (
        <tr data-test="preorder-row" onClick={onView} className={CLICKABLE_ROW}>
            <td>
                <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-slate-100 text-slate-300">
                        {product.photo_url ? (
                            <img
                                src={product.photo_url}
                                alt=""
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <ImageIcon size={18} />
                        )}
                    </span>
                    <span
                        className="max-w-56 font-semibold"
                        title={product.name}
                    >
                        {product.name}
                    </span>
                </div>
            </td>
            <td>
                <PreorderStageBadge stage={product.stage} />
            </td>
            <td className="min-w-32 whitespace-nowrap">
                <PreorderWhen product={product} today={today} stacked />
            </td>
            <td>
                {withPreorders.length === 0 ? (
                    <span className="text-slate-400">No preorders yet</span>
                ) : oneSize ? (
                    'One size'
                ) : (
                    <div className="flex max-w-60 flex-wrap gap-1.25">
                        {withPreorders.map((variant) => (
                            <span
                                key={variant.id}
                                className="rounded-[7px] bg-slate-100 px-2 text-[13px] leading-5 whitespace-nowrap"
                            >
                                {variant.label}{' '}
                                <b className="font-semibold">
                                    {variant.pieces}
                                </b>
                            </span>
                        ))}
                    </div>
                )}
            </td>
            <td className="text-right">
                {product.students_count.toLocaleString('en-PH')}
            </td>
            <td className="text-right whitespace-nowrap">
                <span
                    className={cn(
                        'block font-semibold',
                        (product.stage === 'to_order' ||
                            product.stage === 'sold_out') &&
                            'text-amber-700',
                    )}
                >
                    {formatUnits(product.pieces_total, 'Piece')}
                </span>
                {product.stage !== 'arrived' && (
                    <span className="block text-[13px] text-green-700">
                        {product.paid_pieces} paid
                    </span>
                )}
            </td>
            <td className="text-right">
                <ViewButton label={product.name} onClick={onView} />
            </td>
        </tr>
    );
}
