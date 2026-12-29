import { formatDate } from './format';
import type { PreorderProduct } from './types';

/** Helpers of the Specialist's Preorders pages on the phone (29 Dec 2026). */

/** "Dec 20" this year, "Dec 20, 2025" another year. */
export function shortDay(value: string | null): string {
    const day = formatDate(value);

    return value && value.slice(0, 4) === String(new Date().getFullYear()) ? day.replace(/, \d{4}$/, '') : day;
}

/** The sizes or colors with pieces: "Blue 2 · White 2" (nothing for a product without options). */
export function sizesLine(product: PreorderProduct): string {
    return product.variants
        .filter((variant) => variant.pieces > 0 && variant.label !== null)
        .map((variant) => `${variant.label} ${variant.pieces.toLocaleString('en-PH')}`)
        .join(' · ');
}
