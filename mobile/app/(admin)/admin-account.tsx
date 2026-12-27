import { router } from 'expo-router';

import { useAuth } from '@/lib/auth';

import { MyAccountScreen } from '../(tabs)/profile';

/**
 * The School Admin's Profile: the same My Account as everyone's (name,
 * password, Log out), opened from the Dashboard's bar, with a Back button.
 */
export default function AdminAccountScreen() {
    const { user } = useAuth();

    if (!user) {
        return null;
    }

    return <MyAccountScreen user={user} onBack={() => (router.canGoBack() ? router.back() : router.replace('/admin-home'))} />;
}
