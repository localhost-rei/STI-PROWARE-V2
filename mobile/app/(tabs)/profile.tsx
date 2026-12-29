import Constants from 'expo-constants';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, Eye, EyeOff, GraduationCap, KeyRound, Lock, LogOut, Mail, Save, UserRound } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import SignInPrompt from '@/components/SignInPrompt';
import { actionError, ApiError } from '@/lib/api';
import { useAuth, type SessionUser } from '@/lib/auth';
import { confirm as ask } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const BAND = '#12306f';
const RED = '#dc2626';

/** Each role's name, and where their name is shown (the website's words). */
const ROLES: Record<SessionUser['role'], { label: string; short: string }> = {
    student: { label: 'Student', short: 'Printed on your issuance slips' },
    employee: { label: 'STI Staff', short: 'Printed on your issuance slips' },
    specialist: { label: 'PROWARE Specialist', short: 'Shown on the deliveries and orders you record' },
    cashier: { label: 'Cashier', short: 'Shown on the payments you record' },
    school_admin: { label: 'School Admin', short: 'Shown on the reminders you send' },
};

/**
 * The Profile tab: My Account, or Sign in while browsing without an account.
 */
export default function ProfileTab() {
    const { user } = useAuth();

    return user ? (
        <MyAccountScreen user={user} />
    ) : (
        <SignInPrompt title="My Account" subtitle="Your STI account" heading="Sign in to see your account" icon={<UserRound size={30} color={NAVY} />} />
    );
}

/**
 * My Account on the phone (22 Dec 2026, the user's choice): everything on
 * one screen so Log out is in sight. The name card shows the email and a
 * buyer's Student ID or Employee ID (shown only); Edit Name and Change
 * Password are buttons that open a sheet with only their boxes. The
 * website's rules and messages; each refused box shows its reason under it.
 */
export function MyAccountScreen({ user, onBack }: { user: SessionUser; onBack?: () => void }) {
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const { request, signOut, updateUser } = useAuth();
    const role = ROLES[user.role] ?? ROLES.student;
    const isBuyer = user.role === 'student' || user.role === 'employee';
    // The School Admin's pop-ups open in the middle of the screen (27 Dec 2026).
    const centered = user.role === 'school_admin';
    const idName = user.role === 'employee' ? 'Employee ID' : 'Student ID';

    const [sheet, setSheet] = useState<'name' | 'password' | null>(null);
    // Shown in the sheet, beside its button: a bar would be hidden behind it.
    const [sheetError, setSheetError] = useState<string | null>(null);

    const [name, setName] = useState(user.name);
    const [nameError, setNameError] = useState<string | null>(null);
    const [savingName, setSavingName] = useState(false);

    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
    const [savingPassword, setSavingPassword] = useState(false);

    const [signingOut, setSigningOut] = useState(false);

    const clearPasswords = (): void => {
        setCurrent('');
        setNext('');
        setConfirm('');
    };

    const open = (which: 'name' | 'password'): void => {
        setSheetError(null);

        if (which === 'name') {
            setName(user.name);
            setNameError(null);
        } else {
            clearPasswords();
            setPasswordErrors({});
        }

        setSheet(which);
    };

    const close = (): void => {
        setSheet(null);
        clearPasswords();
    };

    const saveName = async (): Promise<void> => {
        setSavingName(true);
        setNameError(null);
        setSheetError(null);

        try {
            const result = await request<{ message: string; user: SessionUser }>('/auth/profile', {
                method: 'PATCH',
                body: { name },
            });

            updateUser(result.user);
            setSheet(null);
            showDone('Name saved');
        } catch (caught) {
            if (offlineAction(caught, saveName)) {
                return;
            }

            if (caught instanceof ApiError && caught.fieldErrors.name) {
                setNameError(caught.fieldErrors.name);
            } else {
                setSheetError(actionError(caught, 'Your name could not be saved. Try again.'));
            }
        } finally {
            setSavingName(false);
        }
    };

    const changePassword = async (): Promise<void> => {
        setSavingPassword(true);
        setPasswordErrors({});
        setSheetError(null);

        try {
            await request<{ message: string }>('/auth/password', {
                method: 'PUT',
                body: { current_password: current, password: next, password_confirmation: confirm },
            });

            close();
            showDone('Password changed');
        } catch (caught) {
            if (offlineAction(caught, changePassword)) {
                return;
            }

            // As on the website, the boxes are emptied after a refusal.
            clearPasswords();

            if (caught instanceof ApiError && Object.keys(caught.fieldErrors).length > 0) {
                setPasswordErrors(caught.fieldErrors);
            } else {
                setSheetError(actionError(caught, 'Your password could not be changed. Try again.'));
            }
        } finally {
            setSavingPassword(false);
        }
    };

    const confirmSignOut = async (): Promise<void> => {
        const afterwards =
            user.role === 'specialist'
                ? 'Sign in again to see your To-do.'
                : user.role === 'school_admin'
                  ? 'Sign in again to see the Dashboard.'
                  : user.role === 'cashier'
                    ? 'Sign in again to record payments.'
                    : 'You can still browse the store.';

        if (await ask({ title: 'Log out?', message: afterwards, confirmLabel: 'Log out', tone: 'red' })) {
            setSigningOut(true);
            await signOut();

            // The cashier has nothing to do in the store: "Logged out" shows while the app
            // moves back to the store, then the sign-in page opens (it would cover the tick).
            if (user.role === 'cashier') {
                showDone('Logged out');
                setTimeout(() => router.push('/login'), 1500);
            }
        }
    };

    const lockedNote = isBuyer ? 'Contact the PROWARE office to change these.' : 'Contact the system administrator to change your email.';

    return (
        <View className="flex-1 bg-page">
            {isFocused && <StatusBar style="light" />}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 6 }} className="flex-row items-center gap-3 px-4 pb-4">
                {/* Opened from the cashier's initials: Back returns to the Dashboard. */}
                {onBack && (
                    <Pressable
                        onPress={onBack}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                )}
                <View>
                    <Text className="font-sans-bold text-2xl text-white">My Account</Text>
                    <Text className="font-sans text-xs text-slate-300">Your STI account</Text>
                </View>
            </View>

            <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}>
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

                    <LockedRow icon={<Mail size={17} color="#94a3b8" />} label="Email" value={user.email} />
                    {isBuyer && <LockedRow icon={<GraduationCap size={17} color="#94a3b8" />} label={idName} value={user.buyer_id ?? 'Not recorded'} />}
                    <Text className="px-4 pb-3 pt-1 font-sans text-xs text-slate-500">{lockedNote}</Text>
                </View>

                <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <ActionRow icon={<UserRound size={18} color={NAVY} />} title="Edit Name" line={role.short} onPress={() => open('name')} />
                    <View className="h-px bg-slate-100" />
                    <ActionRow
                        icon={<KeyRound size={18} color={NAVY} />}
                        title="Change Password"
                        line="Use a password only you know"
                        onPress={() => open('password')}
                    />
                </View>

                <Pressable
                    onPress={() => void confirmSignOut()}
                    disabled={signingOut}
                    accessibilityRole="button"
                    className="h-[50px] flex-row items-center justify-center gap-2 rounded-[14px] border border-red-200 bg-white active:bg-red-50"
                    style={{ borderBottomWidth: 3, opacity: signingOut ? 0.6 : 1 }}
                >
                    <LogOut size={18} color="#b91c1c" />
                    <Text className="font-sans-bold text-[15px] text-red-700">Log out</Text>
                </Pressable>

                <Text className="text-center font-sans text-xs text-slate-400">STI PROWARE V2 · version {Constants.expoConfig?.version ?? '2.0.0'}</Text>
            </ScrollView>

            <BottomSheet
                plain
                center={centered}
                open={sheet === 'name'}
                onClose={close}
                title="Edit Name"
                subtitle={`${role.short}.`}
                unsaved={name.trim() !== user.name}
                footer={
                    <SheetFooter error={sheetError}>
                        <BigButton label="Save Name" busyLabel="Saving…" icon={<Save size={17} color="#ffffff" />} busy={savingName} onPress={saveName} />
                    </SheetFooter>
                }
            >
                <Field label="Name" error={nameError} hint="Use your full name, e.g. Juan Dela Cruz.">
                    <View className="h-12 justify-center rounded-[10px] border bg-white px-3.5" style={{ borderColor: nameError ? '#f87171' : '#cbd5e1' }}>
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
            </BottomSheet>

            <BottomSheet
                plain
                center={centered}
                open={sheet === 'password'}
                onClose={close}
                title="Change Password"
                subtitle="Use a password only you know."
                unsaved={current !== '' || next !== '' || confirm !== ''}
                footer={
                    <SheetFooter error={sheetError}>
                        <BigButton
                            label="Change Password"
                            busyLabel="Changing…"
                            icon={<KeyRound size={17} color="#ffffff" />}
                            busy={savingPassword}
                            onPress={changePassword}
                        />
                    </SheetFooter>
                }
            >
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
            </BottomSheet>
        </View>
    );
}

