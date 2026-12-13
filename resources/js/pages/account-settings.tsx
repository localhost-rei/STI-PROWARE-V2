import { Head } from '@inertiajs/react';
import { NameBox, PasswordBox } from '@/components/account-boxes';
import { PageTop } from '@/components/new-look';

/**
 * Account Settings for the staff (the cashier's from 11 Dec 2026; the
 * Specialist's and the School Admin's from 13 Dec 2026, from the approved
 * pictures): one page with their name and their password.
 */
export default function AccountSettings({
    passwordRules,
}: {
    passwordRules: string;
}) {
    return (
        <div className="space-y-3.5">
            <Head title="Account Settings" />
            <PageTop title="Account Settings" />

            <div className="grid gap-3.5 lg:grid-cols-2">
                <NameBox />
                <PasswordBox passwordRules={passwordRules} />
            </div>
        </div>
    );
}

AccountSettings.layout = { newLook: true, pageName: 'Account Settings' };
