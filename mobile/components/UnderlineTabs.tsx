import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

const NAVY = '#0b1f4d';

/**
 * Underlined tabs with a count each, right under the navy top (Orders and
 * Wishlist): the chosen tab has a navy line and a navy count. With `slide`
 * (Preorders, four long tabs) the row slides sideways and keeps the chosen
 * tab in view.
 */
export default function UnderlineTabs<Key extends string>({
    tabs,
    chosen,
    onChoose,
    slide = false,
}: {
    tabs: { key: Key; label: string; count: number | undefined }[];
    chosen: Key;
    onChoose: (key: Key) => void;
    slide?: boolean;
}) {
    const row = useRef<ScrollView>(null);
    const places = useRef<Partial<Record<Key, number>>>({});

    // The chosen tab slides into view (e.g. Arrived, the last one).
    useEffect(() => {
        const x = places.current[chosen];

        if (slide && x !== undefined) {
            row.current?.scrollTo({ x: Math.max(0, x - 24), animated: true });
        }
    }, [chosen, slide]);

    const buttons = tabs.map((tab) => {
        const isChosen = chosen === tab.key;

        return (
            <Pressable
                key={tab.key}
                onPress={() => onChoose(tab.key)}
                onLayout={(event) => {
                    places.current[tab.key] = event.nativeEvent.layout.x;
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: isChosen }}
                accessibilityLabel={tab.count != null ? `${tab.label}, ${tab.count}` : tab.label}
                className={`h-[46px] flex-row items-center justify-center gap-2 border-b-[3px] active:bg-slate-50 ${slide ? 'px-3' : 'flex-1'}`}
                style={{ borderBottomColor: isChosen ? NAVY : 'transparent' }}
            >
                <Text className="font-sans-bold text-[13.5px]" style={{ color: isChosen ? NAVY : '#64748b' }}>
                    {tab.label}
                </Text>
                {tab.count != null && (
                    <View className="h-5 min-w-[22px] items-center justify-center rounded-full px-1.5" style={{ backgroundColor: isChosen ? NAVY : '#f1f5f9' }}>
                        <Text className="font-sans-bold text-[11.5px]" style={{ color: isChosen ? '#ffffff' : '#475569' }}>
                            {tab.count}
                        </Text>
                    </View>
                )}
            </Pressable>
        );
    });

    if (slide) {
        return (
            <View className="border-b border-slate-200 bg-white">
                <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4 }}>
                    {buttons}
                </ScrollView>
            </View>
        );
    }

    return <View className="flex-row border-b border-slate-200 bg-white">{buttons}</View>;
}
