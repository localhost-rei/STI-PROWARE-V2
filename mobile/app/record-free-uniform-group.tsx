import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import LoadError from '@/components/LoadError';
import { DateField } from '@/components/PaymentFilterParts';
import { isRealDay } from '@/components/PaymentPeriodPicker';
import SheetButton from '@/components/SheetButton';
import { actionError, ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showDone } from '@/lib/done';
import type { FreeUniformForm, FreeUniformSet, FreeUniformSetPiece } from '@/lib/types';
import { useUnsavedChanges } from '@/lib/unsaved-changes';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const AMBER = '#b45309';
const RED = '#dc2626';

type Top = 'blouse' | 'polo';
type Bottom = 'pants' | 'ladies_pants' | 'skirt';

type StudentInput = {
    key: number;
    name: string;
    enrollment_form_number: string;
    course_section: string;
    uniform_set_id: string;
    top_kind: Top | '';
    top_variant_id: string;
    bottom_kind: Bottom | '';
    /** The bottom's size (pants, ladies' pants or skirt). */
    pants_variant_id: string;
};

const BOTTOM_LABELS: Record<Bottom, string> = { pants: 'Pants', ladies_pants: "Ladies' Pants", skirt: 'Skirt' };

/** As on the server (RecordFreeUniformGroupRequest) and the website. */
const NAME_PATTERN = /^(?=.*\p{L})[\p{L}\p{M} .'-]+$/u;
const FORM_NUMBER_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;
const NOTE_MAX = 200;

/** Extra spaces out, as the server tidies it. */
const tidy = (value: string): string => value.trim().replace(/\s+/g, ' ');

/** The bottoms the set has for the top: the pants with the polo; the ladies' pants and / or the skirt with the blouse. */
function bottomsFor(set: FreeUniformSet | undefined, top: Top | ''): Bottom[] {
    if (!set || top === '') {
        return [];
    }

    const kinds: Bottom[] = top === 'polo' ? ['pants'] : ['ladies_pants', 'skirt'];

    return kinds.filter((kind) => set[kind] !== null);
}

/** What a box still needs: `wrong` (typed but not allowed) shows at once; a missing one once Save is pressed. */
type Check = { key: string; message: string; wrong: boolean };

/** Every check of one student card, as the server would refuse it (the website's checks). */
function studentChecks(student: StudentInput, index: number, sets: FreeUniformSet[], formNumberCounts: Map<string, number>): Check[] {
    const checks: Check[] = [];
    const add = (field: string, message: string, wrong = false): void => {
        checks.push({ key: `students.${index}.${field}`, message, wrong });
    };
    const name = tidy(student.name);
    const formNumber = tidy(student.enrollment_form_number).toUpperCase();

    if (name === '') {
        add('name', "Enter the student's name.");
    } else if (!NAME_PATTERN.test(name)) {
        add('name', "Enter the student's name using letters, e.g. Juan Dela Cruz.", true);
    }

    if (formNumber === '') {
        add('enrollment_form_number', "Enter the student's Enrollment Form #.");
    } else if (!FORM_NUMBER_PATTERN.test(formNumber)) {
        add('enrollment_form_number', 'Use only letters, numbers and hyphens, e.g. 2026-01234.', true);
    } else if ((formNumberCounts.get(formNumber) ?? 0) > 1) {
        add('enrollment_form_number', 'This Enrollment Form # is typed twice in this group.', true);
    }

    const set = sets.find((option) => String(option.id) === student.uniform_set_id);

    if (!set) {
        add('uniform_set_id', 'Choose the uniform set, e.g. BSIT.');

        return checks;
    }

    if (student.top_kind === '') {
        add('top_kind', 'Choose Blouse or Polo.');

        return checks;
    }

    if (student.top_variant_id === '') {
        add('top_variant_id', 'Choose the size of the top.');
    }

    const bottoms = bottomsFor(set, student.top_kind);

    if (bottoms.length === 0) {
        add('bottom_kind', `The ${set.name} set has no ${student.top_kind === 'polo' ? 'pants' : "ladies' pants or skirt"}. Add them in Uniform sets.`, true);
    } else if (student.bottom_kind === '') {
        add('bottom_kind', "Choose Ladies' Pants or Skirt.");
    } else if (student.pants_variant_id === '') {
        add('pants_variant_id', 'Choose the size of the bottom.');
    }

    return checks;
}

/**
 * Record a Group on the Specialist's phone (29 Dec 2026, design A), the
 * website's Record a Group: the date the students enrolled together and a
 * note; a card per student (name, Enrollment Form #, course / section, the
 * set, Blouse or Polo with its size, the bottom with its size, each size
 * with how many are left); Add a Student. The same checks as the website:
 * a wrong entry shows in red at once, what is missing once Save is pressed;
 * the line above Save says what is still needed. Save asks first, in a
 * pop-up in the middle of the screen, as the pieces leave the stock at once.
 */
export default function RecordFreeUniformGroupScreen() {
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [form, setForm] = useState<FreeUniformForm | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [enrolledOn, setEnrolledOn] = useState('');
    const [note, setNote] = useState('');
    const [students, setStudents] = useState<StudentInput[]>([]);
    const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
    const [saveError, setSaveError] = useState<string | null>(null);
    const [showAll, setShowAll] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(false);
    const nextKey = useRef(1);
    const opened = useRef('');
    const scroll = useRef<ScrollView>(null);
    const cardTops = useRef<Record<string, number>>({});

    const sets = form?.sets ?? [];
    const onlySet = sets.length === 1 ? sets[0] : null;

    const emptyStudent = useCallback(
        (from?: StudentInput, only: FreeUniformSet | null = onlySet): StudentInput => ({
            key: nextKey.current++,
            name: '',
            enrollment_form_number: '',
            // A new student usually has the same course and set as the one above.
            course_section: from?.course_section ?? '',
            uniform_set_id: from?.uniform_set_id ?? (only ? String(only.id) : ''),
            top_kind: '',
            top_variant_id: '',
            bottom_kind: '',
            pants_variant_id: '',
        }),
        [onlySet],
    );

    const load = useCallback(
        () =>
            request<FreeUniformForm>('/specialist/free-uniforms/form')
                .then((loaded) => {
                    const only = loaded.sets.length === 1 ? loaded.sets[0] : null;
                    nextKey.current = 1;
                    const first = Array.from({ length: loaded.group_size }, () => emptyStudent(undefined, only));
                    setForm(loaded);
                    setEnrolledOn(loaded.today);
                    setStudents(first);
                    opened.current = JSON.stringify({ enrolledOn: loaded.today, note: '', students: first });
                    setLoadError(null);
                })
                .catch((caught) => setLoadError(loadErrorMessage(caught, 'The form could not be loaded.'))),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [request],
    );

    useEffect(() => {
        void load();
    }, [load]);

    const dirty = form !== null && JSON.stringify({ enrolledOn, note, students }) !== opened.current;
    useUnsavedChanges(dirty && !busy && !saved);

    // Once recorded, back to the list (it loads again).
    useEffect(() => {
        if (saved) {
            router.back();
        }
    }, [saved]);

    const clearServer = (keys: string[]): void => {
        setSaveError(null);
        setServerErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))));
    };

    const updateStudent = (key: number, changes: Partial<StudentInput>): void => {
        const index = students.findIndex((student) => student.key === key);
        clearServer(Object.keys(changes).map((field) => `students.${index}.${field}`));
        setStudents((current) => current.map((student) => (student.key === key ? { ...student, ...changes } : student)));
    };

    const addStudent = (): void => {
        clearServer(['students']);
        setStudents((current) => [...current, emptyStudent(current.at(-1))]);
    };

    // The cards below move up, so their messages no longer fit: all go.
    const removeStudent = (key: number): void => {
        setServerErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !field.startsWith('students'))));
        setStudents((current) => current.filter((student) => student.key !== key));
    };

    // Pieces taken by the students above each one, to tell how many are left for them.
    const takenBefore: Record<number, number>[] = [];
    const taken: Record<number, number> = {};

    for (const student of students) {
        takenBefore.push({ ...taken });

        for (const id of [student.top_variant_id, student.pants_variant_id]) {
            if (id !== '') {
                taken[Number(id)] = (taken[Number(id)] ?? 0) + 1;
            }
        }
    }

    const groupSize = form?.group_size ?? 5;
    const maxStudents = form?.max_students ?? 30;
    const tooFew = students.length < groupSize;
    const formNumberCounts = new Map<string, number>();

    for (const student of students) {
        const formNumber = tidy(student.enrollment_form_number).toUpperCase();

        if (formNumber !== '') {
            formNumberCounts.set(formNumber, (formNumberCounts.get(formNumber) ?? 0) + 1);
        }
    }

    const today = form?.today ?? '';
    const dateCheck: Check[] =
        enrolledOn.trim() === ''
            ? [{ key: 'enrolled_on', message: 'Enter the date they enrolled.', wrong: false }]
            : !isRealDay(enrolledOn.trim())
              ? [{ key: 'enrolled_on', message: 'Choose a valid date.', wrong: true }]
              : enrolledOn.trim() > today
                ? [{ key: 'enrolled_on', message: 'The enrollment date cannot be in the future.', wrong: true }]
                : [];
    const checks: Check[] = [...dateCheck, ...students.flatMap((student, index) => studentChecks(student, index, sets, formNumberCounts))];

    // A server message first; then what the screen found.
    const shownErrors: Record<string, string> = { ...serverErrors };

    for (const check of checks) {
        if (!shownErrors[check.key] && (check.wrong || showAll)) {
            shownErrors[check.key] = check.message;
        }
    }

    const canSave = !tooFew && checks.length === 0 && Object.keys(serverErrors).length === 0;

    const freeToSell = new Map<number, number>();

    for (const option of sets) {
        for (const piece of [option.blouse, option.polo, option.pants, option.ladies_pants, option.skirt]) {
            for (const size of piece?.sizes ?? []) {
                freeToSell.set(size.id, size.free_to_sell);
            }
        }
    }

    let piecesGiven = 0;
    let piecesPending = 0;

    for (const [id, count] of Object.entries(taken)) {
        const given = Math.min(count, freeToSell.get(Number(id)) ?? 0);
        piecesGiven += given;
        piecesPending += count - given;
    }

    /** Pressing the faded Save: show every message and go to the first card with one. */
    const showWhatIsNeeded = (): void => {
        setShowAll(true);
        const first = checks[0]?.key ?? '';
        const place = first.startsWith('students.') ? first.split('.').slice(0, 2).join('.') : 'top';
        scroll.current?.scrollTo({ y: Math.max(0, (cardTops.current[place] ?? 0) - 8), animated: true });
    };

    const record = async (): Promise<void> => {
        setBusy(true);
        setSaveError(null);

        try {
            const recorded = await request<{ message: string }>('/specialist/free-uniforms', {
                method: 'POST',
                body: {
                    enrolled_on: enrolledOn.trim(),
                    note: note.trim() === '' ? null : note.trim(),
                    students: students.map(({ key: _key, ...student }) => student),
                },
            });
            setConfirming(false);
            showDone(recorded.message);
            setSaved(true);
        } catch (caught) {
            if (offlineAction(caught, record)) {
                return;
            }

            setConfirming(false);

            if (caught instanceof ApiError && Object.keys(caught.fieldErrors).length > 0) {
                setServerErrors(caught.fieldErrors);
                setShowAll(true);
                const first = Object.keys(caught.fieldErrors)[0];
                const place = first.startsWith('students.') ? first.split('.').slice(0, 2).join('.') : 'top';
                scroll.current?.scrollTo({ y: Math.max(0, (cardTops.current[place] ?? 0) - 8), animated: true });
            } else {
                setSaveError(actionError(caught, 'The group could not be recorded. Try again.'));
            }
        } finally {
            setBusy(false);
        }
    };

    const count = `${students.length} ${students.length === 1 ? 'student' : 'students'} · ${students.length} ${students.length === 1 ? 'set' : 'sets'}`;
    const hasWrong = checks.some((check) => check.wrong) || Object.keys(serverErrors).length > 0;
    const problemCount = Math.max(checks.length, Object.keys(serverErrors).length);
    const footerLine: { text: string; color: string } = saveError
        ? { text: saveError, color: RED }
        : serverErrors.students
          ? { text: serverErrors.students, color: RED }
          : tooFew
            ? { text: `${count} · add at least ${groupSize}`, color: AMBER }
            : problemCount > 0
              ? {
                    text: `Save works once ${problemCount === 1 ? '1 field is' : `${problemCount} fields are`} filled in correctly.`,
                    color: hasWrong ? RED : AMBER,
                }
              : { text: count, color: '#334155' };

    return (
        <KeyboardAvoidingView className="flex-1 bg-page" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
                        <Text className="font-sans-bold text-xl text-white">Record a Group</Text>
                        <Text className="font-sans text-xs text-slate-300">At least {groupSize} students · 1 set each</Text>
                    </View>
                </View>
            </View>

            {loadError && form === null ? (
                <LoadError message={loadError} onRetry={load} className="mx-4 mt-4" />
            ) : form === null ? (
                <View className="items-center pt-16">
                    <ActivityIndicator color={NAVY} />
                </View>
            ) : (
                <>
                    <ScrollView
                        ref={scroll}
                        className="flex-1"
                        contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 10 }}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View
                            className="gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3.5"
                            onLayout={(event) => {
                                cardTops.current.top = event.nativeEvent.layout.y;
                            }}
                        >
                            <View>
                                <DateField
                                    label="Date enrolled"
                                    required
                                    value={enrolledOn}
                                    onChange={(value) => {
                                        clearServer(['enrolled_on']);
                                        setEnrolledOn(value);
                                    }}
                                    example={today}
                                />
                                <FieldError message={shownErrors.enrolled_on} />
                            </View>
                            <View>
                                <Label text="Note" />
                                <TextInput
                                    value={note}
                                    onChangeText={(value) => {
                                        clearServer(['note']);
                                        setNote(value);
                                    }}
                                    maxLength={NOTE_MAX}
                                    multiline
                                    placeholder="e.g. Friends from Ormoc National High School"
                                    placeholderTextColor="#94a3b8"
                                    accessibilityLabel="Note, optional"
                                    className="min-h-[60px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-sans text-[14.5px] text-slate-900"
                                    style={{ textAlignVertical: 'top' }}
                                />
                                <FieldError message={shownErrors.note} />
                            </View>
                        </View>

                        {students.map((student, index) => (
                            <View
                                key={student.key}
                                onLayout={(event) => {
                                    cardTops.current[`students.${index}`] = event.nativeEvent.layout.y;
                                }}
                            >
                                <StudentCard
                                    student={student}
                                    number={index + 1}
                                    sets={sets}
                                    takenBefore={takenBefore[index]}
                                    errors={(field) => shownErrors[`students.${index}.${field}`]}
                                    canRemove={students.length > 1}
                                    onChange={(changes) => updateStudent(student.key, changes)}
                                    onRemove={() => removeStudent(student.key)}
                                />
                            </View>
                        ))}

                        {students.length < maxStudents ? (
                            <Pressable
                                onPress={addStudent}
                                accessibilityRole="button"
                                className="h-[48px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                            >
                                <Plus size={18} color={NAVY} />
                                <Text className="font-sans-bold text-[15px]" style={{ color: NAVY }}>
                                    Add a Student
                                </Text>
                            </Pressable>
                        ) : (
                            <Text className="text-center font-sans-bold text-[13.5px]" style={{ color: AMBER }}>
                                A group has at most {maxStudents} students.
                            </Text>
                        )}
                    </ScrollView>

                    <View className="gap-2.5 border-t border-slate-200 bg-white px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
                        <Text
                            accessibilityRole={footerLine.color === '#334155' ? undefined : 'alert'}
                            className="text-center font-sans-bold text-[13.5px]"
                            style={{ color: footerLine.color }}
                        >
                            {footerLine.text}
                        </Text>
                        <Pressable
                            onPress={() => (canSave ? setConfirming(true) : showWhatIsNeeded())}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !canSave || busy, busy }}
                            className="h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                            style={{ backgroundColor: NAVY, opacity: canSave ? 1 : 0.4 }}
                        >
                            {busy && <ActivityIndicator color="#ffffff" />}
                            <Text className="font-sans-bold text-[15.5px] text-white">Save and Give the Sets</Text>
                        </Pressable>
                    </View>
                </>
            )}

            <BottomSheet
                open={confirming}
                onClose={() => setConfirming(false)}
                plain
                center
                title={`Record ${students.length} students and give their free sets?`}
                footer={
                    <View className="flex-row gap-2.5">
                        <Pressable
                            onPress={() => setConfirming(false)}
                            disabled={busy}
                            accessibilityRole="button"
                            className="h-[50px] flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                        >
                            <Text className="font-sans-bold text-[15.5px] text-slate-700">Go Back</Text>
                        </Pressable>
                        <View className="flex-1">
                            <SheetButton label="Record the Group" enabled busy={busy} onPress={record} />
                        </View>
                    </View>
                }
            >
                <Text className="pb-1 font-sans text-[14.5px] leading-[21px] text-slate-700">
                    {piecesGiven === 0
                        ? 'No piece leaves the stock now.'
                        : `${piecesGiven} ${piecesGiven === 1 ? 'piece leaves' : 'pieces leave'} the stock now, as Free (promo).`}
                    {piecesPending === 0 ? '' : ` ${piecesPending} ${piecesPending === 1 ? 'piece is' : 'pieces are'} out of stock and saved as pending.`} This
                    cannot be undone.
                </Text>
            </BottomSheet>
        </KeyboardAvoidingView>
    );
}

