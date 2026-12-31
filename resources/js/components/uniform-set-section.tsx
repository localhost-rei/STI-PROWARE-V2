import { Link, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, ImageIcon, LoaderCircle, Shirt, X } from 'lucide-react';
import { useState } from 'react';
import CartController from '@/actions/App/Http/Controllers/CartController';
import InputError from '@/components/input-error';
import { useSignInPrompt } from '@/components/sign-in-prompt';
import StoreSectionTitle, {
    viewAllClasses,
} from '@/components/store-section-title';
import { home } from '@/routes';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatPeso } from '@/lib/format';
import QuantityInput from '@/components/quantity-input';
import { MAX_PER_ITEM, typedQuantity } from '@/lib/number-input';
import { cn } from '@/lib/utils';
import type { StorefrontUniformSet, StorefrontSetPiece, User } from '@/types';
import { isBuyer, NOT_A_BUYER } from '@/lib/roles';

/**
 * The Uniform Sets section of the storefront: each course's whole uniform
 * in one go, at what its top and bottom cost (31 Dec 2026, the user's
 * design A): a photo card with the set's name, its pieces and its price in
 * big yellow letters. Buy the Set opens the picker (a signed-out visitor is
 * asked to sign in first). Hidden when no set is for sale.
 */
export default function UniformSetSection({
    sets,
    viewAll = false,
}: {
    sets: StorefrontUniformSet[];
    /** On Home: a View all button opening the section on its own. */
    viewAll?: boolean;
}) {
    const { auth } = usePage<{ auth: { user: User | null } }>().props;
    const openSignIn = useSignInPrompt();
    const [buying, setBuying] = useState<StorefrontUniformSet | null>(null);

    if (sets.length === 0) {
        return null;
    }

    return (
        <section
            id="uniform-sets"
            aria-label="Uniform Sets"
            className="scroll-mt-40"
        >
            <StoreSectionTitle
                title="Uniform Sets"
                lead="A course's whole uniform at one price."
                actions={
                    viewAll && (
                        <Link
                            href={home({ query: { view: 'uniform_sets' } })}
                            aria-label="View all: Uniform Sets"
                            className={viewAllClasses}
                        >
                            View all
                            <ArrowRight size={17} />
                        </Link>
                    )
                }
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {sets.map((set) => (
                    <article
                        key={set.id}
                        className="group relative flex h-80 flex-col justify-end overflow-hidden rounded-3xl bg-slate-200 text-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/15"
                    >
                        {set.photo_url ? (
                            <img
                                src={set.photo_url}
                                alt=""
                                loading="lazy"
                                className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                        ) : (
                            <ImageIcon
                                size={40}
                                className="absolute inset-0 m-auto text-slate-400"
                            />
                        )}
                        <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,31,77,0)_25%,rgba(11,31,77,0.95)_100%)]" />

                        <div className="relative p-5">
                            <h3 className="text-xl font-bold">{set.name}</h3>
                            <p className="mt-0.5 text-sm leading-5 text-white/80">
                                {set.options
                                    .map(
                                        (option) =>
                                            `${option.top.kind} + ${option.bottoms.map((bottom) => bottom.kind).join(' or ')}`,
                                    )
                                    .join(', or ')}
                            </p>
                            <p className="mt-2 flex items-baseline gap-1 whitespace-nowrap text-[#FFD400]">
                                {set.price_from && (
                                    <span className="text-sm font-semibold">
                                        From
                                    </span>
                                )}
                                <span className="text-xl font-bold">
                                    {formatPeso(set.price_centavos)}
                                </span>
                                <span className="text-sm">/ set</span>
                            </p>
                            <button
                                type="button"
                                onClick={() =>
                                    auth.user === null
                                        ? openSignIn()
                                        : setBuying(set)
                                }
                                className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FFD400] px-4 text-sm font-bold text-[#0b1f4d] shadow-sm transition hover:bg-yellow-300 active:scale-95"
                            >
                                <Shirt size={16} />
                                Buy the Set
                            </button>
                        </div>
                    </article>
                ))}
            </div>

            <Dialog
                open={buying !== null}
                onOpenChange={(open) => !open && setBuying(null)}
            >
                <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-3xl border-slate-200 p-0 sm:max-w-lg [&>button:last-child]:hidden">
                    {buying && (
                        <>
                            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
                                <div className="flex items-start gap-3">
                                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                                        <Shirt size={22} />
                                    </span>
                                    <div>
                                        <DialogTitle className="text-lg font-black text-slate-900">
                                            Buy the Set
                                        </DialogTitle>
                                        <DialogDescription className="text-sm text-slate-500">
                                            {buying.name}
                                        </DialogDescription>
                                    </div>
                                </div>
                                <DialogClose className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                                    <X size={20} />
                                    <span className="sr-only">Close</span>
                                </DialogClose>
                            </div>

                            {!isBuyer(auth.user) ? (
                                <p className="px-6 py-8 text-center text-sm leading-6 text-slate-600">
                                    {NOT_A_BUYER}
                                </p>
                            ) : (
                                <SetPicker
                                    key={buying.id}
                                    set={buying}
                                    onDone={() => setBuying(null)}
                                />
                            )}
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </section>
    );
}

