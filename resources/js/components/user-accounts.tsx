import { router, useHttp } from '@inertiajs/react';
import {
    Copy,
    KeyRound,
    LoaderCircle,
    LockOpen,
    SearchX,
    TriangleAlert,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import LockedAccountController from '@/actions/App/Http/Controllers/LockedAccountController';
import UserAccountController from '@/actions/App/Http/Controllers/UserAccountController';
import ConfirmDialog from '@/components/confirm-dialog';
import {
    LINE_BUTTON,
    NothingHere,
    SearchBar,
    SOLID_BUTTON,
    StatusTag,
    Tabs,
} from '@/components/new-look';
import type { StatusTone } from '@/components/new-look';
import Pagination from '@/components/pagination';
import { Field, InputBox, Problem } from '@/components/product-form-parts';
import {
    BODY_ROW,
    HEAD_ROW,
    OnePageCount,
    ReportTable,
} from '@/components/report-parts';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatDateTime } from '@/lib/format';
import { cn, isSameSearch } from '@/lib/utils';
import type { AccountFilters, AccountList, ManagedAccount } from '@/types';

const statuses: Record<
    ManagedAccount['status'],
    { label: string; tone: StatusTone }
> = {
    active: { label: 'Active', tone: 'green' },
    locked: { label: 'Locked', tone: 'red' },
    deactivated: { label: 'Deactivated', tone: 'grey' },
};

/** The small buttons of a row. */
const ROW_BUTTON = 'h-8 px-3 text-[13px]';

/** The buttons at the bottom of a window. */
const BUTTON = 'h-9.5 px-4 text-sm';

const RED_LINE =
    'text-red-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700';

const WINDOW =
    'gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 sm:max-w-[460px] [&>button:last-child]:hidden';

type Action = 'unlock' | 'deactivate' | 'activate';

/** The answer with the temporary password, given once. */
type PasswordAnswer = {
    name: string;
    email: string;
    temporary_password: string;
};

const FAILED = 'The request could not be completed. Try again.';
const OFFLINE =
    'You are offline. Check your internet connection and try again.';

/**
 * User Accounts in the new look (13 Dec 2026, from the approved pictures):
 * the accounts the signed-in staff manages, with a search, filters, Reset
 * Password and Unlock. The Specialist has it in Maintenance for students and
 * STI staff; the School Admin has it as a page for the Specialist and the
 * cashiers, with Deactivate and Activate.
 */
