import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import LoadError from '@/components/LoadError';
import SheetButton from '@/components/SheetButton';
import { actionError, ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showDone } from '@/lib/done';
import { formatDate, formatUnits } from '@/lib/format';
import type { FreeUniformGroupDetails, FreeUniformPiece } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const GREEN = '#047857';
const AMBER = '#b45309';
const RED = '#dc2626';

/** Students shown at a time; Show more adds as many again. */
const STEP = 5;

type Student = FreeUniformGroupDetails['students'][number];

const pieces = (count: number): string => formatUnits(count, 'Piece');

/** "Polo M", or the name alone for a product without sizes. */
const pieceLabel = (piece: FreeUniformPiece): string => (piece.size === 'One size' ? piece.name : `${piece.name} ${piece.size}`);

/** How many of the recorded size are free to give now. */
const leftInStock = (piece: FreeUniformPiece): number => piece.sizes.find((size) => size.id === piece.variant_id)?.free_to_sell ?? 0;

/** The pieces a student still waits for. */
const stillToGive = (student: Student): FreeUniformPiece[] => [student.top, student.pants].filter((piece) => !piece.given);

/**
 * One free uniform group on the Specialist's phone (29 Dec 2026, design A),
 * the website's group pop-up: the navy top with Back, the group number and
 * enrollment date; three navy figures (Students, Given, Pending); the note;
 * each student with the top and bottom, Given in green or Pending in amber.
 * A student waiting for a piece has the amber line with the stock left and
 * Give Now, which asks first in a pop-up in the middle of the screen. Out of
 * stock, Give Now is faded with the reason above it.
 */
export default function FreeUniformGroupScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [group, setGroup] = useState<FreeUniformGroupDetails | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [shown, setShown] = useState(STEP);
    const [giving, setGiving] = useState<Student | null>(null);

    const load = useCallback(
        () =>
            request<FreeUniformGroupDetails>(`/specialist/free-uniforms/${id}`)
                .then((loaded) => {
                    setGroup(loaded);
                    setError(null);
                })
                .catch((caught) =>
                    setError(
                        caught instanceof ApiError && caught.status === 404
                            ? 'This group was not found.'
                            : loadErrorMessage(caught, 'The group could not be loaded.'),
                    ),
                ),
        [id, request],
    );

    useEffect(() => {
        void load();
    }, [load]);

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const all = group?.students ?? [];
    const setNames = [...new Set(all.map((student) => student.set_name))];
    const given = all.reduce((sum, student) => sum + (student.top.given ? 1 : 0) + (student.pants.given ? 1 : 0), 0);
    const pending = all.reduce((sum, student) => sum + stillToGive(student).length, 0);

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/staff-free-uniforms'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="flex-1">
                        <Text numberOfLines={1} className="font-sans-bold text-xl text-white">
                            {group ? `Group #${group.id}` : 'Free Uniforms'}
                        </Text>
                        <Text numberOfLines={1} className="font-sans text-xs text-slate-300">
                            {group === null ? (error ? ' ' : 'Loading…') : `Enrolled ${formatDate(group.enrolled_on)} · recorded by ${group.recorded_by}`}
                        </Text>
                    </View>
                </View>
            </View>

            {error && group === null ? (
                <LoadError message={error} onRetry={load} className="mx-4 mt-4" />
            ) : group === null ? (
                <View className="items-center pt-16">
                    <ActivityIndicator color={NAVY} />
                </View>
            ) : (
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32, gap: 8 }}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
                >
                    {error && <LoadError message={error} onRetry={load} className="" compact />}

                    <View className="flex-row gap-2">
                        <Figure
                            label="Students"
                            labelColor="#93c5fd"
                            value={setNames.length === 1 ? `${all.length} ${setNames[0]}` : all.length.toLocaleString('en-PH')}
                        />
                        <Figure label="Given" labelColor="#86efac" value={pieces(given)} />
                        <Figure label="Pending" labelColor="#fcd34d" value={pieces(pending)} />
                    </View>

                    {group.note ? (
                        <View className="rounded-2xl border border-slate-200 bg-white px-3.5 py-3">
                            <Text className="font-sans-bold text-[12.5px] text-slate-500">Note</Text>
                            <Text className="mt-0.5 font-sans text-[14.5px] leading-5 text-slate-800">{group.note}</Text>
                        </View>
                    ) : null}

                    <Text className="mx-0.5 mt-2 font-sans-bold text-xs uppercase tracking-wide text-slate-500">
                        Students ({all.length.toLocaleString('en-PH')})
                    </Text>
                    {all.slice(0, shown).map((student) => (
                        <StudentCard key={student.id} student={student} onGive={() => setGiving(student)} />
                    ))}
                    {shown < all.length && (
                        <Pressable
                            onPress={() => setShown((current) => current + STEP)}
                            accessibilityRole="button"
                            className="h-[46px] items-center justify-center rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                        >
                            <Text className="font-sans-bold text-sm text-slate-700">{`Show more (${shown} of ${all.length})`}</Text>
                        </Pressable>
                    )}
                </ScrollView>
            )}

            <GiveNow student={giving} onClose={() => setGiving(null)} onGiven={load} />
        </View>
    );
}

/** A navy figure (as on the Dashboard and the Preorders page). */
function Figure({ label, labelColor, value }: { label: string; labelColor: string; value: string }) {
    return (
        <View className="flex-1 rounded-2xl px-3 py-2.5" style={{ backgroundColor: NAVY }} accessible accessibilityLabel={`${label}, ${value}`}>
            <Text className="font-sans-bold text-[11.5px]" style={{ color: labelColor }}>
                {label}
            </Text>
            <Text numberOfLines={1} className="mt-0.5 font-sans-bold text-[17px] text-white">
                {value}
            </Text>
        </View>
    );
}

