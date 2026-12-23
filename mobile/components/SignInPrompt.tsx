import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const NAVY = '#0b1f4d';

/**
 * In place of a tab that needs an account (Cart, Wishlist, Orders, Profile)
 * while no one is signed in, in the new look (23 Dec 2026): the tab's own
 * navy top, then what to sign in for and Sign in. Browsing the store needs
 * no sign-in.
 */
export default function SignInPrompt({
    title,
    subtitle,
    heading,
    icon,
}: {
    title: string;
    subtitle: string;
    heading: string;
    icon: ReactNode;
}) {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();

    return (
        <View className="flex-1 bg-page">
            {isFocused && <StatusBar style="light" />}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
                <Text className="font-sans-bold text-2xl text-white">{title}</Text>
                <Text className="font-sans text-xs text-slate-300">{subtitle}</Text>
            </View>

            <View className="flex-1 items-center justify-center gap-2 px-8 pb-16">
                <View className="mb-2 h-[72px] w-[72px] items-center justify-center rounded-full bg-indigo-100">
                    {icon}
                </View>
                <Text className="text-center font-sans-bold text-lg text-slate-900">{heading}</Text>
                <Text className="text-center font-sans text-sm text-slate-500">
                    You can keep browsing without signing in.
                </Text>
                <Pressable
                    onPress={() => router.push('/login')}
                    accessibilityRole="button"
                    className="mt-4 h-[50px] w-[220px] items-center justify-center rounded-xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <Text className="font-sans-bold text-[15.5px] text-white">Sign in</Text>
                </Pressable>
            </View>
        </View>
    );
}
