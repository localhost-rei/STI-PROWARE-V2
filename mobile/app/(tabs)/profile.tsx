import Constants from 'expo-constants';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Eye, EyeOff, KeyRound, Lock, LogOut, Save, UserRound } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CenteredToast, { type ToastMessage } from '@/components/CenteredToast';
import SignInPrompt from '@/components/SignInPrompt';
import { ApiError } from '@/lib/api';
import { useAuth, type SessionUser } from '@/lib/auth';

const NAVY = '#0b1f4d';
const BAND = '#12306f';
const RED = '#dc2626';

/** Each role's name, and where their name is shown (the website's words). */
const ROLES: Record<SessionUser['role'], { label: string; hint: string }> = {
    student: { label: 'Student', hint: 'Printed on your issuance slips. Use your full name, e.g. Juan Dela Cruz.' },
    employee: { label: 'STI Staff', hint: 'Printed on your issuance slips. Use your full name, e.g. Juan Dela Cruz.' },
    specialist: { label: 'PROWARE Specialist', hint: 'Shown on what you record, e.g. deliveries and released orders.' },
    cashier: { label: 'Cashier', hint: 'Shown as "Recorded by" on the payments you record.' },
    school_admin: { label: 'School Admin', hint: 'Shown on the reminders you send to the Specialist about late orders.' },
};

/**
 * The Profile tab: My Account, or Sign in while browsing without an account.
 */
export default function ProfileTab() {
    const { user } = useAuth();

    return user ? (
        <MyAccountScreen user={user} />
    ) : (
        <SignInPrompt title="Profile" icon={<UserRound size={28} color="#2563eb" />}>
            Sign in with your STI email (the same account as the website) to order and get
            notified when your items are ready.
        </SignInPrompt>
    );
}

/**
 * My Account on the phone, like the website's (22 Dec 2026): the name box
 * (the name can be changed; the email and a buyer's Student ID or Employee
 * ID are shown only), Change Password, then Log out. The website's rules
 * and messages; each refused box shows its reason under it.
 */
