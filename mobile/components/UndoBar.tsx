import { CircleAlert, CircleCheck, X } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';

const NAVY = '#0b1f4d';

export type BarMessage = {
    type: 'success' | 'error';
    message: string;
};

/**
 * The navy bar above the bottom menu (Wishlist, 21 Dec 2026, the user's
 * choice): a green tick and the message, with Undo after a change that can
 * be taken back, or a red sign and a close button when something failed.
 * The screen decides how long it stays. `bottom` lifts it above the phone's
 * gesture bar on screens without the bottom menu. `action` adds a button
 * to the next step (View Cart on the product page) beside the close button.
 */
export default function UndoBar({
    bar,
    onUndo,
    action,
    onClose,
    bottom = 0,
}: {
    bar: BarMessage;
    onUndo?: () => void;
    action?: { label: string; onPress: () => void };
    onClose: () => void;
    bottom?: number;
}) {
    const shown = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        shown.setValue(0);
        Animated.timing(shown, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    }, [bar, shown]);

    const failed = bar.type === 'error';

    return (
        <Animated.View
            accessibilityLiveRegion="polite"
            className="absolute left-3 right-3 flex-row items-center gap-3 rounded-xl py-3 pl-3.5 pr-3"
            style={{
                bottom: 12 + bottom,
                backgroundColor: NAVY,
                opacity: shown,
                transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
                shadowColor: '#0f172a',
                shadowOpacity: 0.35,
                shadowRadius: 14,
                shadowOffset: { width: 0, height: 8 },
                elevation: 10,
            }}
        >
            <View
                className="h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: failed ? '#ef4444' : '#10b981' }}
            >
                {failed ? <CircleAlert size={18} color="#ffffff" /> : <CircleCheck size={18} color="#ffffff" />}
            </View>
            <Text className="flex-1 font-sans-semibold text-sm leading-5 text-white">{bar.message}</Text>
            {onUndo && !failed ? (
                <Pressable
                    onPress={onUndo}
                    accessibilityRole="button"
                    accessibilityLabel="Undo"
                    className="h-9 items-center justify-center rounded-lg bg-white px-3.5 active:bg-slate-200"
                >
                    <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                        Undo
                    </Text>
                </Pressable>
            ) : (
                <>
                {action && !failed && (
                    <Pressable
                        onPress={action.onPress}
                        accessibilityRole="button"
                        className="h-9 items-center justify-center rounded-lg bg-white px-3.5 active:bg-slate-200"
                    >
                        <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                            {action.label}
                        </Text>
                    </Pressable>
                )}
                <Pressable
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="Close message"
                    hitSlop={8}
                    className="h-9 w-9 items-center justify-center rounded-lg active:bg-white/15"
                >
                    <X size={18} color="#ffffff" />
                </Pressable>
                </>
            )}
        </Animated.View>
    );
}
