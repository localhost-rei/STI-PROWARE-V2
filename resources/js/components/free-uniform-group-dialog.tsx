import { useForm } from '@inertiajs/react';
import {
    CircleAlert,
    Gift,
    Hourglass,
    LoaderCircle,
    RotateCw,
    X,
} from 'lucide-react';
import { useState } from 'react';
import FreeUniformController from '@/actions/App/Http/Controllers/FreeUniformController';
import ConfirmDialog from '@/components/confirm-dialog';
import InputError from '@/components/input-error';
import { LINE_BUTTON, SOLID_BUTTON, StatusTag } from '@/components/new-look';
import {
    WINDOW_HEAD,
    WINDOW_ROW,
    WindowFacts,
    WindowTable,
} from '@/components/report-parts';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatDateOrdered, formatDateTime } from '@/lib/format';
import { formatUnits } from '@/lib/units';
import { cn } from '@/lib/utils';
import type { FreeUniformGroupDetails, FreeUniformPiece } from '@/types';

type Student = FreeUniformGroupDetails['students'][number];

/**
 * One group, opened with View (the new look, 13 Dec 2026, from the approved
 * picture): its numbers in one row, then each student with their Enrollment
 * Form #, set and sizes, and whether each piece was given. A piece still to
 * give can be given here once it arrives (only in the recorded size);
 * readOnly (Inventory Report) shows the group only: giving stays on the Free
 * Uniforms page.
 */
