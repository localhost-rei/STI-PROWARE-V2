import { Hourglass } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { PageState, SkeletonCards, type SkeletonShape } from '@/components/PageState';

/** Still loading after this long: the connection is said to be slow. */
const SLOW_AFTER_MS = 8000;

/** True once a screen has been loading for a few seconds. */
function useSlow(): boolean {
    const [slow, setSlow] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);

        return () => clearTimeout(timer);
    }, []);

    return slow;
}

/**
 * While a screen loads: grey cards in the shape of the page. After a few
 * seconds the amber "Slow internet · Still loading…" shows in the middle,
 * so a long wait does not look frozen (22 Dec 2026, the user's choice).
 * `slowNote={false}` keeps only the grey cards.
 */
export default function LoadingState({
    className = 'mt-4',
    slowNote = true,
    shape = 'list',
}: {
    className?: string;
    slowNote?: boolean;
    shape?: SkeletonShape;
}) {
    const slow = useSlow();

    if (slowNote && slow) {
        return <PageState tone="amber" icon={Hourglass} title="Slow internet" line="Still loading…" shape={shape} className={className} />;
    }

    return (
        <View className={className} accessibilityLabel="Loading" accessible>
            <SkeletonCards shape={shape} />
        </View>
    );
}
