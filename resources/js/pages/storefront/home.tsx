import { Head, InfiniteScroll, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    CalendarClock,
    PackageCheck,
    QrCode,
    Search,
    ShoppingBag,
    Store,
    Wallet,
    X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import StorefrontController from '@/actions/App/Http/Controllers/StorefrontController';
import StudentOrderController from '@/actions/App/Http/Controllers/StudentOrderController';
import StudentPreorderController from '@/actions/App/Http/Controllers/StudentPreorderController';
import { showToast } from '@/components/flash-popup';
import StoreCountdown from '@/components/store-countdown';
import StoreDeck from '@/components/store-deck';
import StoreSectionTitle, {
    viewAllClasses,
} from '@/components/store-section-title';
import StoreSpotlight from '@/components/store-spotlight';
import StorefrontProductDialog from '@/components/storefront-product-dialog';
import StorefrontTile, { LoadingTile } from '@/components/storefront-tile';
import TileCarousel from '@/components/tile-carousel';
import UniformSetSection from '@/components/uniform-set-section';
import { MicrosoftLogo, useSignInPrompt } from '@/components/sign-in-prompt';
import { isBuyer } from '@/lib/roles';
import { cn } from '@/lib/utils';
import type {
    StorefrontFilters,
    StorefrontSalePopup,
    StorefrontSpotlightItem,
    StorefrontTileProduct,
    StorefrontUniformSet,
} from '@/types';

/** Loading tiles shown while the next merchandise loads. */
const LOADING_TILES = 6;

const gridClasses =
    'grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5 lg:grid-cols-4';

type MyOrders = { ready: number; to_pay: number; preorders: number };

type View = NonNullable<StorefrontFilters['view']>;

/**
 * The public storefront (8 Dec 2026, the user's approved design): anyone can
 * browse; signing in is only asked for at Add to Cart, Preorder or the
 * wishlist heart. The banner has a hand of product cards that changes by
 * itself; then On Sale and Preorder as carousels, and All Merchandise (every
 * product that arrived) with its types. Tapping a tile opens the product's
 * view.
 *
 * The menu and View all open one section on its own (?view=). A search
 * covers every section: the banner makes way for a results line, and only
 * the sections with a match show.
 *
 * On the first page of a visit, and again after signing in, the store pop-up
 * shows the sale, or what came back in stock (StoreSpotlight).
 */
export default function StorefrontHome({
    comingSoon,
    onSale,
    uniformSets,
    salePopup,
    spotlight,
    deck,
    myOrders,
    merchandise,
    types,
    filters,
}: {
    comingSoon: StorefrontTileProduct[];
    onSale: StorefrontTileProduct[];
    uniformSets: StorefrontUniformSet[];
    salePopup: StorefrontSalePopup | null;
    spotlight: StorefrontSpotlightItem[];
    /** The banner's changing cards. */
    deck: StorefrontTileProduct[];
    /** The signed-in buyer's open orders; null for guests and staff. */
    myOrders: MyOrders | null;
    merchandise: { data: StorefrontTileProduct[] };
    /** The types All Merchandise can be narrowed to. */
    types: { value: string; label: string }[];
    filters: StorefrontFilters;
}) {
    const [viewing, setViewing] = useState<StorefrontTileProduct | null>(null);
    const { auth } = usePage().props;
    const isSearching = filters.search !== null;
    const showsBanner = !isSearching && filters.view === null;
    // Home shows every section, Uniform Sets included (31 Dec 2026).
    const shows = (view: View, matches: boolean) =>
        isSearching ? matches : filters.view === view || filters.view === null;
    const showsMerchandise = isSearching || shows('merchandise', true);

    return (
        <>
            <Head title="Official STI Merchandise" />

            {showsBanner && (
                <WelcomeBanner
                    deck={deck}
                    myOrders={myOrders}
                    onView={setViewing}
                />
            )}

            {/* How buying works, only for a visitor who is not signed in. */}
            {showsBanner && auth.user === null && <OrderSteps />}

            <div
                className={cn(
                    'mx-auto max-w-7xl space-y-14 px-4 md:px-8',
                    showsBanner ? 'pt-12' : 'pt-8',
                )}
            >
                {isSearching && <SearchResultsLine filters={filters} />}

                {shows('on_sale', onSale.length > 0) && (
                    <ProductRow
                        id="on-sale"
                        view="on_sale"
                        title="On Sale"
                        lead="Items with a lower price for a short time."
                        countdownClassName="bg-red-600 text-white"
                        ends={soonest(
                            onSale.map((product) => product.sale_ends_at),
                        )}
                        endsLabel={['Ends in', 'First one ends in']}
                        endedText="A sale has just ended. The prices have been updated."
                        dotClassName="bg-red-600"
                        products={onSale}
                        all={filters.view === 'on_sale'}
                        emptyText="Nothing is on sale right now. Check back soon for new deals."
                        onView={setViewing}
                    />
                )}

                {shows('preorder', comingSoon.length > 0) && (
                    <ProductRow
                        id="preorder"
                        view="preorder"
                        title="Preorder"
                        lead="Reserve now, pay at the cashier, claim when it arrives."
                        countdownClassName="bg-[#FFD400] text-slate-900"
                        ends={soonest(
                            comingSoon
                                .filter((product) => product.accepts_preorders)
                                // Open until the end of the closing day.
                                .map((product) =>
                                    product.preorders_close_on
                                        ? `${product.preorders_close_on}T23:59:59`
                                        : null,
                                ),
                        )}
                        endsLabel={['Closes in', 'First one closes in']}
                        endedText="Preorders for some items have closed. The list has been updated."
                        dotClassName="bg-amber-400"
                        products={comingSoon}
                        all={filters.view === 'preorder'}
                        emptyText="No preorders right now. New items appear here before they arrive."
                        onView={setViewing}
                    />
                )}

                {(shows('uniform_sets', uniformSets.length > 0) ||
                    (showsMerchandise &&
                        !isSearching &&
                        filters.type === 'uniforms')) &&
                    (uniformSets.length > 0 ? (
                        <UniformSetSection
                            sets={uniformSets}
                            viewAll={filters.view === null && !isSearching}
                        />
                    ) : (
                        filters.view === 'uniform_sets' && (
                            <EmptyBox>
                                No uniform sets are available right now. You can
                                buy uniform pieces separately in All
                                Merchandise.
                            </EmptyBox>
                        )
                    ))}

                {showsMerchandise && (
                    <MerchandiseFeed
                        merchandise={merchandise}
                        types={types}
                        filters={filters}
                        otherSectionsMatch={
                            comingSoon.length +
                                onSale.length +
                                uniformSets.length >
                            0
                        }
                        onView={setViewing}
                    />
                )}
            </div>

            <StorefrontProductDialog
                product={viewing}
                onClose={() => setViewing(null)}
            />

            <StoreSpotlight
                sale={salePopup}
                items={spotlight}
                onView={setViewing}
            />
        </>
    );
}

const plural = (count: number, one: string) =>
    `${count} ${one}${count === 1 ? '' : 's'}`;

/**
 * The banner, the full width of the page (31 Dec 2026, the user's design A):
 * who the store is for, and the changing cards. A visitor sees Shop Now and
 * Sign in; a signed-in buyer is greeted by name and sees their two most
 * urgent things: orders to pick up, orders to pay, then preorders waiting.
 */
function WelcomeBanner({
    deck,
    myOrders,
    onView,
}: {
    deck: StorefrontTileProduct[];
    myOrders: MyOrders | null;
    onView: (product: StorefrontTileProduct) => void;
}) {
    const { auth } = usePage().props;
    const openSignIn = useSignInPrompt();
    const buyerName =
        auth.user !== null && isBuyer(auth.user)
            ? auth.user.name.split(' ')[0]
            : null;
    const isStaff = auth.user !== null && buyerName === null;
    const waiting = [
        {
            count: myOrders?.ready ?? 0,
            label: (count: number) =>
                `${plural(count, 'order')} ready for pickup`,
            text: 'Your paid order is ready. Claim it at the PROWARE office.',
            icon: PackageCheck,
            href: StudentOrderController.index(),
        },
        {
            count: myOrders?.to_pay ?? 0,
            label: (count: number) => `${plural(count, 'order')} to pay`,
            text: 'Pay at the cashier with your issuance slip, then claim your items at the PROWARE office.',
            icon: Wallet,
            href: StudentOrderController.index(),
        },
        {
            count: myOrders?.preorders ?? 0,
            label: (count: number) => `${plural(count, 'preorder')} waiting`,
            text: 'You will be notified when your preorders arrive.',
            icon: CalendarClock,
            href: StudentPreorderController.index(),
        },
    ]
        .filter((item) => item.count > 0)
        .slice(0, 2);

    const button =
        'inline-flex h-12 items-center gap-2 rounded-xl px-5 text-[0.94rem] font-bold transition active:scale-95';

    return (
        <section
            className={cn(
                'overflow-hidden bg-[linear-gradient(115deg,#0b1f4d_0%,#16397f_60%,#2160c9_100%)] text-white',
                auth.user === null ? 'pb-20 md:pb-24' : 'pb-12',
            )}
        >
            <div className="mx-auto grid max-w-7xl items-center gap-4 px-4 pt-10 md:px-8 lg:grid-cols-2 lg:gap-10 lg:pt-14">
                <div>
                    {buyerName === null && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wide text-[#FFD400]">
                            ★ OFFICIAL STI STORE
                        </span>
                    )}
                    <h1 className="mt-5 text-[2.6rem] leading-[1.05] font-bold tracking-tight md:text-[3.6rem]">
                        {buyerName ? (
                            <>
                                Welcome back,
                                <br />
                                <span className="text-[#FFD400]">
                                    {buyerName}
                                </span>
                            </>
                        ) : (
                            <>
                                Wear your school.
                                <br />
                                <span className="text-[#FFD400]">
                                    Shop STI merch
                                </span>{' '}
                                online.
                            </>
                        )}
                    </h1>
                    <p className="mt-4 max-w-xl text-[1.06rem] leading-7 text-white/85">
                        {isStaff
                            ? 'You are signed in as PROWARE personnel, so you can browse but not buy. Only students and STI staff can buy.'
                            : (waiting[0]?.text ??
                              'Order online, pay at the cashier, then claim your items at the PROWARE office.')}
                    </p>
                    <div className="mt-7 flex flex-wrap gap-3">
                        {waiting.length > 0 ? (
                            waiting.map((item, index) => (
                                <Link
                                    key={item.text}
                                    href={item.href}
                                    className={cn(
                                        button,
                                        index === 0
                                            ? 'bg-[#FFD400] text-[#0b1f4d] hover:bg-yellow-300'
                                            : 'border border-white/50 text-white hover:bg-white/10',
                                    )}
                                >
                                    <item.icon size={18} />
                                    {item.label(item.count)}
                                </Link>
                            ))
                        ) : (
                            <button
                                type="button"
                                onClick={() =>
                                    document
                                        .getElementById('all-merchandise')
                                        ?.scrollIntoView({ behavior: 'smooth' })
                                }
                                className={cn(
                                    button,
                                    'bg-[#FFD400] text-[#0b1f4d] hover:bg-yellow-300',
                                )}
                            >
                                Shop Now
                                <ArrowRight size={18} />
                            </button>
                        )}
                        {auth.user === null && (
                            <button
                                type="button"
                                onClick={openSignIn}
                                className={cn(
                                    button,
                                    'bg-white text-[#0b1f4d] hover:bg-blue-50',
                                )}
                            >
                                <MicrosoftLogo className="h-4 w-4" />
                                Sign in
                            </button>
                        )}
                    </div>
                </div>

                {/* Drawn for a computer; smaller on a phone. */}
                <div className="-my-6 scale-75 sm:my-4 sm:scale-100 lg:my-0">
                    <StoreDeck products={deck} onView={onView} />
                </div>
            </div>
        </section>
    );
}

/**
 * How buying works, in three cards over the banner's lower edge; only a
 * visitor who is not signed in sees them.
 */
function OrderSteps() {
    const steps = [
        {
            icon: ShoppingBag,
            title: 'Order online',
            text: 'Pick your items and sizes, then place the order.',
        },
        {
            icon: Wallet,
            title: 'Pay at the cashier',
            text: 'Show your slip at the cashier and pay in cash or GCash.',
        },
        {
            icon: QrCode,
            title: 'Claim at PROWARE',
            text: 'Show the QR on your issuance slip at the PROWARE office.',
        },
    ];

    return (
        <ol className="relative z-10 mx-auto -mt-12 grid max-w-7xl gap-4 px-4 md:grid-cols-3 md:px-8">
            {steps.map((step, index) => (
                <li
                    key={step.title}
                    className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFD400] text-[#0b1f4d]">
                        <step.icon size={22} />
                    </span>
                    <div>
                        <p className="text-xs font-bold tracking-wide text-blue-600">
                            STEP {index + 1}
                        </p>
                        <p className="text-[1.06rem] font-bold text-slate-900">
                            {step.title}
                        </p>
                        <p className="mt-0.5 text-sm leading-5 text-slate-500">
                            {step.text}
                        </p>
                    </div>
                </li>
            ))}
        </ol>
    );
}

/**
 * Reloads the storefront with a search, the All Merchandise search, an All /
 * Available / Out of Stock choice and a type. Every section follows the
 * search; only All Merchandise follows the others.
 */
function showStorefront(
    next: StorefrontFilters,
    onBusy: (busy: boolean) => void = () => {},
) {
    const query = Object.fromEntries(
        Object.entries(next).filter(([, value]) => value !== null),
    ) as Record<string, string>;

    router.get(StorefrontController.home().url, query, {
        only: [
            'comingSoon',
            'onSale',
            'uniformSets',
            'merchandise',
            'filters',
            'deck',
        ],
        reset: ['merchandise'],
        preserveState: true,
        preserveScroll: true,
        replace: true,
        onStart: () => onBusy(true),
        onFinish: () => onBusy(false),
    });
}

/**
 * In place of the banner while searching: what was searched, and a way
 * back to the whole store.
 */
function SearchResultsLine({ filters }: { filters: StorefrontFilters }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-blue-100 bg-white px-5 py-4 shadow-sm">
            <h1 className="flex min-w-0 items-center gap-2 text-lg font-black text-slate-900 md:text-xl">
                <Search size={20} className="shrink-0 text-blue-600" />
                <span className="truncate">
                    Results for &ldquo;{filters.search}&rdquo;
                </span>
            </h1>
            <button
                type="button"
                onClick={() => showStorefront({ ...filters, search: null })}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-black text-slate-700 transition hover:bg-slate-50"
            >
                <X size={16} />
                Clear search
            </button>
        </div>
    );
}