function MyAccountScreen({ user }: { user: SessionUser }) {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { request, signOut, updateUser } = useAuth();
    const role = ROLES[user.role] ?? ROLES.student;
    const isBuyer = user.role === 'student' || user.role === 'employee';
    const idName = user.role === 'employee' ? 'Employee ID' : 'Student ID';

    const [name, setName] = useState(user.name);
    const [nameError, setNameError] = useState<string | null>(null);
    const [savingName, setSavingName] = useState(false);

    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
    const [savingPassword, setSavingPassword] = useState(false);

    const [toast, setToast] = useState<ToastMessage | null>(null);
    const [signingOut, setSigningOut] = useState(false);

    const saveName = async (): Promise<void> => {
        setSavingName(true);
        setNameError(null);

        try {
            const result = await request<{ message: string; user: SessionUser }>('/auth/profile', {
                method: 'PATCH',
                body: { name },
            });

            updateUser(result.user);
            setName(result.user.name);
            setToast({ type: 'success', message: result.message });
        } catch (caught) {
            if (caught instanceof ApiError && caught.fieldErrors.name) {
                setNameError(caught.fieldErrors.name);
            } else {
                setToast({ type: 'error', message: caught instanceof ApiError ? caught.message : 'Your name could not be saved. Try again.' });
            }
        } finally {
            setSavingName(false);
        }
    };

    const changePassword = async (): Promise<void> => {
        setSavingPassword(true);
        setPasswordErrors({});

        try {
            const result = await request<{ message: string }>('/auth/password', {
                method: 'PUT',
                body: { current_password: current, password: next, password_confirmation: confirm },
            });

            setCurrent('');
            setNext('');
            setConfirm('');
            setToast({ type: 'success', message: result.message });
        } catch (caught) {
            // As on the website, the boxes are emptied after a refusal.
            setCurrent('');
            setNext('');
            setConfirm('');

            if (caught instanceof ApiError && Object.keys(caught.fieldErrors).length > 0) {
                setPasswordErrors(caught.fieldErrors);
            } else {
                setToast({
                    type: 'error',
                    message: caught instanceof ApiError ? caught.message : 'Your password could not be changed. Try again.',
                });
            }
        } finally {
            setSavingPassword(false);
        }
    };

    const confirmSignOut = (): void => {
        const afterwards =
            user.role === 'specialist'
                ? 'You will need to sign in again to see your To-do on this phone.'
                : user.role === 'school_admin'
                  ? 'You will need to sign in again to see the Dashboard on this phone.'
                  : 'You can still browse the store; sign in again to order.';

        Alert.alert('Log out?', afterwards, [
            { text: 'Stay signed in', style: 'cancel' },
            {
                text: 'Log out',
                style: 'destructive',
                onPress: () => {
                    setSigningOut(true);
                    void signOut();
                },
            },
        ]);
    };

    return (
        <View className="flex-1 bg-page">
            {isFocused && <StatusBar style="light" />}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="px-4 pb-4">
                <Text className="font-sans-bold text-2xl text-white">My Account</Text>
                <Text className="font-sans text-xs text-slate-300">Your name, email and password</Text>
            </View>

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
            >
                <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <View style={{ backgroundColor: BAND }} className="flex-row items-center gap-3.5 px-4 py-3.5">
                        <View className="h-[52px] w-[52px] items-center justify-center rounded-full" style={{ backgroundColor: '#FFD400' }}>
                            <Text className="font-sans-bold text-lg" style={{ color: NAVY }}>
                                {initials(user.name)}
                            </Text>
                        </View>
                        <View className="min-w-0 flex-1">
                            <Text className="font-sans-bold text-lg text-white" numberOfLines={1}>
                                {user.name}
                            </Text>
                            <Text className="font-sans text-[13px]" style={{ color: 'rgba(255,255,255,0.8)' }}>
                                {role.label}
                            </Text>
                        </View>
                    </View>

                    <View className="gap-3.5 px-4 pb-4 pt-3.5">
                        <Field label="Name" error={nameError} hint={role.hint}>
                            <View
                                className="h-12 justify-center rounded-[10px] border bg-white px-3.5"
                                style={{ borderColor: nameError ? '#f87171' : '#cbd5e1' }}
                            >
                                <TextInput
                                    value={name}
                                    onChangeText={(text) => {
                                        setName(text);
                                        setNameError(null);
                                    }}
                                    maxLength={255}
                                    autoComplete="name"
                                    autoCapitalize="words"
                                    placeholder="Full name"
                                    placeholderTextColor="#94a3b8"
                                    accessibilityLabel="Name"
                                    className="h-full font-sans-semibold text-[15px] text-slate-900"
                                />
                            </View>
                        </Field>

                        <Locked
                            label="Email"
                            value={user.email}
                            hint={
                                isBuyer
                                    ? 'Contact the PROWARE office to change your email.'
                                    : 'Contact the system administrator to change your email.'
                            }
                        />

                        {isBuyer && (
                            <Locked
                                label={idName}
                                value={user.buyer_id ?? 'Not recorded'}
                                hint={`Contact the PROWARE office to change your ${idName}.`}
                            />
                        )}

                        <BigButton label="Save Name" busyLabel="Saving…" icon={<Save size={17} color="#ffffff" />} busy={savingName} onPress={saveName} />
                    </View>
                </View>

                <View className="gap-3 rounded-2xl border border-slate-200 bg-white px-4 pb-4 pt-3.5">
                    <View>
                        <Text className="font-sans-bold text-[16.5px] text-slate-900">Change Password</Text>
                        <Text className="font-sans text-[13px] text-slate-500">Use a password only you know.</Text>
                    </View>

                    <PasswordField
                        label="Current password"
                        placeholder="Current password"
                        value={current}
                        onChange={setCurrent}
                        error={passwordErrors.current_password}
                        autoComplete="current-password"
                    />
                    <PasswordField
                        label="New password"
                        placeholder="New password"
                        value={next}
                        onChange={setNext}
                        error={passwordErrors.password}
                        hint="At least 8 characters, with a letter, a number and a symbol (e.g. ! @ # $)."
                        autoComplete="new-password"
                    />
                    <PasswordField
                        label="Confirm new password"
                        placeholder="Confirm your new password"
                        value={confirm}
                        onChange={setConfirm}
                        error={passwordErrors.password_confirmation}
                        autoComplete="new-password"
                    />

                    <BigButton
                        label="Change Password"
                        busyLabel="Changing…"
                        icon={<KeyRound size={17} color="#ffffff" />}
                        busy={savingPassword}
                        onPress={changePassword}
                    />
                </View>

                <Pressable
                    onPress={confirmSignOut}
                    disabled={signingOut}
                    accessibilityRole="button"
                    className="h-[50px] flex-row items-center justify-center gap-2 rounded-[14px] border border-red-200 bg-white active:bg-red-50"
                    style={{ borderBottomWidth: 3, opacity: signingOut ? 0.6 : 1 }}
                >
                    <LogOut size={18} color="#b91c1c" />
                    <Text className="font-sans-bold text-[15px] text-red-700">Log out</Text>
                </Pressable>

                <Text className="text-center font-sans text-xs text-slate-400">
                    STI PROWARE V2 · version {Constants.expoConfig?.version ?? '2.0.0'}
                </Text>
            </ScrollView>

            <CenteredToast toast={toast} onClose={() => setToast(null)} />
        </View>
    );
}

