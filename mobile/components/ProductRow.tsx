import { ScrollView } from 'react-native';

import ProductTile, { type TileHeart } from '@/components/ProductTile';
import type { StorefrontTileProduct } from '@/lib/types';

const GAP = 12;

/** Two tiles and a bit of the next one, so the row shows it can be swiped. */
const TILES_IN_VIEW = 2.15;

/**
 * On Sale or Preorder on Home as one swipeable row of full tiles (photo,
 * price, Preorder or Add to Cart), like the website's rows, so many items
 * never make Home long; View all opens the whole list. It stops on a tile
 * after each swipe.
 */
export default function ProductRow({
    products,
    width,
    onOpen,
    heartFor,
    compact = false,
}: {
    products: StorefrontTileProduct[];
    width: number;
    onOpen: (product: StorefrontTileProduct) => void;
    heartFor?: (product: StorefrontTileProduct) => TileHeart | undefined;
    /** The store's smaller tiles (ProductTile's compact). */
    compact?: boolean;
}) {
    const tileWidth = Math.floor((width - GAP * 2) / TILES_IN_VIEW);

    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={tileWidth + GAP}
            decelerationRate="fast"
            contentContainerStyle={{ gap: GAP, paddingHorizontal: 16 }}
        >
            {products.map((product) => (
                <ProductTile
                    key={product.id}
                    product={product}
                    width={tileWidth}
                    onOpen={onOpen}
                    heart={heartFor?.(product)}
                    compact={compact}
                />
            ))}
        </ScrollView>
    );
}
