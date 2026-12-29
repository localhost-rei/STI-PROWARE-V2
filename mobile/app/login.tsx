import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
    Check,
    CircleAlert,
    Clock,
    Eye,
    EyeOff,
    LockKeyhole,
    Mail,
    QrCode,
    Shirt,
    Store,
    X,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import ServerAddressSetting from '@/components/ServerAddressSetting';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { getServerUrl } from '@/lib/config';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** The four-square Microsoft logo, as on the website's sign-in. */
function MicrosoftLogo() {
    return (
        <Svg width={20} height={20} viewBox="0 0 21 21">
            <Rect x={1} y={1} width={9} height={9} fill="#f25022" />
            <Rect x={11} y={1} width={9} height={9} fill="#7fba00" />
            <Rect x={1} y={11} width={9} height={9} fill="#00a4ef" />
            <Rect x={11} y={11} width={9} height={9} fill="#ffb900" />
        </Svg>
    );
}

/**
 * The photo behind the page: a student in an STI hoodie, dimmed on navy,
 * fading into lighter navy towards the form so the white text stays clear.
 */
function PhotoBackground() {
    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={[StyleSheet.absoluteFill, { backgroundColor: NAVY }]} />
            <Image
                source={require('../assets/sign-in-photo.jpg')}
                resizeMode="cover"
                style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.42 }]}
            />
            <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
                <Defs>
                    <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#16397f" stopOpacity={0} />
                        <Stop offset="0.3" stopColor="#16397f" stopOpacity={0.3} />
                        <Stop offset="0.55" stopColor="#16397f" stopOpacity={0.92} />
                        <Stop offset="1" stopColor="#16397f" stopOpacity={0.92} />
                    </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="url(#fade)" />
            </Svg>
        </View>
    );
}

/** One of the three see-through pills that say what the store offers. */
function FeatureChip({ icon, label }: { icon: ReactNode; label: string }) {
    return (
        <View className="h-[30px] flex-row items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3">
            {icon}
            <Text className="font-sans-bold text-[12.5px] text-white">{label}</Text>
        </View>
    );
}

/** The white name above a box, with the red star of a required box. */
function FieldLabel({ children }: { children: string }) {
    return (
        <Text className="mb-1.5 mt-3.5 font-sans-bold text-[13px] text-white">
            {children} <Text className="text-[#fca5a5]">*</Text>
        </Text>
    );
}

/**
 * Signing in with the student's STI email and password (the same account as
 * the website). Sign in with Microsoft 365 is shown as on the website; until
 * the school connects it, pressing it opens a pop-up that says it is not
 * connected yet. It opens on top of the store, so the X closes it without
 * signing in.
 */
