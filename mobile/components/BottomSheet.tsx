import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCountOpenSheet } from '@/lib/done';
import { askBeforeLeaving } from '@/lib/unsaved-changes';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';

/**
 * A panel that slides up from the bottom (like TikTok Shop's picker): a
 * title with Close, the content (scrolls when long), and a footer that
 * always stays visible. Tapping the dimmed area or Back closes it; while
 * typing, Back first only hides the keyboard, so what was typed is kept.
 * With unsaved, closing asks first, "Leave without saving?". `plain`: the
 * store's new look (Add to Cart, 22 Dec 2026): a grab bar, the title and a
 * round close button, without the icon and the line under the title.
 * `center`: in the middle of the screen instead (the School Admin's pop-ups,
 * 27 Dec 2026, like CenterPopup): never taller than about 3/4 of the screen,
 * and a Close button when there is no footer.
 */
export default function BottomSheet({
    open,
    onClose,
    title,
    subtitle,
    icon,
    footer,
    children,
    unsaved = false,
    plain = false,
    center = false,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    icon?: ReactNode;
    footer: ReactNode;
    children: ReactNode;
    /** Something was typed and not saved: closing asks first. */
    unsaved?: boolean;
    plain?: boolean;
    /** In the middle of the screen, not sliding up from the bottom. */
    center?: boolean;
}) {
    const insets = useSafeAreaInsets();
    const { height } = useWindowDimensions();
    // The sheet is its own window, so it moves up for the keyboard itself.
    const keyboardHeight = useKeyboardHeight();
    useCountOpenSheet(open);

    const close = (): void => (unsaved ? askBeforeLeaving(onClose) : onClose());

    const onBack = (): void => {
        if (Keyboard.isVisible()) {
            Keyboard.dismiss();

            return;
        }

        close();
    };

    if (center) {
        return (
            <Modal visible={open} transparent animationType="fade" onRequestClose={onBack} statusBarTranslucent>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={{ paddingBottom: keyboardHeight }}
                    className="flex-1 items-center justify-center px-4"
                >
                    <Pressable onPress={close} accessibilityLabel="Close" className="absolute inset-0" style={{ backgroundColor: 'rgba(15,23,42,0.45)' }} />

                    <View
                        accessibilityViewIsModal
                        className="w-full max-w-md rounded-[22px] bg-white"
                        style={{
                            maxHeight: (height - keyboardHeight) * 0.75,
                            shadowColor: '#0f172a',
                            shadowOpacity: 0.3,
                            shadowRadius: 24,
                            shadowOffset: { width: 0, height: 12 },
                            elevation: 16,
                        }}
                    >
                        <View className="flex-row items-start gap-2.5 px-[18px] pb-1 pt-[18px]">
                            <View className="flex-1">
                                <Text accessibilityRole="header" className="font-sans-bold text-[19px] text-slate-900">
                                    {title}
                                </Text>
                                {subtitle ? <Text className="mt-0.5 font-sans text-sm text-slate-500">{subtitle}</Text> : null}
                            </View>
                            <Pressable
                                onPress={close}
                                accessibilityRole="button"
                                accessibilityLabel="Close"
                                hitSlop={6}
                                className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
                            >
                                <X size={18} color="#475569" />
                            </Pressable>
                        </View>

                        <ScrollView
                            style={{ flexGrow: 0 }}
                            contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4, gap: 16 }}
                            keyboardShouldPersistTaps="handled"
                        >
                            {children}
                        </ScrollView>

                        <View className="px-[18px] pb-4 pt-3">
                            {footer ?? (
                                <Pressable
                                    onPress={close}
                                    accessibilityRole="button"
                                    className="h-12 items-center justify-center rounded-2xl border border-slate-300 bg-white active:bg-slate-50"
                                >
                                    <Text className="font-sans-bold text-[15px] text-slate-700">Close</Text>
                                </Pressable>
                            )}
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        );
    }

    return (
        <Modal visible={open} transparent animationType="slide" onRequestClose={onBack} statusBarTranslucent>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ paddingBottom: keyboardHeight }}
                className="flex-1 justify-end"
            >
                <Pressable onPress={close} accessibilityLabel="Close" className="absolute inset-0 bg-black/40" />

                <View className="max-h-[88%] rounded-t-3xl bg-white">
                    {plain && <View className="mt-2 h-1 w-10 self-center rounded-full bg-slate-300" />}
                    <View className={plain ? 'flex-row items-center gap-3 px-4 pb-1 pt-3' : 'flex-row items-center gap-3 border-b border-slate-100 px-5 py-4'}>
                        {icon && <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-blue-100">{icon}</View>}
                        <View className="flex-1">
                            <Text className={`font-sans-bold text-slate-900 ${plain ? 'text-[17px]' : 'text-lg'}`}>{title}</Text>
                            {subtitle && (
                                <Text numberOfLines={1} className="font-sans text-sm text-slate-500">
                                    {subtitle}
                                </Text>
                            )}
                        </View>
                        <Pressable
                            onPress={close}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            hitSlop={8}
                            className={`items-center justify-center bg-slate-100 active:bg-slate-200 ${plain ? 'h-[38px] w-[38px] rounded-full' : 'h-10 w-10 rounded-xl'}`}
                        >
                            <X size={plain ? 18 : 20} color="#475569" />
                        </Pressable>
                    </View>

                    <ScrollView
                        contentContainerStyle={plain ? { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, gap: 16 } : { padding: 20, gap: 20 }}
                        keyboardShouldPersistTaps="handled"
                    >
                        {children}
                    </ScrollView>

                    <View
                        style={{ paddingBottom: insets.bottom + 12 }}
                        className={`${footer ? 'border-t border-slate-100 pt-3' : ''} ${plain ? 'px-4' : 'px-5'}`}
                    >
                        {footer}
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}