/**
 * For boys or girls, the top's size, the bottom (for girls: ladies' pants
 * or skirt) and its size, and how many sets. Sold-out sizes are crossed out:
 * they are preordered on the item itself.
 */
function SetPicker({
    set,
    onDone,
}: {
    set: StorefrontUniformSet;
    onDone: () => void;
}) {
    const form = useForm({
        for: set.options.length === 1 ? set.options[0].for : '',
        top_variant_id: '',
        bottom_variant_id: '',
        quantity: '1',
    });
    const { data, setData, errors, processing } = form;
    const [bottomId, setBottomId] = useState<number | null>(null);

    // The most sets this buyer can add at once (BuyerLimit on the server).
    const limit =
        usePage<{ mostPerItem?: number }>().props.mostPerItem ?? MAX_PER_ITEM;
    const option = set.options.find((item) => item.for === data.for);
    const bottom =
        option?.bottoms.length === 1
            ? option.bottoms[0]
            : option?.bottoms.find((item) => item.product_id === bottomId);
    const topSize = option?.top.sizes.find(
        (size) => String(size.variant_id) === data.top_variant_id,
    );
    const bottomSize = bottom?.sizes.find(
        (size) => String(size.variant_id) === data.bottom_variant_id,
    );
    const most = Math.min(
        limit,
        topSize?.stock_pieces ?? limit,
        bottomSize?.stock_pieces ?? limit,
    );
    const quantity = typedQuantity(data.quantity) ?? 0;
    // A set costs what its top and bottom cost (less while one is on sale).
    const setPrice =
        topSize?.price_centavos != null && bottomSize?.price_centavos != null
            ? topSize.price_centavos + bottomSize.price_centavos
            : null;
    const missing = [
        !option && 'who it is for',
        option && !topSize && `the ${option.top.kind.toLowerCase()} size`,
        option && !bottom && 'the bottom',
        bottom && !bottomSize && `the ${bottom.kind.toLowerCase()} size`,
    ].filter(Boolean);

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                form.post(CartController.storeSet(set.id).url, {
                    preserveScroll: true,
                    onSuccess: onDone,
                });
            }}
            className="flex min-h-0 flex-col"
        >
            <div className="space-y-5 overflow-y-auto px-6 py-5">
                {set.options.length > 1 && (
                    <ChipRow
                        label="Who is it for?"
                        chips={set.options.map((item) => ({
                            key: item.for,
                            label: item.label,
                            chosen: data.for === item.for,
                            disabled: false,
                            onPick: () => {
                                setData({
                                    for: item.for,
                                    top_variant_id: '',
                                    bottom_variant_id: '',
                                    quantity: '1',
                                });
                                setBottomId(null);
                            },
                        }))}
                        error={errors.for}
                    />
                )}

                {option && (
                    <SizeRow
                        piece={option.top}
                        chosen={data.top_variant_id}
                        onPick={(variantId) => {
                            setData('top_variant_id', variantId);
                            setData('quantity', '1');
                        }}
                        error={errors.top_variant_id}
                    />
                )}

                {option && option.bottoms.length > 1 && (
                    <ChipRow
                        label="Bottom"
                        chips={option.bottoms.map((item) => ({
                            key: String(item.product_id),
                            label: item.kind,
                            chosen: bottom?.product_id === item.product_id,
                            disabled: false,
                            onPick: () => {
                                setBottomId(item.product_id);
                                setData('bottom_variant_id', '');
                            },
                        }))}
                    />
                )}

                {bottom && (
                    <SizeRow
                        piece={bottom}
                        chosen={data.bottom_variant_id}
                        onPick={(variantId) => {
                            setData('bottom_variant_id', variantId);
                            setData('quantity', '1');
                        }}
                        error={errors.bottom_variant_id}
                    />
                )}

                {option && (
                    <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600">
                        A crossed-out size is out of stock. You can preorder it
                        from the item in All Merchandise, and you will be
                        notified when it is back in stock.
                    </p>
                )}

                <section className="space-y-2">
                    <p className="text-sm font-black text-slate-700">
                        How many sets?
                    </p>
                    <div className="flex items-start gap-2">
                        {/* Kept as typed; a wrong amount shows in red and Add stays off. */}
                        <QuantityInput
                            value={data.quantity}
                            onChange={(value) => setData('quantity', value)}
                            label="How many sets"
                            most={Math.max(most, 1)}
                        />
                        <span className="pt-3 text-sm text-slate-500">
                            {quantity === 1 ? 'set' : 'sets'}
                        </span>
                    </div>
                    <InputError message={errors.quantity} />
                </section>

                {setPrice !== null && (
                    <div className="space-y-1 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                        <p className="flex items-baseline justify-between">
                            <span className="font-bold text-slate-600">
                                Subtotal
                            </span>
                            <span className="text-lg font-black text-slate-900">
                                {formatPeso(setPrice * Math.max(quantity, 1))}
                            </span>
                        </p>
                        <p className="text-xs text-slate-500">
                            {option?.top.kind}{' '}
                            {formatPeso(topSize?.price_centavos ?? 0)} +{' '}
                            {bottom?.kind}{' '}
                            {formatPeso(bottomSize?.price_centavos ?? 0)} a set
                        </p>
                    </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
                {missing.length > 0 && (
                    <p className="mr-auto text-xs font-semibold text-slate-500">
                        Choose {missing.join(' and ')} first.
                    </p>
                )}
                <DialogClose className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-black text-slate-700 transition hover:bg-slate-50">
                    Cancel
                </DialogClose>
                <button
                    type="submit"
                    disabled={
                        processing ||
                        missing.length > 0 ||
                        quantity < 1 ||
                        quantity > Math.max(most, 1)
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0f172a] px-5 py-3 text-sm font-black text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {processing ? (
                        <LoaderCircle size={17} className="animate-spin" />
                    ) : (
                        <Shirt size={17} />
                    )}
                    Add Set to Cart
                </button>
            </div>
        </form>
    );
}

