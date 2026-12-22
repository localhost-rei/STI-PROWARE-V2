import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';

/** The page's shape while it loads: product tiles (Home, lists of products) or rows. */
export type SkeletonShape = 'grid' | 'list';

const TONES = {
    red: { circle: '#fee2e2', icon: '#dc2626' },
    amber: { circle: '#fef3c7', icon: '#d97706' },
    green: { circle: '#d1fae5', icon: '#059669' },
} as const;

/**
 * Grey cards in the shape of the page, gently pulsing, shown while it
 * loads and faded behind No internet / Slow internet / Back online
 * (22 Dec 2026, the user's choice).
 */
export function SkeletonCards({ shape = 'list', faded = false }: { shape?: SkeletonShape; faded?: boolean }) {
    const pulse = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        let loop: Animated.CompositeAnimation | null = null;
        let cancelled = false;

        void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
            if (cancelled || reduced) {
                return;
            }

            loop = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
                    Animated.timing(pulse, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
                ]),
            );
            loop.start();
        });

        return () => {
            cancelled = true;
            loop?.stop();
        };
    }, [pulse]);

    const low = faded ? 0.35 : 0.7;
    const high = faded ? 0.5 : 1;

    return (
        <Animated.View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{ opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [low, high] }) }}
        >
            {shape === 'grid' ? (
                <View className="flex-row flex-wrap justify-between gap-y-3">
                    {[0, 1, 2, 3].map((key) => (
                        <View key={key} className="w-[48.5%] overflow-hidden rounded-2xl border border-slate-200 bg-white">
                            <View className="h-32 bg-slate-200/70" />
                            <View className="gap-2 p-3">
                                <View className="h-2.5 w-4/5 rounded bg-slate-200" />
                                <View className="h-2.5 w-2/5 rounded bg-slate-200" />
                            </View>
                        </View>
                    ))}
                </View>
            ) : (
                <View className="gap-3">
                    {[0, 1, 2, 3, 4].map((key) => (
                        <View key={key} className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                            <View className="h-12 w-12 rounded-xl bg-slate-200/70" />
                            <View className="flex-1 gap-2">
                                <View className="h-2.5 w-3/5 rounded bg-slate-200" />
                                <View className="h-2.5 w-2/5 rounded bg-slate-200" />
                            </View>
                        </View>
                    ))}
                </View>
            )}
        </Animated.View>
    );
}

/**
 * No internet / Slow internet / Back online: a soft circle with the icon in
 * the middle of the page, the title and one short line, with the grey cards
 * faded behind (22 Dec 2026, the user's choice). `action` is Try again.
 */
export function PageState({
    tone,
    icon: Icon,
    title,
    line,
    action,
    shape = 'list',
    className = '',
}: {
    tone: keyof typeof TONES;
    icon: LucideIcon;
    title: string;
    line?: string;
    action?: ReactNode;
    shape?: SkeletonShape;
    className?: string;
}) {
    const colors = TONES[tone];

    return (
        <View className={className}>
            <SkeletonCards shape={shape} faded />
            <View
                style={StyleSheet.absoluteFill}
                className="items-center justify-center px-6"
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
            >
                <View className="h-[72px] w-[72px] items-center justify-center rounded-full" style={{ backgroundColor: colors.circle }}>
                    <Icon size={34} color={colors.icon} strokeWidth={2.4} />
                </View>
                <Text className="mt-3 text-center font-sans-bold text-lg text-slate-900">{title}</Text>
                {line ? <Text className="mt-0.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text> : null}
                {action}
            </View>
        </View>
    );
}
