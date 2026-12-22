import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import SlipTicket, { FullSlipButton, SlipQrCard, type SlipTone } from '@/components/SlipTicket';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatPeso } from '@/lib/format';
import type { PreorderSlipData, ReceiptLink } from '@/lib/types';
import { useLiveReload } from '@/lib/use-live-reload';

const NAVY = '#0b1f4d';

const TONES: Record<PreorderSlipData['status'], SlipTone> = {
    waiting_payment: 'amber',
    paid: 'blue',
    released: 'green',
    not_paid: 'red',
    closed: 'red',
};

type SlipWithReceipt = PreorderSlipData & { receipt?: ReceiptLink | null };

/**
 * A batch's preorder slip, in the same look as the issuance slip: first the
 * big QR, the slip number, its status and what to do next; Show the Full
 * Slip opens the slip itself under it (hidden each time the page opens).
 * Paid at the cashier, with no refund after paying. Dropped (not paid in
 * time) or nothing to pay: the QR is greyed out.
 */
export default function PreorderSlipScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [slip, setSlip] = useState<SlipWithReceipt | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [showFull, setShowFull] = useState(false);

    const load = useCallback(async (): Promise<void> => {
        try {
            setSlip(await request<SlipWithReceipt>(`/preorders/slips/${id}`));
            setLoadError(null);
        } catch (caught) {
            setLoadError(
                caught instanceof ApiError && caught.status === 404
                    ? 'This preorder slip was not found.'
                    : loadErrorMessage(caught, 'The slip could not be loaded.'),
            );
        }
    }, [id, request]);

    useEffect(() => {
        void load();
    }, [load]);

    // Up to date by itself: once the cashier records the payment, or the
    // items are released, the slip changes without reloading.
    useLiveReload(load, slip?.status === 'waiting_payment' || slip?.status === 'paid');

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const dropped = slip?.status === 'not_paid' || slip?.status === 'closed';

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 px-4 pb-4">
                <Pressable
                    onPress={() => (router.canGoBack() ? router.back() : router.replace('/orders?show=preorders'))}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    hitSlop={6}
                    className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                    style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                >
                    <ArrowLeft size={20} color="#ffffff" />
                </Pressable>
                <View className="flex-1">
                    <Text className="font-sans-bold text-xl text-white">Preorder Slip</Text>
                    {slip && (
                        <Text className="font-sans text-xs text-slate-300" numberOfLines={1}>
                            {slip.product_name}
                        </Text>
                    )}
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
                        <SlipQrCard
                            qrSvg={slip.qr_svg}
                            number={slip.number}
                            statusText={slip.status_label}
                            tone={TONES[slip.status]}
                            line={qrLine(slip)}
                            faded={dropped}
                        />

                        <FullSlipButton shown={showFull} onPress={() => setShowFull((shown) => !shown)} />

                        {showFull && (
                            <SlipTicket
                                heading="PREORDER SLIP"
                                number={slip.number}
                                statusText={slip.status_label}
                                tone={TONES[slip.status]}
                                details={slipDetails(slip)}
                                items={slip.items}
                                totalCentavos={slip.total_centavos}
                                note={nextStep(slip)}
                                receipt={slip.receipt ?? null}
                            />
                        )}
                    </>
                )}
            </ScrollView>
        </View>
    );
}

function qrLine(slip: PreorderSlipData): string {
    switch (slip.status) {
        case 'waiting_payment':
            return `Pay ${formatPeso(slip.total_centavos)} at the cashier${slip.closed_on ? ` by ${formatDate(slip.closed_on)}` : ' with this slip'}.\nPayments are non-refundable.`;
        case 'paid':
            return `Paid${slip.paid_on ? ` ${formatDate(slip.paid_on)}` : ''} · you will be notified when your items arrive`;
        case 'released':
            return 'All the items were given to you · keep this as proof';
        default:
            return nextStep(slip);
    }
}

/** The buyer's details, like the website's preorder slip. */
function slipDetails(slip: PreorderSlipData): [string, string | null][] {
    return [
        [slip.is_staff ? 'Employee' : 'Student', slip.student_name],
        ['Section', slip.section],
        [slip.is_staff ? 'Employee ID' : 'Student ID', slip.student_id],
        ['Date', slip.date ? formatDate(slip.date) : null],
        ['Pay by', slip.status === 'waiting_payment' && slip.closed_on ? formatDate(slip.closed_on) : null],
        ['Paid on', slip.paid_on ? formatDate(slip.paid_on) : null],
    ];
}

/** What to do next, in one short line, like the website's preorder slip. */
function nextStep(slip: PreorderSlipData): string {
    switch (slip.status) {
        case 'waiting_payment':
            return `Pay ${formatPeso(slip.total_centavos)} at the cashier with this slip. Payments are non-refundable.`;
        case 'paid':
            return 'Paid. You will be notified when your items arrive.';
        case 'released':
            return 'All the items were given to you. Keep this slip as proof.';
        case 'not_paid':
            return `Preorders closed${slip.closed_on ? ` on ${formatDate(slip.closed_on)}` : ''} before this slip was paid, so the preorder was dropped. There is nothing to pay.`;
        default:
            return 'The preorders on this slip were cancelled or became an order, so there is nothing to pay.';
    }
}
