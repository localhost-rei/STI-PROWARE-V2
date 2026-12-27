import { router } from 'expo-router';

import { useAuth } from '@/lib/auth';

import { MyAccountScreen } from '../(tabs)/profile';

/**
 * The Specialist's Profile: the same My Account as everyone's (name,
 * password, Log out), opened from the Dashboard's bar or initials, with a
 * Back button.
 */
export default function SpecialistAccountScreen() {
    const { user } = useAuth();

    if (!user) {
        return null;
    }

    return <MyAccountScreen user={user} onBack={() => (router.canGoBack() ? router.back() : router.replace('/todo'))} />;
}
