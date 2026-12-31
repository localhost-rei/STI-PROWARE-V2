import { Link, router, usePage } from '@inertiajs/react';
import {
    CalendarClock,
    ChevronDown,
    Heart,
    LayoutDashboard,
    LogOut,
    Package,
    Search,
    ShoppingCart,
    UserRound,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import CartController from '@/actions/App/Http/Controllers/CartController';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import StudentOrderController from '@/actions/App/Http/Controllers/StudentOrderController';
import StudentPreorderController from '@/actions/App/Http/Controllers/StudentPreorderController';
import WishlistController from '@/actions/App/Http/Controllers/WishlistController';
import { AddToCartProvider } from '@/components/add-to-cart-dialog';
import NotificationBell from '@/components/notification-bell';
import StoreNoticeBar from '@/components/store-notice-bar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useInitials } from '@/hooks/use-initials';
import { PreorderProvider } from '@/components/preorder-dialog';
import {
    MicrosoftLogo,
    SignInPromptProvider,
    useSignInPrompt,
} from '@/components/sign-in-prompt';
import { dashboard, home, logout } from '@/routes';
import type { StorefrontFilters } from '@/types';
import { isBuyer } from '@/lib/roles';
import { cn } from '@/lib/utils';

/**
 * The public storefront layout: anyone can browse without signing in.
 * It has its own open look (no staff sidebar) in PROWARE's colours.
 */
export default function StorefrontLayout({
    children,
}: {
    children: ReactNode;
}) {
    const page = usePage();
    const onStorefront = page.component === 'storefront/home';
    const storeNotice = page.props.store_notice;

    return (
        <SignInPromptProvider>
            <PreorderProvider>
                <AddToCartProvider>
                    <div
                        data-store-page
                        className={cn(
                            'min-h-screen',
                            onStorefront ? 'bg-white' : 'bg-[#F3F7FA]',
                        )}
                    >
                        <StorefrontTopBar />
                        {storeNotice && (
                            <div className="bg-[#0b1f4d]">
                                <StoreNoticeBar
                                    message={storeNotice}
                                    className="mx-auto max-w-7xl px-4 md:px-8"
                                />
                            </div>
                        )}

                        {/* Home's banner runs the full width; it places its own sections. */}
                        <main
                            className={
                                onStorefront
                                    ? 'pb-16'
                                    : 'mx-auto max-w-7xl px-4 pt-4 pb-16 md:px-8'
                            }
                        >
                            {children}
                        </main>

                        <StorefrontFooter />
                    </div>
                </AddToCartProvider>
            </PreorderProvider>
        </SignInPromptProvider>
    );
}

/**
 * The store's top bar, all navy (31 Dec 2026, the user's merged design): the
 * logo with STI PROWARE, a wide search in the middle, then only icons: the
 * wishlist and the cart with their counts, the bell, and the buyer's name
 * with a menu (My Orders, My Preorders, My Wishlist, My Account, Log out).
 * Under it, on the same navy, the store's sections and the buyer's My Orders
 * and My Preorders buttons.
 */
function StorefrontTopBar() {
    const {
        auth,
        cart_count: cartCount,
        wishlist_count: wishlistCount,
    } = usePage().props;
    const openSignIn = useSignInPrompt();
    const isStudent = isBuyer(auth.user);
    const onWishlist = usePage().component === 'storefront/wishlist';
    const iconButton =
        'relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/60 active:scale-95 md:h-12 md:w-12';

    return (
        <header className="sticky top-0 z-20 bg-[#0b1f4d] shadow-sm">
            <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-3 md:h-21 md:gap-5 md:px-8">
                <Link
                    href={home()}
                    className="flex shrink-0 items-center gap-3"
                >
                    <img
                        src="/images/sti-logo.png"
                        alt="STI College"
                        className="h-11 w-11 rounded-xl object-cover shadow-sm md:h-12 md:w-12"
                    />
                    <span className="hidden text-[1.4rem] font-bold tracking-tight whitespace-nowrap text-white md:block">
                        STI <span className="text-[#FFD400]">PROWARE</span>
                    </span>
                </Link>

                <div className="flex min-w-0 flex-1 justify-center">
                    <StorefrontSearch />
                </div>

                {isStudent ? (
                    <Link
                        href={WishlistController.index()}
                        className={cn(
                            iconButton,
                            onWishlist &&
                                'border-pink-300 bg-pink-50 text-pink-500 hover:border-pink-300 hover:bg-pink-100 hover:text-pink-600',
                        )}
                        aria-label="My Wishlist"
                        aria-current={onWishlist ? 'page' : undefined}
                        title="My Wishlist"
                    >
                        <Heart
                            size={19}
                            fill={onWishlist ? 'currentColor' : 'none'}
                        />
                        {wishlistCount !== null && wishlistCount > 0 && (
                            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-pink-500 px-1 text-[11px] font-black text-white ring-2 ring-[#0b1f4d]">
                                {wishlistCount > 99 ? '99+' : wishlistCount}
                            </span>
                        )}
                    </Link>
                ) : (
                    auth.user === null && (
                        <button
                            type="button"
                            onClick={openSignIn}
                            className={iconButton}
                            aria-label="My Wishlist"
                            title="My Wishlist"
                        >
                            <Heart size={19} />
                        </button>
                    )
                )}

                {isStudent ? (
                    <Link
                        href={CartController.index()}
                        className={iconButton}
                        aria-label="Cart"
                        title="Cart"
                    >
                        <ShoppingCart size={19} />
                        {cartCount !== null && cartCount > 0 && (
                            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-black text-white ring-2 ring-[#0b1f4d]">
                                {cartCount > 99 ? '99+' : cartCount}
                            </span>
                        )}
                    </Link>
                ) : (
                    // The Specialist and the School Admin do not buy, so they get no Cart (My Dashboard instead).
                    auth.user === null && (
                        <button
                            type="button"
                            onClick={openSignIn}
                            className={iconButton}
                            aria-label="Cart"
                            title="Cart"
                        >
                            <ShoppingCart size={19} />
                        </button>
                    )
                )}

                {isStudent && <NotificationBell onStoreBar />}

                {isStudent ? (
                    <BuyerMenu />
                ) : auth.user ? (
                    <Link
                        href={dashboard()}
                        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#FFD400] px-4 text-sm font-black text-[#0b1f4d] transition hover:bg-yellow-300 md:h-12"
                    >
                        <LayoutDashboard size={17} />
                        <span className="hidden sm:inline">My Dashboard</span>
                    </Link>
                ) : (
                    <button
                        type="button"
                        onClick={openSignIn}
                        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-white px-4 text-[0.94rem] font-bold text-[#0b1f4d] transition hover:bg-blue-50 active:scale-95 md:h-12 md:px-5"
                    >
                        <MicrosoftLogo className="h-4 w-4" />
                        <span className="hidden sm:inline">Sign in</span>
                    </button>
                )}
            </div>
            <StoreMenu />
        </header>
    );
}

const menu: { label: string; view: StorefrontFilters['view'] }[] = [
    { label: 'Home', view: null },
    { label: 'On Sale', view: 'on_sale' },
    { label: 'Preorder', view: 'preorder' },
    { label: 'All Merchandise', view: 'merchandise' },
    { label: 'Uniform Sets', view: 'uniform_sets' },
];

/**
 * The store's navy footer (31 Dec 2026): who runs the store, and the
 * store's sections.
 */
function StorefrontFooter() {
    return (
        <footer className="bg-[#0b1f4d] text-white/80">
            <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-9 md:flex-row md:items-center md:justify-between md:px-8">
                <div>
                    <Link
                        href={home()}
                        className="inline-flex items-center gap-3"
                    >
                        <img
                            src="/images/sti-logo.png"
                            alt="STI College"
                            className="h-10 w-10 rounded-xl object-cover"
                        />
                        <span className="text-lg font-bold text-white">
                            STI <span className="text-[#FFD400]">PROWARE</span>
                        </span>
                    </Link>
                    <p className="mt-2 text-sm">
                        Official STI merchandise · STI College Ormoc
                    </p>
                </div>
                <nav
                    aria-label="Store sections"
                    className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium"
                >
                    {menu
                        .filter((item) => item.view !== null)
                        .map((item) => (
                            <Link
                                key={item.label}
                                href={home({ query: { view: item.view } })}
                                className="transition hover:text-[#FFD400]"
                            >
                                {item.label}
                            </Link>
                        ))}
                </nav>
            </div>
        </footer>
    );
}

/** "Today", "1 day", "11 days": until the first preorder closes. */
function daysLeftText(closesOn: string): string {
    const [year, month, day] = closesOn.split('-').map(Number);
    const today = new Date();
    const days = Math.round(
        (new Date(year, month - 1, day).getTime() -
            new Date(
                today.getFullYear(),
                today.getMonth(),
                today.getDate(),
            ).getTime()) /
            86_400_000,
    );

    return days <= 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`;
}

/**
 * The store's sections, under the top bar of every buyer page, on the same
 * navy (31 Dec 2026): words only, the open one white with a yellow line
 * under it, and live tags while there is a sale ("20% OFF") or open
 * preorders ("11 days" until the first one closes). A signed-in buyer's My
 * Orders and My Preorders are buttons at the end, always in sight.
 */
function StoreMenu() {
    const page = usePage<{ filters?: StorefrontFilters }>();
    const tags = page.props.store_menu;
    // A signed-in buyer's own pages, at the end of the row (10 Dec 2026).
    const mine = isBuyer(page.props.auth.user)
        ? [
              {
                  label: 'My Orders',
                  href: StudentOrderController.index(),
                  icon: Package,
                  open: page.component === 'storefront/my-orders',
              },
              {
                  label: 'My Preorders',
                  href: StudentPreorderController.index(),
                  icon: CalendarClock,
                  open: page.component === 'storefront/my-preorders',
              },
          ]
        : [];
    const current =
        page.component === 'storefront/home' && !page.props.filters?.search
            ? (page.props.filters?.view ?? null)
            : undefined;
    const tagOf = (view: StorefrontFilters['view']) =>
        view === 'on_sale' && tags?.on_sale
            ? {
                  text:
                      tags.sale_percent === null
                          ? 'SALE'
                          : tags.sale_up_to
                            ? `UP TO ${tags.sale_percent}%`
                            : `${tags.sale_percent}% OFF`,
                  title: 'Items on sale now',
                  className: 'bg-red-600 text-white',
              }
            : view === 'preorder' && tags?.preorders_open
              ? {
                    text: tags.preorders_close_on
                        ? daysLeftText(tags.preorders_close_on)
                        : 'Open',
                    title: tags.preorders_close_on
                        ? 'Until the first preorder closes'
                        : 'Preorders are open',
                    className: 'bg-[#FFC107] text-amber-950',
                }
              : null;
    const row = useRef<HTMLDivElement>(null);

    // On a phone the menu scrolls sideways: the open section is shown.
    useEffect(() => {
        const open = row.current?.querySelector<HTMLElement>(
            '[aria-current=page]',
        );

        if (row.current && open) {
            row.current.scrollLeft = Math.max(
                0,
                open.offsetLeft -
                    (row.current.clientWidth - open.offsetWidth) / 2,
            );
        }
    }, [current, page.component]);

    return (
        <nav aria-label="Store" className="bg-[#0b1f4d]">
            <div className="mx-auto max-w-7xl px-4 md:px-8">
                <div
                    ref={row}
                    className="flex h-12 scrollbar-none items-center gap-6 overflow-x-auto border-t border-white/12 md:h-16 md:gap-8"
                >
                    {menu.map((item) => {
                        const open = item.view === current;
                        const tag = tagOf(item.view);

                        return (
                            <Link
                                key={item.label}
                                href={home({
                                    query: item.view ? { view: item.view } : {},
                                })}
                                aria-current={open ? 'page' : undefined}
                                className={cn(
                                    'relative flex h-full shrink-0 items-center gap-2 text-[0.94rem] whitespace-nowrap transition md:text-[1.06rem]',
                                    open
                                        ? 'font-bold text-white'
                                        : 'font-medium text-white/75 hover:text-white',
                                )}
                            >
                                {item.label}
                                {tag && (
                                    <span
                                        title={tag.title}
                                        className={cn(
                                            'rounded-full px-1.5 py-px text-[11px] font-black',
                                            tag.className,
                                        )}
                                    >
                                        {tag.text}
                                    </span>
                                )}
                                {open && (
                                    <span className="absolute inset-x-0 bottom-2 h-0.75 rounded-full bg-[#FFD400] md:bottom-3" />
                                )}
                            </Link>
                        );
                    })}
                    {mine.map((item, index) => (
                        <Link
                            key={item.label}
                            href={item.href}
                            aria-current={item.open ? 'page' : undefined}
                            className={cn(
                                'flex h-9 shrink-0 items-center gap-2 rounded-xl border border-white/40 px-3.5 text-sm font-bold whitespace-nowrap text-white transition hover:bg-white/10 active:scale-95 md:h-10',
                                index === 0 ? 'ml-auto' : '-ml-3 md:-ml-5',
                                item.open &&
                                    'border-[#FFD400] bg-white/15 ring-1 ring-[#FFD400]',
                            )}
                        >
                            <item.icon size={16} className="text-[#FFD400]" />
                            {item.label}
                        </Link>
                    ))}
                </div>
            </div>
        </nav>
    );
}
/**
 * The buyer's name in the top bar, opening a menu with their orders,
 * preorders, account and Log out.
 */
function BuyerMenu() {
    const { auth } = usePage().props;
    const getInitials = useInitials();
    const item =
        'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 focus:bg-blue-50 focus:text-blue-700';

    if (auth.user === null) {
        return null;
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="flex shrink-0 items-center gap-2 rounded-full border border-white/20 bg-white/10 py-1 pr-2 pl-1 transition outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/60"
                    aria-label="Your account"
                >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFD400] text-xs font-black text-[#0b1f4d]">
                        {getInitials(auth.user.name)}
                    </span>
                    <span className="hidden max-w-28 truncate text-sm font-bold text-white lg:block">
                        {auth.user.name.split(' ')[0]}
                    </span>
                    <ChevronDown size={15} className="text-white/70" />
                </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
                align="end"
                className="w-64 overflow-hidden rounded-2xl border-slate-200 p-0 shadow-xl shadow-slate-900/10"
            >
                <div className="border-b border-slate-100 px-4 py-3">
                    <p className="truncate text-sm font-black text-slate-900">
                        {auth.user.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                        {auth.user.email}
                    </p>
                </div>
                <div className="p-2">
                    <DropdownMenuItem asChild>
                        <Link
                            href={StudentOrderController.index()}
                            className={item}
                        >
                            <Package size={17} />
                            My Orders
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link
                            href={StudentPreorderController.index()}
                            className={item}
                        >
                            <CalendarClock size={17} />
                            My Preorders
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link
                            href={WishlistController.index()}
                            className={item}
                        >
                            <Heart size={17} />
                            My Wishlist
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href={ProfileController.edit()} className={item}>
                            <UserRound size={17} />
                            My Account
                        </Link>
                    </DropdownMenuItem>
                </div>
                <div className="border-t border-slate-100 p-2">
                    <DropdownMenuItem asChild>
                        <Link
                            href={logout()}
                            method="post"
                            as="button"
                            onClick={() => router.flushAll()}
                            className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 focus:bg-red-50 focus:text-red-600"
                        >
                            <LogOut size={17} />
                            Log out
                        </Link>
                    </DropdownMenuItem>
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
/**
 * The one merchandise search, in the top bar. On the storefront it filters
 * every section as the visitor types; on other pages (Cart, My Orders)
 * pressing Enter opens the storefront with the results.
 */
function StorefrontSearch() {
    const page = usePage<{ filters?: StorefrontFilters }>();
    const onStorefront = page.component === 'storefront/home';
    const current = onStorefront ? (page.props.filters?.search ?? '') : '';
    const [term, setTerm] = useState(current);
    const firstRender = useRef(true);

    const search = (value: string, options: { scroll: boolean }) => {
        const trimmed = value.trim();
        const show = page.props.filters?.show ?? null;
        const find = page.props.filters?.find ?? null;
        const type = page.props.filters?.type ?? null;
        const query: Record<string, string> = {
            ...(trimmed !== '' ? { search: trimmed } : {}),
            ...(onStorefront && find ? { find } : {}),
            ...(onStorefront && show ? { show } : {}),
            ...(onStorefront && type ? { type } : {}),
        };

        if (!onStorefront) {
            router.get(home().url, query);

            return;
        }

        router.get(home().url, query, {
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
            onSuccess: () => {
                // The results start at the top of the page.
                if (trimmed !== '') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (options.scroll) {
                    document
                        .getElementById('all-merchandise')
                        ?.scrollIntoView({ behavior: 'smooth' });
                }
            },
        });
    };

    // The search was cleared or changed on the page (e.g. Show all).
    useEffect(() => {
        setTerm((typed) => (typed.trim() === current ? typed : current));
    }, [current, page.component]);

    // On the storefront, search as the visitor types, after a short pause.
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;

            return;
        }

        if (!onStorefront || term.trim() === current) {
            return;
        }

        const timer = window.setTimeout(
            () => search(term, { scroll: false }),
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
                search(term, { scroll: true });
            }}
            className="flex h-11 w-full max-w-148 min-w-0 items-center gap-2 rounded-xl border border-transparent bg-white px-4 text-slate-400 transition focus-within:ring-4 focus-within:ring-white/30 md:h-12"
        >
            <Search size={18} className="shrink-0" />
            <input
                type="search"
                maxLength={120}
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Search merchandise"
                className="w-full min-w-0 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                aria-label="Search merchandise"
            />
        </form>
    );
}
