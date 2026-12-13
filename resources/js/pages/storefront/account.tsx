import { Head } from '@inertiajs/react';
import { NameBox, PasswordBox } from '@/components/account-boxes';

/**
 * A buyer's (student or STI staff) My Account page in the store, in the new
 * look (13 Dec 2026, from the approved pictures, like the staff Account
 * Settings): their name (printed on the issuance slip), email and Student ID
 * or Employee ID (shown only), and their password. Buyers sign in with a
 * PROWARE password until Microsoft 365 sign-in is connected.
 */
export default function Account({ passwordRules }: { passwordRules: string }) {
    return (
        <div className="space-y-3.5">
            <Head title="My Account" />
            <h1 className="text-2xl font-bold tracking-tight text-[#0b1f4d]">
                My Account
            </h1>

            <div className="grid gap-3.5 lg:grid-cols-2">
                <NameBox />
                <PasswordBox passwordRules={passwordRules} />
            </div>
        </div>
    );
}
