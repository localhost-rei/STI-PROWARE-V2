import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import MaintenanceController from '@/actions/App/Http/Controllers/MaintenanceController';
import { BOX, PageTop } from '@/components/new-look';
import UserAccounts from '@/components/user-accounts';
import type { AccountFilters, AccountList } from '@/types';

/**
 * User Accounts in Maintenance (its own page, 13 Dec 2026): the students
 * and STI staff, to reset a password or unlock an account.
 */
export default function MaintenanceUserAccounts({
    accounts,
    filters,
}: {
    accounts: AccountList;
    filters: AccountFilters;
}) {
    const [loading, setLoading] = useState(false);

    return (
        <>
            <Head title="User Accounts" />

            <div className="space-y-4">
                <div>
                    <PageTop title="User Accounts" />
                    <p className="mt-0.5 text-sm text-slate-500">
                        Students and STI staff who can sign in to the store.
                    </p>
                </div>

                <section className={BOX}>
                    <UserAccounts
                        newLook
                        loading={loading}
                        accounts={accounts}
                        filters={filters}
                        choices={[
                            ['all', 'All'],
                            ['student', 'Students'],
                            ['employee', 'STI Staff'],
                            ['locked', 'Locked'],
                        ]}
                        searchLabel="Search name, email or ID number"
                        onFilter={({ show, search }) =>
                            router.get(
                                MaintenanceController.accounts().url,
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
        </>
    );
}

MaintenanceUserAccounts.layout = { newLook: true };