export default function UserAccounts({
    accounts,
    filters,
    choices,
    searchLabel,
    canDeactivate = false,
    loading = false,
    onFilter,
}: {
    accounts: AccountList;
    filters: AccountFilters;
    /** The filter buttons, in order: [value, label]. */
    choices: [string, string][];
    searchLabel: string;
    canDeactivate?: boolean;
    /** Loading: the list fades and the search icon turns. */
    loading?: boolean;
    onFilter: (filters: AccountFilters) => void;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [resetting, setResetting] = useState<ManagedAccount | null>(null);
    const [confirming, setConfirming] = useState<{
        account: ManagedAccount;
        action: Action;
    } | null>(null);
    const [busy, setBusy] = useState(false);
    const firstRender = useRef(true);
    const { rows } = accounts;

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
            () => onFilter({ ...filters, search: search.trim() || null }),
            400,
        );

        return () => window.clearTimeout(timer);
        // Only the typed text should trigger a search.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const confirm = ({ account, action }: NonNullable<typeof confirming>) => {
        const url = {
            unlock: LockedAccountController.unlock(account.id).url,
            deactivate: UserAccountController.deactivate(account.id).url,
            activate: UserAccountController.activate(account.id).url,
        }[action];

        setBusy(true);
        router.post(
            url,
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusy(false);
                    setConfirming(null);
                },
            },
        );
    };

    return (
        <>
            <div className="flex flex-col gap-3 px-4.5 py-3 xl:flex-row xl:items-center xl:justify-between">
                <SearchBar
                    value={search}
                    onChange={setSearch}
                    loading={loading}
                    found={
                        isSameSearch(search, filters.search) ? rows.total : null
                    }
                    maxLength={120}
                    placeholder={searchLabel}
                    label={searchLabel}
                />
                <Tabs
                    label="Show"
                    testId="show"
                    value={filters.show}
                    options={choices.map(([value, label]) => ({
                        value,
                        label,
                        count: accounts.counts[value] ?? 0,
                    }))}
                    onChange={(show) => onFilter({ ...filters, show })}
                />
            </div>

            <div
                aria-busy={loading}
                className={cn(
                    'overflow-hidden rounded-b-[21px] border-t border-slate-200 transition-opacity',
                    loading && 'pointer-events-none opacity-50',
                )}
            >
                {rows.data.length === 0 ? (
                    <NothingHere
                        icon={filters.search ? SearchX : Users}
                        title={
                            filters.search
                                ? `No account matches "${filters.search}"`
                                : filters.show === 'locked'
                                  ? 'No account is locked'
                                  : filters.show === 'deactivated'
                                    ? 'No account is deactivated'
                                    : 'No accounts yet'
                        }
                        detail={
                            filters.search
                                ? `Check the spelling, or ${searchLabel.replace(/^Search /, 'search by ')}.`
                                : filters.show === 'locked'
                                  ? 'An account locks after 5 wrong passwords in a row.'
                                  : filters.show === 'deactivated'
                                    ? 'A deactivated account cannot sign in until it is activated again.'
                                    : 'Accounts appear here once they are added.'
                        }
                    >
                        {filters.search && (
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
                        )}
                    </NothingHere>
                ) : (
                    <ReportTable minWidth="min-w-200">
                        <thead>
                            <tr className={HEAD_ROW}>
                                <th>Name</th>
                                <th>Role</th>
                                <th>Email</th>
                                <th>Status</th>
                                <th>
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.data.map((account) => (
                                <AccountRow
                                    key={account.id}
                                    account={account}
                                    canDeactivate={canDeactivate}
                                    onReset={() => setResetting(account)}
                                    onAction={(action) =>
                                        setConfirming({ account, action })
                                    }
                                />
                            ))}
                        </tbody>
                    </ReportTable>
                )}
                <OnePageCount rows={rows} itemName="accounts" />
                <Pagination pagination={rows} itemName="accounts" />
            </div>

            {resetting && (
                <ResetPasswordDialog
                    account={resetting}
                    onClose={() => setResetting(null)}
                />
            )}
            {confirming && (
                <ConfirmDialog
                    open
                    newLook
                    {...confirmWords(confirming.account.name)[
                        confirming.action
                    ]}
                    tone={confirming.action === 'deactivate' ? 'red' : 'dark'}
                    confirmIcon={
                        confirming.action === 'unlock' ? LockOpen : undefined
                    }
                    cancelLabel="Cancel"
                    busy={busy}
                    onConfirm={() => confirm(confirming)}
                    onClose={() => setConfirming(null)}
                >
                    <AccountFacts account={confirming.account} />
                </ConfirmDialog>
            )}
        </>
    );
}