/** What a section says when it has no products. */
function EmptyBox({ children }: { children: ReactNode }) {
    return (
        <p className="rounded-2xl border border-dashed border-slate-300 px-6 py-5 text-center text-sm font-semibold text-slate-500">
            {children}
        </p>
    );
}

/** The first of these times still to come, and whether the others differ. */
function soonest(times: (string | null)[]): { at: Date; same: boolean } | null {
    const coming = times
        .filter((time) => time !== null)
        .map((time) => new Date(time).getTime())
        // One that just ended stays until the list is fresh.
        .filter((time) => time > Date.now() - 60_000)
        .sort((first, second) => first - second);

    return coming.length === 0
        ? null
        : {
              at: new Date(coming[0]),
              same: coming[coming.length - 1] === coming[0],
          };
}

/**
 * On Sale or Preorder: a carousel with View all, or every product of it when
 * opened on its own.
 */
function ProductRow({
    id,
    view,
    title,
    lead,
    countdownClassName,
    ends,
    endsLabel,
    endedText,
    dotClassName,
    products,
    all,
    emptyText,
    onView,
}: {
    id: string;
    view: View;
    title: string;
    /** The line under the title: what the section holds. */
    lead: string;
    /** The countdown's number boxes. */
    countdownClassName: string;
    /** When the sale ends or the preorders close; null for no countdown. */
    ends: { at: Date; same: boolean } | null;
    /** What the countdown says: all end together, or only the first one. */
    endsLabel: [string, string];
    /** The message when the countdown reaches zero while the page is open. */
    endedText: string;
    dotClassName: string;
    products: StorefrontTileProduct[];
    /** Opened on its own (View all or the menu). */
    all: boolean;
    emptyText: string;
    onView: (product: StorefrontTileProduct) => void;
}) {
    const tiles = products.map((product) => (
        <StorefrontTile
            key={product.id}
            product={product}
            onView={onView}
            heart={view === 'on_sale'}
            className="w-full"
        />
    ));

    return (
        <section id={id} aria-label={title} className="scroll-mt-40">
            <StoreSectionTitle
                title={title}
                lead={lead}
                countdown={
                    ends && (
                        <StoreCountdown
                            key={ends.at.getTime()}
                            label={endsLabel[ends.same ? 0 : 1]}
                            until={ends.at}
                            boxClassName={countdownClassName}
                            onEnd={() =>
                                router.reload({
                                    only: [
                                        'comingSoon',
                                        'onSale',
                                        'merchandise',
                                        'deck',
                                    ],
                                    reset: ['merchandise'],
                                    // Said once the list really is up to date.
                                    onSuccess: () =>
                                        showToast({
                                            type: 'info',
                                            message: endedText,
                                        }),
                                })
                            }
                        />
                    )
                }
                actions={
                    !all &&
                    products.length > 0 && (
                        <Link
                            href={StorefrontController.home({
                                query: { view },
                            })}
                            aria-label={`View all: ${title}`}
                            className={viewAllClasses}
                        >
                            View all
                            <ArrowRight size={17} />
                        </Link>
                    )
                }
            />

            {products.length === 0 ? (
                <EmptyBox>{emptyText}</EmptyBox>
            ) : all ? (
                <div className={gridClasses}>{tiles}</div>
            ) : (
                <TileCarousel
                    label={title}
                    tiles={tiles}
                    perSet={{ phone: 2, computer: 4 }}
                    dotClassName={dotClassName}
                />
            )}
        </section>
    );
}

