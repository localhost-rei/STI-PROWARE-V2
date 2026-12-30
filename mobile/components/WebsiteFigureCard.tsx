import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';
const RED = '#dc2626';

export type WebsiteFigure = {
    label: string;
    icon: LucideIcon;
    value: string;
    /** The card whose list is shown: navy with a yellow figure, as on the website. */
    chosen?: boolean;
    /** Navy without being chosen: the Dashboard's cards (the user, 30 Dec). */
    navy?: boolean;
    /** A red figure (a loss). */
    red?: boolean;
    /** In place of the icon, e.g. the Price card's Available tag. */
    corner?: ReactNode;
    /** Only cards that open or choose something can be tapped. */
    onPress?: () => void;
};

/**
 * The website's figure card on the phone (31 Dec 2026, the user's pick for
 * every Specialist page): white, the grey name with its icon on the right,
 * the big figure (no small line under it: the user, 30 Dec); the chosen
 * card navy with a yellow figure.
 */
export function WebsiteFigureCard({ card }: { card: WebsiteFigure }) {
    const Icon = card.icon;
    const chosen = card.chosen ?? false;
    const dark = chosen || (card.navy ?? false);

    return (
        <Pressable
            onPress={card.onPress}
            disabled={!card.onPress}
            accessibilityRole={card.onPress ? 'button' : undefined}
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={`${card.label}, ${card.value}`}
            className={`will-change-pressable min-w-0 flex-1 rounded-[18px] px-3 py-2.5 ${dark ? '' : 'border border-slate-200 bg-white'} ${card.onPress ? (dark ? 'active:opacity-80' : 'active:bg-slate-50') : ''}`}
            style={dark ? { backgroundColor: NAVY, borderWidth: 1, borderColor: NAVY } : undefined}
        >
            <View className="min-h-[18px] flex-row items-center justify-between gap-1.5">
                <Text numberOfLines={1} className="min-w-0 flex-1 font-sans-bold text-[12.5px]" style={{ color: dark ? '#ffffff' : '#64748b' }}>
                    {card.label}
                </Text>
                {card.corner ?? <Icon size={14} color={dark ? 'rgba(255,255,255,0.8)' : '#94a3b8'} />}
            </View>
            <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="mt-0.5 font-sans-bold text-[21px]"
                style={{ color: dark ? YELLOW : card.red ? RED : '#0f172a' }}
            >
                {card.value}
            </Text>
        </Pressable>
    );
}

/** The cards two in a row. */
export function WebsiteFigureCards({ rows }: { rows: WebsiteFigure[][] }) {
    return (
        <View className="gap-2">
            {rows.map((row) => (
                <View key={row.map((card) => card.label).join()} className="flex-row gap-2">
                    {row.map((card) => (
                        <WebsiteFigureCard key={card.label} card={card} />
                    ))}
                </View>
            ))}
        </View>
    );
}
