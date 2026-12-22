import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronDown, ChevronUp, ReceiptText } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';

import IssuanceSlipTicket, { SLIP_TONES } from '@/components/IssuanceSlipTicket';
import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatPeso } from '@/lib/format';
import { orderStatus } from '@/lib/order-status';
import type { IssuanceSlipData } from '@/lib/types';
import { useBackFromOrder } from '@/lib/use-back-from-order';
import { useLiveReload } from '@/lib/use-live-reload';

const NAVY = '#0b1f4d';

/**
 * The buyer's issuance slip for an order: first the big QR the PROWARE
 * office scans, with the order number, its status and what to do next;
 * Show the Full Slip opens the slip itself under it (hidden each time the
 * page opens). Cancelled: the QR is greyed out.
 */
export default function SlipScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [slip, setSlip] = useState<IssuanceSlipData | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [showFull, setShowFull] = useState(false);

    const load = useCallback(async (): Promise<void> => {
        try {
            setSlip(await request<IssuanceSlipData>(`/orders/${id}/slip`));
            setLoadError(null);
        } catch (caught) {
            setLoadError(
                caught instanceof ApiError && caught.status === 404
                    ? 'This order was not found.'
                    : loadErrorMessage(caught, 'The slip could not be loaded.'),
            );
        }
    }, [id, request]);

    useEffect(() => {
        void load();
    }, [load]);

    // Up to date by itself while the order is open: once the office
    // releases it, the slip shows Released without reloading.
    useLiveReload(load, slip?.status === 'placed' || slip?.status === 'paid');

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    // Released: Back goes to the store (also the phone's back button).
    const released = slip?.status === 'picked_up';
    const goBack = useBackFromOrder(released);

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 px-4 pb-4">
                <Pressable
                    onPress={goBack}
                    accessibilityRole="button"
                    accessibilityLabel={released ? 'Back to the store' : 'Back'}
                    hitSlop={6}
                    className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                    style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                >
                    <ArrowLeft size={20} color="#ffffff" />
                </Pressable>
                <View className="flex-1">
                    <Text className="font-sans-bold text-xl text-white">Issuance Slip</Text>
                    {slip?.number && <Text className="font-sans text-xs text-slate-300">Order {slip.number}</Text>}
                </View>
            </View>

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, gap: 12 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {loadError && slip === null ? (
                    <LoadError message={loadError} onRetry={load} className="" />
                ) : slip === null ? (
                    <LoadingState />
                ) : (
                    <>
                        <QrCard slip={slip} />

                        <Pressable
                            onPress={() => setShowFull((shown) => !shown)}
                            accessibilityRole="button"
                            accessibilityState={{ expanded: showFull }}
                            className="h-12 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white active:bg-slate-100"
                        >
                            <ReceiptText size={18} color={NAVY} />
                            <Text style={{ color: NAVY }} className="font-sans-bold text-[15px]">
                                {showFull ? 'Hide the Full Slip' : 'Show the Full Slip'}
                            </Text>
                            {showFull ? <ChevronUp size={18} color={NAVY} /> : <ChevronDown size={18} color={NAVY} />}
                        </Pressable>

                        {showFull && (
                            <IssuanceSlipTicket slip={slip} statusText={orderStatus(slip).text} receipt={slip.receipt ?? null} />
                        )}
                    </>
                )}
            </ScrollView>
        </View>
    );
}

/** The big QR the PROWARE office scans, the order number, status and one line. */
function QrCard({ slip }: { slip: IssuanceSlipData }) {
    const status = orderStatus(slip);
    const tone = SLIP_TONES[slip.status];
    const cancelled = slip.status === 'cancelled';

    return (
        <View className="items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 pb-4 pt-5">
            {slip.qr_svg ? (
                <View style={{ opacity: cancelled ? 0.15 : 1 }}>
                    <SvgXml xml={slip.qr_svg} width={230} height={230} />
                </View>
            ) : (
                <Text className="py-6 text-center font-sans text-sm text-slate-500">
                    This older order has no QR. Show the order number at the PROWARE office.
                </Text>
            )}
            <Text style={{ color: NAVY }} className="font-sans-bold text-2xl">
                {slip.number}
            </Text>
            <View className={`rounded-full px-3 py-1 ${status.box}`}>
                <Text className={`font-sans-bold text-xs ${status.word}`}>{status.text}</Text>
            </View>
            <Text
                style={{ color: slip.status === 'paid' ? '#64748b' : tone.note }}
                className="text-center font-sans-semibold text-[13px] leading-5"
            >
                {qrLine(slip)}
            </Text>
        </View>
    );
}

function qrLine(slip: IssuanceSlipData): string {
    switch (slip.status) {
        case 'placed':
            return `Pay ${formatPeso(slip.total_centavos)} at the cashier with this slip.\nFirst to pay, first served.`;
        case 'paid':
            return 'Scan at the PROWARE office';
        case 'picked_up':
            return `Released ${formatDate(slip.released_on)} · keep this as proof`;
        default:
            return 'This order was cancelled, so this slip can no longer be used.';
    }
}
