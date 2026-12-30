import { CalendarDays } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import BottomSheet from '@/components/BottomSheet';
import { datesProblem } from '@/components/PaymentPeriodPicker';
import SheetButton from '@/components/SheetButton';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { PaymentFilters } from '@/lib/types';

const NAVY = '#0b1f4d';

/**
 * The pieces Payment History and Collections share on the phone (new look,
 * 23 Dec 2026): the periods with the calendar button, the Choose Dates
 * sheet, which figure card is chosen, and the "nothing to list" look.
 */
export const PERIODS: { value: PaymentFilters['period']; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This Week' },
    { value: 'month', label: 'This Month' },
    { value: 'all', label: 'All Time' },
];

export type FigureCard = 'total' | 'cash' | 'gcash' | 'void';

/** What each figure card keeps when tapped. */
export const CARD_FILTERS: Record<FigureCard, Pick<PaymentFilters, 'method' | 'status'>> = {
    total: { method: '', status: '' },
    cash: { method: 'cash', status: 'paid' },
    gcash: { method: 'gcash', status: 'paid' },
    void: { method: '', status: 'void' },
};

export function chosenCard(filters: PaymentFilters): FigureCard {
    if (filters.status === 'void') {
        return 'void';
    }

    return filters.method === 'cash' ? 'cash' : filters.method === 'gcash' ? 'gcash' : 'total';
}

/** "cash", "GCash", "voided", or null for Total collected: the words of "Showing only … payments". */
export function onlyWords(card: FigureCard): string | null {
    return card === 'cash' ? 'cash' : card === 'gcash' ? 'GCash' : card === 'void' ? 'voided' : null;
}

/** Today / This Week / This Month / All Time, the calendar button, and the chosen days under them. */
export function PeriodChips({
    filters,
    onChoose,
    onCalendar,
}: {
    filters: PaymentFilters;
    onChoose: (period: PaymentFilters['period']) => void;
    onCalendar: () => void;
}) {
    const custom = filters.period === 'custom';

    return (
        <View className="gap-2">
            <View className="flex-row gap-1.5">
                {PERIODS.map((period) => {
                    const chosen = filters.period === period.value;

                    return (
                        <Pressable
                            key={period.value}
                            onPress={() => onChoose(period.value)}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: chosen }}
                            className="h-[34px] flex-1 items-center justify-center rounded-full border active:opacity-80"
                            style={{ backgroundColor: chosen ? NAVY : '#ffffff', borderColor: chosen ? NAVY : '#e2e8f0' }}
                        >
                            <Text numberOfLines={1} className="font-sans-bold text-[12.5px]" style={{ color: chosen ? '#ffffff' : '#475569' }}>
                                {period.label}
                            </Text>
                        </Pressable>
                    );
                })}
                <Pressable
                    onPress={onCalendar}
                    accessibilityRole="button"
                    accessibilityLabel="Choose dates"
                    accessibilityState={{ selected: custom }}
                    className="h-[34px] w-[34px] items-center justify-center rounded-full border active:opacity-80"
                    style={{ backgroundColor: custom ? NAVY : '#ffffff', borderColor: custom ? NAVY : '#e2e8f0' }}
                >
                    <CalendarDays size={15} color={custom ? '#ffffff' : '#475569'} />
                </Pressable>
            </View>
            {custom && (
                <Text className="font-sans-semibold text-[12.5px] text-slate-600">
                    {formatDate(filters.date_from)} – {formatDate(filters.date_to)}
                </Text>
            )}
        </View>
    );
}

/**
 * Choose Dates: From and To (YYYY-MM-DD), at most one year, not after today.
 * In the middle of the screen for the School Admin (27 Dec 2026) and the
 * Specialist's Reports (30 Dec 2026); the cashier's slides up.
 */
export function DatesSheet({
    open,
    filters,
    onClose,
    onShow,
}: {
    open: boolean;
    filters: Pick<PaymentFilters, 'date_from' | 'date_to'> & { period: string };
    onClose: () => void;
    onShow: (from: string, to: string) => void;
}) {
    const { user } = useAuth();
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [wasOpen, setWasOpen] = useState(open);

    // Each opening starts from the days shown, if any.
    if (open !== wasOpen) {
        setWasOpen(open);

        if (open) {
            setFrom(filters.period === 'custom' ? filters.date_from : '');
            setTo(filters.period === 'custom' ? filters.date_to : '');
            setError(null);
        }
    }

    const submit = (): void => {
        const problem = datesProblem(from.trim(), to.trim());
        setError(problem);

        if (problem === null) {
            onShow(from.trim(), to.trim());
        }
    };

    return (
        <BottomSheet
            plain
            center={user?.role !== 'cashier'}
            open={open}
            onClose={onClose}
            title="Choose Dates"
            subtitle="Up to one year, not after today."
            footer={<SheetButton label="Show These Dates" enabled={from.trim().length === 10 && to.trim().length === 10} error={error} onPress={submit} />}
        >
            <View className="flex-row gap-2.5">
                <DateField
                    label="From"
                    value={from}
                    onChange={(value) => {
                        setFrom(value);
                        setError(null);
                    }}
                    example="2026-11-01"
                />
                <DateField
                    label="To"
                    value={to}
                    onChange={(value) => {
                        setTo(value);
                        setError(null);
                    }}
                    example="2026-11-30"
                />
            </View>
        </BottomSheet>
    );
}

export function DateField({
    label,
    value,
    onChange,
    example,
    required = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    example: string;
    /** Shows a red star after the label. */
    required?: boolean;
}) {
    return (
        <View className="flex-1">
            <Text className="mb-1.5 font-sans-bold text-[12.5px] text-slate-700">
                {label}
                {required && <Text style={{ color: '#dc2626' }}> *</Text>}
            </Text>
            <View className="h-12 flex-row items-center gap-2 rounded-xl border border-slate-200 bg-white" style={{ paddingHorizontal: 12 }}>
                <CalendarDays size={16} color="#94a3b8" />
                <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numbers-and-punctuation"
                    maxLength={10}
                    accessibilityLabel={`${label} date, for example ${example}`}
                    className="h-12 flex-1 font-sans-semibold text-[15px] text-slate-900"
                />
            </View>
            <Text className="mt-1 font-sans text-[11.5px] text-slate-400">e.g. {example}</Text>
        </View>
    );
}

/** Nothing to list: a soft circle, the title, one line and maybe a button. */
export function EmptyState({
    icon: Icon,
    title,
    line,
    action,
}: {
    icon: LucideIcon;
    title: string;
    line: string;
    action?: { label: string; onPress: () => void };
}) {
    return (
        <View className="items-center px-6 pt-8">
            <View className="h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: '#e0e7ff' }}>
                <Icon size={28} color={NAVY} strokeWidth={2.2} />
            </View>
            <Text className="mt-3 text-center font-sans-bold text-[17px] text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text>
            {action && (
                <Pressable
                    onPress={action.onPress}
                    accessibilityRole="button"
                    className="mt-4 h-[44px] w-[190px] items-center justify-center rounded-2xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <Text className="font-sans-bold text-[15px] text-white">{action.label}</Text>
                </Pressable>
            )}
        </View>
    );
}