export default function Login() {
    const insets = useSafeAreaInsets();
    const { signIn, signInNotice } = useAuth();
    const canGoBack = router.canGoBack();

    const emailInput = useRef<TextInput>(null);
    const passwordInput = useRef<TextInput>(null);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [microsoftOpen, setMicrosoftOpen] = useState(false);
    const [remember, setRemember] = useState(true);
    const [focused, setFocused] = useState<'email' | 'password' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [linkError, setLinkError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);

    const submit = async (): Promise<void> => {
        if (processing) {
            return;
        }

        setError(null);
        setProcessing(true);

        try {
            await signIn(email.trim(), password, remember);
        } catch (caught) {
            if (offlineAction(caught, submit)) {
                setProcessing(false);

                return;
            }

            setError(
                caught instanceof ApiError
                    ? caught.message
                    : 'Something went wrong. Try again.',
            );
            setProcessing(false);
        }
    };

    /** Forgot password and Register are on the PROWARE website. */
    const openWebsite = (path: string): void => {
        setLinkError(null);
        Linking.openURL(`${getServerUrl()}${path}`).catch(() =>
            setLinkError('The PROWARE website could not be opened. Try again.'),
        );
    };

    const switchToEmail = (): void => {
        setMicrosoftOpen(false);
        setTimeout(() => emailInput.current?.focus(), 350);
    };

    // Like the website, only the email box turns red when the login fails.
    const borderColor = (field: 'email' | 'password'): string =>
        field === 'email' && error
            ? '#f87171'
            : focused === field
              ? YELLOW
              : '#ffffff';

    return (
        <View className="flex-1" style={{ backgroundColor: NAVY }}>
            <StatusBar style="light" />
            <PhotoBackground />

            <KeyboardAvoidingView
                className="flex-1"
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{
                        flexGrow: 1,
                        paddingTop: insets.top + 10,
                        paddingBottom: insets.bottom + 16,
                        paddingHorizontal: 20,
                    }}
                >
                    <View className="flex-row items-center gap-2.5">
                        <View
                            className="h-9 w-9 items-center justify-center rounded-[10px]"
                            style={{ backgroundColor: YELLOW }}
                        >
                            <Store size={19} color={NAVY} />
                        </View>

                        <Text className="flex-1 font-sans-bold text-xl text-white">
                            STI <Text style={{ color: YELLOW }}>PROWARE</Text>
                        </Text>

                        {canGoBack && (
                            <Pressable
                                onPress={() => router.back()}
                                accessibilityRole="button"
                                accessibilityLabel="Close and go back to the store"
                                hitSlop={8}
                                className="h-9 w-9 items-center justify-center rounded-full bg-white/15 active:bg-white/30"
                            >
                                <X size={19} color="#ffffff" />
                            </Pressable>
                        )}
                    </View>

                    {/* The photo shows through this space on taller phones. */}
                    <View className="min-h-[120px] flex-1" />

                    <Text className="font-sans-bold text-[26px] leading-[30px] text-white">
                        Official STI Merchandise
                    </Text>

                    <Text className="mb-3 mt-1.5 font-sans text-[13.5px] leading-5 text-slate-200">
                        Order uniforms and merchandise online, then pay and
                        claim them at the PROWARE office.
                    </Text>

                    <View className="flex-row flex-wrap gap-1.5">
                        <FeatureChip
                            icon={<Shirt size={14} color={YELLOW} />}
                            label="Uniforms"
                        />
                        <FeatureChip
                            icon={<Clock size={14} color={YELLOW} />}
                            label="Preorders"
                        />
                        <FeatureChip
                            icon={<QrCode size={14} color={YELLOW} />}
                            label="QR claim slip"
                        />
                    </View>

                    {signInNotice && (
                        <View className="mt-5 flex-row gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                            <View className="h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
                                <LockKeyhole size={20} color="#b45309" />
                            </View>
                            <View className="flex-1 gap-0.5">
                                <Text className="font-sans-bold text-base text-amber-900">
                                    Session expired
                                </Text>
                                <Text className="font-sans-semibold text-sm leading-5 text-amber-800">
                                    {signInNotice}
                                </Text>
                            </View>
                        </View>
                    )}

                    <Text className="mt-5 font-sans-bold text-[22px] text-white">
                        Welcome back
                    </Text>

                    <FieldLabel>STI Email</FieldLabel>
                    <View
                        className="h-[52px] flex-row items-center gap-2.5 rounded-[14px] border-2 bg-white pl-2 pr-3"
                        style={{ borderColor: borderColor('email') }}
                    >
                        <View className="h-9 w-9 items-center justify-center rounded-[10px] border border-slate-100 bg-white shadow-sm">
                            <Mail size={17} color={NAVY} />
                        </View>

                        <TextInput
                            ref={emailInput}
                            value={email}
                            onChangeText={setEmail}
                            maxLength={255}
                            onFocus={() => setFocused('email')}
                            onBlur={() => setFocused(null)}
                            onSubmitEditing={() => passwordInput.current?.focus()}
                            placeholder="you@sti.edu.ph"
                            placeholderTextColor="#94a3b8"
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoComplete="email"
                            autoCorrect={false}
                            returnKeyType="next"
                            accessibilityLabel="STI Email, required"
                            className="h-full flex-1 font-sans-medium text-[15px] text-slate-900"
                        />
                    </View>

                    {error && (
                        <View
                            accessibilityRole="alert"
                            className="mt-2 flex-row items-start gap-1.5 px-1"
                        >
                            <CircleAlert size={16} color="#fca5a5" />
                            <Text className="flex-1 font-sans-semibold text-sm text-red-200">
                                {error}
                            </Text>
                        </View>
                    )}

                    <FieldLabel>Password</FieldLabel>
                    <View
                        className="h-[52px] flex-row items-center gap-2.5 rounded-[14px] border-2 bg-white pl-2 pr-1"
                        style={{ borderColor: borderColor('password') }}
                    >
                        <View className="h-9 w-9 items-center justify-center rounded-[10px] border border-slate-100 bg-white shadow-sm">
                            <LockKeyhole size={17} color={NAVY} />
                        </View>

                        <TextInput
                            ref={passwordInput}
                            value={password}
                            onChangeText={setPassword}
                            maxLength={255}
                            onFocus={() => setFocused('password')}
                            onBlur={() => setFocused(null)}
                            onSubmitEditing={submit}
                            placeholder="Your password"
                            placeholderTextColor="#94a3b8"
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                            autoComplete="current-password"
                            autoCorrect={false}
                            returnKeyType="go"
                            accessibilityLabel="Password, required"
                            className="h-full flex-1 font-sans-medium text-[15px] text-slate-900"
                        />

                        <Pressable
                            onPress={() => setShowPassword((shown) => !shown)}
                            accessibilityRole="button"
                            accessibilityLabel={
                                showPassword ? 'Hide password' : 'Show password'
                            }
                            hitSlop={8}
                            className="h-10 w-10 items-center justify-center rounded-xl active:bg-slate-100"
                        >
                            {showPassword ? (
                                <Eye size={18} color="#94a3b8" />
                            ) : (
                                <EyeOff size={18} color="#94a3b8" />
                            )}
                        </Pressable>
                    </View>

                    <View className="mb-4 mt-3.5 flex-row items-center justify-between">
                        <Pressable
                            onPress={() => setRemember((value) => !value)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: remember }}
                            hitSlop={6}
                            className="flex-row items-center gap-2"
                        >
                            <View
                                className={`h-5 w-5 items-center justify-center rounded-md border-2 ${remember ? 'border-white bg-white' : 'border-white/70 bg-transparent'}`}
                            >
                                {remember && (
                                    <Check size={13} color={NAVY} strokeWidth={3} />
                                )}
                            </View>

                            <Text className="font-sans text-[13.5px] text-white">
                                Keep me signed in
                            </Text>
                        </Pressable>

                        <Pressable
                            onPress={() => openWebsite('/forgot-password')}
                            accessibilityRole="link"
                            hitSlop={8}
                            className="active:opacity-60"
                        >
                            <Text className="font-sans-bold text-[13.5px] text-white underline">
                                Forgot password?
                            </Text>
                        </Pressable>
                    </View>

                    <Pressable
                        onPress={submit}
                        disabled={processing}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: processing, busy: processing }}
                        className={`h-[50px] flex-row items-center justify-center gap-2 rounded-xl bg-[#0f172a] active:bg-slate-700 ${processing ? 'opacity-70' : ''}`}
                    >
                        {processing && <ActivityIndicator size="small" color="#ffffff" />}

                        <Text className="font-sans-bold text-[15px] text-white">
                            {processing ? 'Logging in...' : 'Login'}
                        </Text>
                    </Pressable>

                    <Pressable
                        onPress={() => setMicrosoftOpen(true)}
                        disabled={processing}
                        accessibilityRole="button"
                        className="mt-2.5 h-[50px] flex-row items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white active:bg-slate-100"
                    >
                        <MicrosoftLogo />
                        <Text className="font-sans-bold text-[15px] text-slate-900">
                            Sign in with Microsoft 365
                        </Text>
                    </Pressable>

                    <Pressable
                        onPress={() => openWebsite('/register')}
                        accessibilityRole="link"
                        className="mt-auto items-center pb-3 pt-6 active:opacity-60"
                    >
                        <Text className="font-sans text-[13.5px] text-slate-300">
                            No account yet?{' '}
                            <Text className="font-sans-bold text-white">Register</Text>
                        </Text>
                    </Pressable>

                    {linkError && (
                        <Text
                            accessibilityRole="alert"
                            className="mb-3 text-center font-sans-semibold text-sm text-red-200"
                        >
                            {linkError}
                        </Text>
                    )}

                    <ServerAddressSetting onDark />
                </ScrollView>
            </KeyboardAvoidingView>

            <Modal
                visible={microsoftOpen}
                transparent
                animationType="slide"
                onRequestClose={() => setMicrosoftOpen(false)}
                statusBarTranslucent
            >
                <View className="flex-1 justify-end">
                    <Pressable
                        onPress={() => setMicrosoftOpen(false)}
                        accessibilityLabel="Close"
                        style={[
                            StyleSheet.absoluteFill,
                            { backgroundColor: 'rgba(15,23,42,0.55)' },
                        ]}
                    />

                    <View
                        className="rounded-t-[26px] bg-white px-5 pt-2.5"
                        style={{ paddingBottom: insets.bottom + 24 }}
                    >
                        <View className="mb-[18px] h-1 w-10 self-center rounded-full bg-slate-200" />

                        <View className="flex-row items-start gap-3">
                            <View className="h-11 w-11 items-center justify-center rounded-xl bg-amber-100">
                                <CircleAlert size={22} color="#b45309" />
                            </View>

                            <View className="flex-1">
                                <Text className="font-sans-bold text-[19px] text-slate-900">
                                    Not connected yet
                                </Text>
                                <Text className="mt-1 font-sans text-sm leading-[21px] text-slate-600">
                                    Microsoft 365 sign-in is waiting for STI's
                                    Microsoft account details. For now, sign in
                                    with your email and password.
                                </Text>
                            </View>
                        </View>

                        <Pressable
                            onPress={switchToEmail}
                            accessibilityRole="button"
                            className="mt-5 h-[52px] items-center justify-center rounded-[14px] bg-[#0f172a] active:bg-slate-700"
                        >
                            <Text className="font-sans-bold text-[15px] text-white">
                                Sign in with Email
                            </Text>
                        </Pressable>

                        <Pressable
                            onPress={() => setMicrosoftOpen(false)}
                            accessibilityRole="button"
                            className="mt-2.5 h-12 items-center justify-center rounded-[14px] border border-slate-200 bg-white active:bg-slate-100"
                        >
                            <Text className="font-sans-bold text-[15px] text-slate-900">
                                Close
                            </Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>
        </View>
    );
}