function ChipRow({
    label,
    chips,
    error,
}: {
    label: string;
    chips: {
        key: string;
        label: string;
        chosen: boolean;
        disabled: boolean;
        onPick: () => void;
    }[];
    error?: string;
}) {
    return (
        <section className="space-y-2">
            <p className="text-sm font-black text-slate-700">{label}</p>
            <div className="flex flex-wrap gap-2">
                {chips.map((chip) => (
                    <button
                        key={chip.key}
                        type="button"
                        disabled={chip.disabled}
                        onClick={chip.onPick}
                        title={chip.disabled ? 'Out of stock' : undefined}
                        className={cn(
                            'min-w-14 rounded-xl border px-3 py-2 text-sm font-bold transition',
                            chip.chosen
                                ? 'border-[#0f172a] bg-slate-100 text-slate-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                            chip.disabled &&
                                'cursor-not-allowed border-dashed bg-slate-50 text-slate-400 line-through hover:border-slate-200',
                        )}
                    >
                        {chip.label}
                    </button>
                ))}
            </div>
            <InputError message={error} />
        </section>
    );
}

/** "Polo size": the piece's sizes; sold-out ones are crossed out. */
function SizeRow({
    piece,
    chosen,
    onPick,
    error,
}: {
    piece: StorefrontSetPiece;
    chosen: string;
    onPick: (variantId: string) => void;
    error?: string;
}) {
    return (
        <ChipRow
            label={`${piece.kind} size`}
            chips={piece.sizes.map((size) => ({
                key: String(size.variant_id),
                label: size.label,
                chosen: chosen === String(size.variant_id),
                disabled: size.stock_pieces === 0,
                onPick: () => onPick(String(size.variant_id)),
            }))}
            error={error}
        />
    );
}