/** The first and last word's first letters ("Juan Dela Cruz" becomes "JC"), like the website. */
function initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
        return '';
    }

    return (words.length === 1 ? words[0].charAt(0) : words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
}

/** One box with its name above it, and its hint or what is wrong under it. */
function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: ReactNode }) {
    return (
        <View className="gap-1.5">
            <Text className="font-sans-semibold text-[13.5px] text-slate-800">{label}</Text>
            {children}
            {error ? (
                <Text className="font-sans-semibold text-[12.5px]" style={{ color: RED }}>
                    {error}
                </Text>
            ) : (
                hint && <Text className="font-sans text-xs leading-[17px] text-slate-500">{hint}</Text>
            )}
        </View>
    );
}

/** A value shown only (the email, the Student ID), with a lock. */
function Locked({ label, value, hint }: { label: string; value: string; hint: string }) {
    return (
        <Field label={label} hint={hint}>
            <View className="h-12 flex-row items-center gap-2 rounded-[10px] border border-slate-200 bg-slate-50 px-3.5">
                <Lock size={15} color="#94a3b8" />
                <Text className="flex-1 font-sans-semibold text-[15px] text-slate-600" numberOfLines={1}>
                    {value}
                </Text>
            </View>
        </Field>
    );
}

function PasswordField({
    label,
    placeholder,
    value,
    onChange,
    error,
    hint,
    autoComplete,
}: {
    label: string;
    placeholder: string;
    value: string;
    onChange: (text: string) => void;
    error?: string;
    hint?: string;
    autoComplete: 'current-password' | 'new-password';
}) {
    const [shown, setShown] = useState(false);

    return (
        <Field label={label} error={error} hint={hint}>
            <View
                className="h-12 flex-row items-center rounded-[10px] border bg-white pl-3.5 pr-1"
                style={{ borderColor: error ? '#f87171' : '#cbd5e1' }}
            >
                <TextInput
                    value={value}
                    onChangeText={onChange}
                    maxLength={255}
                    placeholder={placeholder}
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={!shown}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={autoComplete}
                    accessibilityLabel={label}
                    className="h-full flex-1 font-sans text-[15px] text-slate-900"
                />
                <Pressable
                    onPress={() => setShown((isShown) => !isShown)}
                    accessibilityRole="button"
                    accessibilityLabel={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
                    hitSlop={6}
                    className="h-10 w-10 items-center justify-center rounded-lg active:bg-slate-100"
                >
                    {shown ? <Eye size={18} color="#94a3b8" /> : <EyeOff size={18} color="#94a3b8" />}
                </Pressable>
            </View>
        </Field>
    );
}

/** The navy Save Name / Change Password button, with a spinner while saving. */
function BigButton({
    label,
    busyLabel,
    icon,
    busy,
    onPress,
}: {
    label: string;
    busyLabel: string;
    icon: ReactNode;
    busy: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy, busy }}
            className="mt-1 h-12 flex-row items-center justify-center gap-2 rounded-[11px] active:opacity-85"
            style={{ backgroundColor: NAVY, opacity: busy ? 0.7 : 1 }}
        >
            {busy ? <ActivityIndicator color="#ffffff" size="small" /> : icon}
            <Text className="font-sans-bold text-[15px] text-white">{busy ? busyLabel : label}</Text>
        </Pressable>
    );
}
