import { Pressable, Text, View } from 'react-native';

const NAVY = '#0b1f4d';

/**
 * Underlined tabs with a count each, right under the navy top (Orders and
 * Wishlist): the chosen tab has a navy line and a navy count.
 */
export default function UnderlineTabs<Key extends string>({
    tabs,
    chosen,
    onChoose,
}: {
    tabs: { key: Key; label: string; count: number | undefined }[];
    chosen: Key;
    onChoose: (key: Key) => void;
}) {
    return (
        <View className="flex-row border-b border-slate-200 bg-white">
            {tabs.map((tab) => {
                const isChosen = chosen === tab.key;

                return (
                    <Pressable
                        key={tab.key}
                        onPress={() => onChoose(tab.key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: isChosen }}
                        accessibilityLabel={tab.count != null ? `${tab.label}, ${tab.count}` : tab.label}
                        className="h-[46px] flex-1 flex-row items-center justify-center gap-2 border-b-[3px] active:bg-slate-50"
                        style={{ borderBottomColor: isChosen ? NAVY : 'transparent' }}
                    >
                        <Text className="font-sans-bold text-[13.5px]" style={{ color: isChosen ? NAVY : '#64748b' }}>
                            {tab.label}
                        </Text>
                        {tab.count != null && (
                            <View
                                className="h-5 min-w-[22px] items-center justify-center rounded-full px-1.5"
                                style={{ backgroundColor: isChosen ? NAVY : '#f1f5f9' }}
                            >
                                <Text className="font-sans-bold text-[11.5px]" style={{ color: isChosen ? '#ffffff' : '#475569' }}>
                                    {tab.count}
                                </Text>
                            </View>
                        )}
                    </Pressable>
                );
            })}
        </View>
    );
}