/**
 * The All Merchandise search, in the bar that stays at the top while
 * scrolling the feed: only All Merchandise follows it, as the visitor types
 * (after a short pause).
 */
function MerchandiseSearch({
    filters,
    onBusy,
}: {
    filters: StorefrontFilters;
    onBusy: (busy: boolean) => void;
}) {
    const current = filters.find ?? '';
    const [term, setTerm] = useState(current);
    const firstRender = useRef(true);

    // Cleared or changed on the page (e.g. Show all merchandise).
    useEffect(() => {
        setTerm((typed) => (typed.trim() === current ? typed : current));
    }, [current]);

    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;

            return;
        }

        if (term.trim() === current) {
            return;
        }

        const timer = window.setTimeout(
            () =>
                showStorefront(
                    { ...filters, find: term.trim() || null },
                    onBusy,
                ),
            400,
        );

        return () => window.clearTimeout(timer);
        // Only the typed text should trigger a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [term]);

    return (
        <form
            role="search"
            onSubmit={(event) => {
                event.preventDefault();
                showStorefront({ ...filters, find: term.trim() || null });
            }}
            className="flex h-12 w-full max-w-148 min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-slate-400 transition focus-within:border-blue-300 focus-within:ring-2 focus-within:ring-blue-100"
        >
            <Search size={16} className="shrink-0" />
            <input
                type="text"
                maxLength={120}
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Search here"
                className="w-full min-w-0 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                aria-label="Search All Merchandise"
            />
            {term !== '' && (
                <button
                    type="button"
                    onClick={() => {
                        setTerm('');
                        showStorefront({ ...filters, find: null });
                    }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
                    aria-label="Clear the All Merchandise search"
                >
                    <X size={14} />
                </button>
            )}
        </form>
    );
}

