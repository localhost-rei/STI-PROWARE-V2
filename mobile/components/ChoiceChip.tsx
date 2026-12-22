import { Platform, Pressable, Text } from 'react-native';

import { formatPeso } from '@/lib/format';

/**
 * One choice in a picker: a size or color, or Piece / Pack. The chosen one
 * is outlined (blue, or amber for preorders); one that does not go with the
 * other choices is lighter but can still be picked; one that cannot be
 * chosen at all is dashed and crossed out. An out-of-stock one is crossed
 * out but can still be picked (to preorder it). `navy`: the product page's
 * new look (22 Dec 2026): a solid navy chosen one, raised white buttons.
 */
export default function ChoiceChip({
    label,
    chosen,
    disabled = false,
    faded = false,
    out = false,
    price = null,
    tone = 'blue',
    navy = false,
    onPress,
}: {
    label: string;
    chosen: boolean;
    disabled?: boolean;
    faded?: boolean;
    out?: boolean;
    price?: number | null;
    tone?: 'blue' | 'amber';
    navy?: boolean;
    onPress: () => void;
}) {
    if (navy) {
        const crossed = disabled || out;

        return (
            <Pressable
                onPress={onPress}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ selected: chosen, disabled }}
                className={`h-11 min-w-[60px] items-center justify-center rounded-[10px] border px-3 ${
                    chosen
                        ? 'border-[#0b1f4d] bg-[#0b1f4d] active:opacity-90'
                        : crossed || faded
                          ? 'border-dashed border-slate-300 bg-slate-50 active:bg-slate-100'
                          : 'border-slate-300 border-b-[3px] bg-white active:bg-slate-100'
                }`}
            >
                <Text
                    textBreakStrategy={Platform.OS === 'android' ? 'simple' : undefined}
                    className={`font-sans-bold text-[15px] ${chosen ? 'text-white' : crossed || faded ? 'text-slate-400' : 'text-slate-900'} ${crossed ? 'line-through' : ''}`}
                >
                    {label}
                </Text>
            </Pressable>
        );
    }

    const chosenClass =
        tone === 'amber' ? 'border-amber-500 bg-amber-50' : 'border-brand bg-blue-50';
    const chosenText = tone === 'amber' ? 'text-amber-900' : 'text-blue-800';

    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen, disabled }}
            className={`min-w-14 items-center rounded-xl border-2 px-3.5 py-2.5 ${
                disabled
                    ? 'border-dashed border-slate-200 bg-slate-50'
                    : chosen
                      ? chosenClass
                      : faded || out
                        ? 'border-dashed border-slate-200 bg-white'
                        : 'border-slate-200 bg-white'
            }`}
        >
            {/* "simple" stops Android from dropping a label's last word. */}
            <Text
                textBreakStrategy={Platform.OS === 'android' ? 'simple' : undefined}
                className={`font-sans-bold text-sm ${
                    disabled
                        ? 'text-slate-400 line-through'
                        : chosen
                          ? `${chosenText} ${out ? 'line-through' : ''}`
                          : faded || out
                            ? `text-slate-400 ${out ? 'line-through' : ''}`
                            : 'text-slate-700'
                }`}
            >
                {label}
            </Text>
            {price !== null && (
                <Text className="font-sans text-xs text-slate-500">{formatPeso(price)}</Text>
            )}
        </Pressable>
    );
}
