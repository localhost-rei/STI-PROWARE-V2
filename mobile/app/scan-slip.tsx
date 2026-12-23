import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Camera, Search, X } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';

const NAVY = '#0b1f4d';

/** The four white corners of the scanning frame. */
const CORNERS = [
    { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 18 },
    { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 18 },
    { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 18 },
    { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 18 },
] as const;

/**
 * The Specialist (or the cashier) scans a buyer's issuance slip or preorder
 * slip with the phone's camera (on the buyer's phone or printed), or types
 * its number when there is no QR code. The Specialist gets the slip with
 * Release; the cashier gets what to collect and Mark as Paid. New look
 * (23 Dec 2026): the camera fills the screen with a white frame, and the
 * slip number box sits in a white panel at the bottom.
 */
export default function ScanSlipScreen() {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const isCashier = user?.role === 'cashier';
    const [permission, requestPermission] = useCameraPermissions();
    const [focused, setFocused] = useState(false);
    const [typed, setTyped] = useState('');
    // One scan opens one slip; the camera keeps seeing the QR meanwhile.
    const opening = useRef(false);

    // The camera runs only while this screen is showing; coming back scans again.
    useFocusEffect(
        useCallback(() => {
            opening.current = false;
            setFocused(true);

            return () => setFocused(false);
        }, []),
    );

    const open = (code: string): void => {
        const trimmed = code.trim();

        if (trimmed === '' || opening.current) {
            return;
        }

        opening.current = true;
        setTyped('');
        // The cashier collects the payment; the Specialist releases.
        router.push({ pathname: isCashier ? '/cashier-slip' : '/slip-check', params: { code: trimmed, from: 'scan' } });
    };

    const ready = typed.trim() !== '';

    return (
        <KeyboardAvoidingView className="flex-1 bg-[#111827]" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <StatusBar style="light" />
            <View className="flex-1">
                {permission?.granted && focused && (
                    <CameraView
                        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                        facing="back"
                        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                        onBarcodeScanned={(result) => open(result.data)}
                    />
                )}

                <View style={{ paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 px-4">
                    <Pressable
                        onPress={() => router.back()}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
                    >
                        <X size={20} color="#ffffff" />
                    </Pressable>
                    <Text className="flex-1 font-sans-bold text-xl text-white">{isCashier ? 'Scan a Slip' : 'Scan Issuance Slip'}</Text>
                </View>

                <View className="flex-1 items-center justify-center px-8">
                    {permission === null ? (
                        <ActivityIndicator color="#ffffff" />
                    ) : !permission.granted ? (
                        <View className="items-center gap-3">
                            <View className="h-[72px] w-[72px] items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}>
                                <Camera size={32} color="#ffffff" />
                            </View>
                            <Text className="text-center font-sans-bold text-lg text-white">The camera is off</Text>
                            <Text className="text-center font-sans text-sm leading-5 text-slate-300">PROWARE needs the camera to scan slips.</Text>
                            <Pressable
                                onPress={() => (permission.canAskAgain ? void requestPermission() : void Linking.openSettings())}
                                accessibilityRole="button"
                                className="mt-1 h-11 items-center justify-center rounded-xl bg-white px-6 active:opacity-85"
                            >
                                <Text className="font-sans-bold text-sm" style={{ color: NAVY }}>
                                    {permission.canAskAgain ? 'Allow the Camera' : 'Open Phone Settings'}
                                </Text>
                            </Pressable>
                        </View>
                    ) : (
                        <View pointerEvents="none" className="items-center">
                            <View style={{ width: 250, height: 250 }}>
                                {CORNERS.map((corner, index) => (
                                    <View key={index} style={{ position: 'absolute', width: 56, height: 56, borderColor: '#ffffff', ...corner }} />
                                ))}
                            </View>
                            <Text className="mt-6 text-center font-sans-semibold text-[15px] text-white">Point the camera at the slip&apos;s QR code</Text>
                        </View>
                    )}
                </View>
            </View>

            {/* No QR code: type the number. */}
            <View className="rounded-t-[22px] bg-white px-4 pt-4" style={{ paddingBottom: insets.bottom + 16 }}>
                <Text className="mb-2 font-sans-bold text-sm text-slate-900">No QR code?</Text>
                <View className="flex-row gap-2">
                    <View className="h-12 flex-1 flex-row items-center gap-2 rounded-xl border border-slate-300 bg-white px-3">
                        <Search size={17} color="#94a3b8" />
                        <TextInput
                            value={typed}
                            onChangeText={setTyped}
                            maxLength={120}
                            placeholder="Type the slip number"
                            placeholderTextColor="#94a3b8"
                            autoCapitalize="characters"
                            autoCorrect={false}
                            returnKeyType="search"
                            onSubmitEditing={() => open(typed)}
                            accessibilityLabel="Type the slip number"
                            className="h-12 flex-1 font-sans-semibold text-[15px] text-slate-900"
                        />
                    </View>
                    <Pressable
                        onPress={() => open(typed)}
                        disabled={!ready}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !ready }}
                        className="h-12 items-center justify-center rounded-xl px-5 active:opacity-85"
                        style={{ backgroundColor: NAVY, opacity: ready ? 1 : 0.4 }}
                    >
                        <Text className="font-sans-bold text-sm text-white">Open</Text>
                    </Pressable>
                </View>
            </View>
        </KeyboardAvoidingView>
    );
}
