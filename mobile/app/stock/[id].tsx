import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Check, Flame, History, Monitor, SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CenterPopup from '@/components/CenterPopup';
import LoadError from '@/components/LoadError';
import AdjustStockSheet from '@/components/AdjustStockSheet';
import PutOnSaleSheet from '@/components/PutOnSaleSheet';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatDateTime, formatPeso, formatUnits } from '@/lib/format';
import type { ProductPrice, ProductStockView, ReorderView } from '@/lib/types';

const NAVY = '#0b1f4d';
const RED = '#dc2626';
const AMBER = '#b45309';
const BLUE = '#1d4ed8';
const YELLOW = '#FFD400';

type Variant = ProductStockView['variants'][number];
type Movement = ProductStockView['movements']['data'][number];
type CardPopup = 'on_hand' | 'to_sell' | 'to_order';

/** Changes shown when Latest changes opens; Show more adds the rest. */
const FIRST_CHANGES = 5;

/** The colour and words of a size or color's reorder status, as on the website (V1's colours). */
const statusLook: Record<ReorderView['status'], { color: string; label: string | null }> = {
    out_of_stock: { color: RED, label: 'Out of stock' },
    reorder: { color: AMBER, label: 'Reorder now' },
    on_order: { color: BLUE, label: 'On order' },
    ok: { color: '#0f172a', label: null },
};

const pieces = (count: number): string => formatUnits(count, 'Piece');
const toSell = (variant: Variant): number => variant.free_to_sell ?? variant.stock_on_hand;

/**
 * What the sizes or colors are called: "Colors" when every one is a Color,
 * "Sizes" when a Size, "Variants" when they mix options, "Item" without options.
 */
function optionWords(stock: ProductStockView): { title: string; one: string; many: string } {
    if (!stock.product.has_options) {
        return { title: 'Item', one: 'item', many: 'items' };
    }

    const options = new Set(stock.variants.flatMap((variant) => (variant.choices ?? []).map((choice) => choice.option)));

    if (options.size === 1) {
        const option = [...options][0].toLowerCase();

        return { title: `${option.charAt(0).toUpperCase()}${option.slice(1)}s`, one: option, many: `${option}s` };
    }

    return { title: 'Variants', one: 'variant', many: 'variants' };
}

/**
 * One product's stock on the School Admin's and the Specialist's phone (new
 * look, 27 Dec 2026, the user's choice "E"): the navy top with Back, the
 * name, its safety stock and Head Office's delivery days; three navy cards
 * (On hand, To sell, To order) that each open a pop-up in the middle of the
 * screen, To order listing only the sizes or colors to reorder with their
 * eStore item codes; each size or color with its Reorder Point and pieces to
 * sell (red Out of stock, amber Reorder now); and Latest changes in a pop-up,
 * the 5 newest first, with Show more. The Specialist also sees the Price
 * card (29 Dec 2026, design C: green Available or yellow On Sale, the sale
 * price and its last day) and Put on Sale / Change Sale beside Latest
 * changes, as on the website; Adjust Stock under them opens the website's
 * Stock Adjustments in a pop-up (29 Dec 2026, design A).
 */
