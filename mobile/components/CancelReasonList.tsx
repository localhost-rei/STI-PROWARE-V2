import { Pressable, Text, TextInput, View } from 'react-native';

import type { CancelReasonOption } from '@/lib/cancel-reasons';

const NAVY = '#0b1f4d';

/** The fewest characters "Other" needs, as the server checks. */
const MIN_NOTE = 5;

/**
 * Pick why an order is cancelled, like in online shops: one reason from the
 * list, and a box to write why only for Other. The new look (23 Dec 2026):
 * simple rows, the picked one with a navy ring.
 */
export default function CancelReasonList({
    reasons,
    reason,
    note,
    onReason,
    onNote,
    notePlaceholder,
}: {
    reasons: CancelReasonOption[];
    reason: string;
    note: string;
    onReason: (value: string) => void;
    onNote: (value: string) => void;
    notePlaceholder: string;
}) {
    return (
        <View className="gap-2">
            {reasons.map((option) => {
                const chosen = reason === option.value;

                return (
                    <Pressable
                        key={option.value}
                        onPress={() => onReason(option.value)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: chosen }}
                        className={`min-h-[46px] flex-row items-center gap-3 rounded-xl border px-3.5 py-2.5 active:bg-slate-50 ${chosen ? 'bg-slate-50' : 'border-slate-200 bg-white'}`}
                        style={chosen ? { borderColor: NAVY } : undefined}
                    >
                        <View
                            className="h-[18px] w-[18px] rounded-full"
                            style={chosen ? { borderWidth: 5, borderColor: NAVY } : { borderWidth: 2, borderColor: '#cbd5e1' }}
                        />
                        <Text className="flex-1 font-sans-semibold text-sm text-slate-800">{option.label}</Text>
                    </Pressable>
                );
            })}

            {reason === 'other' && (
                <View className="gap-1.5">
                    <TextInput
                        value={note}
                        onChangeText={onNote}
                        placeholder={notePlaceholder}
                        placeholderTextColor="#94a3b8"
                        maxLength={200}
                        multiline
                        autoFocus
                        accessibilityLabel="Why are you cancelling?"
                        className="min-h-20 rounded-xl border border-slate-300 bg-white px-3.5 py-3 font-sans text-sm text-slate-900"
                        style={{ textAlignVertical: 'top' }}
                    />
                    {/* Like the website: how many characters are still needed. */}
                    <Text
                        className={`font-sans-semibold text-xs ${note.trim().length < MIN_NOTE ? 'text-amber-700' : 'text-slate-400'}`}
                    >
                        {note.trim().length < MIN_NOTE
                            ? `Write at least ${MIN_NOTE} characters (${note.trim().length} of ${MIN_NOTE}).`
                            : `${note.length} of 200 characters`}
                    </Text>
                </View>
            )}
        </View>
    );
}
