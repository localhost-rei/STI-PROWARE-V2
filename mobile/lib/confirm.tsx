import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

const NAVY = '#0b1f4d';

export type ConfirmOptions = {
    title: string;
    /** One short line under the title (optional). */
    message?: string;
    /** The button that goes back, e.g. "Cancel", "Keep it", "Not yet". */
    cancelLabel?: string;
    /** The button that goes ahead, e.g. "Log out", "Release". */
    confirmLabel: string;
    /** Red removes, cancels or leaves; navy goes ahead. */
    tone?: 'red' | 'navy';
    /** What will change, one line each (e.g. "Blue  9 pcs → 7 pcs"), in a box under the line. */
    lines?: { label: string; from: string; to: string; toColor?: string }[];
};

type Request = ConfirmOptions & { answer: (yes: boolean) => void };

/** The two buttons share the row equally, whatever their words. */
const EQUAL = { flexGrow: 1, flexShrink: 1, flexBasis: 0 };

let open: ((request: Request) => void) | null = null;

/**
 * "Are you sure?" in PROWARE's own small box (22 Dec 2026, the user's
 * choice A): the question, one short line and two equal buttons. Answers
 * true when the coloured button is pressed; false for the other button, a
 * tap outside or the phone's Back button.
 */
export function confirm(options: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
        if (!open) {
            resolve(false);

            return;
        }

        open({ ...options, answer: resolve });
    });
}

/** Shows the box for confirm(); placed once, at the top of the app. */
export function ConfirmHost() {
    const [request, setRequest] = useState<Request | null>(null);

    useEffect(() => {
        open = (next) =>
            setRequest((current) => {
                // A new question replaces one still open; the old one counts as "no".
                current?.answer(false);

                return next;
            });

        return () => {
            open = null;
        };
    }, []);

    const close = (yes: boolean): void => {
        request?.answer(yes);
        setRequest(null);
    };

    const red = (request?.tone ?? 'navy') === 'red';

    return (
        <Modal visible={request !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(false)}>
            <Pressable
                onPress={() => close(false)}
                accessibilityLabel="Close"
                className="flex-1 items-center justify-center px-8"
                style={{ backgroundColor: 'rgba(15,23,42,0.4)' }}
            >
                {request && (
                    <Pressable
                        onPress={() => undefined}
                        accessibilityViewIsModal
                        className="w-full max-w-sm rounded-[20px] bg-white"
                        style={{ shadowColor: '#0f172a', shadowOpacity: 0.3, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 16 }}
                    >
                        <View className="items-center px-5 pb-4 pt-5">
                            <Text accessibilityRole="header" className="text-center font-sans-bold text-lg leading-6 text-slate-900">
                                {request.title}
                            </Text>
                            {request.message ? (
                                <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{request.message}</Text>
                            ) : null}
                            {request.lines && request.lines.length > 0 ? (
                                <View className="mt-3 w-full rounded-xl border border-slate-200">
                                    {request.lines.map((line, index) => (
                                        <View
                                            key={line.label}
                                            className={`flex-row justify-between gap-3 px-3.5 py-2.5 ${index > 0 ? 'border-t border-slate-100' : ''}`}
                                        >
                                            <Text className="shrink font-sans text-[14px] text-slate-900">{line.label}</Text>
                                            <Text className="font-sans text-[14px] text-slate-900">
                                                {line.from} →{' '}
                                                <Text className="font-sans-bold" style={{ color: line.toColor ?? '#0f172a' }}>
                                                    {line.to}
                                                </Text>
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            ) : null}
                        </View>
                        <View className="flex-row gap-2.5 px-4 pb-4">
                            <Pressable
                                onPress={() => close(false)}
                                accessibilityRole="button"
                                className="h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-2 active:bg-slate-100"
                                style={EQUAL}
                            >
                                <Text className="font-sans-bold text-[15px] text-slate-900">{request.cancelLabel ?? 'Cancel'}</Text>
                            </Pressable>
                            <Pressable
                                onPress={() => close(true)}
                                accessibilityRole="button"
                                className="h-11 items-center justify-center rounded-xl border px-2 active:opacity-85"
                                style={[EQUAL, { backgroundColor: red ? '#dc2626' : NAVY, borderColor: red ? '#dc2626' : NAVY }]}
                            >
                                <Text numberOfLines={1} className="font-sans-bold text-[15px] text-white">
                                    {request.confirmLabel}
                                </Text>
                            </Pressable>
                        </View>
                    </Pressable>
                )}
            </Pressable>
        </Modal>
    );
}
