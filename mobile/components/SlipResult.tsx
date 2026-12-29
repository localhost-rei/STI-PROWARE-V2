import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Check, TriangleAlert } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatPeso, formatUnits, waitingText } from '@/lib/format';

/*
 * The pieces of the Specialist's slip result (C2, 27 Dec 2026), shared by
 * the scan result and the order page (29 Dec 2026, the user's pick "A: the
 * same as the scan result"): the navy top, the answer card, the items, the
 * amber note and the button fixed at the bottom.
 */

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

export type Tone = 'navy' | 'amber' | 'red';

/** The answer's circle: navy (good news), amber (waiting) or red (stop). */
const TONES: Record<Tone, { circle: string; ring: string; icon: string; title: string }> = {
    navy: { circle: NAVY, ring: '#e0e7ff', icon: YELLOW, title: NAVY },
    amber: { circle: '#f59e0b', ring: '#fef3c7', icon: '#ffffff', title: NAVY },
    red: { circle: '#dc2626', ring: '#fee2e2', icon: '#ffffff', title: '#b91c1c' },
};

/** "5 days" from "waiting 5 days"; "Today" when it came in today. */
export function waitingDays(since: string | null): string {
    const text = waitingText(since);

    return text === 'came in today' ? 'Today' : text.replace(/^waiting /, '');
}
/** The answer card: the circle, the title, the amount and its rows. */
export function Answer({ tone, icon: Icon, title, amount, rows }: { tone: Tone; icon: LucideIcon; title: string; amount: number; rows: [string, string][] }) {
    const look = TONES[tone];

    return (
        <View className="rounded-[20px] border border-slate-200 bg-white px-4 pb-1.5 pt-5" accessibilityRole="summary">
            <View className="items-center">
                <View className="h-[74px] w-[74px] items-center justify-center rounded-full" style={{ backgroundColor: look.ring }}>
                    <View className="h-[60px] w-[60px] items-center justify-center rounded-full" style={{ backgroundColor: look.circle }}>
                        <Icon size={28} color={look.icon} strokeWidth={Icon === Check ? 3 : 2} />
                    </View>
                </View>
                <Text accessibilityRole="header" className="mt-2.5 font-sans-bold text-[21px]" style={{ color: look.title }}>
                    {title}
                </Text>
                <Text className="mb-2 mt-1 font-sans-bold text-[33px] text-slate-900">{formatPeso(amount)}</Text>
            </View>
            {rows.map(([label, value]) => (
                <View key={label} className="flex-row items-start justify-between gap-3 border-t border-slate-100 py-3">
                    <Text className="font-sans text-[15.5px] text-slate-500">{label}</Text>
                    <Text className="flex-shrink text-right font-sans-bold text-[15.5px] text-slate-900">{value}</Text>
                </View>
            ))}
        </View>
    );
}

/** The items: name, size and pieces, the set it is part of (if any), and the amount. */
export function Items({ pieces, lines }: { pieces: number; lines: { key: string; name: string; detail: string; set?: string | null; amount: number }[] }) {
    return (
        <View className="rounded-[18px] border border-slate-200 bg-white px-4 pb-1 pt-1.5">
            <View className="flex-row items-center justify-between pb-1 pt-2">
                <Text className="font-sans-bold text-sm text-slate-500">ITEMS</Text>
                <Text className="font-sans-bold text-sm text-slate-500">{formatUnits(pieces, 'Piece')}</Text>
            </View>
            {lines.length === 0 ? (
                <Text className="border-t border-slate-100 py-3 font-sans text-[15px] text-slate-500">No items.</Text>
            ) : (
                lines.map((line) => (
                    <View key={line.key} className="flex-row items-start justify-between gap-3 border-t border-slate-100 py-3">
                        <View className="min-w-0 flex-1">
                            <Text className="font-sans-bold text-base text-slate-900">{line.name}</Text>
                            <Text className="font-sans text-sm text-slate-500">{line.detail}</Text>
                            {line.set ? <Text className="font-sans-bold text-[13px] text-blue-700">Part of {line.set}</Text> : null}
                        </View>
                        <Text className="font-sans-bold text-base text-slate-900">{formatPeso(line.amount)}</Text>
                    </View>
                ))
            )}
        </View>
    );
}

/** An amber note (the buyer's other orders; items not to hand over). */
export function Note({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
    return (
        <View className="flex-row items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3">
            <TriangleAlert size={20} color="#b45309" />
            <Text className="flex-1 font-sans text-[14.5px] leading-5 text-amber-900">{children}</Text>
            {actions && <View className="gap-1.5">{actions}</View>}
        </View>
    );
}

/** The navy top: Back, the slip or order number, the buyer and one line under it. */
export function Top({ title, name, sub, backTo = '/todo' }: { title: string; name: string; sub?: string; backTo?: '/todo' | '/staff-orders' }) {
    const insets = useSafeAreaInsets();

    return (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 px-4 pb-4">
            <Pressable
                onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))}
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={6}
                className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
            >
                <ArrowLeft size={20} color="#ffffff" />
            </Pressable>
            <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-[22px] text-white">
                    {title}
                </Text>
                <Text numberOfLines={1} className="font-sans text-[14.5px] text-slate-300">
                    {name}
                </Text>
                {sub ? (
                    <Text numberOfLines={1} className="font-sans text-[13.5px]" style={{ color: '#b9c6e4' }}>
                        {sub}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

/** The page: the navy top, what scrolls, and a button fixed at the bottom. */
export function Page({ top, bottom, children }: { top: ReactNode; bottom?: ReactNode; children: ReactNode }) {
    const insets = useSafeAreaInsets();

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {top}
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: bottom ? 24 : insets.bottom + 32 }}>
                {children}
            </ScrollView>
            {bottom && (
                <View className="border-t border-slate-100 bg-white px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
                    {bottom}
                </View>
            )}
        </View>
    );
}

/** The main button, fixed at the bottom; grey and not pressable when the step does not fit; a refusal in red above it. */
export function BottomButton({
    label,
    icon: Icon,
    busy = false,
    disabled = false,
    error = null,
    onPress,
}: {
    label: string;
    icon: LucideIcon;
    busy?: boolean;
    disabled?: boolean;
    error?: string | null;
    onPress?: () => void;
}) {
    const off = disabled || busy;

    return (
        <View>
            {error && (
                <View className="mb-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5" accessibilityRole="alert">
                    <Text className="font-sans-bold text-[14.5px] text-red-700">{error}</Text>
                </View>
            )}
            <Pressable
                onPress={onPress}
                disabled={off}
                accessibilityRole="button"
                accessibilityState={{ disabled: off, busy }}
                className="h-[54px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
                style={{ backgroundColor: disabled ? '#e2e8f0' : NAVY, opacity: busy ? 0.6 : 1 }}
            >
                {busy ? <ActivityIndicator color="#ffffff" /> : <Icon size={20} color={disabled ? '#94a3b8' : '#ffffff'} />}
                <Text className="font-sans-bold text-[17px]" style={{ color: disabled ? '#94a3b8' : '#ffffff' }}>
                    {label}
                </Text>
            </Pressable>
        </View>
    );
}
