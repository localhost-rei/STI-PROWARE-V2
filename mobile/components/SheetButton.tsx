import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

const NAVY = '#0b1f4d';
const RED = '#dc2626';

/**
 * A plain sheet's one big button (the Add to Cart sheet's look, 22 Dec
 * 2026): navy, or red for cancelling, faded until it can be pressed, a
 * spinner while it works, and what went wrong in red just above it.
 */
export default function SheetButton({
    label,
    icon,
    enabled,
    busy = false,
    tone = 'navy',
    error = null,
    onPress,
}: {
    label: string;
    icon?: ReactNode;
    enabled: boolean;
    busy?: boolean;
    tone?: 'navy' | 'red';
    error?: string | null;
    onPress: () => void;
}) {
    return (
        <View className="gap-2.5">
            {error && (
                <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px] text-red-600">
                    {error}
                </Text>
            )}
            <Pressable
                onPress={onPress}
                disabled={!enabled || busy}
                accessibilityRole="button"
                accessibilityState={{ disabled: !enabled || busy, busy }}
                className="h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                style={{ backgroundColor: tone === 'red' ? RED : NAVY, opacity: enabled ? 1 : 0.4 }}
            >
                {busy ? <ActivityIndicator color="#ffffff" /> : icon}
                <Text className="font-sans-bold text-[15.5px] text-white">{label}</Text>
            </Pressable>
        </View>
    );
}
