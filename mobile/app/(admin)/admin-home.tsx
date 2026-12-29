import { router, useFocusEffect, useIsFocused, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Bell, ChevronRight, CircleCheck, ClipboardList, LockKeyhole, ReceiptText, Search, Truck, UserRound, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import { BigFigure, SmallFigure } from '@/components/FigureCards';
import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import PurchaseOrderSheet from '@/components/PurchaseOrderSheet';
import UndoBar, { type BarMessage } from '@/components/UndoBar';
import { actionError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useNotifications } from '@/lib/notifications';
import { confirm } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { countOptions, formatClock, formatDate, initials } from '@/lib/format';
import type { AdminDashboard, LockedAccount } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** Locked accounts shown on the Dashboard; View all opens the rest. */
const LOCKED_SHOWN = 3;

/** Late orders shown on the Dashboard; View all opens Orders. */
const LATE_SHOWN = 3;

type OpenSheet = 'out' | 'reorder' | 'back' | 'locked' | null;

/** "Good morning" until noon, "Good afternoon" until 6 PM, then "Good evening". */
function greeting(now: Date = new Date()): string {
    const hour = now.getHours();

    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function count(quantity: number, one: string, many: string): string {
    return `${quantity.toLocaleString('en-PH')} ${quantity === 1 ? one : many}`;
}

/**
 * The School Admin's Dashboard on the phone (new look, 27 Dec 2026, the
 * user's choice "Clean 1"), like the cashier's: the navy top with the
 * greeting, the initials (My Account) and the Order # search; the website
 * dashboard's figures in navy cards (Delayed deliveries big; Out of stock,
 * Reorder now and Back orders small, each opening a sheet); any staff
 * account locked after 5 wrong passwords, with Unlock; and the late
 * deliveries. The bar at the bottom opens Orders, Stock In, Payments and
 * Profile; Back returns here.
 */
export default function AdminHomeScreen() {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { user, request } = useAuth();
    const { unreadCount, refresh: refreshNotifications } = useNotifications();
    const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [bar, setBar] = useState<BarMessage | null>(null);
    const [sheet, setSheet] = useState<OpenSheet>(null);
    const [productSearch, setProductSearch] = useState('');
    const [viewing, setViewing] = useState<number | null>(null);
    const [typed, setTyped] = useState('');
    const [searching, setSearching] = useState(false);
    const [notFound, setNotFound] = useState<string | null>(null);

    const load = useCallback(
        () =>
            request<AdminDashboard>('/admin/dashboard')
                .then((answer) => {
                    setDashboard(answer);
                    setError(null);
                })
                .catch((caught) => setError(loadErrorMessage(caught, 'The dashboard could not be loaded.'))),
        [request],
    );

    // The bell's count is fresh every time she comes back (from Notifications too).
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

    const findOrder = async (): Promise<void> => {
        const number = typed.trim().replace(/^#/, '');

        if (number === '' || searching) {
            return;
        }

        setSearching(true);
        setNotFound(null);

        try {
            const found = await request<{ id: number }>(`/admin/purchase-orders/find?number=${encodeURIComponent(number)}`);
            setViewing(found.id);
            setTyped('');
        } catch (caught) {
            if (offlineAction(caught, findOrder)) {
                return;
            }

            setNotFound(actionError(caught, 'The order could not be looked up. Try again.'));
        } finally {
            setSearching(false);
        }
    };

    const askUnlock = async (account: LockedAccount): Promise<void> => {
        // The confirm box and the tick show over the page, not over a sheet.
        setSheet(null);

        const yes = await confirm({
            title: `Unlock ${account.name}?`,
            message: 'Check that it is really them first.',
            cancelLabel: 'Keep locked',
            confirmLabel: 'Unlock',
        });

        if (!yes) {
            return;
        }

        try {
            const result = await request<{
                unlocked: boolean;
                message: string;
            }>(`/admin/locked-accounts/${account.id}/unlock`, {
                method: 'POST',
            });
            showDone(result.unlocked ? 'Account unlocked' : 'Already unlocked');
        } catch (caught) {
            if (offlineAction(caught, () => askUnlock(account))) {
                return;
            }

            setBar({
                type: 'error',
                message: actionError(caught, 'The account was not unlocked. Try again.'),
            });
        } finally {
            void load();
        }
    };

    const deliveries = dashboard?.deliveries;
    const reorder = dashboard?.reorder;
    const backOrders = dashboard?.back_orders;
    const locked = dashboard?.locked_accounts ?? [];
    const late = (deliveries?.orders ?? []).filter((order) => order.is_late);
    const soldOut = (reorder?.products ?? []).filter((product) => product.out_of_stock_count > 0);
    const shownProducts = (reorder?.products ?? []).filter((product) => product.product_name.toLowerCase().includes(productSearch.trim().toLowerCase()));
    const firstName = (user?.name ?? '').split(' ')[0];
    // View all opens the tab the oldest late order is in.
    const lateTab = late[0] && late[0].quantity_received > 0 ? 'ongoing' : 'coming';

    return (
        <View className="flex-1 bg-page">
            {isFocused && <StatusBar style="light" />}
            <ScrollView
                className="flex-1"
                contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {/* The navy top: logo, greeting, the initials (My Account) and the Order # search. */}
                <View
                    style={{
                        backgroundColor: NAVY,
                        paddingTop: insets.top + 6,
                    }}
                    className="px-4 pb-4"
                >
                    <View className="flex-row items-center gap-2.5">
                        <View className="h-[42px] w-[42px] items-center justify-center overflow-hidden rounded-[10px]" style={{ backgroundColor: YELLOW }}>
                            <Image source={require('../../assets/sti-logo.png')} style={{ width: 37, height: 38 }} resizeMode="contain" />
                        </View>
                        <View className="flex-1">
                            <Text numberOfLines={1} className="font-sans-bold text-lg leading-6 text-white">
                                {greeting()}
                                {firstName ? `, ${firstName}` : ''}
                            </Text>
                            <Text className="font-sans text-xs text-slate-300">Deliveries, stock and collections</Text>
                        </View>
                        {/* The bell, the same as the buyer side's Home: a red count while notices are unread. */}
                        <Pressable
                            onPress={() => router.push('/notifications')}
                            accessibilityRole="button"
                            accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                            hitSlop={6}
                            className="h-10 w-10 items-center justify-center rounded-full active:bg-white/15"
                        >
                            <Bell size={23} color="#ffffff" />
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
                            onPress={() => router.push('/admin-account')}
                            accessibilityRole="button"
                            accessibilityLabel={`My Account${user?.name ? `, ${user.name}` : ''}`}
                            hitSlop={6}
                            className="h-[42px] w-[42px] items-center justify-center rounded-full active:opacity-70"
                            style={{ backgroundColor: YELLOW }}
                        >
                            <Text className="font-sans-bold text-[15px]" style={{ color: NAVY }}>
                                {initials(user?.name ?? '')}
                            </Text>
                        </Pressable>
                    </View>

                    <View
                        className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5"
                        style={{
                            borderWidth: 2,
                            borderColor: notFound ? '#ef4444' : '#ffffff',
                        }}
                    >
                        <Search size={19} color="#94a3b8" />
                        <TextInput
                            value={typed}
                            onChangeText={(text) => {
                                setTyped(text);
                                setNotFound(null);
                            }}
                            onSubmitEditing={() => void findOrder()}
                            placeholder="Type the Order #"
                            placeholderTextColor="#94a3b8"
                            keyboardType="number-pad"
                            returnKeyType="search"
                            maxLength={40}
                            accessibilityLabel="Type the Order #"
                            className="h-11 flex-1 font-sans text-[15px] text-slate-900"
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
                    {notFound && <Text className="mt-2 font-sans-bold text-[13px] text-red-300">{notFound}</Text>}
                </View>

                <View className="gap-3.5 p-3.5">
                    {error && dashboard !== null && <LoadError message={error} onRetry={load} className="" compact />}

                    {dashboard === null ? (
                        error ? (
                            <LoadError message={error} onRetry={load} className="" />
                        ) : (
                            <SkeletonCards />
                        )
                    ) : (
                        <>
                            <View className="gap-2">
                                <BigFigure
                                    label="Delayed deliveries"
                                    value={deliveries!.delayed === 0 ? 'None' : count(deliveries!.delayed, 'order', 'orders')}
                                    detail={`of ${deliveries!.awaiting.toLocaleString('en-PH')} awaiting`}
                                    onPress={() =>
                                        router.push({
                                            pathname: '/admin-orders',
                                            params: { tab: lateTab },
                                        })
                                    }
                                    accessibilityLabel="Delayed deliveries, open Orders"
                                />
                                <View className="flex-row gap-2">
                                    <SmallFigure
                                        label="Out of stock"
                                        tone="red"
                                        value={reorder!.out_of_stock === 0 ? 'None' : count(reorder!.out_of_stock, 'product', 'products')}
                                        detail={reorder!.out_of_stock === 0 ? 'all in stock' : 'sold-out variant'}
                                        onPress={() => setSheet('out')}
                                    />
                                    <SmallFigure
                                        label="Reorder now"
                                        tone="amber"
                                        value={reorder!.low === 0 ? 'None' : count(reorder!.low, 'product', 'products')}
                                        detail={reorder!.low === 0 ? 'none running low' : 'running low'}
                                        onPress={() => setSheet('reorder')}
                                    />
                                    <SmallFigure
                                        label="Back orders"
                                        tone="blue"
                                        value={backOrders!.pieces === 0 ? 'None' : count(backOrders!.pieces, 'pc', 'pcs')}
                                        detail={backOrders!.buyers === 0 ? 'no one waiting' : `${count(backOrders!.buyers, 'buyer', 'buyers')} waiting`}
                                        onPress={() => setSheet('back')}
                                    />
                                </View>
                            </View>

                            {/* Only when a staff account is locked: plain rows (the user's pick). */}
                            {locked.length > 0 && (
                                <View>
                                    <SectionTitle
                                        title={locked.length === 1 ? 'Locked account' : 'Locked accounts'}
                                        count={locked.length === 1 ? null : locked.length}
                                        onViewAll={locked.length > LOCKED_SHOWN ? () => setSheet('locked') : null}
                                    />
                                    <View className="gap-2">
                                        {locked.slice(0, LOCKED_SHOWN).map((account) => (
                                            <LockedRow key={account.id} account={account} onUnlock={() => void askUnlock(account)} />
                                        ))}
                                    </View>
                                </View>
                            )}

                            <View>
                                <SectionTitle
                                    title="Late deliveries"
                                    count={null}
                                    onViewAll={
                                        late.length > 0
                                            ? () =>
                                                  router.push({
                                                      pathname: '/admin-orders',
                                                      params: { tab: lateTab },
                                                  })
                                            : null
                                    }
                                />
                                {late.length === 0 ? (
                                    <View className="items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-6">
                                        <CircleCheck size={24} color="#059669" />
                                        <Text className="font-sans-bold text-sm text-slate-900">No late deliveries.</Text>
                                        <Text className="text-center font-sans text-[12.5px] text-slate-500">
                                            Orders not complete after {deliveries!.late_days} days are listed here.
                                        </Text>
                                    </View>
                                ) : (
                                    <View className="gap-2">
                                        {late.slice(0, LATE_SHOWN).map((order) => (
                                            <Pressable
                                                key={order.id}
                                                onPress={() => setViewing(order.id)}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Order ${order.order_number ?? ''}, ${order.quantity_received} of ${order.quantity_ordered} pieces received`}
                                                className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
                                            >
                                                <View className="flex-1">
                                                    <Text numberOfLines={1} className="font-sans-bold text-sm text-slate-900">
                                                        {order.order_number ? `Order #${order.order_number}` : 'No Order #'}
                                                    </Text>
                                                    <Text className="font-sans text-[12.5px] text-slate-500">Ordered {formatDate(order.date_ordered)}</Text>
                                                </View>
                                                <Text className="font-sans-bold text-sm text-slate-900">
                                                    {order.quantity_received.toLocaleString('en-PH')} of {order.quantity_ordered.toLocaleString('en-PH')} pcs
                                                </Text>
                                                <ChevronRight size={18} color="#94a3b8" />
                                            </Pressable>
                                        ))}
                                    </View>
                                )}
                            </View>
                        </>
                    )}
                </View>
            </ScrollView>

            {/* The pages, always in reach at the bottom (no Dashboard button: Back returns here). */}
            <View className="absolute bottom-0 left-0 right-0 flex-row border-t border-slate-200 bg-white pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
                <BarButton icon={<ClipboardList size={22} color={NAVY} />} label="Orders" to="/admin-orders" />
                <BarButton icon={<Truck size={22} color={NAVY} />} label="Stock In" to="/admin-stock-in" />
                <BarButton icon={<ReceiptText size={22} color={NAVY} />} label="Payments" to="/admin-payments" />
                <BarButton icon={<UserRound size={22} color={NAVY} />} label="Profile" to="/admin-account" />
            </View>

            {bar && <UndoBar bar={bar} onClose={() => setBar(null)} bottom={insets.bottom + 84} />}

            {dashboard && (
                <>
                    <BottomSheet
                        plain
                        center
                        open={sheet === 'out'}
                        onClose={() => setSheet(null)}
                        title="Out of stock"
                        subtitle={`${count(soldOut.length, 'product', 'products')} with a sold-out size or color`}
                        footer={
                            <SheetLink
                                label="Open Products"
                                onPress={() => {
                                    setSheet(null);
                                    router.push({
                                        pathname: '/admin-stock',
                                        params: { tab: 'out' },
                                    });
                                }}
                            />
                        }
                    >
                        {soldOut.length === 0 ? (
                            <EmptyLine text="Every product has stock." />
                        ) : (
                            <View>
                                {soldOut.map((product, index) => {
                                    const sizes = product.variants.filter((variant) => variant.left <= 0 && variant.label).map((variant) => variant.label);

                                    return (
                                        <SheetRow
                                            key={product.product_id}
                                            first={index === 0}
                                            title={product.product_name}
                                            detail={sizes.join(', ')}
                                            right={
                                                <Text className="font-sans-bold text-xs text-red-700">
                                                    {product.variants_count === 1 && sizes.length === 0
                                                        ? 'Out of stock'
                                                        : `${countOptions(product.out_of_stock_count, product.option_name)} out`}
                                                </Text>
                                            }
                                        />
                                    );
                                })}
                            </View>
                        )}
                    </BottomSheet>

                    <BottomSheet
                        plain
                        center
                        open={sheet === 'reorder'}
                        onClose={() => {
                            setSheet(null);
                            setProductSearch('');
                        }}
                        title="Products to Reorder"
                        subtitle="Each with a suggested order, the largest first"
                        footer={null}
                    >
                        <View className="h-11 flex-row items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3">
                            <Search size={17} color="#94a3b8" />
                            <TextInput
                                value={productSearch}
                                onChangeText={setProductSearch}
                                placeholder="Search product"
                                placeholderTextColor="#94a3b8"
                                maxLength={100}
                                autoCorrect={false}
                                className="h-11 flex-1 font-sans text-sm text-slate-900"
                            />
                            {productSearch !== '' && (
                                <Pressable onPress={() => setProductSearch('')} accessibilityLabel="Clear search" hitSlop={10}>
                                    <X size={17} color="#64748b" />
                                </Pressable>
                            )}
                        </View>
                        {shownProducts.length === 0 ? (
                            <EmptyLine text={productSearch.trim() === '' ? 'No product needs reordering.' : `No product matches "${productSearch.trim()}".`} />
                        ) : (
                            <View>
                                {shownProducts.map((product, index) => (
                                    <SheetRow
                                        key={product.product_id}
                                        first={index === 0}
                                        title={product.product_name}
                                        detail={
                                            product.variants_count > 1
                                                ? `${countOptions(product.variants_count, product.option_name)}${product.out_of_stock_count > 0 ? ` · ${product.out_of_stock_count} out of stock` : ''}`
                                                : product.out_of_stock_count > 0
                                                  ? 'Out of stock'
                                                  : `${product.variants[0]?.left ?? 0} left`
                                        }
                                        right={
                                            product.suggested > 0 ? (
                                                <View className="items-end">
                                                    <Text className="font-sans-bold text-sm text-slate-900">{count(product.suggested, 'pc', 'pcs')}</Text>
                                                    <Text className="font-sans text-[11px] text-slate-500">suggested</Text>
                                                </View>
                                            ) : (
                                                <Text className="font-sans text-xs text-slate-500">On order</Text>
                                            )
                                        }
                                    />
                                ))}
                            </View>
                        )}
                    </BottomSheet>

                    <BottomSheet
                        plain
                        center
                        open={sheet === 'back'}
                        onClose={() => setSheet(null)}
                        title="Back Orders"
                        subtitle={
                            backOrders!.pieces === 0
                                ? 'No one is waiting for stock'
                                : `${count(backOrders!.pieces, 'pc', 'pcs')} · ${count(backOrders!.buyers, 'buyer', 'buyers')} waiting for stock`
                        }
                        footer={null}
                    >
                        {backOrders!.items.length === 0 ? (
                            <EmptyLine text="No buyer is waiting for stock." />
                        ) : (
                            <View>
                                {backOrders!.items.map((item, index) => (
                                    <SheetRow
                                        key={item.variant_id}
                                        first={index === 0}
                                        title={item.product_name}
                                        detail={`${item.variant_label ? `${item.variant_label} · ` : ''}${count(item.buyers, 'buyer', 'buyers')}`}
                                        right={<Text className="font-sans-bold text-sm text-slate-900">{count(item.pieces, 'pc', 'pcs')}</Text>}
                                    />
                                ))}
                            </View>
                        )}
                    </BottomSheet>

                    <BottomSheet
                        plain
                        center
                        open={sheet === 'locked'}
                        onClose={() => setSheet(null)}
                        title="Locked accounts"
                        subtitle={`${count(locked.length, 'staff account', 'staff accounts')} · 5 wrong passwords each`}
                        footer={null}
                    >
                        <View>
                            {locked.map((account, index) => (
                                <SheetRow
                                    key={account.id}
                                    first={index === 0}
                                    title={account.name}
                                    detail={`${account.role_label} · opens by itself at ${formatClock(account.locked_until)}`}
                                    right={<UnlockButton onPress={() => void askUnlock(account)} />}
                                />
                            ))}
                        </View>
                    </BottomSheet>
                </>
            )}

            <PurchaseOrderSheet purchaseOrderId={viewing} onClose={() => setViewing(null)} onChanged={() => void load()} />
        </View>
    );
}

function SectionTitle({ title, count: total, onViewAll }: { title: string; count: number | null; onViewAll: (() => void) | null }) {
    return (
        <View className="min-h-8 flex-row items-center justify-between px-0.5 pb-2">
            <View className="flex-row items-center gap-2">
                <Text className="font-sans-bold text-[15px] text-slate-900">{title}</Text>
                {total !== null && <Text className="rounded-full bg-slate-200 px-2 py-0.5 font-sans-bold text-xs text-slate-700">{total}</Text>}
            </View>
            {onViewAll && (
                <Pressable
                    onPress={onViewAll}
                    accessibilityRole="button"
                    accessibilityLabel={`View all ${title.toLowerCase()}`}
                    className="h-8 justify-center rounded-lg border border-slate-200 bg-white px-3 active:bg-slate-100"
                >
                    <Text className="font-sans-bold text-[13px] text-slate-900">View all</Text>
                </Pressable>
            )}
        </View>
    );
}

function LockedRow({ account, onUnlock }: { account: LockedAccount; onUnlock: () => void }) {
    return (
        <View className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3">
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-red-50">
                <LockKeyhole size={18} color="#dc2626" />
            </View>
            <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-sm text-slate-900">
                    {account.name}
                </Text>
                <Text numberOfLines={1} className="font-sans text-[12.5px] text-slate-500">
                    {account.role_label} · opens by itself at {formatClock(account.locked_until)}
                </Text>
            </View>
            <UnlockButton onPress={onUnlock} />
        </View>
    );
}

function UnlockButton({ onPress }: { onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            className="h-9 justify-center rounded-lg border border-slate-200 bg-white px-3.5 active:bg-slate-100"
        >
            <Text className="font-sans-bold text-[13px] text-slate-900">Unlock</Text>
        </Pressable>
    );
}

function SheetRow({ title, detail, right, first }: { title: string; detail: string; right: ReactNode; first: boolean }) {
    return (
        <View className={`flex-row items-center gap-3 py-3 ${first ? '' : 'border-t border-slate-100'}`}>
            <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-sm text-slate-900">
                    {title}
                </Text>
                {detail !== '' && (
                    <Text numberOfLines={2} className="font-sans text-xs text-slate-500">
                        {detail}
                    </Text>
                )}
            </View>
            {right}
        </View>
    );
}

function SheetLink({ label, onPress }: { label: string; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            className="h-12 items-center justify-center rounded-2xl border border-slate-200 bg-white active:bg-slate-100"
        >
            <Text className="px-1 font-sans-bold text-[15px] text-slate-900">{label}</Text>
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
            <Text className="font-sans-bold text-xs" style={{ color: NAVY }}>
                {label}
            </Text>
        </Pressable>
    );
}
