import { Stack } from 'expo-router';

/** The Dashboard is the Specialist's home: every other page opens over it. */
export const unstable_settings = { initialRouteName: 'todo' };

/**
 * The PROWARE Specialist's pages (new look, 27 Dec 2026, the user's
 * choice): the Dashboard has the bottom bar (Orders, Stock In, Scan,
 * Products, Profile) and the Preorders card; each opens its page with a
 * Back arrow, and Back returns to the Dashboard.
 */
export default function StaffLayout() {
    return (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F3F7FA' } }}>
            <Stack.Screen name="todo" />
            <Stack.Screen name="staff-orders" />
            <Stack.Screen name="staff-deliveries" />
            <Stack.Screen name="staff-stock" />
            <Stack.Screen name="staff-preorders" />
            <Stack.Screen name="staff-free-uniforms" />
            <Stack.Screen name="account" />
        </Stack>
    );
}