/** One student: who they are, then the set, the top and the bottom with their sizes. */
function StudentCard({
    student,
    number,
    sets,
    takenBefore,
    errors,
    canRemove,
    onChange,
    onRemove,
}: {
    student: StudentInput;
    number: number;
    sets: FreeUniformSet[];
    takenBefore: Record<number, number>;
    errors: (field: string) => string | undefined;
    canRemove: boolean;
    onChange: (changes: Partial<StudentInput>) => void;
    onRemove: () => void;
}) {
    const set = sets.find((option) => String(option.id) === student.uniform_set_id);
    const tops = set ? (['blouse', 'polo'] as const).filter((kind) => set[kind] !== null) : [];
    const top = set && student.top_kind !== '' ? set[student.top_kind] : null;
    const bottoms = bottomsFor(set, student.top_kind);
    const bottom = set && student.bottom_kind !== '' ? set[student.bottom_kind] : null;

    /** Choosing the top also chooses the bottom when only one goes with it. */
    const chooseTop = (kind: Top): void => {
        const fits = bottomsFor(set, kind);
        onChange({ top_kind: kind, top_variant_id: '', bottom_kind: fits.length === 1 ? fits[0] : '', pants_variant_id: '' });
    };

    return (
        <View className="gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3.5">
            <View className="flex-row items-center justify-between">
                <Text className="font-sans-bold text-[16px] text-slate-900">Student {number}</Text>
                {canRemove && (
                    <Pressable
                        onPress={onRemove}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove student ${number}`}
                        className="h-9 flex-row items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 active:bg-red-50"
                    >
                        <Trash2 size={15} color={RED} />
                        <Text className="font-sans-bold text-[13.5px]" style={{ color: RED }}>
                            Remove
                        </Text>
                    </Pressable>
                )}
            </View>

            <TextField
                label="Name"
                required
                value={student.name}
                onChange={(name) => onChange({ name })}
                maxLength={120}
                placeholder="e.g. Juan Dela Cruz"
                error={errors('name')}
            />
            <TextField
                label="Enrollment Form #"
                required
                value={student.enrollment_form_number}
                onChange={(value) => onChange({ enrollment_form_number: value })}
                maxLength={40}
                placeholder="e.g. 2026-01234"
                autoCapitalize="characters"
                error={errors('enrollment_form_number')}
            />
            <TextField
                label="Course / Section"
                value={student.course_section}
                onChange={(value) => onChange({ course_section: value })}
                maxLength={60}
                placeholder="e.g. BSIT 1-A"
                autoCapitalize="characters"
                error={errors('course_section')}
            />

            <View>
                <Label text="Set" required />
                <View className="flex-row flex-wrap gap-2">
                    {sets.map((option) => (
                        <Chip
                            key={option.id}
                            label={option.name}
                            chosen={student.uniform_set_id === String(option.id)}
                            onPress={() =>
                                onChange({ uniform_set_id: String(option.id), top_kind: '', top_variant_id: '', bottom_kind: '', pants_variant_id: '' })
                            }
                        />
                    ))}
                </View>
                <FieldError message={errors('uniform_set_id')} />
            </View>

            {set && (
                <View>
                    <Label text="Top" required />
                    <View className="flex-row gap-2">
                        {(['blouse', 'polo'] as const).map((kind) => (
                            <Chip
                                key={kind}
                                label={kind === 'blouse' ? 'Blouse' : 'Polo'}
                                chosen={student.top_kind === kind}
                                disabled={!tops.includes(kind)}
                                wide
                                onPress={() => chooseTop(kind)}
                            />
                        ))}
                    </View>
                    <FieldError message={errors('top_kind')} />
                    {top && (
                        <SizeChips
                            label={`${student.top_kind === 'blouse' ? 'Blouse' : 'Polo'} size`}
                            piece={top}
                            value={student.top_variant_id}
                            takenBefore={takenBefore}
                            error={errors('top_variant_id')}
                            onChange={(id) => onChange({ top_variant_id: id })}
                        />
                    )}
                </View>
            )}

            {set && student.top_kind !== '' && (
                <View>
                    {bottoms.length > 1 && (
                        <>
                            <Label text="Bottom" required />
                            <View className="flex-row gap-2">
                                {bottoms.map((kind) => (
                                    <Chip
                                        key={kind}
                                        label={BOTTOM_LABELS[kind]}
                                        chosen={student.bottom_kind === kind}
                                        wide
                                        onPress={() => onChange({ bottom_kind: kind, pants_variant_id: '' })}
                                    />
                                ))}
                            </View>
                        </>
                    )}
                    <FieldError message={errors('bottom_kind')} />
                    {bottom && student.bottom_kind !== '' && (
                        <SizeChips
                            label={`${BOTTOM_LABELS[student.bottom_kind]} size`}
                            piece={bottom}
                            value={student.pants_variant_id}
                            takenBefore={takenBefore}
                            error={errors('pants_variant_id')}
                            onChange={(id) => onChange({ pants_variant_id: id })}
                        />
                    )}
                </View>
            )}
        </View>
    );
}

/** The sizes as buttons, each with how many are left for this student; none left is saved as pending. */
function SizeChips({
    label,
    piece,
    value,
    takenBefore,
    error,
    onChange,
}: {
    label: string;
    piece: FreeUniformSetPiece;
    value: string;
    takenBefore: Record<number, number>;
    error?: string;
    onChange: (id: string) => void;
}) {
    const left = (id: number, freeToSell: number): number => Math.max(0, freeToSell - (takenBefore[id] ?? 0));
    const chosen = piece.sizes.find((size) => String(size.id) === value);

    return (
        <View className="mt-3">
            <Label text={label} required />
            {piece.sizes.length === 0 ? (
                <Text className="font-sans text-[13.5px] text-slate-500">{piece.product_name} has no sizes yet.</Text>
            ) : (
                <View className="flex-row flex-wrap gap-2">
                    {piece.sizes.map((size) => {
                        const remaining = left(size.id, size.free_to_sell);

                        return (
                            <Chip
                                key={size.id}
                                label={size.label}
                                detail={remaining > 0 ? `${remaining} left` : 'pending'}
                                detailColor={remaining > 0 ? undefined : AMBER}
                                chosen={value === String(size.id)}
                                onPress={() => onChange(String(size.id))}
                            />
                        );
                    })}
                </View>
            )}
            {chosen && left(chosen.id, chosen.free_to_sell) === 0 && (
                <Text className="mt-1.5 font-sans-bold text-[13px]" style={{ color: AMBER }}>
                    Out of stock: saved as pending, to give after Stock In.
                </Text>
            )}
            <FieldError message={error} />
        </View>
    );
}

/** A choice button: white with a grey border, the chosen one navy. */
function Chip({
    label,
    detail,
    detailColor,
    chosen,
    disabled = false,
    wide = false,
    onPress,
}: {
    label: string;
    detail?: string;
    detailColor?: string;
    chosen: boolean;
    disabled?: boolean;
    wide?: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={detail ? `${label}, ${detail}` : label}
            accessibilityState={{ selected: chosen, disabled }}
            className={`min-h-[42px] items-center justify-center rounded-xl border px-3.5 py-1.5 ${wide ? 'flex-1' : ''} ${chosen ? '' : 'bg-white active:bg-slate-50'}`}
            style={{ borderColor: chosen ? NAVY : '#cbd5e1', backgroundColor: chosen ? NAVY : undefined, opacity: disabled ? 0.4 : 1 }}
        >
            <Text className="font-sans-bold text-[14.5px]" style={{ color: chosen ? '#ffffff' : '#0f172a' }}>
                {label}
            </Text>
            {detail && (
                <Text className="font-sans-semibold text-[11.5px]" style={{ color: chosen ? '#cbd5e1' : (detailColor ?? '#64748b') }}>
                    {detail}
                </Text>
            )}
        </Pressable>
    );
}

/** A box with its label (a red star when required) and its message under it. */
function TextField({
    label,
    required = false,
    value,
    onChange,
    maxLength,
    placeholder,
    autoCapitalize = 'words',
    error,
}: {
    label: string;
    required?: boolean;
    value: string;
    onChange: (value: string) => void;
    maxLength: number;
    placeholder: string;
    autoCapitalize?: 'words' | 'characters';
    error?: string;
}) {
    return (
        <View>
            <Label text={label} required={required} />
            <TextInput
                value={value}
                onChangeText={onChange}
                maxLength={maxLength}
                placeholder={placeholder}
                placeholderTextColor="#94a3b8"
                autoCapitalize={autoCapitalize}
                autoCorrect={false}
                accessibilityLabel={required ? `${label}, required` : label}
                className="h-12 rounded-xl border bg-white px-3 font-sans-semibold text-[15px] text-slate-900"
                style={{ borderColor: error ? '#f87171' : '#e2e8f0' }}
            />
            <FieldError message={error} />
        </View>
    );
}

function Label({ text, required = false }: { text: string; required?: boolean }) {
    return (
        <Text className="mb-1.5 font-sans-bold text-[12.5px] text-slate-700">
            {text}
            {required && <Text style={{ color: RED }}> *</Text>}
        </Text>
    );
}

/** What is wrong with a box, in red under it. */
function FieldError({ message }: { message?: string }) {
    return message ? (
        <Text accessibilityRole="alert" className="mt-1 font-sans-semibold text-[13px]" style={{ color: RED }}>
            {message}
        </Text>
    ) : null;
}
