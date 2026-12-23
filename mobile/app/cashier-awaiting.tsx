import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, ClipboardCheck, Search, SearchX, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import StaffTag from '@/components/StaffTag';
import UnderlineTabs from '@/components/UnderlineTabs';
import { loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatPeso, waitingText } from '@/lib/format';
import type { AwaitingRow, Page } from '@/lib/types';

const NAVY = '#0b1f4d';

type AwaitingAnswer = { orders: Page<AwaitingRow>; slips: Page<AwaitingRow> };
type Tab = 'orders' | 'slips';

/**
 * Pending Payment on the phone (new look, 23 Dec 2026, the user's choice
 * "A, tabs like Orders"): orders and preorder slips not paid yet, the
 * oldest first, found by slip number, buyer name or ID. The navy top has
 * the search; Orders | Preorder Slips tabs with their counts; tapping a row
 * opens the slip to record its payment. Coming back refreshes the list.
 */
export default function CashierAwaitingScreen() {
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [tab, setTab] = useState<Tab>('orders');
    const [search, setSearch] = useState('');
    const [answer, setAnswer] = useState<AwaitingAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const latest = useRef(0);
    const typed = search.trim();

    const load = useCallback(
        async (term: string): Promise<void> => {
            const requestNumber = ++latest.current;
            setLoading(true);

            try {
                const result = await request<AwaitingAnswer>(`/cashier/awaiting?${new URLSearchParams(term === '' ? {} : { search: term }).toString()}`);

                if (requestNumber === latest.current) {
                    setAnswer(result);
                    setError(null);
                }
            } catch (caught) {
                if (requestNumber === latest.current) {
                    setError(loadErrorMessage(caught, 'The list could not be loaded.'));
                }
            } finally {
                if (requestNumber === latest.current) {
                    setLoading(false);
                }
            }
        },
        [request],
    );

    // A new search waits for the typing to stop.
    useEffect(() => {
        const timer = setTimeout(() => void load(typed), typed === '' ? 0 : 400);

        return () => clearTimeout(timer);
    }, [load, typed]);

    // Back from a slip: fresh, so a slip just paid is gone.
    const searchNow = useRef(typed);
    searchNow.current = typed;
    const firstFocus = useRef(true);
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false;

                return;
            }

            void load(searchNow.current);
        }, [load]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load(typed);
        setRefreshing(false);
    };

    const rows = answer === null ? null : tab === 'orders' ? answer.orders : answer.slips;
    const many = tab === 'orders' ? 'orders' : 'preorder slips';
    const nothingWaiting = answer !== null && typed === '' && answer.orders.total + answer.slips.total === 0;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back, the title and the search. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/cashier'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="flex-1">
                        <Text className="font-sans-bold text-xl text-white">Pending Payment</Text>
                        <Text className="font-sans text-xs text-slate-300">Not paid yet, the oldest first</Text>
                    </View>
                </View>
                <View className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={search}
                        onChangeText={setSearch}
                        maxLength={100}
                        placeholder="Slip number, buyer name or ID"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="search"
                        accessibilityLabel="Search pending payment"
                        className="h-12 flex-1 font-sans-semibold text-[15px] text-slate-900"
                    />
                    {search !== '' && (
                        <Pressable
                            onPress={() => setSearch('')}
                            accessibilityRole="button"
                            accessibilityLabel="Clear the search"
                            hitSlop={8}
                            className="h-[26px] w-[26px] items-center justify-center rounded-full bg-slate-200 active:bg-slate-300"
                        >
                            <X size={15} color="#475569" />
                        </Pressable>
                    )}
                </View>
            </View>

            <UnderlineTabs
                tabs={[
                    { key: 'orders', label: 'Orders', count: answer?.orders.total },
                    { key: 'slips', label: 'Preorder Slips', count: answer?.slips.total },
                ]}
                chosen={tab}
                onChoose={setTab}
            />

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 10 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {error ? (
                    <LoadError message={error} onRetry={() => load(typed)} className="mt-2" compact={answer !== null} />
                ) : null}

                {rows === null ? (
                    error ? null : <SkeletonCards />
                ) : nothingWaiting ? (
                    <Empty icon={ClipboardCheck} circle="#d1fae5" color="#059669" title="Everything is paid" line="New orders and preorder slips appear here until they are paid." />
                ) : rows.data.length === 0 ? (
                    typed !== '' ? (
                        <Empty
                            icon={SearchX}
                            circle="#e0e7ff"
                            color={NAVY}
                            title={`No ${many} match “${typed}”`}
                            line="Check the slip number, buyer name or ID. A paid slip is in History."
                            action={{ label: 'Clear Search', onPress: () => setSearch('') }}
                        />
                    ) : (
                        <Empty
                            icon={ClipboardCheck}
                            circle="#d1fae5"
                            color="#059669"
                            title={`No ${many} are waiting`}
                            line={`New ${many} appear here until they are paid.`}
                        />
                    )
                ) : (
                    <View className="gap-2.5" style={{ opacity: loading ? 0.6 : 1 }}>
                        {rows.data.map((row) => (
                            <PendingRow key={`${row.kind}-${row.id}`} row={row} />
                        ))}
                        {rows.last_page > 1 && (
                            <Text className="mt-1 text-center font-sans text-[12.5px] text-slate-500">
                                Showing the {rows.data.length} oldest of {rows.total}. Search to find a buyer.
                            </Text>
                        )}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}

/** One slip not paid yet: the buyer, the number and how long, the items, the amount. Tap to record its payment. */
function PendingRow({ row }: { row: AwaitingRow }) {
    return (
        <Pressable
            onPress={() => router.push({ pathname: '/cashier-slip', params: { code: row.number ?? '' } })}
            disabled={!row.number}
            accessibilityRole="button"
            accessibilityLabel={`${row.buyer_name}, ${row.number ?? ''}, ${formatPeso(row.amount_centavos)}. Record the payment.`}
            className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
        >
            <View className="flex-1">
                <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text numberOfLines={1} className="font-sans-bold text-[14.5px] text-slate-900">
                        {row.buyer_name}
                    </Text>
                    {row.is_staff && <StaffTag />}
                </View>
                <Text numberOfLines={1} className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                    {row.number}
                    {row.since ? (
                        <>
                            {' · '}
                            <Text className="font-sans-semibold text-amber-700">{waitingText(row.since)}</Text>
                        </>
                    ) : null}
                </Text>
                <Text numberOfLines={2} className="mt-0.5 font-sans text-[12.5px] text-slate-600">
                    {row.for}
                </Text>
                {row.pay_until ? <Text className="mt-0.5 font-sans-bold text-[12.5px] text-amber-700">Pay by {formatDate(row.pay_until)}</Text> : null}
            </View>
            <Text className="font-sans-bold text-sm text-slate-900">{formatPeso(row.amount_centavos)}</Text>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Nothing to list: a soft circle, the title, one line and maybe a button. */
function Empty({
    icon: Icon,
    circle,
    color,
    title,
    line,
    action,
}: {
    icon: LucideIcon;
    circle: string;
    color: string;
    title: string;
    line: string;
    action?: { label: string; onPress: () => void };
}) {
    return (
        <View className="items-center px-6 pt-16">
            <View className="h-[72px] w-[72px] items-center justify-center rounded-full" style={{ backgroundColor: circle }}>
                <Icon size={32} color={color} strokeWidth={2.2} />
            </View>
            <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text>
            {action && (
                <Pressable
                    onPress={action.onPress}
                    accessibilityRole="button"
                    className="mt-5 h-[46px] w-[200px] items-center justify-center rounded-2xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <Text className="font-sans-bold text-[15px] text-white">{action.label}</Text>
                </Pressable>
            )}
        </View>
    );
}
