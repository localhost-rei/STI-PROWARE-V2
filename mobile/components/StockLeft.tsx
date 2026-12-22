import { Ban, CircleCheck, TriangleAlert } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { formatUnits } from '@/lib/format';
import type { StorefrontProductDetails } from '@/lib/types';

type StorefrontVariant = StorefrontProductDetails['variants'][number];

/**
 * How many of the size or color the buyer tapped are left, shown before
 * they type a number (panel revision, 20 Nov 2026), as on the website:
 * "12 pcs left" in green, "Only 3 pcs left" in amber when few are left,
 * "Out of stock" in red.
 */
export function stockLeft(variant: StorefrontVariant): { text: string; tone: string } {
    if (variant.availability === 'sold_out') {
        return {
            text: variant.available_soon ? 'Out of stock · Available soon' : 'Out of stock',
            tone: 'text-red-600',
        };
    }

    if (variant.availability === 'almost_sold_out') {
        return { text: `Only ${formatUnits(variant.stock_pieces, 'Piece')} left`, tone: 'text-amber-700' };
    }

    return { text: `${formatUnits(variant.stock_pieces, 'Piece')} left`, tone: 'text-emerald-700' };
}

/**
 * Straight to the point, for the size tapped (the user's decision, 22 Dec
 * 2026): "Only 2 left" in orange, "3 left" in green, "None left" in red.
 * `after` adds a few words to "None left" (e.g. "you can preorder it").
 */
export function PiecesLeft({ variant, after }: { variant: StorefrontVariant; after?: string }) {
    if (variant.availability === 'sold_out' || variant.stock_pieces <= 0) {
        return (
            <View className="flex-row items-center gap-1.5">
                <Ban size={15} color="#dc2626" />
                <Text className="flex-1 font-sans-bold text-[13px] text-red-600">
                    {[variant.available_soon ? 'None left · available soon' : 'None left', after].filter(Boolean).join(' · ')}
                </Text>
            </View>
        );
    }

    const few = variant.availability === 'almost_sold_out';

    return (
        <View className="flex-row items-center gap-1.5">
            {few ? <TriangleAlert size={15} color="#c2410c" /> : <CircleCheck size={15} color="#047857" />}
            <Text className={`font-sans-bold text-[13px] ${few ? 'text-orange-700' : 'text-emerald-700'}`}>
                {few ? `Only ${variant.stock_pieces} left` : `${variant.stock_pieces} left`}
            </Text>
        </View>
    );
}