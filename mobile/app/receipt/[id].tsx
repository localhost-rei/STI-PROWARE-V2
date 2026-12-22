import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import LoadingState from '@/components/LoadingState';
import SlipTicket from '@/components/SlipTicket';
import { ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { PaymentReceipt } from '@/lib/types';

const NAVY = '#0b1f4d';

/**
 * The buyer's own Payment Receipt, issued by the cashier, in the slips'
 * ticket look (22 Dec 2026): the OR# the cashier typed (the receipt number
 * for payments before OR#s), Paid or Void, the items, the total paid and
 * the day it was paid. Opened from the order or the slip.
 */
export default function BuyerReceiptScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async (): Promise<void> => {
        try {
            setReceipt(await request<PaymentReceipt>(`/my-receipts/${id}`));
            setError(null);
        } catch (caught) {
            setError(
                caught instanceof ApiError && caught.status === 404
                    ? 'This receipt was not found.'
                    : loadErrorMessage(caught, 'The receipt could not be loaded.'),
            );
        }
    }, [id, request]);

    useEffect(() => {
        void load();
    }, [load]);

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const row = receipt?.row;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 px-4 pb-4">
                <Pressable
                    onPress={() => (router.canGoBack() ? router.back() : router.replace('/orders'))}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    hitSlop={6}
                    className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                    style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                >
                    <ArrowLeft size={20} color="#ffffff" />
                </Pressable>
                <View className="flex-1">
                    <Text className="font-sans-bold text-xl text-white">Payment Receipt</Text>
                    {receipt && <Text className="font-sans text-xs text-slate-300">{receipt.for_label}</Text>}
                </View>
            </View>

            <ScrollView
                className="flex-1"
                contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {error && receipt === null ? (
                    <LoadError message={error} onRetry={load} className="" />
                ) : receipt === null || !row ? (
                    <LoadingState />
                ) : (
                    <SlipTicket
                        heading="PAYMENT RECEIPT"
                        number={row.or_number ? `OR# ${row.or_number}` : row.receipt_number}
                        statusText={row.void ? 'Void' : 'Paid'}
                        tone={row.void ? 'red' : 'green'}
                        details={[]}
                        items={receipt.lines}
                        totalCentavos={row.amount_centavos}
                        totalLabel="Total paid"
                        note={
                            row.void
                                ? `This payment was undone by the cashier${row.voided_at ? ` on ${formatDate(row.voided_at)}` : ''}.`
                                : `✓ Paid on ${formatDate(row.paid_at)}`
                        }
                        receipt={null}
                    />
                )}
            </ScrollView>
        </View>
    );
}
