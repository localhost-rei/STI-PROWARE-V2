import { RotateCw, Wifi, WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';

import { ApiError, OFFLINE_MESSAGE } from '@/lib/api';
import { getServerUrl } from '@/lib/config';

const NAVY = '#0b1f4d';

/** While the box is open for a page, PROWARE is checked this often to see if it is back. */
const CHECK_EVERY_MS = 5000;

/** How long Back online stays before the page reloads. */
const SHOW_BACK_ONLINE_MS = 1200;

/** True when PROWARE answers again (its health page), checked a moment at a time. */
export async function serverAnswers(): Promise<boolean> {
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

/** True when the request failed because PROWARE could not be reached at all. */
export function isOffline(caught: unknown): boolean {
    return caught instanceof ApiError && caught.message === OFFLINE_MESSAGE;
}

type Shown = {
    /** Done again once PROWARE answers: the page's reload or the button's action. */
    retry?: () => Promise<unknown> | void;
    /** A page (not a button): keep checking and reload by itself once it is back. */
    page: boolean;
    key: number;
};

let show: ((shown: Omit<Shown, 'key'>) => void) | null = null;

/**
 * No internet, one look for the whole app (29 Dec 2026, the user's choice A):
 * the red circle, "No internet" and Try again, exactly as on a page that did
 * not load, in a small white box in the middle. Back or a tap outside closes
 * it; what was typed stays.
 */
export function showNoInternet(retry?: () => Promise<unknown> | void, { page = false }: { page?: boolean } = {}): void {
    show?.({ retry, page });
}

/**
 * For a button's catch: when there is no internet, shows the box (Try again
 * does the action again) and returns true, so the screen shows nothing else.
 */
export function offlineAction(caught: unknown, retry?: () => Promise<unknown> | void): boolean {
    if (!isOffline(caught)) {
        return false;
    }

    showNoInternet(retry);

    return true;
}

/** Shows the box for showNoInternet(); placed once, at the top of the app. */
export function NoInternetHost() {
    const [shown, setShown] = useState<Shown | null>(null);
    const [checking, setChecking] = useState(false);
    const [backOnline, setBackOnline] = useState(false);
    const current = useRef<Shown | null>(null);
    current.current = shown;

    useEffect(() => {
        show = (next) => {
            setBackOnline(false);
            setChecking(false);
            setShown({ ...next, key: Date.now() });
        };

        return () => {
            show = null;
        };
    }, []);

    useEffect(() => {
        if (shown) {
            AccessibilityInfo.announceForAccessibility('No internet');
        }
    }, [shown]);

    /** PROWARE answers again: a page says Back online and reloads; a button does its action. */
    const whenBack = async (open: Shown): Promise<void> => {
        if (open.page) {
            setBackOnline(true);
            await new Promise((resolve) => setTimeout(resolve, SHOW_BACK_ONLINE_MS));
        }

        if (current.current?.key !== open.key) {
            return;
        }

        setShown(null);
        await open.retry?.();
    };

    // A page keeps checking while the box is open, and reloads once PROWARE is back.
    useEffect(() => {
        if (!shown?.page) {
            return;
        }

        let stopped = false;
        let busy = false;

        const timer = setInterval(() => {
            if (busy || stopped) {
                return;
            }

            busy = true;
            void serverAnswers().then((answers) => {
                busy = false;

                if (answers && !stopped) {
                    stopped = true;
                    clearInterval(timer);
                    void whenBack(shown);
                }
            });
        }, CHECK_EVERY_MS);

        return () => {
            stopped = true;
            clearInterval(timer);
        };
    }, [shown]);

    const tryAgain = async (): Promise<void> => {
        const open = shown;

        if (!open || checking) {
            return;
        }

        setChecking(true);
        const answers = await serverAnswers();

        if (current.current?.key !== open.key) {
            return;
        }

        setChecking(false);

        if (answers) {
            await whenBack(open);
        }
    };

    const close = (): void => {
        if (!backOnline) {
            setShown(null);
        }
    };

    if (!shown) {
        return null;
    }

    return (
        <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
            <Pressable
                onPress={close}
                accessibilityLabel="Close"
                className="flex-1 items-center justify-center px-6"
                style={{ backgroundColor: 'rgba(15,23,42,0.45)' }}
            >
                <Pressable
                    onPress={() => undefined}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                    accessibilityViewIsModal
                    className="w-full max-w-[300px] items-center rounded-[22px] bg-white px-5 pb-6 pt-7"
                    style={{ shadowColor: '#0f172a', shadowOpacity: 0.3, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 16 }}
                >
                    <View
                        className="h-[72px] w-[72px] items-center justify-center rounded-full"
                        style={{ backgroundColor: backOnline ? '#d1fae5' : '#fee2e2' }}
                    >
                        {backOnline ? <Wifi size={34} color="#059669" strokeWidth={2.4} /> : <WifiOff size={34} color="#dc2626" strokeWidth={2.4} />}
                    </View>
                    <Text className="mt-3 text-center font-sans-bold text-lg text-slate-900">{backOnline ? 'Back online' : 'No internet'}</Text>
                    {backOnline ? (
                        <Text className="mt-0.5 text-center font-sans text-sm leading-5 text-slate-500">Loading your page…</Text>
                    ) : (
                        <Pressable
                            onPress={() => void tryAgain()}
                            disabled={checking}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: checking, busy: checking }}
                            className="mt-4 h-11 flex-row items-center justify-center gap-2 rounded-xl px-6 active:opacity-85"
                            style={{ backgroundColor: NAVY, opacity: checking ? 0.7 : 1 }}
                        >
                            {checking ? <ActivityIndicator size="small" color="#ffffff" /> : <RotateCw size={16} color="#ffffff" strokeWidth={2.4} />}
                            <Text className="font-sans-bold text-sm text-white">Try again</Text>
                        </Pressable>
                    )}
                </Pressable>
            </Pressable>
        </Modal>
    );
}
