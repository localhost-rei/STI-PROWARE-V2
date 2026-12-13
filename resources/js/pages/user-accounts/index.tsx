import { Head, router } from '@inertiajs/react';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import UserAccountController from '@/actions/App/Http/Controllers/UserAccountController';
import { BOX, PageTop, SOLID_BUTTON } from '@/components/new-look';
import UserAccounts, { AddAccountDialog } from '@/components/user-accounts';
import { cn } from '@/lib/utils';
import type { AccountFilters, AccountList } from '@/types';

/**
 * The School Admin's User Accounts page (the new look, 13 Dec 2026, from
 * the approved pictures): the PROWARE Specialist and Cashier accounts.
 */
export default function UserAccountsIndex({
    accounts,
    filters,
}: {
    accounts: AccountList;
    filters: AccountFilters;
}) {
    const [adding, setAdding] = useState(false);
    const [loading, setLoading] = useState(false);

    return (
        <>
            <Head title="User Accounts" />

            <div className="space-y-4">
                <div>
                    <PageTop title="User Accounts">
                        <button
                            type="button"
                            data-test="add-account"
                            onClick={() => setAdding(true)}
                            className={cn(SOLID_BUTTON, 'h-9 px-3.75 text-sm')}
                        >
                            <UserPlus size={16} />
                            Add Account
                        </button>
                    </PageTop>
                    <p className="mt-0.5 text-sm text-slate-500">
                        The PROWARE Specialist and Cashier accounts.
                    </p>
                </div>

                <section className={BOX}>
                    <UserAccounts
                        loading={loading}
                        accounts={accounts}
                        filters={filters}
                        choices={[
                            ['all', 'All'],
                            ['specialist', 'Specialist'],
                            ['cashier', 'Cashier'],
                            ['locked', 'Locked'],
                            ['deactivated', 'Deactivated'],
                        ]}
                        searchLabel="Search name or email"
                        canDeactivate
                        onFilter={({ show, search }) =>
                            router.get(
                                UserAccountController.index().url,
                                {
                                    ...(show !== 'all' && { show }),
                                    ...(search && { search }),
                                },
                                {
                                    preserveState: true,
                                    preserveScroll: true,
                                    replace: true,
                                    onStart: () => setLoading(true),
                                    onFinish: () => setLoading(false),
                                },
                            )
                        }
                    />
                </section>
            </div>

            {adding && <AddAccountDialog onClose={() => setAdding(false)} />}
        </>
    );
}

UserAccountsIndex.layout = { newLook: true };
