import { router, useFocusEffect, useIsFocused, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
    Bell,
    Boxes,
    CalendarClock,
    ChartColumn,
    ChevronRight,
    CircleCheck,
    ClipboardList,
    ClipboardPaste,
    Gift,
    Hourglass,
    Megaphone,
    Package,
    PackageCheck,
    ScanLine,
    Search,
    ShoppingCart,
    Truck,
    UserRound,
    X,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon, Polyline } from 'react-native-svg';

import BottomSheet from '@/components/BottomSheet';
import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { WebsiteFigureCards } from '@/components/WebsiteFigureCard';
import { ApiError, actionError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { countOptions, formatPeso, initials } from '@/lib/format';
import { sizesLine } from '@/lib/preorders';
import { useNotifications } from '@/lib/notifications';
import type { SpecialistDashboard, SpecialistOrder } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Orders to release shown on the Dashboard; View all opens the rest. */
const RELEASE_SHOWN = 3;

/** The graph's height, without the date labels. */
const GRAPH_HEIGHT = 61;

type OpenSheet = 'release' | 'pay' | 'reorder' | 'preorders' | null;

/** "Good morning" until noon, "Good afternoon" until 6 PM, then "Good evening". */
function greeting(now: Date = new Date()): string {
    const hour = now.getHours();

    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function count(quantity: number, one: string, many: string): string {
    return `${quantity.toLocaleString('en-PH')} ${quantity === 1 ? one : many}`;
}

/** "Dec 10" from "2026-12-10". */
function dayLabel(date: string): string {
    const [, month, day] = date.slice(0, 10).split('-').map(Number);

    return `${MONTHS[month - 1]} ${day}`;
}

/** The items in an order ("4 items"), counted the same as on the Orders page. */
function itemsCount(order: SpecialistOrder): string {
    return count(order.items.length, 'item', 'items');
}

/**
 * The Specialist's Dashboard on the phone (new look, 27 Dec 2026, the
 * user's choice "B with A's Scan"), like the School Admin's: the navy top
 * with the greeting, the bell, the initials (My Account) and the slip
 * number search; Sales this month in the big navy card with a line for
 * each day (the website dashboard's This Month graph); To release, To pay
 * To reorder and Preorders in small cards, two by two, each opening a pop-up
 * in the center (Preorders, 29 Dec 2026: what to order in the eStore, then
 * Open Preorders); and
 * the first orders to release. The bar at the bottom opens Orders, Stock
 * In, Scan (the yellow button in the middle), Products and Profile; Back
 * returns here.
 */
export default function SpecialistDashboardScreen() {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { user, request } = useAuth();
    const { unreadCount, refresh: refreshNotifications } = useNotifications();
    const [dashboard, setDashboard] = useState<SpecialistDashboard | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [sheet, setSheet] = useState<OpenSheet>(null);
    const [typed, setTyped] = useState('');
    const [searching, setSearching] = useState(false);
    const [notFound, setNotFound] = useState<string | null>(null);

    const load = useCallback(
        () =>
            request<SpecialistDashboard>('/specialist/dashboard')
                .then((answer) => {
                    setDashboard(answer);
                    setError(null);
                })
                .catch((caught) => setError(loadErrorMessage(caught, 'The dashboard could not be loaded.'))),
        [request],
    );

    // Fresh figures and bell count every time he comes back here.
    useFocusEffect(
        useCallback(() => {
            void load();
            refreshNotifications().catch(() => undefined);
        }, [load, refreshNotifications]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await Promise.all([load(), refreshNotifications().catch(() => undefined)]);
        setRefreshing(false);
    };

    const findSlip = async (): Promise<void> => {
        const code = typed.trim();

        if (code === '' || searching) {
            return;
        }

        setSearching(true);
        setNotFound(null);

        try {
            await request(`/specialist/slips/${encodeURIComponent(code)}`);
            setTyped('');
            router.push({ pathname: '/slip-check', params: { code } });
        } catch (caught) {
            if (offlineAction(caught, findSlip)) {
                return;
            }

            setNotFound(
                caught instanceof ApiError && caught.status === 404
                    ? `No slip matches ${code}.`
                    : actionError(caught, 'The slip could not be looked up. Try again.'),
            );
        } finally {
            setSearching(false);
        }
    };

    const openOrder = (order: SpecialistOrder): void => {
        setSheet(null);
        router.push(`/staff-order/${order.id}`);
    };

    const sales = dashboard?.sales;
    const release = dashboard?.to_release;
    const pay = dashboard?.to_pay;
    const reorder = dashboard?.reorder;
    const preorders = dashboard?.preorders;
    const firstName = (user?.name ?? '').split(' ')[0];

    return (
        <View className="flex-1 bg-page">
            {isFocused && <StatusBar style="light" />}
            <ScrollView
                className="flex-1"
                contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {/* The navy top: logo, greeting, the bell, the initials (My Account) and the slip search. */}
                <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
                    <View className="flex-row items-center gap-2.5">
                        <View className="h-[42px] w-[42px] items-center justify-center overflow-hidden rounded-[10px]" style={{ backgroundColor: YELLOW }}>
                            <Image source={require('../../assets/sti-logo.png')} style={{ width: 37, height: 38 }} resizeMode="contain" />
                        </View>
                        <View className="min-w-0 flex-1">
                            <Text numberOfLines={1} className="font-sans-bold text-xl text-white">
                                {greeting()}
                                {firstName ? `, ${firstName}` : ''}
                            </Text>
                            <Text className="font-sans text-[15px] text-slate-300">Specialist</Text>
                        </View>
                        <Pressable
                            onPress={() => router.push('/notifications')}
                            accessibilityRole="button"
                            accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                            hitSlop={6}
                            className="h-10 w-10 items-center justify-center rounded-full active:bg-white/15"
                        >
                            <Bell size={24} color="#ffffff" />
                            {unreadCount > 0 && (
                                <View
                                    className="absolute right-0 top-0 min-w-[18px] items-center rounded-full border-2 bg-red-500 px-1"
                                    style={{ borderColor: NAVY }}
                                >
                                    <Text className="font-sans-bold text-[10px] text-white">{unreadCount > 99 ? '99+' : unreadCount}</Text>
                                </View>
                            )}
                        </Pressable>
                        <Pressable
                            onPress={() => router.push('/account')}
                            accessibilityRole="button"
                            accessibilityLabel={`My Account${user?.name ? `, ${user.name}` : ''}`}
                            hitSlop={6}
                            className="h-[42px] w-[42px] items-center justify-center rounded-full active:opacity-70"
                            style={{ backgroundColor: YELLOW }}
                        >
                            <Text className="font-sans-bold text-base" style={{ color: NAVY }}>
                                {initials(user?.name ?? '')}
                            </Text>
                        </Pressable>
                    </View>

                    <View
                        className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5"
                        style={{ borderWidth: 2, borderColor: notFound ? '#ef4444' : '#ffffff' }}
                    >
                        <Search size={20} color="#94a3b8" />
                        <TextInput
                            value={typed}
                            onChangeText={(text) => {
                                setTyped(text);
                                setNotFound(null);
                            }}
                            onSubmitEditing={() => void findSlip()}
                            placeholder="Slip number"
                            placeholderTextColor="#94a3b8"
                            autoCapitalize="characters"
                            autoCorrect={false}
                            returnKeyType="search"
                            maxLength={60}
                            accessibilityLabel="Slip number"
                            className="h-11 flex-1 font-sans text-[16.5px] text-slate-900"
                        />
                        {searching ? (
                            <ActivityIndicator size="small" color={NAVY} />
                        ) : (
                            typed !== '' && (
                                <Pressable
                                    onPress={() => {
                                        setTyped('');
                                        setNotFound(null);
                                    }}
                                    accessibilityLabel="Clear"
                                    hitSlop={10}
                                >
                                    <X size={18} color="#64748b" />
                                </Pressable>
                            )
                        )}
                    </View>
                    {notFound && <Text className="mt-2 font-sans-bold text-[14.5px] text-red-300">{notFound}</Text>}
                </View>

                <View className="gap-2.5 p-3.5">
                    {error && dashboard !== null && <LoadError message={error} onRetry={load} className="" compact />}

                    {dashboard === null ? (
                        error ? (
                            <LoadError message={error} onRetry={load} className="" />
                        ) : (
                            <SkeletonCards />
                        )
                    ) : (
                        <>
                            {/* Sales this month: not a button (the user's design). */}
                            <View className="rounded-[18px] px-4 py-3.5" style={{ backgroundColor: NAVY }}>
                                <View className="flex-row items-baseline justify-between">
                                    <Text className="font-sans-bold text-[15px] text-slate-200">Sales this month</Text>
                                    <Text className="font-sans text-[15px] text-slate-200">{count(sales!.totals.orders, 'order', 'orders')}</Text>
                                </View>
                                <Text numberOfLines={1} adjustsFontSizeToFit className="font-sans-bold text-[36px]" style={{ color: YELLOW }}>
                                    {formatPeso(sales!.totals.sales_centavos)}
                                </Text>
                                <Text className="font-sans text-[15px] text-slate-200">
                                    {sales!.totals.orders === 0
                                        ? 'No sales yet this month'
                                        : sales!.totals.profit_centavos === null
                                          ? 'Profit not known (no Cost yet)'
                                          : `Profit ${formatPeso(sales!.totals.profit_centavos)}`}
                                </Text>
                                <SalesLine days={sales!.days} />
                            </View>

                            <WebsiteFigureCards
                                rows={[
                                    [
                                        {
                                            label: 'To release',
                                            icon: Package,
                                            navy: true,
                                            value: `${release!.count.toLocaleString('en-PH')} ${release!.count === 1 ? 'order' : 'orders'}`,
                                            onPress: () => setSheet('release'),
                                        },
                                        {
                                            label: 'To pay',
                                            icon: Hourglass,
                                            navy: true,
                                            value: `${pay!.count.toLocaleString('en-PH')} ${pay!.count === 1 ? 'order' : 'orders'}`,
                                            onPress: () => setSheet('pay'),
                                        },
                                    ],
                                    [
                                        {
                                            label: 'To reorder',
                                            icon: ShoppingCart,
                                            navy: true,
                                            value: `${reorder!.count.toLocaleString('en-PH')} ${reorder!.count === 1 ? 'product' : 'products'}`,
                                            onPress: () => setSheet('reorder'),
                                        },
                                        {
                                            label: 'Preorders',
                                            icon: CalendarClock,
                                            navy: true,
                                            value: `${preorders!.pieces.toLocaleString('en-PH')} ${preorders!.pieces === 1 ? 'pc' : 'pcs'}`,
                                            onPress: () => setSheet('preorders'),
                                        },
                                    ],
                                ]}
                            />
                            <FreeUniformsRow figures={dashboard!.free_uniforms} />
                            <ScanPoRow />
                            <ReportsRow />
                            <TellTopBuyersRow />

                            <View className="mt-1.5">
                                <View className="min-h-9 flex-row items-center justify-between px-0.5 pb-2">
                                    <Text className="font-sans-bold text-lg text-slate-900">To release</Text>
                                    {release!.count > RELEASE_SHOWN && (
                                        <Pressable
                                            onPress={() => router.push('/staff-orders')}
                                            accessibilityRole="button"
                                            accessibilityLabel="View all orders to release"
                                            className="h-[34px] justify-center rounded-lg border border-slate-200 bg-white px-3 active:bg-slate-100"
                                        >
                                            <Text className="font-sans-bold text-[14.5px] text-slate-900">View all</Text>
                                        </Pressable>
                                    )}
                                </View>
                                {release!.count === 0 ? (
                                    <View className="items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-6">
                                        <PackageCheck size={30} color="#047857" />
                                        <Text className="font-sans-bold text-base text-slate-900">No order to release</Text>
                                        <Text className="text-center font-sans text-sm text-slate-500">Paid orders show here until they are handed over.</Text>
                                    </View>
                                ) : (
                                    <View className="gap-2">
                                        {release!.orders.slice(0, RELEASE_SHOWN).map((order) => (
                                            <Pressable
                                                key={order.id}
                                                onPress={() => openOrder(order)}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Order ${order.number ?? ''}, ${order.student_name}, ${formatPeso(order.total_centavos)}`}
                                                className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
                                            >
                                                <View className="min-w-0 flex-1">
                                                    <Text numberOfLines={1} className="font-sans-bold text-[17px] text-slate-900">
                                                        {order.number ?? 'No number'}
                                                    </Text>
                                                    <Text numberOfLines={1} className="font-sans text-[14.5px] text-slate-500">
                                                        {order.student_name}
                                                    </Text>
                                                </View>
                                                <Text className="font-sans-bold text-[16.5px] text-slate-900">{formatPeso(order.total_centavos)}</Text>
                                                <ChevronRight size={20} color="#94a3b8" />
                                            </Pressable>
                                        ))}
                                    </View>
                                )}
                            </View>
                        </>
                    )}
                </View>
            </ScrollView>

            {/* The pages, always in reach; Scan is the yellow button in the middle (no Dashboard button: Back returns here). */}
            <View
                className="absolute bottom-0 left-0 right-0 flex-row items-end border-t border-slate-200 bg-white pt-2"
                style={{ paddingBottom: insets.bottom + 8 }}
            >
                <BarButton icon={<ClipboardList size={22} color={NAVY} />} label="Orders" to="/staff-orders" />
                <BarButton icon={<Truck size={22} color={NAVY} />} label="Stock In" to="/staff-deliveries" />
                <Pressable
                    onPress={() => router.push('/scan-slip')}
                    accessibilityRole="button"
                    accessibilityLabel="Scan a slip"
                    className="flex-1 items-center gap-1 pb-1 active:opacity-70"
                >
                    <View
                        className="-mt-8 h-[58px] w-[58px] items-center justify-center rounded-full border-4 border-white"
                        style={{
                            backgroundColor: YELLOW,
                            shadowColor: NAVY,
                            shadowOpacity: 0.3,
                            shadowRadius: 8,
                            shadowOffset: { width: 0, height: 3 },
                            elevation: 6,
                        }}
                    >
                        <ScanLine size={24} color={NAVY} />
                    </View>
                    <Text className="font-sans-bold text-[13px]" style={{ color: NAVY }}>
                        Scan
                    </Text>
                </Pressable>
                <BarButton icon={<Boxes size={22} color={NAVY} />} label="Products" to="/staff-stock" />
                <BarButton icon={<UserRound size={22} color={NAVY} />} label="Profile" to="/account" />
            </View>

            {dashboard && (
                <>
                    <BottomSheet
                        plain
                        center
                        open={sheet === 'release'}
                        onClose={() => setSheet(null)}
                        title={`To release · ${count(release!.count, 'order', 'orders')}`}
                        subtitle="Paid at the cashier. Hand them over."
                        footer={
                            <SheetButton
                                label="Open Orders"
                                navy
                                onPress={() => {
                                    setSheet(null);
                                    router.push({ pathname: '/staff-orders', params: { show: 'paid' } });
                                }}
                            />
                        }
                    >
                        {release!.orders.length === 0 ? (
                            <EmptyLine text="No order to release." />
                        ) : (
                            <View>
                                {release!.orders.map((order, index) => (
                                    <OrderSheetRow
                                        key={order.id}
                                        first={index === 0}
                                        order={order}
                                        detail={`${order.student_name} · ${itemsCount(order)}`}
                                        onPress={() => openOrder(order)}
                                    />
                                ))}
                            </View>
                        )}
                    </BottomSheet>

                    <BottomSheet
                        plain
                        center
                        open={sheet === 'pay'}
                        onClose={() => setSheet(null)}
                        title={`To pay · ${count(pay!.count, 'order', 'orders')}`}
                        subtitle="Not paid at the cashier yet."
                        footer={
                            <SheetButton
                                label="Open Orders"
                                navy
                                onPress={() => {
                                    setSheet(null);
                                    router.push({ pathname: '/staff-orders', params: { show: 'placed' } });
                                }}
                            />
                        }
                    >
                        {pay!.orders.length === 0 ? (
                            <EmptyLine text="Every order is paid." />
                        ) : (
                            <View>
                                {pay!.orders.map((order, index) => (
                                    <OrderSheetRow
                                        key={order.id}
                                        first={index === 0}
                                        order={order}
                                        detail={`${order.student_name}${order.placed_at ? ` · placed ${dayLabel(order.placed_at)}` : ''}`}
                                        onPress={() => openOrder(order)}
                                    />
                                ))}
                            </View>
                        )}
                    </BottomSheet>

                    <BottomSheet
                        plain
                        center
                        open={sheet === 'reorder'}
                        onClose={() => setSheet(null)}
                        title={`To reorder · ${count(reorder!.count, 'product', 'products')}`}
                        subtitle="Running low. Order them in the eStore."
                        footer={
                            <SheetButton
                                label="Open Products"
                                navy
                                onPress={() => {
                                    setSheet(null);
                                    router.push({ pathname: '/staff-stock', params: { tab: 'low' } });
                                }}
                            />
                        }
                    >
                        {reorder!.products.length === 0 ? (
                            <EmptyLine text="No product needs reordering." />
                        ) : (
                            <View>
                                {reorder!.products.map((product, index) => (
                                    <View
                                        key={product.product_id}
                                        className={`flex-row items-center gap-2.5 py-3 ${index === 0 ? '' : 'border-t border-slate-100'}`}
                                    >
                                        <View className="min-w-0 flex-1">
                                            <Text numberOfLines={1} className="font-sans-bold text-base text-slate-900">
                                                {product.product_name}
                                            </Text>
                                            <Text numberOfLines={1} className="font-sans text-sm text-slate-500">
                                                {product.variants_count > 1
                                                    ? `${countOptions(product.variants_count, product.option_name)}${product.out_of_stock_count > 0 ? ` · ${product.out_of_stock_count} out of stock` : ''}`
                                                    : product.out_of_stock_count > 0
                                                      ? 'Out of stock'
                                                      : `${product.variants[0]?.left ?? 0} left`}
                                            </Text>
                                        </View>
                                        {product.suggested > 0 ? (
                                            <View className="items-end">
                                                <Text className="font-sans-bold text-base text-slate-900">{count(product.suggested, 'pc', 'pcs')}</Text>
                                                <Text className="font-sans text-[12.5px] text-slate-500">suggested</Text>
                                            </View>
                                        ) : (
                                            <Text className="font-sans text-sm text-slate-500">On order</Text>
                                        )}
                                    </View>
                                ))}
                            </View>
                        )}
                    </BottomSheet>

                    <BottomSheet
                        plain
                        center
                        open={sheet === 'preorders'}
                        onClose={() => setSheet(null)}
                        title={`Preorders · ${count(preorders!.pieces, 'pc', 'pcs')} to order`}
                        subtitle="Closed. Order them in the eStore."
                        footer={
                            <SheetButton
                                label="Open Preorders"
                                navy
                                onPress={() => {
                                    setSheet(null);
                                    router.push('/staff-preorders');
                                }}
                            />
                        }
                    >
                        {preorders!.products.length === 0 ? (
                            <EmptyLine text="Nothing to order in the eStore." />
                        ) : (
                            <View>
                                {preorders!.products.map((product, index) => (
                                    <Pressable
                                        key={product.id}
                                        onPress={() => {
                                            setSheet(null);
                                            router.push({ pathname: '/staff-preorder/[id]', params: { id: String(product.id), stage: 'to_order' } });
                                        }}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Open ${product.name}`}
                                        className={`flex-row items-center gap-2.5 py-3 active:bg-slate-50 ${index === 0 ? '' : 'border-t border-slate-100'}`}
                                    >
                                        <View className="min-w-0 flex-1">
                                            <Text numberOfLines={1} className="font-sans-bold text-base text-slate-900">
                                                {product.name}
                                            </Text>
                                            <Text numberOfLines={1} className="font-sans text-sm text-slate-500">
                                                {sizesLine(product) || count(product.students_count, 'student', 'students')}
                                            </Text>
                                        </View>
                                        <Text className="font-sans-bold text-base text-slate-900">{count(product.pieces_total, 'pc', 'pcs')}</Text>
                                        <ChevronRight size={18} color="#94a3b8" />
                                    </Pressable>
                                ))}
                                {preorders!.count > preorders!.products.length && (
                                    <Text className="border-t border-slate-100 pt-3 text-center font-sans text-sm text-slate-500">
                                        {`${preorders!.products.length} of ${preorders!.count} products · Open Preorders for the rest`}
                                    </Text>
                                )}
                            </View>
                        )}
                    </BottomSheet>
                </>
            )}
        </View>
    );
}

/** A yellow line for each day of the month, with the first day, the best day and today under it. */
function SalesLine({ days }: { days: SpecialistDashboard['sales']['days'] }) {
    const [width, setWidth] = useState(0);
    const highest = Math.max(0, ...days.map((day) => day.sales_centavos));
    const step = days.length > 1 ? width / (days.length - 1) : 0;
    const points = days.map((day, index) => ({
        x: index * step,
        y: highest === 0 ? GRAPH_HEIGHT : GRAPH_HEIGHT - 2 - (day.sales_centavos / highest) * (GRAPH_HEIGHT - 8),
    }));
    const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
    const best = highest === 0 ? -1 : days.findIndex((day) => day.sales_centavos === highest);
    const showBest = best > 0 && best < days.length - 1;

    return (
        <View className="mt-2" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} accessible accessibilityLabel="Sales for each day this month">
            {width > 0 && days.length > 0 && (
                <Svg width={width} height={GRAPH_HEIGHT}>
                    {highest > 0 && <Polygon points={`0,${GRAPH_HEIGHT} ${line} ${width},${GRAPH_HEIGHT}`} fill="rgba(255,212,0,0.15)" />}
                    <Polyline
                        points={days.length > 1 ? line : `0,${GRAPH_HEIGHT} ${width},${GRAPH_HEIGHT}`}
                        fill="none"
                        stroke={YELLOW}
                        strokeWidth={2.2}
                        strokeLinejoin="round"
                    />
                </Svg>
            )}
            {days.length > 0 && (
                <View className="mt-0.5 h-[18px] flex-row justify-between">
                    <Text className="font-sans text-[12.5px] text-slate-400">{dayLabel(days[0].date)}</Text>
                    {showBest && (
                        <Text
                            className="absolute font-sans-bold text-[12.5px] text-slate-200"
                            style={{ left: Math.min(Math.max(points[best].x - 18, 44), Math.max(width - 96, 44)) }}
                        >
                            {dayLabel(days[best].date)}
                        </Text>
                    )}
                    {days.length > 1 && <Text className="font-sans text-[12.5px] text-slate-400">{dayLabel(days[days.length - 1].date)}</Text>}
                </View>
            )}
        </View>
    );
}

/** Free Uniforms under the cards: the students still waiting for a piece (amber) and the groups; opens the Free Uniforms page. */
function FreeUniformsRow({ figures }: { figures: SpecialistDashboard['free_uniforms'] }) {
    const waiting = figures.still_to_give;
    const groups = `${figures.groups.toLocaleString('en-PH')} ${figures.groups === 1 ? 'group' : 'groups'}`;
    const line =
        waiting > 0
            ? `${waiting.toLocaleString('en-PH')} ${waiting === 1 ? 'student' : 'students'} pending · ${groups}`
            : figures.groups === 0
              ? 'No groups yet'
              : `All sets given · ${groups}`;

    return (
        <Pressable
            onPress={() => router.push('/staff-free-uniforms')}
            accessibilityRole="button"
            accessibilityLabel={`Free Uniforms, ${line}. Open.`}
            className="min-h-[60px] flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 active:bg-slate-50"
        >
            <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: '#fef3c7' }}>
                <Gift size={20} color="#b45309" />
            </View>
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[16px] text-slate-900">Free Uniforms</Text>
                <Text numberOfLines={1} className="font-sans-semibold text-[13.5px]" style={{ color: waiting > 0 ? '#b45309' : '#64748b' }}>
                    {line}
                </Text>
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Scan eStore PO under Free Uniforms (as the website's Quick Actions): paste the order email, check it, save it. */
function ScanPoRow() {
    return (
        <Pressable
            onPress={() => router.push('/scan-estore-po')}
            accessibilityRole="button"
            accessibilityLabel="Scan eStore PO. Paste the order email. Open."
            className="min-h-[60px] flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 active:bg-slate-50"
        >
            <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: '#e0e7ff' }}>
                <ClipboardPaste size={20} color={NAVY} />
            </View>
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[16px] text-slate-900">Scan eStore PO</Text>
                <Text numberOfLines={1} className="font-sans-semibold text-[13.5px] text-slate-500">
                    Paste the order email
                </Text>
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Reports under Scan eStore PO: the website's four reports as tabs (30 Dec 2026). */
function ReportsRow() {
    return (
        <Pressable
            onPress={() => router.push('/reports')}
            accessibilityRole="button"
            accessibilityLabel="Reports. Sales, stock, reorder, cancelled. Open."
            className="min-h-[60px] flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 active:bg-slate-50"
        >
            <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: '#e0e7ff' }}>
                <ChartColumn size={20} color={NAVY} />
            </View>
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[16px] text-slate-900">Reports</Text>
                <Text numberOfLines={1} className="font-sans-semibold text-[13.5px] text-slate-500">
                    Sales, stock, reorder, cancelled
                </Text>
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Tell Top Buyers under Reports (31 Dec 2026): the website's product announcement, in two steps. */
function TellTopBuyersRow() {
    return (
        <Pressable
            onPress={() => router.push('/tell-top-buyers')}
            accessibilityRole="button"
            accessibilityLabel="Tell Top Buyers. Announce a product in stock. Open."
            className="min-h-[60px] flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 active:bg-slate-50"
        >
            <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: '#e0e7ff' }}>
                <Megaphone size={20} color={NAVY} />
            </View>
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[16px] text-slate-900">Tell Top Buyers</Text>
                <Text numberOfLines={1} className="font-sans-semibold text-[13.5px] text-slate-500">
                    Announce a product in stock
                </Text>
            </View>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

function OrderSheetRow({ order, detail, first, onPress }: { order: SpecialistOrder; detail: string; first: boolean; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`Open order ${order.number ?? ''}`}
            className={`flex-row items-center gap-2.5 py-3 active:bg-slate-50 ${first ? '' : 'border-t border-slate-100'}`}
        >
            <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-base text-slate-900">
                    {order.number ?? 'No number'}
                </Text>
                <Text numberOfLines={1} className="font-sans text-sm text-slate-500">
                    {detail}
                </Text>
            </View>
            <Text className="font-sans-bold text-base text-slate-900">{formatPeso(order.total_centavos)}</Text>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

function SheetButton({ label, onPress, navy = false }: { label: string; onPress: () => void; navy?: boolean }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            className={`h-12 items-center justify-center rounded-[14px] ${navy ? 'active:opacity-80' : 'border border-slate-300 bg-white active:bg-slate-100'}`}
            style={navy ? { backgroundColor: NAVY } : undefined}
        >
            <Text className={`font-sans-bold text-base ${navy ? 'text-white' : 'text-slate-900'}`}>{label}</Text>
        </Pressable>
    );
}

function EmptyLine({ text }: { text: string }) {
    return (
        <View className="flex-row items-center gap-2 py-3">
            <CircleCheck size={18} color="#059669" />
            <Text className="font-sans text-sm text-slate-600">{text}</Text>
        </View>
    );
}

function BarButton({ icon, label, to }: { icon: ReactNode; label: string; to: Href }) {
    return (
        <Pressable onPress={() => router.push(to)} accessibilityRole="button" className="flex-1 items-center gap-1 py-1 active:opacity-60">
            {icon}
            <Text className="font-sans-bold text-[13px]" style={{ color: NAVY }}>
                {label}
            </Text>
        </Pressable>
    );
}