/**
 * A student: name, form # and course; the top and bottom with Given or
 * Pending. Waiting for a piece: what and how many are left, then Give Now
 * (faded, with the reason above it, while out of stock).
 */
function StudentCard({ student, onGive }: { student: Student; onGive: () => void }) {
    const waiting = stillToGive(student);
    const canGive = waiting.some((piece) => leftInStock(piece) > 0);
    const waitingFor = waiting
        .map((piece) => {
            const left = leftInStock(piece);

            return `${pieceLabel(piece)} (${left > 0 ? `${left.toLocaleString('en-PH')} left in stock` : 'out of stock'})`;
        })
        .join(' and ');

    return (
        <View className="rounded-2xl border border-slate-200 bg-white px-3.5 py-3">
            <Text numberOfLines={1} className="font-sans-bold text-[15px] text-slate-900">
                {student.name}
            </Text>
            <Text numberOfLines={1} className="mt-0.5 font-sans text-[12.5px] text-slate-500">
                {[`Form #${student.enrollment_form_number}`, student.course_section, `${student.set_name} set`].filter(Boolean).join(' · ')}
            </Text>
            <View className="mt-2 gap-1.5">
                <PieceLine label="Top" piece={student.top} />
                <PieceLine label="Bottom" piece={student.pants} />
            </View>

            {waiting.length > 0 && (
                <View className="mt-3 gap-2.5">
                    <View className="rounded-xl px-3 py-2.5" style={{ backgroundColor: '#fef3c7' }}>
                        <Text className="font-sans-bold text-[13.5px] leading-5" style={{ color: AMBER }}>
                            {student.name} is waiting for {waitingFor}.
                        </Text>
                    </View>
                    {!canGive && (
                        <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px]" style={{ color: AMBER }}>
                            Out of stock. Give it after Stock In.
                        </Text>
                    )}
                    <Pressable
                        onPress={onGive}
                        disabled={!canGive}
                        accessibilityRole="button"
                        accessibilityLabel={`Give Now: ${student.name}`}
                        accessibilityState={{ disabled: !canGive }}
                        className="h-[46px] items-center justify-center rounded-xl active:opacity-90"
                        style={{ backgroundColor: NAVY, opacity: canGive ? 1 : 0.4 }}
                    >
                        <Text className="font-sans-bold text-[15px] text-white">Give Now</Text>
                    </Pressable>
                </View>
            )}
        </View>
    );
}

/** "Top · Polo M" with Given in green or Pending in amber. */
function PieceLine({ label, piece }: { label: string; piece: FreeUniformPiece }) {
    return (
        <View className="flex-row items-center gap-2">
            <Text numberOfLines={1} className="flex-1 font-sans-semibold text-[14px] text-slate-800">
                <Text className="font-sans text-slate-500">{label} · </Text>
                {pieceLabel(piece)}
            </Text>
            <Text
                className="rounded-full px-2.5 py-0.5 font-sans-bold text-[11.5px]"
                style={{ color: piece.given ? GREEN : AMBER, backgroundColor: piece.given ? '#d1fae5' : '#fef3c7' }}
            >
                {piece.given ? 'Given' : 'Pending'}
            </Text>
        </View>
    );
}

/**
 * Give the rest of the free set?, as on the website: what leaves the stock,
 * as Free (promo), and that it cannot be undone; Go Back or Give Now.
 */
function GiveNow({ student, onClose, onGiven }: { student: Student | null; onClose: () => void; onGiven: () => Promise<void> }) {
    const { request } = useAuth();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (student) {
            setError(null);
        }
    }, [student]);

    const inStock = student ? stillToGive(student).filter((piece) => leftInStock(piece) > 0) : [];

    const give = async (): Promise<void> => {
        if (student === null) {
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const given = await request<{ message: string }>(`/specialist/free-uniforms/students/${student.id}/give`, { method: 'POST', body: {} });
            onClose();
            showDone(given.message);
            await onGiven();
        } catch (caught) {
            if (offlineAction(caught, give)) {
                return;
            }

            // The server's reason, e.g. "Still out of stock: Polo M. Give it after Stock In."
            setError(actionError(caught, 'The pieces could not be given. Try again.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <BottomSheet
            open={student !== null}
            onClose={onClose}
            plain
            center
            title={student ? `Give ${student.name} the rest of the free set?` : ''}
            footer={
                <View className="gap-2.5">
                    {error && (
                        <Text accessibilityRole="alert" className="text-center font-sans-bold text-[13.5px]" style={{ color: RED }}>
                            {error}
                        </Text>
                    )}
                    <View className="flex-row gap-2.5">
                        <Pressable
                            onPress={onClose}
                            disabled={busy}
                            accessibilityRole="button"
                            className="h-[50px] flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                        >
                            <Text className="font-sans-bold text-[15.5px] text-slate-700">Go Back</Text>
                        </Pressable>
                        <View className="flex-1">
                            <SheetButton label="Give Now" enabled busy={busy} onPress={give} />
                        </View>
                    </View>
                </View>
            }
        >
            <Text className="pb-1 font-sans text-[14.5px] leading-[21px] text-slate-700">
                {inStock.map(pieceLabel).join(' and ')} {inStock.length === 1 ? 'leaves' : 'leave'} the stock now, as Free (promo). This cannot be undone.
            </Text>
        </BottomSheet>
    );
}
