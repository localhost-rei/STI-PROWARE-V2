import { Head, router, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    Download,
    Gift,
    Hourglass,
    Plus,
    SearchX,
    Shirt,
    Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import FreeUniformController from '@/actions/App/Http/Controllers/FreeUniformController';
import FreeUniformGroupDialog from '@/components/free-uniform-group-dialog';
import InputError from '@/components/input-error';
import {
    BOX,
    Cards,
    FigureCard,
    LINE_BUTTON,
    NothingHere,
    PageTop,
    SearchBar,
    SOLID_BUTTON,
    StatusTag,
} from '@/components/new-look';
import Pagination from '@/components/pagination';
import RecordFreeUniformGroupDialog from '@/components/record-free-uniform-group-dialog';
import {
    CLICKABLE_ROW,
    HEAD_ROW,
    OnePageCount,
    ReportTable,
    ViewButton,
} from '@/components/report-parts';
import UniformSetsDialog from '@/components/uniform-sets-dialog';
import { formatDateOrdered, formatDateTime } from '@/lib/format';
import { cn, isSameSearch } from '@/lib/utils';
import type {
    FreeUniformFilters,
    FreeUniformGroupDetails,
    FreeUniformGroupRow,
    FreeUniformsShow,
    FreeUniformsSummary,
    Paginated,
    UniformSetOption,
} from '@/types';

function count(value: number, one: string, many: string): string {
    return `${value.toLocaleString('en-PH')} ${value === 1 ? one : many}`;
}

/** The cards, which choose the list; the chosen one clicked again shows All Groups. */
const cards: {
    value: FreeUniformsShow;
    label: string;
    icon: LucideIcon;
    number: (summary: FreeUniformsSummary) => string;
    detail: (summary: FreeUniformsSummary) => string;
}[] = [
    {
        value: 'all',
        label: 'All Groups',
        icon: Users,
        number: (summary) => count(summary.groups, 'group', 'groups'),
        detail: (summary) => count(summary.students, 'student', 'students'),
    },
    {
        value: 'still_to_give',
        label: 'Pending',
        icon: Hourglass,
        number: (summary) =>
            count(summary.still_to_give, 'student', 'students'),
        detail: (summary) =>
            `waiting for a piece · ${count(summary.groups_pending, 'group', 'groups')}`,
    },
    {
        value: 'given',
        label: 'All Given',
        icon: Gift,
        number: (summary) => count(summary.groups_given, 'group', 'groups'),
        detail: () => 'every student got the set',
    },
];

/** One line above the table on what it shows. */
const notes: Record<FreeUniformsShow, string> = {
    all: 'Every group, newest enrollment date first.',
    still_to_give:
        'A piece was out of stock when the group was recorded. Open View to give it once it is in stock.',
    given: 'Groups whose every student got the set, newest enrollment date first.',
};

/**
 * Free Uniforms (the enrollment promo; the new look, 13 Dec 2026, from the
 * approved pictures): students who enroll together in a group of at least N
 * each get one uniform set (a polo and pants, or a blouse and ladies' pants
 * or a skirt) for free. Uniform Sets, Export to Excel and Record a Group on
 * top; three cards that choose the list (All Groups, Pending, All Given);
 * then one box with the search, one line on what the list shows and the
 * groups with View. Free pieces leave stock as "Free (promo)", never as a
 * sale.
 */
export default function FreeUniformsIndex({
    groups,
    summary,
    sets,
    products,
    details,
    filters,
    today,
}: {
    groups: Paginated<FreeUniformGroupRow>;
    summary: FreeUniformsSummary;
    sets: UniformSetOption[];
    products: { id: number; name: string }[];
    details?: FreeUniformGroupDetails | null;
    filters: FreeUniformFilters;
    today: string;
}) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [recording, setRecording] = useState(false);
    const [managingSets, setManagingSets] = useState(false);
    const [viewingId, setViewingId] = useState<number | null>(null);
    const [detailsFailed, setDetailsFailed] = useState(false);
    const [loading, setLoading] = useState(false);
    const firstRender = useRef(true);

    const showList = (next: Partial<FreeUniformFilters>) => {
        const merged = { ...filters, ...next };
        const query: Record<string, string> = {};

        if (merged.show !== 'all') {
            query.show = merged.show;
        }

        if (merged.search) {
            query.search = merged.search;
        }

        router.get(FreeUniformController.index().url, query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    };

    // Search as the Specialist types, after a short pause.
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;

            return;
        }

        if (isSameSearch(search, filters.search)) {
            return;
        }

        const timer = window.setTimeout(
            () =>
                showList({
                    search: search.trim() === '' ? null : search.trim(),
                }),
            400,
        );

        return () => window.clearTimeout(timer);
        // Only the typed text should trigger a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    // The window opens at once and fills in when its details arrive;
    // offline or a server error says so, with Try again.
    const openDetails = (groupId: number) => {
        const fail = () => {
            setDetailsFailed(true);

            return false;
        };

        setViewingId(groupId);
        setDetailsFailed(false);
        router.reload({
            data: { details: groupId },
            only: ['details'],
            onHttpException: fail,
            onNetworkError: fail,
        });
    };

    const shownDetails =
        details === null || details?.id === viewingId ? details : undefined;

    return (
        <>
            <Head title="Free Uniforms" />

            <div className="space-y-3.5">
                <div>
                    <PageTop title="Free Uniforms (Promo)">
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                data-test="uniform-sets"
                                onClick={() => setManagingSets(true)}
                                className={cn(
                                    LINE_BUTTON,
                                    'h-9 px-3.75 text-sm',
                                )}
                            >
                                <Shirt size={16} />
                                Uniform Sets
                            </button>
                            <a
                                href={
                                    FreeUniformController.export({
                                        query: filters.search
                                            ? { search: filters.search }
                                            : {},
                                    }).url
                                }
                                data-test="export-free-uniforms"
                                className={cn(
                                    LINE_BUTTON,
                                    'h-9 px-3.75 text-sm',
                                )}
                            >
                                <Download size={16} />
                                Export to Excel
                            </a>
                            <button
                                type="button"
                                data-test="record-group"
                                // No set yet: the sets come first.
                                onClick={() =>
                                    sets.length === 0
                                        ? setManagingSets(true)
                                        : setRecording(true)
                                }
                                className={cn(
                                    SOLID_BUTTON,
                                    'h-9 px-3.75 text-sm',
                                )}
                            >
                                <Plus size={16} />
                                Record a Group
                            </button>
                        </div>
                    </PageTop>
                    <p className="mt-1 text-sm text-slate-500">
                        Students who enroll together ({summary.group_size} or
                        more) each get one free set: a polo and pants, or a
                        blouse and ladies&apos; pants or a skirt.
                    </p>
                </div>

                {sets.length === 0 && (
                    <p
                        data-test="sets-first"
                        className="rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"
                    >
                        <span className="font-semibold">
                            Set up the uniform sets first.
                        </span>{' '}
                        Open Uniform Sets and add each course, e.g. BSIT = BSIT
                        Blouse or BSIT Polo + BSIT Pants. Then you can record
                        groups.
                    </p>
                )}

                <Cards three>
                    {cards.map((card) => {
                        const active = filters.show === card.value;

                        return (
                            <FigureCard
                                key={card.value}
                                label={card.label}
                                value={card.number(summary)}
                                detail={card.detail(summary)}
                                icon={card.icon}
                                active={active}
                                testId={`card-${card.value}`}
                                // The chosen card clicked again shows every group.
                                onClick={() =>
                                    showList({
                                        show:
                                            active && card.value !== 'all'
                                                ? 'all'
                                                : card.value,
                                    })
                                }
                            />
                        );
                    })}
                </Cards>

                <section className={BOX}>
                    <div className="px-4.5 py-3">
                        <SearchBar
                            value={search}
                            onChange={setSearch}
                            loading={loading}
                            found={
                                isSameSearch(search, filters.search)
                                    ? groups.total
                                    : null
                            }
                            maxLength={120}
                            placeholder="Search by student name or Enrollment Form #"
                            label="Search by student name or Enrollment Form #"
                        />
                        <InputError message={errors.search} className="mt-2" />
                    </div>

                    <div
                        aria-busy={loading}
                        className={cn(
                            'overflow-hidden rounded-b-[21px] border-t border-slate-200 transition-opacity',
                            loading && 'pointer-events-none opacity-50',
                        )}
                    >
                        <p
                            data-test="list-note"
                            className="border-b border-slate-200 px-4.5 py-2.5 text-[13px] text-slate-500"
                        >
                            {notes[filters.show]}
                        </p>
                        <GroupsTable
                            groups={groups}
                            search={filters.search}
                            show={filters.show}
                            hasSets={sets.length > 0}
                            onClearSearch={() => setSearch('')}
                            onShowAll={() => showList({ show: 'all' })}
                            onView={openDetails}
                        />
                    </div>
                </section>
            </div>

            <RecordFreeUniformGroupDialog
                open={recording}
                sets={sets}
                groupSize={summary.group_size}
                today={today}
                onClose={() => setRecording(false)}
            />

            <UniformSetsDialog
                open={managingSets}
                sets={sets}
                products={products}
                onClose={() => setManagingSets(false)}
            />

            <FreeUniformGroupDialog
                open={viewingId !== null}
                // Another group's details (from before) count as loading.
                details={shownDetails}
                failed={detailsFailed}
                onRetry={() => viewingId !== null && openDetails(viewingId)}
                onClose={() => setViewingId(null)}
            />
        </>
    );
}