/** One account: a coloured status tag and its buttons. */
function AccountRow({
    account,
    canDeactivate,
    onReset,
    onAction,
}: {
    account: ManagedAccount;
    canDeactivate: boolean;
    onReset: () => void;
    onAction: (action: Action) => void;
}) {
    const status = statuses[account.status];

    return (
        <tr data-test="account-row" className={BODY_ROW}>
            <td>
                <span className="block font-semibold">{account.name}</span>
                {account.id_number && (
                    <span className="block text-[13px] text-slate-500">
                        {account.id_number}
                    </span>
                )}
            </td>
            <td className="whitespace-nowrap">{account.role_label}</td>
            <td className="break-all text-slate-600">{account.email}</td>
            <td>
                <StatusTag tone={status.tone}>{status.label}</StatusTag>
                {account.locked_until && (
                    <span className="mt-0.5 block text-[13px] text-slate-500">
                        until {formatDateTime(account.locked_until)}
                    </span>
                )}
                {account.locks_today >= 3 && (
                    <span className="mt-0.5 flex items-start gap-1 text-[13px] text-red-700">
                        <TriangleAlert size={13} className="mt-0.5 shrink-0" />
                        Locked {account.locks_today} times today: someone may be
                        guessing the password.
                    </span>
                )}
            </td>
            <td>
                <div className="flex justify-end gap-2">
                    {account.status === 'locked' && (
                        <button
                            type="button"
                            data-test="unlock"
                            onClick={() => onAction('unlock')}
                            className={cn(SOLID_BUTTON, ROW_BUTTON)}
                        >
                            <LockOpen size={14} />
                            Unlock
                        </button>
                    )}
                    {account.status !== 'deactivated' && (
                        <button
                            type="button"
                            data-test="reset-password"
                            onClick={onReset}
                            className={cn(LINE_BUTTON, ROW_BUTTON)}
                        >
                            <KeyRound size={14} />
                            Reset Password
                        </button>
                    )}
                    {canDeactivate && account.status === 'deactivated' && (
                        <button
                            type="button"
                            data-test="activate"
                            onClick={() => onAction('activate')}
                            className={cn(SOLID_BUTTON, ROW_BUTTON)}
                        >
                            Activate
                        </button>
                    )}
                    {canDeactivate && account.status !== 'deactivated' && (
                        <span
                            title={
                                account.is_last_specialist
                                    ? 'Add another Specialist first.'
                                    : undefined
                            }
                        >
                            <button
                                type="button"
                                data-test="deactivate"
                                onClick={() => onAction('deactivate')}
                                disabled={account.is_last_specialist}
                                className={cn(
                                    LINE_BUTTON,
                                    ROW_BUTTON,
                                    RED_LINE,
                                    'disabled:pointer-events-none disabled:opacity-40',
                                )}
                            >
                                Deactivate
                            </button>
                        </span>
                    )}
                </div>
                {canDeactivate && account.is_last_specialist && (
                    <p className="mt-1 text-right text-[12.5px] text-slate-500">
                        Add another Specialist first.
                    </p>
                )}
            </td>
        </tr>
    );
}

