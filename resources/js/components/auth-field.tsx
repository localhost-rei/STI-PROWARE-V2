import { CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { cloneElement, isValidElement, useId } from 'react';
import type { ReactNode } from 'react';

/** The navy link style on the sign-in pages. */
export const authLinkClasses =
    'font-semibold text-[#16397f] transition hover:text-[#0b1f4d] hover:underline';

/** "Email address" is shown as "Email"; the others in title case. */
function labelOf(ariaLabel: string): string {
    if (ariaLabel === 'Email address') {
        return 'Email';
    }

    if (ariaLabel === 'STI school email') {
        return 'School Email';
    }

    return ariaLabel
        .split(' ')
        .map((word) =>
            word === 'STI' || word === '/'
                ? word
                : word.charAt(0).toUpperCase() + word.slice(1),
        )
        .join(' ');
}

/**
 * A box on the sign-in pages in the new look (13 Dec 2026): its name above
 * (from the input's own label, with a red star when it must be filled in),
 * the icon, the input, an optional button at the end (e.g. show password),
 * and a hint or what is wrong below.
 */
export function AuthField({
    icon,
    input,
    error,
    hint,
    trailing,
    label,
}: {
    icon: ReactNode;
    input: ReactNode;
    error?: string;
    hint?: string;
    trailing?: ReactNode;
    /** The name above the box; by default the input's aria-label. */
    label?: string;
}) {
    const id = useId();
    const props = isValidElement<{
        'aria-label'?: string;
        required?: boolean;
        id?: string;
    }>(input)
        ? input.props
        : {};
    const name =
        label ?? (props['aria-label'] ? labelOf(props['aria-label']) : null);

    return (
        <div>
            {name && (
                <label
                    htmlFor={props.id ?? id}
                    className="mb-1.5 block text-sm leading-5 font-medium text-slate-950"
                >
                    {props.required && (
                        <span
                            aria-hidden="true"
                            className="mr-0.5 text-red-600"
                        >
                            *
                        </span>
                    )}
                    {name}
                </label>
            )}
            <div
                className={`relative flex h-11 items-center rounded-[10px] border bg-white transition focus-within:ring-4 ${
                    error
                        ? 'border-red-400 focus-within:border-red-400 focus-within:ring-red-100'
                        : 'border-slate-300 focus-within:border-[#16397f] focus-within:ring-blue-100 hover:border-slate-400'
                } [&_input]:h-full [&_input]:w-full [&_input]:rounded-[10px] [&_input]:bg-transparent [&_input]:pl-10.5 [&_input]:text-[15px] [&_input]:font-medium [&_input]:text-slate-950 [&_input]:outline-none [&_input]:placeholder:font-normal [&_input]:placeholder:text-slate-400 [&_input:read-only]:text-slate-500 ${
                    trailing ? '[&_input]:pr-11' : '[&_input]:pr-3.5'
                }`}
            >
                <span className="pointer-events-none absolute left-3.5 text-slate-400">
                    {icon}
                </span>
                {isValidElement<{ id?: string }>(input) && !props.id
                    ? cloneElement(input, { id })
                    : input}
                {trailing && (
                    <span className="absolute right-3.5 flex">{trailing}</span>
                )}
            </div>
            {error ? (
                <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-4.75 text-red-700">
                    <CircleAlert size={15} className="mt-0.5 shrink-0" />
                    {error}
                </p>
            ) : (
                hint && (
                    <p className="mt-1.5 text-[13px] text-slate-500">{hint}</p>
                )
            )}
        </div>
    );
}

/** The eye button that shows or hides a password. */
export function ShowPasswordButton({
    shown,
    onToggle,
}: {
    shown: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            className="text-slate-400 transition hover:text-[#0b1f4d]"
            aria-label={shown ? 'Hide password' : 'Show password'}
        >
            {shown ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
    );
}

/** The dark button that sends a sign-in form. */
export function AuthSubmitButton({
    processing,
    label,
    processingLabel,
    dataTest,
}: {
    processing: boolean;
    label: string;
    processingLabel: string;
    dataTest?: string;
}) {
    return (
        <button
            type="submit"
            disabled={processing}
            className="flex h-11.5 w-full items-center justify-center gap-2 rounded-[10px] bg-[#0f172a] px-6 text-[15px] font-semibold text-white transition outline-none hover:bg-slate-700 focus-visible:ring-4 focus-visible:ring-slate-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            data-test={dataTest}
        >
            {processing && <LoaderCircle size={17} className="animate-spin" />}
            {processing ? processingLabel : label}
        </button>
    );
}

/** A green "done" message at the top of a sign-in page. */
export function AuthStatus({ children }: { children: ReactNode }) {
    return (
        <div
            role="status"
            className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
        >
            {children}
        </div>
    );
}
