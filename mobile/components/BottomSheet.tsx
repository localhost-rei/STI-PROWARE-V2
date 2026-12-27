import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    Text,
    View,
} from 'react-native';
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
}) {
    const insets = useSafeAreaInsets();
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

    return (
        <Modal
            visible={open}
            transparent
            animationType="slide"
            onRequestClose={onBack}
            statusBarTranslucent
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ paddingBottom: keyboardHeight }}
                className="flex-1 justify-end"
            >
                <Pressable
                    onPress={close}
                    accessibilityLabel="Close"
                    className="absolute inset-0 bg-black/40"
                />

                <View className="max-h-[88%] rounded-t-3xl bg-white">
                    {plain && <View className="mt-2 h-1 w-10 self-center rounded-full bg-slate-300" />}
                    <View
                        className={
                            plain
                                ? 'flex-row items-center gap-3 px-4 pb-1 pt-3'
                                : 'flex-row items-center gap-3 border-b border-slate-100 px-5 py-4'
                        }
                    >
                        {icon && (
                            <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-blue-100">
                                {icon}
                            </View>
                        )}
                        <View className="flex-1">
                            <Text className={`font-sans-bold text-slate-900 ${plain ? 'text-[17px]' : 'text-lg'}`}>
                                {title}
                            </Text>
                            {subtitle && (
                                <Text
                                    numberOfLines={1}
                                    className="font-sans text-sm text-slate-500"
                                >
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