/** Who the question is about: name, role and email in a small box. */
function AccountFacts({ account }: { account: ManagedAccount }) {
    return (
        <dl className="mt-3 overflow-hidden rounded-[14px] border border-slate-200 text-sm">
            {(
                [
                    ['Name', account.name],
                    [
                        'Role',
                        `${account.role_label}${account.id_number ? ` · ${account.id_number}` : ''}`,
                    ],
                    ['Email', account.email],
                ] as const
            ).map(([label, value], index) => (
                <div
                    key={label}
                    className={cn(
                        'flex justify-between gap-4 px-3.75 py-2.25',
                        index > 0 && 'border-t border-slate-200',
                    )}
                >
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="text-right font-semibold break-all">
                        {value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function confirmWords(name: string): Record<
    Action,
    {
        title: string;
        description: string;
        confirmLabel: string;
    }
> {
    return {
        unlock: {
            title: `Unlock ${name}'s account?`,
            description: `Verify that the request came from ${name} before you continue. The account can sign in right away.`,
            confirmLabel: 'Unlock',
        },
        deactivate: {
            title: `Deactivate ${name}'s account?`,
            description: `${name} will be signed out everywhere and can no longer sign in. All records are kept, and the account can be activated again.`,
            confirmLabel: 'Deactivate',
        },
        activate: {
            title: `Activate ${name}'s account?`,
            description: `${name} can sign in again with the same password.`,
            confirmLabel: 'Activate',
        },
    };
}

/** Reset Password: check who is asking, then the temporary password once. */
function ResetPasswordDialog({
    account,
    onClose,
}: {
    account: ManagedAccount;
    onClose: () => void;
}) {
    const http = useHttp<Record<string, never>, PasswordAnswer>({});
    const [answer, setAnswer] = useState<PasswordAnswer | null>(null);
    const [problem, setProblem] = useState<string | null>(null);

    if (answer) {
        return (
            <TemporaryPasswordDialog
                title="Temporary Password"
                answer={answer}
                onClose={onClose}
            />
        );
    }

    const isStudent = account.role_label === 'Student';
    const owner = !account.is_buyer
        ? account.name
        : isStudent
          ? 'The student'
          : 'The staff member';
    const verify = account.is_buyer
        ? `Verify the ${isStudent ? "student's" : "staff member's"} school ID before you continue.`
        : `Verify that the request came from ${account.name} before you continue.`;

    const reset = () => {
        setProblem(null);
        void http
            .post(UserAccountController.resetPassword(account.id).url, {
                onSuccess: (response) => setAnswer(response),
                onError: (errors) =>
                    setProblem(
                        String(Object.values(errors).flat()[0] ?? FAILED),
                    ),
                onHttpException: () => {
                    setProblem(FAILED);

                    return false;
                },
                onNetworkError: () => {
                    setProblem(OFFLINE);

                    return false;
                },
            })
            .catch(() => setProblem((shown) => shown ?? FAILED));
    };

    return (
        <ConfirmDialog
            open
            newLook
            title={`Reset ${account.name}'s password?`}
            description={
                <>
                    PROWARE will create a temporary password, shown only once.{' '}
                    {owner} must set a new password at the next sign-in on the
                    website.
                    {problem && (
                        <span className="mt-2 block">
                            <Problem message={problem} />
                        </span>
                    )}
                </>
            }
            cancelLabel="Cancel"
            confirmLabel="Reset Password"
            confirmIcon={KeyRound}
            tone="dark"
            busy={http.processing}
            onConfirm={reset}
            onClose={onClose}
        >
            <AccountFacts account={account} />
            <p className="mt-3 flex items-start gap-2 rounded-[12px] border border-amber-200 bg-amber-50 px-3.25 py-2.5 text-sm text-amber-800">
                <TriangleAlert size={16} className="mt-0.5 shrink-0" />
                {verify}
            </p>
        </ConfirmDialog>
    );
}

/** Add Account: a PROWARE Specialist or Cashier, by the School Admin. */
export function AddAccountDialog({ onClose }: { onClose: () => void }) {
    const http = useHttp<
        { role: string; name: string; email: string },
        PasswordAnswer
    >({ role: 'cashier', name: '', email: '' });
    const [answer, setAnswer] = useState<PasswordAnswer | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const name = http.data.name.trim();
    const email = http.data.email.trim();

    if (answer) {
        return (
            <TemporaryPasswordDialog
                title="Account Added"
                answer={answer}
                onClose={onClose}
            />
        );
    }

    const why =
        name === ''
            ? 'Enter the full name first.'
            : email === ''
              ? 'Enter the STI email first.'
              : undefined;

    const add = () => {
        if (why !== undefined) {
            return;
        }

        setProblem(null);
        void http
            .post(UserAccountController.store().url, {
                onSuccess: (response) => setAnswer(response),
                onHttpException: () => {
                    setProblem(FAILED);

                    return false;
                },
                onNetworkError: () => {
                    setProblem(OFFLINE);

                    return false;
                },
            })
            // The fields show what is wrong.
            .catch(() => undefined);
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={cn(WINDOW, 'sm:max-w-125')}>
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4.5">
                    <div className="flex items-start gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                            <UserPlus size={21} />
                        </span>
                        <div>
                            <DialogTitle className="text-lg font-semibold">
                                Add Account
                            </DialogTitle>
                            <DialogDescription className="text-sm text-slate-500">
                                PROWARE will create a temporary password, shown
                                only once.
                            </DialogDescription>
                        </div>
                    </div>
                    <DialogClose className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                        <X size={20} />
                        <span className="sr-only">Close</span>
                    </DialogClose>
                </div>
                <form
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        add();
                    }}
                >
                    <div className="space-y-4 px-6 py-4.5">
                        <div>
                            <p className="mb-1.5 text-sm font-medium">Role</p>
                            <Tabs
                                label="Role"
                                testId="role"
                                value={http.data.role}
                                options={[
                                    { value: 'cashier', label: 'Cashier' },
                                    {
                                        value: 'specialist',
                                        label: 'PROWARE Specialist',
                                    },
                                ]}
                                onChange={(role) => http.setData('role', role)}
                            />
                            <Problem message={http.errors.role} />
                        </div>
                        <Field
                            id="account-name"
                            label="Full Name"
                            required={name === ''}
                            error={http.errors.name}
                        >
                            <InputBox
                                id="account-name"
                                data-test="account-name"
                                value={http.data.name}
                                maxLength={120}
                                autoComplete="off"
                                autoFocus
                                placeholder="e.g. Rosa Villanueva"
                                onChange={(event) => {
                                    http.setData('name', event.target.value);
                                    http.clearErrors('name');
                                }}
                                invalid={http.errors.name !== undefined}
                            />
                        </Field>
                        <Field
                            id="account-email"
                            label="STI Email"
                            required={email === ''}
                            error={http.errors.email}
                        >
                            <InputBox
                                id="account-email"
                                data-test="account-email"
                                type="email"
                                value={http.data.email}
                                maxLength={255}
                                autoComplete="off"
                                placeholder="cashier2@proware.sti.edu.ph"
                                onChange={(event) => {
                                    http.setData('email', event.target.value);
                                    http.clearErrors('email');
                                    setProblem(null);
                                }}
                                invalid={http.errors.email !== undefined}
                            />
                        </Field>
                        <Problem message={problem ?? undefined} />
                    </div>
                    <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-3.5">
                        <DialogClose
                            type="button"
                            className={cn(LINE_BUTTON, BUTTON)}
                        >
                            Cancel
                        </DialogClose>
                        <span title={why}>
                            <button
                                type="submit"
                                data-test="add-account-save"
                                disabled={http.processing || why !== undefined}
                                className={cn(
                                    SOLID_BUTTON,
                                    BUTTON,
                                    'disabled:pointer-events-none disabled:opacity-40',
                                )}
                            >
                                {http.processing ? (
                                    <LoaderCircle
                                        size={16}
                                        className="animate-spin"
                                    />
                                ) : (
                                    <UserPlus size={16} />
                                )}
                                Add Account
                            </button>
                        </span>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/**
 * The temporary password, shown only here. A click outside or Escape does
 * not close it, so it is not lost by accident.
 */
function TemporaryPasswordDialog({
    title,
    answer,
    onClose,
}: {
    title: string;
    answer: PasswordAnswer;
    onClose: () => void;
}) {
    const [copied, setCopied] = useState(false);
    // Missing on a plain http address: the password can still be read out.
    const clipboard = navigator.clipboard as Clipboard | undefined;

    const done = () => {
        onClose();
        router.reload({ only: ['accounts'] });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && done()}>
            <DialogContent
                className={WINDOW}
                onInteractOutside={(event) => event.preventDefault()}
                onEscapeKeyDown={(event) => event.preventDefault()}
            >
                <div className="px-6 pt-4.5 pb-4">
                    <DialogTitle className="text-lg leading-6.5 font-semibold">
                        {title}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-slate-500">
                        {answer.name} · {answer.email}
                    </DialogDescription>
                    {title !== 'Temporary Password' && (
                        <p className="mt-3.5 text-sm font-medium">
                            Temporary Password
                        </p>
                    )}
                    <div
                        className={cn(
                            'flex items-center justify-between gap-3 rounded-[14px] bg-slate-100 px-4 py-3.5',
                            title === 'Temporary Password'
                                ? 'mt-3.5'
                                : 'mt-1.5',
                        )}
                    >
                        <span
                            data-test="temporary-password"
                            className="font-mono text-xl font-bold tracking-wide select-all"
                        >
                            {answer.temporary_password}
                        </span>
                        {clipboard && (
                            <button
                                type="button"
                                onClick={() =>
                                    void clipboard
                                        .writeText(answer.temporary_password)
                                        .then(() => setCopied(true))
                                        .catch(() => undefined)
                                }
                                className={cn(LINE_BUTTON, ROW_BUTTON)}
                            >
                                <Copy size={14} />
                                {copied ? 'Copied' : 'Copy'}
                            </button>
                        )}
                    </div>
                    <p className="mt-3 text-sm leading-5.5 text-slate-500">
                        Give this password to {answer.name} now. It cannot be
                        shown again. A new password must be set at the next
                        sign-in on the website.
                    </p>
                </div>
                <div className="flex justify-end border-t border-slate-200 px-6 py-3.5">
                    <button
                        type="button"
                        data-test="done"
                        onClick={done}
                        className={cn(SOLID_BUTTON, BUTTON)}
                    >
                        Done
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
