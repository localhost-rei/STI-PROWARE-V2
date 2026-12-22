import { useLocalSearchParams } from 'expo-router';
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
import { orderStatus } from '@/lib/order-status';
import type { IssuanceSlipData } from '@/lib/types';
import { useBackFromOrder } from '@/lib/use-back-from-order';
import { useLiveReload } from '@/lib/use-live-reload';

const NAVY = '#0b1f4d';

const TONES: Record<IssuanceSlipData['status'], SlipTone> = {
    placed: 'amber',
    paid: 'blue',
    picked_up: 'green',
    cancelled: 'red',
};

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
                        <SlipQrCard
                            qrSvg={slip.qr_svg}
                            number={slip.number}
                            statusText={orderStatus(slip).text}
                            tone={TONES[slip.status]}
                            line={qrLine(slip)}
                            faded={slip.status === 'cancelled'}
                        />

                        <FullSlipButton shown={showFull} onPress={() => setShowFull((shown) => !shown)} />

                        {showFull && (
                            <SlipTicket
                                heading="ISSUANCE SLIP"
                                number={slip.number}
                                statusText={orderStatus(slip).text}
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

/** The buyer's details, like the website's slip. */
function slipDetails(slip: IssuanceSlipData): [string, string | null][] {
    const isOpen = slip.status === 'placed' || slip.status === 'paid';

    return [
        [slip.is_staff ? 'Employee' : 'Student', slip.student_name],
        ['Section', slip.section],
        [slip.is_staff ? 'Employee ID' : 'Student ID', slip.student_id],
        ['Date', slip.date ? formatDate(slip.date) : null],
        ['Pick up by', isOpen && slip.pick_up_by ? formatDate(slip.pick_up_by) : null],
        ['Released by', slip.issued_by],
    ];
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
