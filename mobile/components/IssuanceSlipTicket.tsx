import { router } from 'expo-router';
import { ReceiptText } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { formatDate, formatPeso } from '@/lib/format';
import type { IssuanceSlipData, ReceiptLink } from '@/lib/types';

const NAVY = '#0b1f4d';
const PAGE = '#f1f5f9';

/** V1's colors: amber waiting, blue paid, green released, red cancelled. */
export const SLIP_TONES: Record<IssuanceSlipData['status'], { tag: string; word: string; note: string }> = {
    placed: { tag: '#fef3c7', word: '#92400e', note: '#92400e' },
    paid: { tag: '#dbeafe', word: '#1e40af', note: '#1e40af' },
    picked_up: { tag: '#d1fae5', word: '#065f46', note: '#047857' },
    cancelled: { tag: '#fee2e2', word: '#991b1b', note: '#b91c1c' },
};

/**
 * The buyer's issuance slip in the website's new look, made for a phone
 * (like a ticket): a navy top with the school, ISSUANCE SLIP, the order
 * number and status; the buyer's details in two columns; a tear line; the
 * items as rows; the total on a navy bar; then what to do next and the
 * Payment Receipt once paid. The big QR is on the page above it.
 */
export default function IssuanceSlipTicket({
    slip,
    statusText,
    receipt,
}: {
    slip: IssuanceSlipData;
    statusText: string;
    receipt: ReceiptLink | null;
}) {
    const tone = SLIP_TONES[slip.status];

    return (
        <View
            className="overflow-hidden rounded-3xl border border-slate-200 bg-white"
            style={{ shadowColor: '#0f2a63', shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3 }}
        >
            <View style={{ backgroundColor: '#12306f' }} className="flex-row items-center justify-between gap-3 px-5 py-4">
                <View className="flex-1">
                    <Text className="font-sans-bold text-[10px] tracking-[1.5px]" style={{ color: 'rgba(255,255,255,0.75)' }}>
                        STI COLLEGE-ORMOC, INC.
                    </Text>
                    <Text className="font-sans-bold text-lg tracking-wide text-white">ISSUANCE SLIP</Text>
                </View>
                <View className="items-end gap-1">
                    <Text className="font-sans-bold text-base" style={{ color: '#FFD400' }}>
                        {slip.number}
                    </Text>
                    <View style={{ backgroundColor: tone.tag }} className="rounded-full px-2.5 py-0.5">
                        <Text style={{ color: tone.word }} className="font-sans-bold text-[11px]">
                            {statusText}
                        </Text>
                    </View>
                </View>
            </View>

            <View className="flex-row flex-wrap px-5 pt-3.5">
                {slipDetails(slip).map(([label, value]) => (
                    <View key={label} className="mb-3 w-1/2 pr-2">
                        <Text className="font-sans-semibold text-[11px] text-slate-500">{label}</Text>
                        <Text className="font-sans-bold text-[13.5px] text-slate-900">{value}</Text>
                    </View>
                ))}
            </View>

            <TearLine />

            <Text className="px-5 pt-1 font-sans-bold text-[10.5px] tracking-[1px] text-slate-500">ITEMS</Text>
            <View className="px-5">
                {slip.items.map((line, index) => {
                    const { name, details } = splitItem(line.item);

                    return (
                        <View key={index} className={`flex-row items-start gap-2.5 py-3 ${index === 0 ? '' : 'border-t border-slate-100'}`}>
                            <View className="h-6 min-w-7 items-center justify-center rounded-md bg-slate-100 px-1">
                                <Text style={{ color: NAVY }} className="font-sans-bold text-xs">
                                    {line.quantity}×
                                </Text>
                            </View>
                            <View className="flex-1">
                                <Text className="font-sans-bold text-[13.5px] text-slate-900">{name}</Text>
                                <Text className="font-sans text-xs text-slate-500">
                                    {[...details, `${formatPeso(line.unit_price_centavos)} each`].join(' · ')}
                                </Text>
                            </View>
                            <Text className="font-sans-bold text-[13.5px] text-slate-900">{formatPeso(line.amount_centavos)}</Text>
                        </View>
                    );
                })}
            </View>

            <View style={{ backgroundColor: NAVY }} className="mx-5 mt-1 flex-row items-center justify-between rounded-2xl px-4 py-3.5">
                <Text className="font-sans-bold text-[13px]" style={{ color: '#c7d2ea' }}>
                    Total
                </Text>
                <Text className="font-sans-bold text-2xl text-white">{formatPeso(slip.total_centavos)}</Text>
            </View>

            <View className="mt-3 gap-2.5 bg-slate-50 px-5 pb-4 pt-3">
                <Text style={{ color: tone.note }} className="font-sans-bold text-[13px] leading-5">
                    {nextStep(slip)}
                </Text>
                {receipt && (
                    <Pressable
                        onPress={() => router.push(`/receipt/${receipt.id}`)}
                        accessibilityRole="button"
                        className="h-11 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white active:bg-slate-100"
                    >
                        <ReceiptText size={17} color="#334155" />
                        <Text className="font-sans-bold text-sm text-slate-700">
                            Payment Receipt{receipt.void ? ' (VOID)' : ''}
                        </Text>
                    </Pressable>
                )}
            </View>
        </View>
    );
}

/** A dashed tear line with a round notch on each side, like a ticket. */
function TearLine() {
    return (
        <View className="h-6 justify-center">
            <View className="mx-5 border-t-2 border-dashed border-slate-300" />
            <View style={{ backgroundColor: PAGE, left: -13 }} className="absolute h-[26px] w-[26px] rounded-full border border-slate-200" />
            <View style={{ backgroundColor: PAGE, right: -13 }} className="absolute h-[26px] w-[26px] rounded-full border border-slate-200" />
        </View>
    );
}

/** The buyer's details, like the website's slip; empty ones are left out. */
function slipDetails(slip: IssuanceSlipData): [string, string][] {
    const isOpen = slip.status === 'placed' || slip.status === 'paid';
    const details: [string, string | null][] = [
        [slip.is_staff ? 'Employee' : 'Student', slip.student_name],
        ['Section', slip.section],
        [slip.is_staff ? 'Employee ID' : 'Student ID', slip.student_id],
        ['Date', slip.date ? formatDate(slip.date) : null],
        ['Pick up by', isOpen && slip.pick_up_by ? formatDate(slip.pick_up_by) : null],
        ['Released by', slip.issued_by],
    ];

    return details.filter((pair): pair is [string, string] => Boolean(pair[1]));
}

/** "STI PE T-Shirt (M) · Box of 12" becomes the name and its details. */
function splitItem(item: string): { name: string; details: string[] } {
    const [first, ...rest] = item.split(' · ');
    const match = /^(.*?) \((.*)\)$/.exec(first);

    return match ? { name: match[1], details: [match[2], ...rest] } : { name: first, details: rest };
}

/** What to do next, in one short line, like the website's slip. */
function nextStep(slip: IssuanceSlipData): string {
    switch (slip.status) {
        case 'placed':
            return `Pay ${formatPeso(slip.total_centavos)} at the cashier with this slip. First to pay, first served.`;
        case 'paid':
            return 'Paid. Claim your items at the PROWARE office.';
        case 'picked_up':
            return `Released on ${formatDate(slip.released_on)}${slip.issued_by ? ` by ${slip.issued_by}` : ''}. Keep this slip as proof.`;
        default:
            return 'This order was cancelled, so this slip can no longer be used.';
    }
}