FreeUniformsIndex.layout = { newLook: true };

/** The groups recorded: when, who, which sets, what is still to give. */
function GroupsTable({
    groups,
    search,
    show,
    hasSets,
    onClearSearch,
    onShowAll,
    onView,
}: {
    groups: Paginated<FreeUniformGroupRow>;
    search: string | null;
    show: FreeUniformsShow;
    hasSets: boolean;
    onClearSearch: () => void;
    onShowAll: () => void;
    onView: (groupId: number) => void;
}) {
    if (groups.data.length === 0) {
        if (search) {
            return (
                <NothingHere
                    icon={SearchX}
                    title={`No group matches "${search}"`}
                    detail="Check the student's name or Enrollment Form #."
                >
                    <button
                        type="button"
                        data-test="clear-search"
                        // Emptying the box searches again by itself.
                        onClick={onClearSearch}
                        className={cn(SOLID_BUTTON, 'mt-4 h-9 px-3.75 text-sm')}
                    >
                        Clear search
                    </button>
                </NothingHere>
            );
        }

        if (show !== 'all') {
            return (
                <NothingHere
                    icon={show === 'still_to_give' ? Hourglass : Gift}
                    title={
                        show === 'still_to_give'
                            ? 'Nothing pending'
                            : 'No group has every piece given yet'
                    }
                    detail={
                        show === 'still_to_give'
                            ? 'Every student got the whole set.'
                            : 'A group shows here once every student got the set.'
                    }
                >
                    <button
                        type="button"
                        data-test="show-all"
                        onClick={onShowAll}
                        className={cn(LINE_BUTTON, 'mt-4 h-9 px-3.75 text-sm')}
                    >
                        Show all groups
                    </button>
                </NothingHere>
            );
        }

        return (
            <NothingHere
                icon={Gift}
                title="No free uniforms recorded yet"
                detail={
                    hasSets
                        ? 'When students enroll together, use Record a Group to give each of them a free set.'
                        : 'Set up the uniform sets first, then record a group.'
                }
            />
        );
    }

    return (
        <>
            <ReportTable minWidth="min-w-200">
                <thead>
                    <tr className={HEAD_ROW}>
                        <th>Group</th>
                        <th>Recipients</th>
                        <th>Status</th>
                        <th>Recorded By</th>
                        <th>
                            <span className="sr-only">View</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {groups.data.map((group) => (
                        <tr
                            key={group.id}
                            data-test="group-row"
                            onClick={() => onView(group.id)}
                            className={CLICKABLE_ROW}
                        >
                            <td className="whitespace-nowrap">
                                <span className="block font-semibold">
                                    Group #{group.id}
                                </span>
                                <span className="block text-[13px] text-slate-500">
                                    Enrolled{' '}
                                    {formatDateOrdered(group.enrolled_on)}
                                </span>
                            </td>
                            {/* The count, the sets under it; the names are in View. */}
                            <td>
                                <span className="block font-semibold">
                                    {count(
                                        group.students_count,
                                        'student',
                                        'students',
                                    )}
                                </span>
                                <span className="block text-[13px] text-slate-500">
                                    {group.sets}
                                </span>
                            </td>
                            <td>
                                {group.still_to_give > 0 ? (
                                    <StatusTag tone="amber">
                                        {group.still_to_give} Pending
                                    </StatusTag>
                                ) : (
                                    <StatusTag tone="green">
                                        All Given
                                    </StatusTag>
                                )}
                            </td>
                            <td className="whitespace-nowrap">
                                <span className="block">
                                    {group.recorded_by}
                                </span>
                                <span className="block text-[13px] text-slate-500">
                                    {formatDateTime(group.recorded_at)}
                                </span>
                            </td>
                            <td className="text-right">
                                <ViewButton
                                    label={`Group #${group.id}`}
                                    onClick={() => onView(group.id)}
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </ReportTable>
            <OnePageCount rows={groups} itemName="groups" />
            <Pagination pagination={groups} itemName="groups" />
        </>
    );
}