export default function FreeUniformGroupDialog({
    open,
    details,
    onClose,
    readOnly = false,
    failed = false,
    onRetry,
}: {
    open: boolean;
    /** Undefined while it loads. */
    details: FreeUniformGroupDetails | null | undefined;
    onClose: () => void;
    readOnly?: boolean;
    /** The details could not be loaded (offline or a server error). */
    failed?: boolean;
    onRetry?: () => void;
}) {
    const pieces = details?.students.flatMap((student) => [
        student.top,
        student.pants,
    ]);
    const given = pieces?.filter((piece) => piece.given).length ?? 0;
    const pending = (pieces?.length ?? 0) - given;
    const waiting =
        details?.students.filter(
            (student) => !student.top.given || !student.pants.given,
        ).length ?? 0;

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 sm:max-w-225 [&>button:last-child]:hidden">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4.5">
                    <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                            <Gift size={21} />
                        </span>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <DialogTitle className="text-lg font-semibold">
                                    {details ? `Group #${details.id}` : 'Group'}
                                </DialogTitle>
                                {details &&
                                    (waiting === 0 ? (
                                        <StatusTag tone="green">
                                            All Given
                                        </StatusTag>
                                    ) : (
                                        <StatusTag tone="amber">
                                            {waiting} Pending
                                        </StatusTag>
                                    ))}
                            </div>
                            <DialogDescription className="text-sm text-slate-500">
                                {details
                                    ? `Enrolled ${formatDateOrdered(details.enrolled_on)} · ${setsSummary(details.students)} · recorded by ${details.recorded_by}, ${formatDateTime(details.recorded_at)}`
                                    : 'The students of this group and their sets'}
                            </DialogDescription>
                        </div>
                    </div>
                    <DialogClose className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                        <X size={20} />
                        <span className="sr-only">Close</span>
                    </DialogClose>
                </div>

                <div className="min-h-0 overflow-y-auto">
                    {failed && details === undefined ? (
                        <div role="alert" className="px-6 py-14 text-center">
                            <CircleAlert
                                size={32}
                                className="mx-auto text-red-500"
                            />
                            <p className="mt-3 text-base font-semibold">
                                The details could not be loaded
                            </p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                                Check your internet connection and try again.
                            </p>
                            {onRetry && (
                                <button
                                    type="button"
                                    data-test="try-again"
                                    onClick={onRetry}
                                    className={cn(
                                        LINE_BUTTON,
                                        'mt-4 h-9 px-3.75 text-sm',
                                    )}
                                >
                                    <RotateCw size={15} />
                                    Try again
                                </button>
                            )}
                        </div>
                    ) : details === null ? (
                        <p className="px-6 py-14 text-center text-sm text-slate-500">
                            This group was not found.
                        </p>
                    ) : details === undefined ? (
                        <div
                            role="status"
                            className="flex items-center justify-center gap-2 px-6 py-16 text-sm text-slate-500"
                        >
                            <LoaderCircle size={18} className="animate-spin" />
                            Loading…
                        </div>
                    ) : (
                        <>
                            <WindowFacts
                                facts={[
                                    [
                                        'Students',
                                        details.students.length.toLocaleString(
                                            'en-PH',
                                        ),
                                    ],
                                    ['Sets', setsShort(details.students)],
                                    [
                                        'Given',
                                        <span
                                            key="given"
                                            className="text-green-700"
                                        >
                                            {formatUnits(given, 'Piece')}
                                        </span>,
                                    ],
                                    [
                                        'Pending',
                                        <span
                                            key="pending"
                                            className={cn(
                                                pending > 0 && 'text-amber-700',
                                            )}
                                        >
                                            {formatUnits(pending, 'Piece')}
                                        </span>,
                                    ],
                                ]}
                            />
                            {details.note && (
                                <p className="border-b border-slate-200 px-6 py-2.5 text-[13px] text-slate-500">
                                    Note: {details.note}
                                </p>
                            )}
                            <WindowTable minWidth="min-w-160">
                                <thead>
                                    <tr className={WINDOW_HEAD}>
                                        <th>Student</th>
                                        {mixedSets(details.students) && (
                                            <th>Set</th>
                                        )}
                                        <th>Top</th>
                                        <th>Bottom</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {details.students.map((student) => (
                                        <StudentRow
                                            key={student.id}
                                            student={student}
                                            showSet={mixedSets(
                                                details.students,
                                            )}
                                            readOnly={readOnly}
                                        />
                                    ))}
                                </tbody>
                            </WindowTable>
                        </>
                    )}
                </div>

                <div className="flex justify-end border-t border-slate-200 px-6 py-3.5">
                    <DialogClose
                        className={cn(LINE_BUTTON, 'h-9.5 px-4 text-sm')}
                    >
                        Close
                    </DialogClose>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** "BSIT set × 5", or "BSIT × 3 · BSHM × 2" when the group has several sets. */
function setsSummary(students: Student[]): string {
    const counts = new Map<string, number>();

    for (const student of students) {
        counts.set(student.set_name, (counts.get(student.set_name) ?? 0) + 1);
    }

    if (counts.size === 1) {
        const [[name, count]] = [...counts];

        return `${name} set × ${count}`;
    }

    return [...counts].map(([name, count]) => `${name} × ${count}`).join(' · ');
}

/** "5 BSTM", or "3 sets" when the group has several. */
function setsShort(students: Student[]): string {
    const names = new Set(students.map((student) => student.set_name));

    return names.size === 1
        ? `${students.length} ${[...names][0]}`
        : `${names.size} kinds`;
}

function mixedSets(students: Student[]): boolean {
    return new Set(students.map((student) => student.set_name)).size > 1;
}

function StudentRow({
    student,
    showSet,
    readOnly,
}: {
    student: Student;
    showSet: boolean;
    readOnly: boolean;
}) {
    const owed = !readOnly && (!student.top.given || !student.pants.given);

    return (
        <>
            <tr className={WINDOW_ROW}>
                <td>
                    <span className="block font-semibold">{student.name}</span>
                    <span className="block text-[13px] text-slate-500">
                        Form #{student.enrollment_form_number}
                        {student.course_section &&
                            ` · ${student.course_section}`}
                    </span>
                </td>
                {showSet && <td>{student.set_name}</td>}
                <td>
                    <PieceStatus piece={student.top} />
                </td>
                <td>
                    <PieceStatus piece={student.pants} />
                </td>
            </tr>
            {owed && (
                <tr>
                    <td colSpan={showSet ? 4 : 3} className="px-6 pb-3">
                        <GiveRest student={student} />
                    </td>
                </tr>
            )}
        </>
    );
}

/** "Polo M" with Given in green, or Pending in amber. */
function PieceStatus({ piece }: { piece: FreeUniformPiece }) {
    return (
        <>
            <span className="block font-medium">
                {piece.name} {piece.size}
            </span>
            <span
                className={cn(
                    'block text-[13px]',
                    piece.given ? 'text-green-700' : 'text-amber-700',
                )}
            >
                {piece.given ? 'Given' : 'Pending'}
            </span>
        </>
    );
}

/**
 * Give the pieces still to give, only in the size recorded for the student
 * (no other size). Give Now works only when that size has stock.
 */
function GiveRest({ student }: { student: Student }) {
    const form = useForm({});
    const errors = form.errors as Record<string, string | undefined>;

    // Giving takes the pieces out of stock at once, so the Specialist
    // answers first. A size that is out of stock stays still to give.
    const [confirming, setConfirming] = useState(false);
    const owed = [student.top, student.pants]
        .filter((piece) => !piece.given)
        .map((piece) => {
            const left =
                piece.sizes.find((option) => option.id === piece.variant_id)
                    ?.free_to_sell ?? 0;

            return {
                label: `${piece.name} ${piece.size}`,
                left,
                inStock: left > 0,
            };
        });
    const leaving = owed.filter((piece) => piece.inStock);
    const stayingOwed = owed.filter((piece) => !piece.inStock);
    // The group's details only come when asked for, so the answer asks for
    // them again: without that, a refusal ("Still out of stock: …") left the
    // pop-up loading forever and the message was never seen.
    const give = () =>
        form.post(FreeUniformController.giveRest(student.id).url, {
            preserveScroll: true,
            only: ['details', 'groups', 'summary'],
            onFinish: () => setConfirming(false),
        });

    return (
        <div
            data-test="give-rest"
            className="rounded-xl border border-amber-200 bg-amber-50 px-3.75 py-2.5 text-sm text-amber-900"
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex min-w-0 items-start gap-2">
                    <Hourglass size={16} className="mt-0.5 shrink-0" />
                    <span>
                        {student.name} is waiting for{' '}
                        {owed.map((piece, index) => (
                            <span key={piece.label}>
                                {index > 0 && ' and '}
                                <b className="font-semibold">{piece.label}</b> (
                                {piece.inStock
                                    ? `${piece.left} left in stock`
                                    : 'out of stock'}
                                )
                            </span>
                        ))}
                        .
                    </span>
                </p>
                <button
                    type="button"
                    data-test="give-now"
                    // Only the recorded size, and only when it has stock.
                    disabled={form.processing || leaving.length === 0}
                    title={
                        leaving.length === 0
                            ? 'Out of stock. Give it after Stock In.'
                            : undefined
                    }
                    onClick={() => setConfirming(true)}
                    className={cn(
                        SOLID_BUTTON,
                        'h-8.5 px-3.25 text-[13px] disabled:pointer-events-none disabled:opacity-40',
                    )}
                >
                    {form.processing ? (
                        <LoaderCircle size={15} className="animate-spin" />
                    ) : (
                        <Gift size={15} />
                    )}
                    Give Now
                </button>
            </div>
            {stayingOwed.length > 0 && (
                <p className="mt-1 text-[13px] text-red-700">
                    {stayingOwed.map((piece) => piece.label).join(' and ')}{' '}
                    {stayingOwed.length === 1 ? 'is' : 'are'} out of stock. Give{' '}
                    {stayingOwed.length === 1 ? 'it' : 'them'} after Stock In.
                </p>
            )}
            <InputError
                message={
                    errors.pieces ??
                    errors.top_variant_id ??
                    errors.pants_variant_id
                }
            />
            <ConfirmDialog
                newLook
                open={confirming}
                title={`Give ${student.name} the rest of the free set?`}
                description={`${leaving.map((piece) => piece.label).join(' and ')} ${leaving.length === 1 ? 'leaves' : 'leave'} the stock now, as Free (promo).${stayingOwed.length > 0 ? ` ${stayingOwed.map((piece) => piece.label).join(' and ')} ${stayingOwed.length === 1 ? 'is' : 'are'} out of stock and ${stayingOwed.length === 1 ? 'stays' : 'stay'} pending.` : ''} This cannot be undone.`}
                cancelLabel="Check again"
                confirmLabel="Give Now"
                confirmIcon={Gift}
                busy={form.processing}
                onConfirm={give}
                onClose={() => setConfirming(false)}
            />
        </div>
    );
}