/**
 * Every product that arrived, with the wishlist heart; more load as the
 * visitor scrolls. The types, All / Available / Out of Stock and the All
 * Merchandise search stay at the top while scrolling.
 */
function MerchandiseFeed({
    merchandise,
    types,
    filters,
    otherSectionsMatch,
    onView,
}: {
    merchandise: { data: StorefrontTileProduct[] };
    types: { value: string; label: string }[];
    filters: StorefrontFilters;
    /** While searching: Coming Soon, On Sale or Uniform Sets has a match. */
    otherSectionsMatch: boolean;
    onView: (product: StorefrontTileProduct) => void;
}) {
    const isFiltered =
        filters.search !== null ||
        filters.find !== null ||
        filters.show !== null ||
        filters.type !== null;
    const grid = useRef<HTMLDivElement>(null);
    // The list is dimmed while a type, choice or search loads.
    const [busy, setBusy] = useState(false);
    const typeLabel = types.find((type) => type.value === filters.type)?.label;

    return (
        <section
            id="all-merchandise"
            aria-label="All Merchandise"
            className="scroll-mt-40"
        >
            <StoreSectionTitle
                title="All Merchandise"
                lead="Everything sold at the PROWARE office."
            />

            {/* The search on its own line, then the types and the choice; they stay in reach while scrolling. */}
            <div className="sticky top-28 z-10 -mx-4 mb-4 space-y-3 bg-white/95 px-4 py-3 backdrop-blur md:top-37 md:-mx-8 md:px-8">
                <MerchandiseSearch filters={filters} onBusy={setBusy} />

                <div className="flex flex-wrap items-center gap-2">
                    <div className="-mx-4 flex w-[calc(100%+2rem)] scrollbar-none gap-2 overflow-x-auto px-4 md:mx-0 md:w-auto md:flex-wrap md:px-0">
                        {[{ value: null, label: 'All' }, ...types].map(
                            (type) => (
                                <button
                                    key={type.label}
                                    type="button"
                                    onClick={() =>
                                        showStorefront(
                                            { ...filters, type: type.value },
                                            setBusy,
                                        )
                                    }
                                    aria-pressed={filters.type === type.value}
                                    className={cn(
                                        'h-10 shrink-0 rounded-full border px-4 text-sm font-bold whitespace-nowrap transition active:scale-95',
                                        filters.type === type.value
                                            ? 'border-[#0b1f4d] bg-[#0b1f4d] text-white'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                                    )}
                                >
                                    {type.label}
                                </button>
                            ),
                        )}
                    </div>

                    <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
                        <select
                            value={filters.show ?? ''}
                            onChange={(event) =>
                                showStorefront(
                                    {
                                        ...filters,
                                        show: (event.target.value ||
                                            null) as StorefrontFilters['show'],
                                    },
                                    setBusy,
                                )
                            }
                            aria-label="Show all, available or out of stock"
                            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600 outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                        >
                            <option value="">All items</option>
                            <option value="in_stock">Available</option>
                            <option value="sold_out">Out of Stock</option>
                        </select>

                        {filters.search && (
                            <button
                                type="button"
                                onClick={() =>
                                    showStorefront({ ...filters, search: null })
                                }
                                className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-300 bg-slate-100 px-4 text-sm font-black text-[#0b1f4d] transition hover:bg-slate-200"
                            >
                                <Search size={15} />
                                &ldquo;{filters.search}&rdquo;
                                <X size={15} />
                                <span className="sr-only">
                                    Clear the search
                                </span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {merchandise.data.length === 0 && !isFiltered ? (
                <EmptyBox>
                    No merchandise yet. New items appear here as soon as they
                    arrive at the PROWARE store.
                </EmptyBox>
            ) : merchandise.data.length === 0 &&
              filters.search !== null &&
              filters.find === null &&
              filters.show === null &&
              filters.type === null &&
              otherSectionsMatch ? (
                <EmptyBox>
                    No other items match &ldquo;{filters.search}
                    &rdquo;. See the results above.
                </EmptyBox>
            ) : merchandise.data.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                    <Store size={40} className="mx-auto text-slate-300" />
                    <h3 className="mt-3 text-lg font-black text-slate-800">
                        {filters.search === null &&
                        filters.find === null &&
                        typeLabel
                            ? `No ${typeLabel} to show right now`
                            : 'No items match'}
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                        Try another name or type, or show all merchandise.
                    </p>
                    <button
                        type="button"
                        onClick={() =>
                            showStorefront({
                                search: null,
                                find: null,
                                show: null,
                                type: null,
                                view: filters.view,
                            })
                        }
                        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0f172a] px-5 py-2.5 text-sm font-black text-white hover:bg-slate-700"
                    >
                        <X size={16} />
                        Show all merchandise
                    </button>
                </div>
            ) : (
                <InfiniteScroll
                    data="merchandise"
                    itemsElement={grid}
                    onlyNext
                    preserveUrl
                    loading={() => (
                        <div className={cn(gridClasses, 'mt-3 md:mt-4')}>
                            {Array.from(
                                { length: LOADING_TILES },
                                (_, index) => (
                                    <LoadingTile key={index} />
                                ),
                            )}
                        </div>
                    )}
                >
                    <div
                        ref={grid}
                        aria-busy={busy}
                        className={cn(
                            gridClasses,
                            'transition-opacity',
                            busy && 'pointer-events-none opacity-40',
                        )}
                    >
                        {merchandise.data.map((product) => (
                            <StorefrontTile
                                key={product.id}
                                product={product}
                                onView={onView}
                                heart
                            />
                        ))}
                    </div>
                </InfiniteScroll>
            )}
        </section>
    );
}
