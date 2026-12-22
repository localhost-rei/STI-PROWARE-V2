import { CircleAlert, Hourglass, RotateCw, Wifi, WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { PageState, type SkeletonShape } from '@/components/PageState';
import { OFFLINE_MESSAGE, TOO_SLOW_MESSAGE } from '@/lib/api';
import { getServerUrl } from '@/lib/config';

const NAVY = '#0b1f4d';

/** While there is no internet, PROWARE is checked this often to see if it is back. */
const CHECK_EVERY_MS = 5000;

/** How long Back online stays before the page reloads. */
const SHOW_BACK_ONLINE_MS = 1200;

/** True when PROWARE answers again (its health page), checked a moment at a time. */
async function serverAnswers(): Promise<boolean> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    try {
        const response = await fetch(`${getServerUrl()}/up`, { signal: controller.signal });

        return response.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Something could not be loaded (22 Dec 2026, the user's choice): in the
 * middle of the page over faded grey cards, "No internet" (red) with Try
 * again, "Slow internet" (amber) when it took too long, or "Could not load"
 * with the reason. While there is no internet the app keeps checking; once
 * PROWARE answers it says "Back online · Loading your page…" (green) and
 * loads the page by itself. compact: the page already shows what it had,
 * so a one-line navy bar inside the page says it instead (the look of the
 * error bar, Message B).
 */
export default function LoadError({
    message,
    onRetry,
    className = 'mx-4 mt-4',
    shape = 'list',
    compact = false,
}: {
    message: string;
    onRetry: () => Promise<unknown> | void;
    className?: string;
    shape?: SkeletonShape;
    /** The page still shows its content: a one-line bar, not the big state. */
    compact?: boolean;
}) {
    const [retrying, setRetrying] = useState(false);
    const [backOnline, setBackOnline] = useState(false);
    const mounted = useRef(true);
    // The screen's reload, kept fresh without restarting the checks each time it re-renders.
    const reload = useRef(onRetry);
    reload.current = onRetry;
    const offline = message === OFFLINE_MESSAGE;

    useEffect(() => {
        mounted.current = true;

        return () => {
            mounted.current = false;
        };
    }, []);

    const retry = async (): Promise<void> => {
        setRetrying(true);

        try {
            await onRetry();
        } finally {
            if (mounted.current) {
                setRetrying(false);
            }
        }
    };

    // No internet: check now and then, and load the page once it is back.
    useEffect(() => {
        if (!offline) {
            return;
        }

        let stopped = false;
        let checking = false;

        const timer = setInterval(() => {
            if (checking || stopped) {
                return;
            }

            checking = true;
            void serverAnswers().then(async (answers) => {
                checking = false;

                if (!answers || stopped || !mounted.current) {
                    return;
                }

                stopped = true;
                clearInterval(timer);
                setBackOnline(true);
                // Long enough to read Back online; the screen's own loading follows.
                await new Promise((resolve) => setTimeout(resolve, SHOW_BACK_ONLINE_MS));

                if (!mounted.current) {
                    return;
                }

                try {
                    await reload.current();
                } finally {
                    if (mounted.current) {
                        setBackOnline(false);
                    }
                }
            });
        }, CHECK_EVERY_MS);

        return () => {
            stopped = true;
            clearInterval(timer);
        };
    }, [offline]);

    if (compact) {
        const tone = backOnline
            ? { sign: '#10b981', icon: Wifi, words: 'Back online' }
            : offline
              ? { sign: '#ef4444', icon: WifiOff, words: 'No internet' }
              : message === TOO_SLOW_MESSAGE
                ? { sign: '#f59e0b', icon: Hourglass, words: 'Slow internet' }
                : { sign: '#ef4444', icon: CircleAlert, words: message };
        const Icon = tone.icon;

        return (
            <View
                accessibilityLiveRegion="polite"
                className={`flex-row items-center gap-3 rounded-xl py-2.5 pl-3 pr-2.5 ${className}`}
                style={{ backgroundColor: NAVY }}
            >
                <View className="h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: tone.sign }}>
                    <Icon size={16} color="#ffffff" strokeWidth={2.4} />
                </View>
                <Text numberOfLines={2} className="flex-1 font-sans-bold text-sm text-white">
                    {tone.words}
                </Text>
                {backOnline ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                    <Pressable
                        onPress={() => void retry()}
                        disabled={retrying}
                        accessibilityRole="button"
                        className="h-9 min-w-[96px] flex-row items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 active:bg-white/20"
                    >
                        {retrying ? <ActivityIndicator size="small" color="#ffffff" /> : <RotateCw size={14} color="#ffffff" strokeWidth={2.4} />}
                        <Text className="font-sans-bold text-sm text-white">Try again</Text>
                    </Pressable>
                )}
            </View>
        );
    }

    if (backOnline) {
        return <PageState tone="green" icon={Wifi} title="Back online" line="Loading your page…" shape={shape} className={className} />;
    }

    const tryAgain = (
        <Pressable
            onPress={() => void retry()}
            disabled={retrying}
            accessibilityRole="button"
            accessibilityState={{ disabled: retrying, busy: retrying }}
            className="mt-4 h-11 flex-row items-center justify-center gap-2 rounded-xl px-6 active:opacity-85"
            style={{ backgroundColor: NAVY, opacity: retrying ? 0.7 : 1 }}
        >
            {retrying ? <ActivityIndicator size="small" color="#ffffff" /> : <RotateCw size={16} color="#ffffff" strokeWidth={2.4} />}
            <Text className="font-sans-bold text-sm text-white">Try again</Text>
        </Pressable>
    );

    if (offline) {
        return <PageState tone="red" icon={WifiOff} title="No internet" action={tryAgain} shape={shape} className={className} />;
    }

    if (message === TOO_SLOW_MESSAGE) {
        return (
            <PageState tone="amber" icon={Hourglass} title="Slow internet" line="It took too long." action={tryAgain} shape={shape} className={className} />
        );
    }

    return <PageState tone="red" icon={CircleAlert} title="Could not load" line={message} action={tryAgain} shape={shape} className={className} />;
}
