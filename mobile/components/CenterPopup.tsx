import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

/**
 * A pop-up in the middle of the screen (27 Dec 2026, the user's choice: "at
 * the center, not coming from the bottom"), in the look of the "Are you
 * sure?" box: the title, one line under it, the round X, what it shows
 * (scrolling inside when long, never taller than about 3/4 of the screen)
 * and a Close button. A tap outside or the phone's Back button closes it too.
 */
export default function CenterPopup({
    open,
    onClose,
    title,
    subtitle,
    children,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    children: ReactNode;
}) {
    const { height } = useWindowDimensions();

    return (
        <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
            <Pressable
                onPress={onClose}
                accessibilityLabel="Close"
                className="flex-1 items-center justify-center px-4"
                style={{ backgroundColor: 'rgba(15,23,42,0.45)' }}
            >
                <Pressable
                    onPress={() => undefined}
                    accessibilityViewIsModal
                    className="w-full max-w-md rounded-[22px] bg-white px-[18px] pb-4 pt-[18px]"
                    style={{
                        maxHeight: height * 0.75,
                        shadowColor: '#0f172a',
                        shadowOpacity: 0.3,
                        shadowRadius: 24,
                        shadowOffset: { width: 0, height: 12 },
                        elevation: 16,
                    }}
                >
                    <View className="flex-row items-start gap-2.5">
                        <View className="flex-1">
                            <Text accessibilityRole="header" className="font-sans-bold text-[19px] text-slate-900">
                                {title}
                            </Text>
                            {subtitle ? <Text className="mt-0.5 font-sans text-sm text-slate-500">{subtitle}</Text> : null}
                        </View>
                        <Pressable
                            onPress={onClose}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            hitSlop={6}
                            className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
                        >
                            <X size={18} color="#475569" />
                        </Pressable>
                    </View>
                    <ScrollView className="mt-2" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 2 }}>
                        {children}
                    </ScrollView>
                    <Pressable
                        onPress={onClose}
                        accessibilityRole="button"
                        className="mt-3.5 h-12 items-center justify-center rounded-2xl border border-slate-300 bg-white active:bg-slate-50"
                    >
                        <Text className="font-sans-bold text-[15px] text-slate-700">Close</Text>
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}
