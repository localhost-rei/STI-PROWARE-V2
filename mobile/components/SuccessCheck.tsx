import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The outline's length (a circle of radius 10) and the tick's (m9 12 2 2 4-4). */
const RING = 2 * Math.PI * 10;
const TICK = Math.hypot(2, 2) + Math.hypot(4, 4);

const GREEN = '#059669';

/**
 * The green check on Order placed (22 Dec 2026, the user's choice): the
 * circle pops in with a small bounce, its outline and then the tick draw
 * themselves, and a soft green ring spreads out once. About one second, once
 * each time the screen opens; shown at once when the phone asks for less
 * motion.
 */
export default function SuccessCheck() {
    const pop = useRef(new Animated.Value(0)).current;
    const ring = useRef(new Animated.Value(0)).current;
    const outline = useRef(new Animated.Value(0)).current;
    const tick = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        let cancelled = false;

        void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
            if (cancelled) {
                return;
            }

            if (reduced) {
                [pop, outline, tick].forEach((value) => value.setValue(1));

                return;
            }

            Animated.parallel([
                Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
                Animated.timing(ring, {
                    toValue: 1,
                    duration: 700,
                    delay: 400,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true,
                }),
                Animated.sequence([
                    Animated.delay(200),
                    Animated.timing(outline, { toValue: 1, duration: 400, easing: Easing.out(Easing.quad), useNativeDriver: false }),
                    Animated.timing(tick, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: false }),
                ]),
            ]).start();
        });

        return () => {
            cancelled = true;
        };
    }, [pop, ring, outline, tick]);

    return (
        <View className="h-14 w-14 items-center justify-center">
            <Animated.View
                pointerEvents="none"
                className="absolute h-14 w-14 rounded-full border-[3px] border-emerald-400"
                style={{
                    opacity: ring.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.8, 0] }),
                    transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
                }}
            />
            <Animated.View
                className="h-14 w-14 items-center justify-center rounded-full bg-emerald-100"
                style={{ transform: [{ scale: pop }] }}
            >
                <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
                    <AnimatedCircle
                        cx={12}
                        cy={12}
                        r={10}
                        stroke={GREEN}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeDasharray={`${RING} ${RING}`}
                        strokeDashoffset={outline.interpolate({ inputRange: [0, 1], outputRange: [RING, 0] })}
                        transform="rotate(-90 12 12)"
                    />
                    <AnimatedPath
                        d="m9 12 2 2 4-4"
                        stroke={GREEN}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={`${TICK} ${TICK}`}
                        strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [TICK, 0] })}
                    />
                </Svg>
            </Animated.View>
        </View>
    );
}

/** Fades in and slides up by a few points after `delay` ms (the text under the check). */
export function RiseIn({ delay, children }: { delay: number; children: ReactNode }) {
    const shown = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        let cancelled = false;

        void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
            if (cancelled) {
                return;
            }

            if (reduced) {
                shown.setValue(1);

                return;
            }

            Animated.timing(shown, {
                toValue: 1,
                duration: 350,
                delay,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
            }).start();
        });

        return () => {
            cancelled = true;
        };
    }, [delay, shown]);

    return (
        <Animated.View
            className="items-center self-stretch"
            style={{
                opacity: shown,
                transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
            }}
        >
            {children}
        </Animated.View>
    );
}