export default function StockScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const insets = useSafeAreaInsets();
    const { request, user } = useAuth();
    const [stock, setStock] = useState<ProductStockView | null>(null);
    const [saleOpen, setSaleOpen] = useState(false);
    const [adjustOpen, setAdjustOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [popup, setPopup] = useState<CardPopup | null>(null);
    const [changesOpen, setChangesOpen] = useState(false);

    const load = useCallback(
        () =>
            request<ProductStockView>(`/specialist/stock/${id}`)
                .then((loaded) => {
                    setStock(loaded);
                    setError(null);
                })
                .catch((caught) =>
                    setError(
                        caught instanceof ApiError && caught.status === 404
                            ? 'This product was not found.'
                            : loadErrorMessage(caught, 'The stock could not be loaded.'),
                    ),
                ),
        [id, request],
    );

    useEffect(() => {
        void load();
    }, [load]);

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const product = stock?.product;
    const watched = product?.is_sold ?? false;
    const toOrder = stock?.variants.reduce((sum, variant) => sum + (variant.reorder?.suggested ?? 0), 0) ?? 0;
    const words = stock ? optionWords(stock) : null;
    // Only the Specialist puts products on sale (the School Admin's page stays as it was).
    const price = user?.role === 'specialist' ? (stock?.price ?? null) : null;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="flex-1">
                        <Text numberOfLines={1} className="font-sans-bold text-xl text-white">
                            {product?.name ?? 'Product'}
                        </Text>
                        <Text numberOfLines={1} className="font-sans text-xs text-slate-300">
                            {product === undefined
                                ? error
                                    ? ' '
                                    : 'Loading…'
                                : watched
                                  ? `Safety stock ${pieces(product.low_stock_alert_at)}${product.lead_days ? ` · Head Office delivers in ${product.lead_days} ${product.lead_days === 1 ? 'day' : 'days'}` : ''}`
                                  : 'Not watched for reorder'}
                        </Text>
                    </View>
                </View>
            </View>

            {error && stock === null ? (
                <LoadError message={error} onRetry={load} className="mx-4 mt-4" />
            ) : stock === null || product === undefined || words === null ? (
                <LoadingShapes />
            ) : (
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 8 }}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                >
                    {error && <LoadError message={error} onRetry={load} className="" compact />}

                    {price ? (
                        <>
                            <View className="flex-row gap-2">
                                <FigureCard label="On hand" labelColor="#93c5fd" value={pieces(product.stock_on_hand)} onPress={() => setPopup('on_hand')} />
                                <FigureCard
                                    label="To sell"
                                    labelColor="#86efac"
                                    value={pieces(product.free_to_sell ?? product.stock_on_hand)}
                                    onPress={() => setPopup('to_sell')}
                                />
                            </View>
                            <View className="flex-row gap-2">
                                <FigureCard label="To order" labelColor="#fcd34d" value={watched ? pieces(toOrder) : '—'} onPress={() => setPopup('to_order')} />
                                <PriceCard price={price} onPress={price.can_sell ? () => setSaleOpen(true) : undefined} />
                            </View>
                        </>
                    ) : (
                        <View className="flex-row gap-2">
                            <FigureCard label="On hand" labelColor="#93c5fd" value={pieces(product.stock_on_hand)} onPress={() => setPopup('on_hand')} />
                            <FigureCard
                                label="To sell"
                                labelColor="#86efac"
                                value={pieces(product.free_to_sell ?? product.stock_on_hand)}
                                onPress={() => setPopup('to_sell')}
                            />
                            <FigureCard label="To order" labelColor="#fcd34d" value={watched ? pieces(toOrder) : '—'} onPress={() => setPopup('to_order')} />
                        </View>
                    )}

                    <Text className="mx-0.5 mt-1 font-sans-bold text-xs uppercase tracking-wide text-slate-500">
                        {product.has_options ? `${words.title} (${stock.variants.length})` : words.title} · pieces to sell
                    </Text>
                    <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        {stock.variants.map((variant, position) => (
                            <VariantLine
                                key={variant.id}
                                variant={variant}
                                name={product.has_options ? variant.label : (variant.estore_item_code ?? product.name)}
                                first={position === 0}
                            />
                        ))}
                    </View>

                    {price && !price.can_sell && (
                        <Text className="mt-1 text-center font-sans-bold text-[13.5px]" style={{ color: AMBER }}>
                            {price.status === 'available' ? 'There is nothing in stock to put on sale.' : 'Only Available products can be put on sale.'}
                        </Text>
                    )}
                    <View className="mt-1 flex-row gap-2">
                        <Pressable
                            onPress={() => setChangesOpen(true)}
                            accessibilityRole="button"
                            className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                        >
                            <History size={17} color="#334155" />
                            <Text className="font-sans-bold text-sm text-slate-700">
                                {price ? 'Latest changes' : `Latest changes (${stock.movements.total.toLocaleString('en-PH')})`}
                            </Text>
                        </Pressable>
                        {price && (
                            <Pressable
                                onPress={() => setSaleOpen(true)}
                                disabled={!price.can_sell}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: !price.can_sell }}
                                className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                                style={{ backgroundColor: NAVY, opacity: price.can_sell ? 1 : 0.4 }}
                            >
                                <Flame size={17} color="#ffffff" />
                                <Text className="font-sans-bold text-sm text-white">{price.status === 'on_sale' ? 'Change Sale' : 'Put on Sale'}</Text>
                            </Pressable>
                        )}
                    </View>
                    {price && (
                        <Pressable
                            onPress={() => setAdjustOpen(true)}
                            accessibilityRole="button"
                            className="h-12 flex-row items-center justify-center gap-2 rounded-xl border-2 bg-white active:bg-slate-50"
                            style={{ borderColor: NAVY }}
                        >
                            <SlidersHorizontal size={17} color={NAVY} />
                            <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                                Adjust Stock
                            </Text>
                        </Pressable>
                    )}
                </ScrollView>
            )}

            {stock && words && (
                <>
                    <CardPopups stock={stock} words={words} toOrder={toOrder} open={popup} onClose={() => setPopup(null)} />
                    <LatestChanges stock={stock} productId={id} open={changesOpen} onClose={() => setChangesOpen(false)} />
                    {price && (
                        <PutOnSaleSheet
                            productId={stock.product.id}
                            productName={stock.product.name}
                            onSale={price.status === 'on_sale'}
                            open={saleOpen}
                            onClose={() => setSaleOpen(false)}
                            onSaved={() => void load()}
                        />
                    )}
                    {price && (
                        <AdjustStockSheet
                            productId={stock.product.id}
                            productName={stock.product.name}
                            open={adjustOpen}
                            onClose={() => setAdjustOpen(false)}
                            onSaved={() => void load()}
                        />
                    )}
                </>
            )}
        </View>
    );
}

