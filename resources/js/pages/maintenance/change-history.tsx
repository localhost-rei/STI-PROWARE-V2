import { Head, router, usePage } from '@inertiajs/react';
import { History, SearchX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import MaintenanceController from '@/actions/App/Http/Controllers/MaintenanceController';
import InputError from '@/components/input-error';
import {
    BOX,
    LINE_BUTTON,
    NothingHere,
    PageTop,
    SearchBar,
} from '@/components/new-look';
import Pagination from '@/components/pagination';
import {
    BODY_ROW,
    HEAD_ROW,
    ListNote,
    OnePageCount,
    ReportTable,
} from '@/components/report-parts';
import { formatDateOrdered } from '@/lib/format';
import { cn, isSameSearch } from '@/lib/utils';
import type { Paginated } from '@/types';

type Change = {
    id: number;
    at: string;
    by: string | null;
    subject: string;
    before: string | null;
    after: string;
};

/**
 * Change History (13 Dec 2026, from the approved pictures): every change
 * made in Maintenance (the System Settings, the Purchase Limit Exceptions
 * and the Store Notice), newest first, with who made it and the value
 * before and after. It cannot be edited.
 */
export default function ChangeHistory({
    changes,
    filters,
}: {
    changes: Paginated<Change>;
    filters: { search: string | null };
}) {
    const { errors } = usePage<{ errors: Record<string, string> }>().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [loading, setLoading] = useState(false);
    const firstRender = useRef(true);

    // Search as it is typed, after a short pause.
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
                router.get(
                    MaintenanceController.history().url,
                    search.trim() === '' ? {} : { search: search.trim() },
                    {
                        preserveState: true,
                        preserveScroll: true,
                        replace: true,
                        onStart: () => setLoading(true),
                        onFinish: () => setLoading(false),
                    },
                ),
            400,
        );

        return () => window.clearTimeout(timer);
        // Only the typed text should trigger a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    return (
        <>
            <Head title="Change History" />

            <div className="space-y-4">
                <div>
                    <PageTop title="Change History" />
                    <p className="mt-0.5 text-sm text-slate-500">
                        Every change made in Maintenance, newest first. It
                        cannot be edited.
                    </p>
                </div>

                <section className={BOX}>
                    <div className="px-4.5 py-3">
                        <SearchBar
                            value={search}
                            onChange={setSearch}
                            loading={loading}
                            found={
                                isSameSearch(search, filters.search)
                                    ? changes.total
                                    : null
                            }
                            maxLength={120}
                            placeholder="Search setting, value, name or email"
                            label="Search setting, value, name or email"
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
                        <ListNote>
                            The System Settings, the Purchase Limit Exceptions
                            and the Store Notice. Changes are written here from
                            13 Dec 2026.
                        </ListNote>
                        {changes.data.length === 0 ? (
                            filters.search ? (
                                <NothingHere
                                    icon={SearchX}
                                    title={`No change matches "${filters.search}"`}
                                    detail="Search by the setting, a value, or the name or email of who changed it."
                                >
                                    <button
                                        type="button"
                                        data-test="clear-search"
                                        onClick={() => setSearch('')}
                                        className={cn(
                                            LINE_BUTTON,
                                            'mt-4 h-9 px-3.75 text-sm',
                                        )}
                                    >
                                        Clear search
                                    </button>
                                </NothingHere>
                            ) : (
                                <NothingHere
                                    icon={History}
                                    title="No changes yet"
                                    detail="Each change to a setting, a purchase limit exception or the store notice is listed here."
                                />
                            )
                        ) : (
                            <ReportTable minWidth="min-w-200">
                                <thead>
                                    <tr className={HEAD_ROW}>
                                        <th>When</th>
                                        <th>By</th>
                                        <th>Change</th>
                                        <th>Before</th>
                                        <th>After</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {changes.data.map((change) => (
                                        <tr
                                            key={change.id}
                                            data-test="change-row"
                                            className={cn(
                                                BODY_ROW,
                                                'align-top',
                                            )}
                                        >
                                            <td className="whitespace-nowrap">
                                                <span className="block font-semibold">
                                                    {formatDateOrdered(
                                                        change.at,
                                                    )}
                                                </span>
                                                <span className="block text-[13px] text-slate-500">
                                                    {new Date(
                                                        change.at,
                                                    ).toLocaleTimeString(
                                                        'en-PH',
                                                        {
                                                            hour: 'numeric',
                                                            minute: '2-digit',
                                                        },
                                                    )}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap">
                                                {change.by ?? '—'}
                                            </td>
                                            <td className="font-medium">
                                                {change.subject}
                                            </td>
                                            <td className="max-w-80 break-words text-slate-500">
                                                {change.before ?? '—'}
                                            </td>
                                            <td className="max-w-80 font-semibold break-words">
                                                {change.after}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </ReportTable>
                        )}
                        <OnePageCount rows={changes} itemName="changes" />
                        <Pagination pagination={changes} itemName="changes" />
                    </div>
                </section>
            </div>
        </>
    );
}

ChangeHistory.layout = { newLook: true };