/** A value shown only (the email, the Student ID), with a lock. */
function LockedRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
    return (
        <View className="flex-row items-center gap-3 border-b border-slate-100 px-4 py-2.5">
            {icon}
            <View className="min-w-0 flex-1">
                <Text className="font-sans text-xs text-slate-500">{label}</Text>
                <Text className="font-sans-semibold text-[14.5px] text-slate-900" numberOfLines={1}>
                    {value}
                </Text>
            </View>
            <Lock size={15} color="#94a3b8" />
        </View>
    );
}

/** Edit Name / Change Password: a row that opens its sheet. */
function ActionRow({ icon, title, line, onPress }: { icon: ReactNode; title: string; line: string; onPress: () => void }) {
    return (
        <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center gap-3 px-4 py-3.5 active:bg-slate-50">
            <View className="h-10 w-10 items-center justify-center rounded-[11px] bg-blue-50">{icon}</View>
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[15px] text-slate-900">{title}</Text>
                <Text className="font-sans text-[12.5px] text-slate-500" numberOfLines={1}>
                    {line}
                </Text>
            </View>
            <ChevronRight size={20} color="#94a3b8" />
        </Pressable>
    );
}

/** A sheet's button, with what went wrong above it (no internet, for example). */
function SheetFooter({ error, children }: { error: string | null; children: ReactNode }) {
    return (
        <View className="gap-2">
            {error && <Text className="text-center font-sans-semibold text-[13px] text-red-700">{error}</Text>}
            {children}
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
            <View className="h-12 flex-row items-center rounded-[10px] border bg-white pl-3.5 pr-1" style={{ borderColor: error ? '#f87171' : '#cbd5e1' }}>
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
function BigButton({ label, busyLabel, icon, busy, onPress }: { label: string; busyLabel: string; icon: ReactNode; busy: boolean; onPress: () => void }) {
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
