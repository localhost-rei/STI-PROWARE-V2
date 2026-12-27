import { Stack } from 'expo-router';

/** The Dashboard is the School Admin's home: every other page opens over it. */
export const unstable_settings = { initialRouteName: 'admin-home' };

/**
 * The School Admin's pages (new look, 27 Dec 2026, the user's choice): the
 * Dashboard has the bottom bar (Orders, Stock In, Payments, Profile); each
 * opens its page with a Back arrow, and Back returns to the Dashboard.
 */
export default function AdminLayout() {
    return (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F3F7FA' } }}>
            <Stack.Screen name="admin-home" />
            <Stack.Screen name="admin-orders" />
            <Stack.Screen name="admin-stock-in" />
            <Stack.Screen name="admin-payments" />
            <Stack.Screen name="admin-account" />
            <Stack.Screen name="admin-stock" />
        </Stack>
    );
}
