import { Link } from '@inertiajs/react';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

/** Three of the store's photos, fanned like cards. */
const PHOTOS = [
    {
        src: '/images/sign-in/photo-1.jpg',
        className: 'left-2 top-8 -rotate-10',
    },
    {
        src: '/images/sign-in/photo-2.jpg',
        className: 'left-36 top-1.5 -rotate-2 z-10',
    },
    {
        src: '/images/sign-in/photo-3.jpg',
        className: 'left-68 top-6.5 rotate-7',
    },
];

/**
 * The sign-in pages (log in, register, forgot and reset password) in the new
 * look (13 Dec 2026, from the approved pictures): a navy half with PROWARE,
 * a line about the store and three of its photos; the form on white beside it.
 */
export default function AuthSimpleLayout({
    children,
    title,
    description,
    asideTitle = 'Official STI merchandise.',
    asideLine = 'Order online, pay at the cashier, then claim your items at the PROWARE office.',
}: AuthLayoutProps) {
    return (
        <main className="flex min-h-svh bg-white text-slate-950">
            <aside className="relative hidden w-[46%] shrink-0 flex-col overflow-hidden bg-[linear-gradient(135deg,#0b1f4d_0%,#16397f_62%,#2160c9_100%)] px-12 py-8.5 text-white lg:flex">
                <Link
                    href={home()}
                    className="flex w-fit items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                    <img
                        src="/images/sti-logo.png"
                        alt="STI College"
                        className="size-11.5 rounded-xl"
                    />
                    <span className="text-[22px] font-extrabold tracking-tight">
                        PROWARE
                    </span>
                </Link>

                <div className="mt-16 max-w-105">
                    <p className="text-4xl leading-[42px] font-extrabold tracking-tight">
                        {asideTitle}
                    </p>
                    <p className="mt-3 text-[15.5px] leading-6 text-white/80">
                        {asideLine}
                    </p>
                </div>

                <div aria-hidden="true" className="relative mt-11 h-60">
                    {PHOTOS.map((photo) => (
                        <span
                            key={photo.src}
                            className={`absolute h-47.5 w-37.5 rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_rgba(2,6,23,.35)] ${photo.className}`}
                        >
                            <img
                                src={photo.src}
                                alt=""
                                className="size-full rounded-[11px] object-cover"
                            />
                        </span>
                    ))}
                </div>

                <p className="mt-auto text-[13px] text-white/60">
                    STI College Ormoc · Official STI merchandise
                </p>
            </aside>

            <section className="flex flex-1 items-center justify-center px-5 py-10">
                <div className="w-full max-w-105">
                    <Link
                        href={home()}
                        className="mb-6 flex w-fit items-center gap-3 lg:hidden"
                    >
                        <img
                            src="/images/sti-logo.png"
                            alt="STI College"
                            className="size-10 rounded-xl"
                        />
                        <span className="text-xl font-extrabold text-[#0b1f4d]">
                            PROWARE
                        </span>
                    </Link>

                    {title && (
                        <h1 className="text-[26px] font-bold tracking-tight text-[#0b1f4d]">
                            {title}
                        </h1>
                    )}
                    {description && (
                        <p className="mt-1 text-[14.5px] leading-[21px] text-slate-500">
                            {description}
                        </p>
                    )}

                    <div className="mt-5.5">{children}</div>
                </div>
            </section>
        </main>
    );
}
