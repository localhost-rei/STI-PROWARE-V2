import type { ReactNode } from 'react';

/** The bordered View all button of a store section. */
export const viewAllClasses =
    'inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-slate-50 active:scale-95';

/**
 * A store section's title, big as on a landing page (31 Dec 2026), with one
 * line under it saying what the section holds and, for a sale or preorders,
 * the time left; View all on the right.
 */
export default function StoreSectionTitle({
    title,
    lead,
    countdown,
    actions,
}: {
    title: string;
    lead: string;
    countdown?: ReactNode;
    actions?: ReactNode;
}) {
    return (
        <div className="mb-5 flex items-end justify-between gap-4">
            <div className="min-w-0">
                <h2 className="text-[1.75rem] leading-tight font-bold tracking-tight text-slate-900 md:text-[2rem]">
                    {title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <p className="text-[0.94rem] text-slate-500">{lead}</p>
                    {countdown}
                </div>
            </div>
            {actions}
        </div>
    );
}
