import { Tabs } from 'expo-router';
import { Heart, House, Package, ShoppingCart, UserRound } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { View } from 'react-native';

import { useCart } from '@/lib/cart';
import { cartRows } from '@/lib/cart-rows';

const NAVY = '#0b1f4d';
const INACTIVE = '#94a3b8';

type Icon = ComponentType<{ color?: string; size?: number }>;

/** The tab's icon; the chosen tab's sits on a navy pill (new look, 21 Dec 2026). */
function tabIcon(Icon: Icon) {
    return function TabIcon({ focused }: { focused: boolean }) {
        return (
            <View
                className="h-7 w-12 items-center justify-center rounded-lg"
                style={focused ? { backgroundColor: NAVY } : undefined}
            >
                <Icon color={focused ? '#ffffff' : INACTIVE} size={21} />
            </View>
        );
    };
}

/**
 * The bottom tabs: Home, Wishlist, Cart (with how many items are in it),
 * Orders (My Orders and My Preorders) and Profile.
 */
export default function TabsLayout() {
    const { cart } = useCart();
    // A uniform set's two lines count as one.
    const inCart = cartRows(cart?.lines ?? []).length;

    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarHideOnKeyboard: true,
                tabBarActiveTintColor: NAVY,
                tabBarInactiveTintColor: INACTIVE,
                tabBarLabelStyle: {
                    fontFamily: 'Aptos-Bold',
                    fontSize: 11,
                    marginTop: 2,
                },
                tabBarStyle: {
                    backgroundColor: '#ffffff',
                    borderTopColor: '#e2e8f0',
                },
            }}
        >
            <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon(House) }} />

            <Tabs.Screen name="wishlist" options={{ title: 'Wishlist', tabBarIcon: tabIcon(Heart) }} />

            <Tabs.Screen
                name="cart"
                options={{
                    title: 'Cart',
                    tabBarIcon: tabIcon(ShoppingCart),
                    tabBarBadge: inCart > 0 ? inCart : undefined,
                    tabBarBadgeStyle: {
                        backgroundColor: '#ef4444',
                        fontFamily: 'Aptos-Bold',
                        fontSize: 11,
                    },
                }}
            />

            <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: tabIcon(Package) }} />

            <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon(UserRound) }} />
        </Tabs>
    );
}