/** A navy figure card (as on the Dashboard); tapping it shows what is behind the figure. */
function FigureCard({ label, labelColor, value, onPress }: { label: string; labelColor: string; value: string; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${value}. View details.`}
            className="flex-1 rounded-2xl px-3 py-2.5 active:opacity-85"
            style={{ backgroundColor: NAVY }}
        >
            <Text className="font-sans-bold text-[11.5px]" style={{ color: labelColor }}>
                {label}
            </Text>
            <Text numberOfLines={1} className="mt-0.5 font-sans-bold text-[17px] text-white">
                {value}
            </Text>
        </Pressable>
    );
}

/** The Price card (design C): white label, green Available or yellow On Sale, the sale price over the crossed-out normal one and its last day. */
function PriceCard({ price, onPress }: { price: ProductPrice; onPress?: () => void }) {
    const onSale = price.status === 'on_sale' && price.sale_low !== null;
    const normal = price.normal_low === price.normal_high ? formatPeso(price.normal_low) : `from ${formatPeso(price.normal_low)}`;
    const pill =
        price.status === 'on_sale'
            ? { text: NAVY, background: YELLOW }
            : price.status === 'available'
              ? { text: '#047857', background: '#d1fae5' }
              : { text: '#334155', background: '#e2e8f0' };

    return (
        <Pressable
            onPress={onPress}
            disabled={!onPress}
            accessibilityRole="button"
            accessibilityLabel={`Price, ${onSale ? formatPeso(price.sale_low) : normal}, ${price.status_label}`}
            className="flex-1 rounded-2xl px-3 py-2.5 active:opacity-85"
            style={{ backgroundColor: NAVY }}
        >
            <View className="flex-row items-center justify-between gap-1">
                <Text className="font-sans-bold text-[11.5px] text-slate-200">Price</Text>
                <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: pill.background }}>
                    <Text className="font-sans-bold text-[10.5px]" style={{ color: pill.text }}>
                        {price.status_label}
                    </Text>
                </View>
            </View>
            {onSale ? (
                <>
                    <View className="mt-0.5 flex-row items-baseline gap-1.5">
                        <Text numberOfLines={1} className="font-sans-bold text-[17px]" style={{ color: YELLOW }}>
                            {formatPeso(price.sale_low)}
                        </Text>
                        <Text numberOfLines={1} className="font-sans text-[11.5px] text-slate-400 line-through">
                            {formatPeso(price.normal_low)}
                        </Text>
                    </View>
                    {price.sale_ends_at && <Text className="font-sans text-[11px] text-slate-300">until {formatDate(price.sale_ends_at)}</Text>}
                </>
            ) : (
                <Text numberOfLines={1} adjustsFontSizeToFit className="mt-0.5 font-sans-bold text-[17px] text-white">
                    {normal}
                </Text>
            )}
        </Pressable>
    );
}

/** One size or color: its Reorder Point and how many to order; its pieces to sell on the right. */
function VariantLine({ variant, name, first }: { variant: Variant; name: string; first: boolean }) {
    const reorder = variant.reorder ?? null;
    const look = reorder ? statusLook[reorder.status] : null;
    const free = toSell(variant);
    const color = variant.is_draft || reorder === null ? '#94a3b8' : (look?.color ?? '#0f172a');
    const note = variant.is_draft ? 'Draft' : (look?.label ?? null);

    return (
        <View className={`flex-row items-center gap-2.5 px-3.5 py-3 ${first ? '' : 'border-t border-slate-100'}`}>
            <View className="flex-1">
                <Text className="font-sans-bold text-sm text-slate-900">{name}</Text>
                {reorder ? (
                    <Text className="mt-0.5 font-sans text-xs text-slate-500">
                        Reorder Point {pieces(reorder.reorder_point)}
                        {reorder.suggested > 0 ? ` · order ${pieces(reorder.suggested)}` : ''}
                        {reorder.on_order > 0 ? <Text style={{ color: BLUE }}> · {pieces(reorder.on_order)} on order</Text> : null}
                    </Text>
                ) : (
                    <Text className="mt-0.5 font-sans text-xs text-slate-500">
                        {variant.estore_item_code ? 'Not watched for reorder' : 'Not linked to an eStore item yet'}
                    </Text>
                )}
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-[15px]" style={{ color }}>
                    {pieces(free)}
                </Text>
                {note && (
                    <Text className="font-sans-bold text-[11.5px]" style={{ color }}>
                        {note}
                    </Text>
                )}
            </View>
        </View>
    );
}

/** A row in a pop-up: the name, one or two grey lines, and a figure on the right. */
function PopupRow({
    name,
    lines,
    right,
    rightLabel,
    rightColor = '#0f172a',
    first,
}: {
    name: string;
    lines: React.ReactNode[];
    right: string;
    rightLabel?: string;
    rightColor?: string;
    first: boolean;
}) {
    return (
        <View className={`flex-row items-center gap-2.5 py-3 ${first ? '' : 'border-t border-slate-100'}`}>
            <View className="flex-1">
                <Text className="font-sans-bold text-[15px] text-slate-900">{name}</Text>
                {lines.map((line, index) => (
                    <Text key={index} className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                        {line}
                    </Text>
                ))}
            </View>
            <View className="items-end">
                {rightLabel && <Text className="font-sans-bold text-[11.5px] text-slate-500">{rightLabel}</Text>}
                <Text className="font-sans-bold text-[16px]" style={{ color: rightColor }}>
                    {right}
                </Text>
            </View>
        </View>
    );
}

/** What the three navy cards open: On hand, To sell, and To order (only the sizes or colors to reorder). */
function CardPopups({
    stock,
    words,
    toOrder,
    open,
    onClose,
}: {
    stock: ProductStockView;
    words: { one: string; many: string };
    toOrder: number;
    open: CardPopup | null;
    onClose: () => void;
}) {
    const { product, variants } = stock;
    const nameOf = (variant: Variant): string => (product.has_options ? variant.label : (variant.estore_item_code ?? product.name));
    const held = product.stock_on_hand - (product.free_to_sell ?? product.stock_on_hand);
    const toReorder = variants.filter((variant) => (variant.reorder?.suggested ?? 0) > 0);
    const onOrder = variants.reduce((sum, variant) => sum + (variant.reorder?.on_order ?? 0), 0);

    if (open === 'on_hand') {
        return (
            <CenterPopup
                open
                onClose={onClose}
                title="On hand"
                subtitle={`${pieces(product.stock_on_hand)} on the shelf · ${held.toLocaleString('en-PH')} held for orders`}
            >
                {variants.map((variant, position) => {
                    const variantHeld = variant.stock_on_hand - toSell(variant);

                    return (
                        <PopupRow
                            key={variant.id}
                            name={nameOf(variant)}
                            lines={[
                                `${variantHeld === 0 ? 'none held' : `${variantHeld.toLocaleString('en-PH')} held for ${variantHeld === 1 ? 'an order' : 'orders'}`} · ${toSell(variant).toLocaleString('en-PH')} to sell`,
                            ]}
                            right={pieces(variant.stock_on_hand)}
                            first={position === 0}
                        />
                    );
                })}
                <Text className="mt-1.5 font-sans text-[12.5px] leading-5 text-slate-500">
                    Held pieces belong to buyers&apos; orders that are not released yet, so they cannot be sold again.
                </Text>
            </CenterPopup>
        );
    }

    if (open === 'to_sell') {
        return (
            <CenterPopup open onClose={onClose} title="To sell" subtitle={`${pieces(product.free_to_sell ?? product.stock_on_hand)} buyers can still order`}>
                {variants.map((variant, position) => {
                    const reorder = variant.reorder ?? null;
                    const look = reorder ? statusLook[reorder.status] : null;
                    const line = variant.is_draft
                        ? 'Draft · not sold yet'
                        : reorder === null
                          ? 'Not watched for reorder'
                          : reorder.status === 'out_of_stock'
                            ? 'Out of stock'
                            : `${look?.label ? `${look.label} · ` : ''}Reorder Point ${pieces(reorder.reorder_point)}`;

                    return (
                        <PopupRow
                            key={variant.id}
                            name={nameOf(variant)}
                            lines={[line]}
                            right={pieces(toSell(variant))}
                            rightColor={variant.is_draft || reorder === null ? '#94a3b8' : (look?.color ?? '#0f172a')}
                            first={position === 0}
                        />
                    );
                })}
            </CenterPopup>
        );
    }

    if (open === 'to_order') {
        if (!product.is_sold) {
            return (
                <CenterPopup open onClose={onClose} title="To order" subtitle="Not watched for reorder">
                    <Text className="py-2 font-sans text-sm leading-5 text-slate-600">
                        Preorder and Draft products are not watched for reorder. They are ordered from Head Office as buyers preorder them.
                    </Text>
                </CenterPopup>
            );
        }

        return (
            <CenterPopup
                open
                onClose={onClose}
                title="To order"
                subtitle={
                    toReorder.length === 0
                        ? 'Nothing to reorder'
                        : `${toReorder.length} ${toReorder.length === 1 ? words.one : words.many} to reorder · ${pieces(toOrder)} in all`
                }
            >
                {toReorder.length === 0 ? (
                    <View className="items-center py-3">
                        <View className="h-[60px] w-[60px] items-center justify-center rounded-full bg-emerald-100">
                            <Check size={28} color="#16a34a" strokeWidth={2.4} />
                        </View>
                        <Text className="mt-2 font-sans-bold text-[15px] text-slate-900">
                            Every {product.has_options ? words.one : 'item'} has enough stock
                        </Text>
                    </View>
                ) : (
                    toReorder.map((variant, position) => {
                        const reorder = variant.reorder as ReorderView;
                        const look = statusLook[reorder.status];

                        return (
                            <PopupRow
                                key={variant.id}
                                name={product.has_options ? variant.label : product.name}
                                lines={[
                                    variant.estore_item_code ?? 'Not linked to an eStore item yet',
                                    <Text key="status">
                                        {look.label && <Text style={{ color: look.color, fontFamily: 'InstrumentSans_700Bold' }}>{look.label} · </Text>}
                                        {reorder.status === 'out_of_stock' ? '' : `${toSell(variant).toLocaleString('en-PH')} to sell · `}
                                        Reorder Point {pieces(reorder.reorder_point)}
                                        {reorder.on_order > 0 ? ` · ${pieces(reorder.on_order)} on order` : ''}
                                    </Text>,
                                ]}
                                rightLabel="Order"
                                right={pieces(reorder.suggested)}
                                first={position === 0}
                            />
                        );
                    })
                )}
                {onOrder > 0 && (
                    <Text className="mt-1 text-center font-sans-bold text-[13px]" style={{ color: BLUE }}>
                        {pieces(onOrder)} {onOrder === 1 ? 'is' : 'are'} on order from Head Office.
                    </Text>
                )}
                {toReorder.length > 0 && (
                    <Text className="mt-1.5 font-sans text-[12.5px] leading-5 text-slate-500">
                        Order these in the eStore with their item codes.{' '}
                        {product.has_options ? `${words.many.charAt(0).toUpperCase()}${words.many.slice(1)}` : 'Items'} with enough stock are not listed.
                    </Text>
                )}
            </CenterPopup>
        );
    }

    return null;
}

/** The product's latest changes in a pop-up: the 5 newest, then Show more (20 more at a time from the server). */
function LatestChanges({ stock, productId, open, onClose }: { stock: ProductStockView; productId: string; open: boolean; onClose: () => void }) {
    const { request } = useAuth();
    const [rows, setRows] = useState<Movement[]>(stock.movements.data);
    const [page, setPage] = useState(stock.movements.current_page);
    const [shown, setShown] = useState(FIRST_CHANGES);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState<string | null>(null);
    const total = stock.movements.total;
    const hasOptions = stock.product.has_options;

    // Each time it opens (or the page reloads): back to the 5 newest.
    useEffect(() => {
        if (open) {
            setRows(stock.movements.data);
            setPage(stock.movements.current_page);
            setShown(FIRST_CHANGES);
            setMoreError(null);
        }
    }, [open, stock]);

    const showMore = async (): Promise<void> => {
        if (shown < rows.length) {
            setShown(rows.length);

            return;
        }

        setLoadingMore(true);
        setMoreError(null);

        try {
            const next = await request<ProductStockView>(`/specialist/stock/${productId}?page=${page + 1}`);
            setRows((current) => [...current, ...next.movements.data]);
            setPage(next.movements.current_page);
            setShown((current) => current + next.movements.data.length);
        } catch (caught) {
            setMoreError(loadErrorMessage(caught, 'The older changes could not be loaded.'));
        } finally {
            setLoadingMore(false);
        }
    };

    const visible = rows.slice(0, shown);

    return (
        <CenterPopup open={open} onClose={onClose} title="Latest changes" subtitle={`${stock.product.name} · newest first`}>
            {total === 0 ? (
                <View className="items-center px-4 py-5">
                    <View className="h-[72px] w-[72px] items-center justify-center rounded-full bg-slate-200">
                        <History size={32} color="#64748b" strokeWidth={2.2} />
                    </View>
                    <Text className="mt-3 text-center font-sans-bold text-lg text-slate-900">No changes yet</Text>
                    <Text className="mt-1 text-center font-sans text-sm text-slate-500">Deliveries, sales and corrections show here.</Text>
                </View>
            ) : (
                <>
                    {visible.map((movement, position) => (
                        <ChangeRow key={movement.id} movement={movement} hasOptions={hasOptions} first={position === 0} />
                    ))}
                    {moreError && <Text className="mt-2 text-center font-sans-semibold text-[13px] text-red-600">{moreError}</Text>}
                    {visible.length < total ? (
                        <Pressable
                            onPress={() => void showMore()}
                            disabled={loadingMore}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: loadingMore, busy: loadingMore }}
                            className="mt-2 h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                        >
                            {loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                            <Text className="font-sans-bold text-sm text-slate-700">
                                {loadingMore ? 'Loading…' : moreError ? 'Try again' : `Show more (${visible.length} of ${total.toLocaleString('en-PH')})`}
                            </Text>
                        </Pressable>
                    ) : (
                        <View className="mt-2.5 items-center gap-2">
                            <Text className="font-sans text-[12.5px] text-slate-500">
                                {total === 1 ? 'The only change is shown.' : `All ${total.toLocaleString('en-PH')} changes are shown.`}
                            </Text>
                            <View className="flex-row items-center gap-1.5">
                                <Monitor size={14} color="#64748b" />
                                <Text className="font-sans-semibold text-xs text-slate-500">Correct stock is on the website&apos;s Stock History.</Text>
                            </View>
                        </View>
                    )}
                </>
            )}
        </CenterPopup>
    );
}

/** One change: what happened, + / − pieces, when, the pieces after, and the order, delivery or reason. */
function ChangeRow({ movement, hasOptions, first }: { movement: Movement; hasOptions: boolean; first: boolean }) {
    return (
        <View className={`gap-0.5 py-2.5 ${first ? '' : 'border-t border-slate-100'}`}>
            <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 font-sans-bold text-[13.5px] text-slate-900">
                    {movement.type_label}
                    {hasOptions ? ` · ${movement.variant_label}` : ''}
                </Text>
                <Text className="font-sans-bold text-[13.5px]" style={{ color: movement.quantity < 0 ? RED : '#047857' }}>
                    {movement.quantity > 0 ? '+' : '−'}
                    {pieces(Math.abs(movement.quantity))}
                </Text>
            </View>
            <Text className="font-sans text-xs text-slate-500">
                {formatDateTime(movement.created_at)} · {pieces(movement.balance_after)} after
            </Text>
            {movement.order && (
                <Text className="font-sans text-xs text-slate-600">
                    Order {movement.order.number} · {movement.order.student_name}
                </Text>
            )}
            {movement.delivery && (
                <Text className="font-sans text-xs text-slate-600">
                    Delivery {formatDate(movement.delivery.received_on)}
                    {movement.delivery.order_number ? ` · Order #${movement.delivery.order_number}` : ''}
                </Text>
            )}
            {(movement.reason_label || movement.note) && (
                <Text className="font-sans text-xs text-slate-600">{[movement.reason_label, movement.note].filter(Boolean).join(' · ')}</Text>
            )}
        </View>
    );
}

/** While loading: grey shapes of the three cards and the rows. */
function LoadingShapes() {
    return (
        <View className="gap-2 p-3.5">
            <View className="flex-row gap-2">
                {[0, 1, 2].map((key) => (
                    <View key={key} className="h-[62px] flex-1 rounded-2xl bg-slate-200" />
                ))}
            </View>
            {[0, 1, 2, 3].map((key) => (
                <View key={key} className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3.5">
                    <View className="flex-1 gap-2">
                        <View className="h-3 w-2/5 rounded-md bg-slate-200" />
                        <View className="h-2.5 w-3/5 rounded-md bg-slate-100" />
                    </View>
                    <View className="h-3.5 w-12 rounded-md bg-slate-200" />
                </View>
            ))}
        </View>
    );
}
