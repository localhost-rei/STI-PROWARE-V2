import { router } from 'expo-router';

import { useAuth } from '@/lib/auth';

import { MyAccountScreen } from './(tabs)/profile';

/**
 * The cashier's My Account (23 Dec 2026, the user's choice): opened from the
 * initials on the Dashboard; the buyer's screen (name, email, Edit Name,
 * Change Password, Log out) with a Back button.
 */
export default function CashierAccountScreen() {
    const { user } = useAuth();

    if (!user) {
        return null;
    }

    return <MyAccountScreen user={user} onBack={() => (router.canGoBack() ? router.back() : router.replace('/cashier'))} />;
}
