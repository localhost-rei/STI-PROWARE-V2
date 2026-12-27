import { router, type Href } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable } from 'react-native';

/**
 * The round Back button on a light page top (the School Admin's pages,
 * opened from the Dashboard's bottom bar, 27 Dec 2026): it goes back, or to
 * `fallback` when the page was opened on its own (from a notice).
 */
export default function PageBack({ fallback = '/admin-home' }: { fallback?: Href }) {
    return (
        <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={6}
            className="h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white active:bg-slate-100"
        >
            <ArrowLeft size={20} color="#0f172a" />
        </Pressable>
    );
}
