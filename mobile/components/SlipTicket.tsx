import { router } from 'expo-router';
import { ChevronDown, ChevronUp, ReceiptText } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { formatPeso } from '@/lib/format';
import type { IssuanceSlipData, ReceiptLink } from '@/lib/types';

const NAVY = '#0b1f4d';
const PAGE = '#f1f5f9';

/** V1's colors: amber waiting, blue paid, green released, red cancelled or dropped. */
export type SlipTone = 'amber' | 'blue' | 'green' | 'red';

const TONES: Record<SlipTone, { tag: string; word: string; note: string; line: string }> = {
    amber: { tag: '#fef3c7', word: '#92400e', note: '#92400e', line: '#92400e' },
    blue: { tag: '#dbeafe', word: '#1e40af', note: '#1e40af', line: '#64748b' },
    green: { tag: '#d1fae5', word: '#065f46', note: '#047857', line: '#047857' },
    red: { tag: '#fee2e2', word: '#991b1b', note: '#b91c1c', line: '#b91c1c' },
};

/**
 * The big QR the PROWARE office (or the cashier) scans, the slip number,
 * its status and one line on what to do next. Greyed out when the slip
 * can no longer be used.
 */
export function SlipQrCard({
    qrSvg,
    number,
    statusText,
    tone,
    line,
    faded = false,
}: {
    qrSvg: string | null;
    number: string | null;
    statusText: string;
    tone: SlipTone;
    line: string;
    faded?: boolean;
}) {
    return (
        <View className="items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 pb-4 pt-5">
            {qrSvg ? (
                <View style={{ opacity: faded ? 0.15 : 1 }}>
                    <SvgXml xml={qrSvg} width={230} height={230} />
                </View>
            ) : (
                <Text className="py-6 text-center font-sans text-sm text-slate-500">
                    This older slip has no QR. Show the number at the PROWARE office.
                </Text>
            )}
            <Text style={{ color: NAVY }} className="font-sans-bold text-2xl">
                {number}
            </Text>
            <StatusTag text={statusText} tone={tone} size="big" />
            <Text style={{ color: TONES[tone].line }} className="text-center font-sans-semibold text-[13px] leading-5">
                {line}
            </Text>
        </View>
    );
}

/** Show the Full Slip / Hide the Full Slip under the QR card. */
export function FullSlipButton({ shown, onPress }: { shown: boolean; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ expanded: shown }}
            className="h-12 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white active:bg-slate-100"
        >
            <ReceiptText size={18} color={NAVY} />
            <Text style={{ color: NAVY }} className="font-sans-bold text-[15px]">
                {shown ? 'Hide the Full Slip' : 'Show the Full Slip'}
            </Text>
            {shown ? <ChevronUp size={18} color={NAVY} /> : <ChevronDown size={18} color={NAVY} />}
        </Pressable>
    );
}

/**
 * A slip in the website's new look made for a phone (like a ticket): a navy
 * top with the school, its name, number and status; the buyer's details in
 * two columns; a tear line; the items as rows; the total on a navy bar;
 * then what to do next and the Payment Receipt once paid.
 */
export default function SlipTicket({
    heading,
    number,
    statusText,
    tone,
    details,
    items,
    totalCentavos,
    totalLabel = 'Total',
    note,
    receipt,
}: {
    /** "ISSUANCE SLIP", "PREORDER SLIP" or "PAYMENT RECEIPT". */
    heading: string;
    number: string | null;
    statusText: string;
    tone: SlipTone;
    /** Label and value pairs; empty ones are left out. */
    details: [string, string | null][];
    items: IssuanceSlipData['items'];
    totalCentavos: number;
    totalLabel?: string;
    note: string;
    receipt: ReceiptLink | null;
}) {
    const shownDetails = details.filter((pair): pair is [string, string] => Boolean(pair[1]));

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
                    <Text className="font-sans-bold text-lg tracking-wide text-white">{heading}</Text>
                </View>
                <View className="items-end gap-1">
                    <Text className="font-sans-bold text-base" style={{ color: '#FFD400' }}>
                        {number}
                    </Text>
                    <StatusTag text={statusText} tone={tone} size="small" />
                </View>
            </View>

            {/* The receipt has no details: its items follow the navy top. */}
            {shownDetails.length > 0 && (
                <View className="flex-row flex-wrap px-5 pt-3.5">
                    {shownDetails.map(([label, value]) => (
                        <View key={label} className="mb-3 w-1/2 pr-2">
                            <Text className="font-sans-semibold text-[11px] text-slate-500">{label}</Text>
                            <Text className="font-sans-bold text-[13.5px] text-slate-900">{value}</Text>
                        </View>
                    ))}
                </View>
            )}

            {/* A dropped slip has nothing left on it: no empty items or zero total. */}
            {items.length > 0 && (
                <>
                    {shownDetails.length > 0 ? <TearLine /> : <View className="h-3" />}

                    <Text className="px-5 pt-1 font-sans-bold text-[10.5px] tracking-[1px] text-slate-500">ITEMS</Text>
                    <View className="px-5">
                        {items.map((line, index) => {
                            const { name, itemDetails } = splitItem(line.item);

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
                                            {[...itemDetails, `${formatPeso(line.unit_price_centavos)} each`].join(' · ')}
                                        </Text>
                                    </View>
                                    <Text className="font-sans-bold text-[13.5px] text-slate-900">{formatPeso(line.amount_centavos)}</Text>
                                </View>
                            );
                        })}
                    </View>

                    <View style={{ backgroundColor: NAVY }} className="mx-5 mt-1 flex-row items-center justify-between rounded-2xl px-4 py-3.5">
                        <Text className="font-sans-bold text-[13px]" style={{ color: '#c7d2ea' }}>
                            {totalLabel}
                        </Text>
                        <Text className="font-sans-bold text-2xl text-white">{formatPeso(totalCentavos)}</Text>
                    </View>
                </>
            )}

            <View className="mt-3 gap-2.5 bg-slate-50 px-5 pb-4 pt-3">
                <Text style={{ color: TONES[tone].note }} className="font-sans-bold text-[13px] leading-5">
                    {note}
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

function StatusTag({ text, tone, size }: { text: string; tone: SlipTone; size: 'big' | 'small' }) {
    return (
        <View style={{ backgroundColor: TONES[tone].tag }} className={size === 'big' ? 'rounded-full px-3 py-1' : 'rounded-full px-2.5 py-0.5'}>
            <Text style={{ color: TONES[tone].word }} className={size === 'big' ? 'font-sans-bold text-xs' : 'font-sans-bold text-[11px]'}>
                {text}
            </Text>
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

/** "STI PE T-Shirt (M) · Box of 12" becomes the name and its details. */
function splitItem(item: string): { name: string; itemDetails: string[] } {
    const [first, ...rest] = item.split(' · ');
    const match = /^(.*?) \((.*)\)$/.exec(first);

    return match ? { name: match[1], itemDetails: [match[2], ...rest] } : { name: first, itemDetails: rest };
}
