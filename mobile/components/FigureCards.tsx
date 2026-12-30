import { Pressable, Text, View } from 'react-native';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** Label colours that stay readable on navy. */
const TONES = {
    amber: '#fcd34d',
    red: '#fca5a5',
    blue: '#93c5fd',
    plain: '#b9c6e4',
} as const;

export type FigureTone = keyof typeof TONES;

type Tappable = {
    /** When given, the card can be tapped; `chosen` then draws the yellow outline. */
    onPress?: () => void;
    chosen?: boolean;
    accessibilityLabel?: string;
};

/**
 * The cashier's figures in navy cards (23 Dec 2026, the user's pick): one
 * big card for the figure that matters most (yellow amount), the others
 * small under it, no small line under the figure (the user, 30 Dec).
 * Used on the Dashboard and Payment History.
 */
export function BigFigure({ label, value, onPress, chosen = false, accessibilityLabel }: { label: string; value: string } & Tappable) {
    const body = (
        <>
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[12.5px]" style={{ color: TONES.plain }}>
                    {label}
                </Text>
                <Text numberOfLines={1} adjustsFontSizeToFit className="font-sans-bold text-[30px]" style={{ color: YELLOW }}>
                    {value}
                </Text>
            </View>
        </>
    );
    const look = { backgroundColor: NAVY, borderWidth: 2, borderColor: onPress && chosen ? YELLOW : NAVY };

    if (!onPress) {
        return (
            <View className="flex-row items-center gap-3 rounded-2xl px-4 py-3" style={look}>
                {body}
            </View>
        );
    }

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={accessibilityLabel}
            className="flex-row items-center gap-3 rounded-2xl px-4 py-3 active:opacity-80"
            style={look}
        >
            {body}
        </Pressable>
    );
}

export function SmallFigure({
    label,
    value,
    tone,
    onPress,
    chosen = false,
    accessibilityLabel,
}: { label: string; value: string; tone: FigureTone } & Tappable) {
    const body = (
        <>
            <Text numberOfLines={1} className="font-sans-bold text-[11.5px]" style={{ color: TONES[tone] }}>
                {label}
            </Text>
            <Text numberOfLines={1} adjustsFontSizeToFit className="mt-0.5 font-sans-bold text-[15px] text-white">
                {value}
            </Text>
        </>
    );
    const look = { backgroundColor: NAVY, borderWidth: 2, borderColor: onPress && chosen ? YELLOW : NAVY };

    if (!onPress) {
        return (
            <View className="min-w-0 flex-1 rounded-[14px] px-2.5 py-2" style={look}>
                {body}
            </View>
        );
    }

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={accessibilityLabel}
            className="min-w-0 flex-1 rounded-[14px] px-2.5 py-2 active:opacity-80"
            style={look}
        >
            {body}
        </Pressable>
    );
}
