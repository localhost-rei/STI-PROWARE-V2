import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The tick's length (m5 12 5 5 9-10). */
const TICK = Math.hypot(5, 5) + Math.hypot(9, 10);

/** How long the box stays. */
const SHOWN_FOR_MS = 2000;

let show: ((text: string) => void) | null = null;

/** Bottom sheets open now; the box must show above them. */
let openSheets = 0;

/** A bottom sheet tells the box while it is open (BottomSheet). */
export function useCountOpenSheet(open: boolean): void {
    useEffect(() => {
        if (!open) {
            return;
        }

        openSheets += 1;

        return () => {
            openSheets -= 1;
        };
    }, [open]);
}

/**
 * Message C (22 Dec 2026, the user's choice): a small dark box in the
 * middle with a green circle whose tick draws itself and two or three words
 * ("Name saved"), for a task that is finished. Gone after 2 s; nothing to
 * press, and the screen behind stays usable.
 */
export function showDone(text: string): void {
    show?.(text);
}

/** Shows the box for showDone(); placed once, at the top of the app. */
export function DoneHost() {
    const [shown, setShown] = useState<{ text: string; key: number } | null>(null);
    // A sheet is its own window: over one, the box needs its own window too.
    const [overSheet, setOverSheet] = useState(false);
    const fade = useRef(new Animated.Value(0)).current;
    const pop = useRef(new Animated.Value(0)).current;
    const tick = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        show = (text) => setShown({ text, key: Date.now() });

        return () => {
            show = null;
        };
    }, []);

    useEffect(() => {
        if (!shown) {
            return;
        }

        // Read after the screen has changed, so a sheet closing now does not count.
        setOverSheet(openSheets > 0);
        AccessibilityInfo.announceForAccessibility(shown.text);
        let cancelled = false;
        let hide: ReturnType<typeof setTimeout> | undefined;

        void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
            if (cancelled) {
                return;
            }

            fade.setValue(0);
            pop.setValue(reduced ? 1 : 0.6);
            tick.setValue(reduced ? 1 : 0);

            Animated.parallel([
                Animated.timing(fade, { toValue: 1, duration: 150, useNativeDriver: true }),
                Animated.spring(pop, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
                Animated.timing(tick, { toValue: 1, duration: 350, delay: 150, easing: Easing.out(Easing.quad), useNativeDriver: false }),
            ]).start();

            hide = setTimeout(() => {
                Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true }).start(({ finished }) => {
                    if (finished && !cancelled) {
                        setShown(null);
                    }
                });
            }, SHOWN_FOR_MS);
        });

        return () => {
            cancelled = true;
            clearTimeout(hide);
        };
    }, [shown, fade, pop, tick]);

    if (!shown) {
        return null;
    }

    const box = (
        <View pointerEvents="none" style={StyleSheet.absoluteFill} className="items-center justify-center">
            <Animated.View
                accessibilityLiveRegion="polite"
                className="min-w-[170px] max-w-[260px] items-center gap-2.5 rounded-[20px] px-5 pb-[18px] pt-[22px]"
                style={{ backgroundColor: 'rgba(15,23,42,0.9)', opacity: fade }}
            >
                <Animated.View
                    className="h-[50px] w-[50px] items-center justify-center rounded-full bg-emerald-500"
                    style={{ transform: [{ scale: pop }] }}
                >
                    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
                        <AnimatedPath
                            d="m5 12 5 5 9-10"
                            stroke="#ffffff"
                            strokeWidth={3}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeDasharray={`${TICK} ${TICK}`}
                            strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [TICK, 0] })}
                        />
                    </Svg>
                </Animated.View>
                <Text className="text-center font-sans-bold text-[15px] text-white">{shown.text}</Text>
            </Animated.View>
        </View>
    );

    return overSheet ? (
        <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => undefined}>
            {box}
        </Modal>
    ) : (
        box
    );
}
