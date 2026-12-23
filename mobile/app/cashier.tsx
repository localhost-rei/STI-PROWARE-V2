import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronRight, Clock, LogOut, ReceiptText, ScanLine, Search, Wallet } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { formatClock, formatPeso, receiptCount, waitingText } from '@/lib/format';
import type { CashierDashboard } from '@/lib/types';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** "Good morning" until noon, "Good afternoon" until 6 PM, then "Good evening". */
function greeting(now: Date = new Date()): string {
    const hour = now.getHours();

    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/**
 * The cashier's Dashboard on the phone (new look, 23 Dec 2026, the user's
 * choice "F minimal"): the phone is for scanning, so Scan a Slip stays at
 * the bottom. The navy top has the slip number box and Pending, History and
 * Collections; then today's four figures in one card (as on the website,
 * no graph) and who is waiting for payment. Tapping a waiting row opens its
 * slip, the same as scanning it.
 */
export default function CashierScreen() {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { user, request, signOut } = useAuth();
    const [typed, setTyped] = useState('');
    const [dashboard, setDashboard] = useState<CashierDashboard | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(
        () =>
            request<CashierDashboard>('/cashier/dashboard')
                .then((answer) => {
                    setDashboard(answer);
                    setError(null);
                })
                .catch((caught) => setError(loadErrorMessage(caught, 'The dashboard could not be loaded.'))),
        [request],
    );

    // Fresh every time the cashier comes back from a slip.
    useFocusEffect(
        useCallback(() => {
            void load();
        }, [load]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const openSlip = (code: string): void => {
        if (code.trim() !== '') {
            router.push({ pathname: '/cashier-slip', params: { code: code.trim() } });
        }
    };

    const openTyped = (): void => {
        if (typed.trim() !== '') {
            openSlip(typed);
            setTyped('');
        }
    };

    const confirmSignOut = (): void =>
        void confirm({ title: 'Log out?', confirmLabel: 'Log out', tone: 'red' }).then((yes) => yes && void signOut());

    const today = dashboard?.today;
    const awaiting = dashboard?.awaiting;
    const waitingCount = awaiting ? awaiting.orders + awaiting.slips : 0;
    const last = dashboard?.latest.find((row) => !row.void) ?? null;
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
                {/* The navy top: logo, greeting, Log out, the slip number box and the three pages. */}
                <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
                    <View className="flex-row items-center gap-2.5">
                        <View className="h-[42px] w-[42px] items-center justify-center overflow-hidden rounded-[10px]" style={{ backgroundColor: YELLOW }}>
                            <Image source={require('../assets/sti-logo.png')} style={{ width: 37, height: 38 }} resizeMode="contain" />
                        </View>
                        <View className="flex-1">
                            <Text numberOfLines={1} className="font-sans-bold text-lg leading-6 text-white">
                                {greeting()}
                                {firstName ? `, ${firstName}` : ''}
                            </Text>
                            <Text className="font-sans text-xs text-slate-300">Scan the slip, collect, record</Text>
                        </View>
                        <Pressable
                            onPress={confirmSignOut}
                            accessibilityRole="button"
                            accessibilityLabel="Log out"
                            hitSlop={6}
                            className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                            style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                        >
                            <LogOut size={19} color="#ffffff" />
                        </Pressable>
                    </View>

                    <View className="mt-3.5 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                        <Search size={19} color="#94a3b8" />
                        <TextInput
                            value={typed}
                            onChangeText={setTyped}
                            onSubmitEditing={openTyped}
                            placeholder="Type the slip number"
                            placeholderTextColor="#94a3b8"
                            autoCapitalize="characters"
                            autoCorrect={false}
                            returnKeyType="search"
                            maxLength={120}
                            accessibilityLabel="Type the slip number"
                            className="h-12 flex-1 font-sans text-[15px] text-slate-900"
                        />
                    </View>

                    <View className="mt-2.5 flex-row gap-2">
                        <TopButton icon={<Clock size={16} color="#ffffff" />} label="Pending" onPress={() => router.push('/cashier-awaiting')} />
                        <TopButton icon={<ReceiptText size={16} color="#ffffff" />} label="History" onPress={() => router.push('/cashier-history')} />
                        <TopButton icon={<Wallet size={16} color="#ffffff" />} label="Collections" onPress={() => router.push('/cashier-collections')} />
                    </View>
                </View>

                <View className="gap-3.5 p-3.5">
                    {error && <LoadError message={error} onRetry={load} className="" compact={dashboard !== null} />}

                    {/* Today's four figures in one card. Until they arrive, a dash: never a ₱0.00 that looks real. */}
                    {(dashboard !== null || error === null) && (
                        <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                            <View className="flex-row">
                                <Figure label="Collected today" value={today ? formatPeso(today.total_centavos) : '—'} detail={today ? receiptCount(today.count) : 'Loading…'} />
                                <Figure
                                    label="Pending payment"
                                    value={awaiting ? formatPeso(awaiting.total_centavos) : '—'}
                                    detail={awaiting ? (waitingCount === 0 ? 'None' : `${waitingCount} ${waitingCount === 1 ? 'slip' : 'slips'}`) : 'Loading…'}
                                    right
                                />
                            </View>
                            <View className="flex-row border-t border-slate-100">
                                <Figure
                                    label="Voided today"
                                    value={today ? String(today.void_count) : '—'}
                                    detail={today ? (today.void_count === 0 ? 'None' : `${formatPeso(today.void_centavos)}, not counted`) : 'Loading…'}
                                />
                                <Figure
                                    label="Last payment"
                                    value={dashboard ? (last ? formatPeso(last.amount_centavos) : '—') : '—'}
                                    detail={dashboard ? (last ? `${last.number ?? ''}, ${formatClock(last.paid_at)}` : 'None yet today') : 'Loading…'}
                                    right
                                />
                            </View>
                        </View>
                    )}

                    {dashboard !== null && (
                        <View>
                            <View className="flex-row items-center justify-between px-0.5 pb-2">
                                <Text className="font-sans-bold text-[15px] text-slate-900">Waiting for payment</Text>
                                <Pressable
                                    onPress={() => router.push('/cashier-awaiting')}
                                    accessibilityRole="button"
                                    className="h-8 justify-center rounded-lg border border-slate-200 bg-white px-3 active:bg-slate-100"
                                >
                                    <Text className="font-sans-bold text-[13px] text-slate-900">View all</Text>
                                </Pressable>
                            </View>
                            {dashboard.oldest_awaiting.length === 0 ? (
                                <View className="items-center rounded-2xl border border-slate-200 bg-white px-4 py-6">
                                    <Text className="text-center font-sans text-sm text-slate-500">No one is waiting for payment.</Text>
                                </View>
                            ) : (
                                <View className="gap-2">
                                    {dashboard.oldest_awaiting.slice(0, 4).map((row) => (
                                        <Pressable
                                            key={`${row.kind}-${row.id}`}
                                            onPress={() => openSlip(row.number ?? '')}
                                            disabled={!row.number}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${row.buyer_name}, ${row.number ?? ''}, ${formatPeso(row.amount_centavos)}`}
                                            className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
                                        >
                                            <View className="flex-1">
                                                <Text numberOfLines={1} className="font-sans-bold text-sm text-slate-900">
                                                    {row.buyer_name}
                                                </Text>
                                                <Text numberOfLines={1} className="font-sans text-[12.5px] text-slate-500">
                                                    {row.number} · {waitingText(row.since)}
                                                </Text>
                                            </View>
                                            <Text className="font-sans-bold text-sm text-slate-900">{formatPeso(row.amount_centavos)}</Text>
                                            <ChevronRight size={18} color="#94a3b8" />
                                        </Pressable>
                                    ))}
                                </View>
                            )}
                        </View>
                    )}
                </View>
            </ScrollView>

            {/* Scan a Slip always in reach at the bottom, like Show Issuance Slip. */}
            <View className="absolute bottom-0 left-0 right-0 border-t border-slate-100 bg-white px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
                <Pressable
                    onPress={() => router.push('/scan-slip')}
                    accessibilityRole="button"
                    className="h-[52px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <ScanLine size={21} color="#ffffff" />
                    <Text className="font-sans-bold text-base text-white">Scan a Slip</Text>
                </Pressable>
            </View>
        </View>
    );
}

function TopButton({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-[10px] border active:opacity-70"
            style={{ borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.08)' }}
        >
            {icon}
            <Text className="font-sans-bold text-[13.5px] text-white">{label}</Text>
        </Pressable>
    );
}

function Figure({ label, value, detail, right = false }: { label: string; value: string; detail: string; right?: boolean }) {
    return (
        <View className="flex-1 px-3.5 py-3" style={right ? { borderLeftWidth: 1, borderLeftColor: '#f1f5f9' } : undefined}>
            <Text className="font-sans-semibold text-xs text-slate-500">{label}</Text>
            <Text numberOfLines={1} className="mt-0.5 font-sans-bold text-lg text-slate-900">
                {value}
            </Text>
            <Text numberOfLines={1} className="font-sans text-xs text-slate-400">
                {detail}
            </Text>
        </View>
    );
}
