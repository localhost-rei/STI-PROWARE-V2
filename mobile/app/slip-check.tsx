import { router, useLocalSearchParams } from 'expo-router';
import { Ban, Check, Hourglass, Package, ScanLine, SearchX } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { Answer, BottomButton, Items, Note, Page, Top, waitingDays } from '@/components/SlipResult';
import { confirmRelease } from '@/components/StaffOrderActions';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { formatDate, formatDateTime, formatUnits } from '@/lib/format';
import type { PreorderSlipData, SlipLookup, SpecialistOrder } from '@/lib/types';
import { useLiveReload } from '@/lib/use-live-reload';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';

/** A scanned preorder slip (PR-0001), paid at the cashier. */
type PreorderLookup = {
    kind: 'preorder';
    slip: PreorderSlipData;
    can_mark_paid: boolean;
    refusal: string | null;
    /** Paid, and pieces arrived and are set aside: they can be released. */
    can_release: boolean;
    release_refusal: string | null;
    ready: { item: string; pieces: number }[];
};

/**
 * A scanned (or typed) slip on the Specialist's phone, new look (27 Dec
 * 2026, the user's choice "C2", like the cashier's slip page): the navy top
 * with the slip number, the buyer and their ID; one white card with the
 * answer (navy circle: ready or released; amber: waiting for payment or
 * nothing arrived; red: do not release), the amount and how it was paid;
 * the items; and the main button fixed at the bottom (Release the Items,
 * asked first and final, or Scan the Next Slip). A buyer's other open order
 * can be opened from a note. Not a PROWARE slip: says so.
 */
export default function SlipCheckScreen() {
    const { code, from } = useLocalSearchParams<{ code: string; from?: string }>();
    const { request } = useAuth();
    const [result, setResult] = useState<SlipLookup | null>(null);
    const [preorder, setPreorder] = useState<PreorderLookup | null>(null);
    const [notFound, setNotFound] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [released, setReleased] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (): Promise<void> => {
        try {
            const answer = await request<SlipLookup | PreorderLookup>(`/specialist/slips/${encodeURIComponent(code)}`);

            if ('kind' in answer && answer.kind === 'preorder') {
                setPreorder(answer);
                setResult(null);
            } else {
                setResult(answer as SlipLookup);
                setPreorder(null);
            }
            setNotFound(false);
            setLoadError(null);
        } catch (caught) {
            if (caught instanceof ApiError && caught.status === 404) {
                setNotFound(true);
            } else {
                setLoadError(caught instanceof ApiError ? caught.message : 'The slip could not be loaded. Try again.');
            }
        }
    }, [code, request]);

    useEffect(() => {
        setResult(null);
        setPreorder(null);
        setNotFound(false);
        setLoadError(null);
        setReleased(false);
        setError(null);
        void load();
    }, [load]);

    // Up to date by itself while the order is open: once it is paid or
    // released elsewhere, the answer and the button change.
    useLiveReload(load, (result?.order.status === 'placed' || result?.order.status === 'paid') && !busy);

    const release = async (path: string): Promise<void> => {
        setBusy(true);
        setError(null);

        try {
            await request<{ message: string }>(path, { method: 'POST' });
            setReleased(true);
            showDone('Items released');
        } catch (caught) {
            if (offlineAction(caught, () => release(path))) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The items could not be released. Try again.');
        } finally {
            await load();
            setBusy(false);
        }
    };

    const scanNext = (): void => {
        // Back to the camera only when the slip was opened from it; a typed slip opens the camera.
        if (from === 'scan' && router.canGoBack()) {
            router.back();
        } else {
            router.replace('/scan-slip');
        }
    };

    const scanButton = <BottomButton label="Scan the Next Slip" icon={ScanLine} onPress={scanNext} />;

    if (notFound) {
        return (
            <Page top={<Top title={code} name="Slip not found" />}>
                <View className="items-center px-8 pt-24" accessibilityRole="alert">
                    <View className="h-[74px] w-[74px] items-center justify-center rounded-full" style={{ backgroundColor: '#e0e7ff' }}>
                        <SearchX size={34} color={NAVY} />
                    </View>
                    <Text className="mt-3.5 text-center font-sans-bold text-xl text-slate-900">Slip not found</Text>
                    <Text className="mt-1.5 text-center font-sans text-[15px] leading-5 text-slate-500">
                        No PROWARE slip matches {code}. Check the number or scan the QR code again.
                    </Text>
                    <Pressable
                        onPress={scanNext}
                        accessibilityRole="button"
                        className="mt-5 h-[50px] w-[230px] flex-row items-center justify-center gap-2 rounded-[15px] active:opacity-90"
                        style={{ backgroundColor: NAVY }}
                    >
                        <ScanLine size={19} color="#ffffff" />
                        <Text className="font-sans-bold text-base text-white">Scan Again</Text>
                    </Pressable>
                </View>
            </Page>
        );
    }

    if (preorder) {
        return <PreorderResult lookup={preorder} busy={busy} released={released} error={error} onRelease={release} scanButton={scanButton} />;
    }

    if (result === null) {
        return (
            <Page top={<Top title={code} name={loadError ? 'Could not open the slip' : 'Opening the slip…'} />}>
                {loadError ? (
                    <LoadError message={loadError} onRetry={load} className="mx-3.5 mt-6" />
                ) : (
                    <View className="p-3.5">
                        <SkeletonCards />
                    </View>
                )}
            </Page>
        );
    }

    const order = result.order;
    const short = order.items.filter((item) => item.quantity_short > 0);
    const others = result.other_open_orders;
    const pieces = order.items.reduce((sum, item) => sum + item.quantity * item.pieces_per_unit, 0);
    const buyerLine = [order.student_id ? `${order.is_staff ? 'Employee ID' : 'ID'} ${order.student_id}` : null, order.student_section]
        .filter(Boolean)
        .join(' · ');
    const top = <Top title={order.number ?? code} name={order.student_name} sub={buyerLine} />;

    const answer = released ? (
        <Answer
            tone="navy"
            icon={Check}
            title="Released"
            amount={order.total_centavos}
            rows={[
                ['Released on', formatDateTime(order.picked_up_at)],
                ['Released by', order.handled_by ?? '—'],
            ]}
        />
    ) : order.status === 'paid' ? (
        <Answer
            tone="navy"
            icon={Package}
            title="Ready to release"
            amount={order.total_centavos}
            rows={[
                ['Paid at the cashier', order.payment_method ?? 'Paid'],
                ...(order.or_number ? [['OR#', order.or_number] as [string, string]] : []),
                ['Paid on', formatDateTime(order.paid_at ?? null)],
            ]}
        />
    ) : order.status === 'placed' ? (
        <Answer
            tone="amber"
            icon={Hourglass}
            title="Waiting for payment"
            amount={order.total_centavos}
            rows={[
                ['Placed', formatDate(order.placed_at)],
                ['Waiting', waitingDays(order.placed_at)],
            ]}
        />
    ) : order.status === 'picked_up' ? (
        <Answer
            tone="red"
            icon={Ban}
            title="Do not release"
            amount={order.total_centavos}
            rows={[
                ['Released on', formatDateTime(order.picked_up_at)],
                ['Released by', order.handled_by ?? '—'],
            ]}
        />
    ) : (
        <Answer
            tone="red"
            icon={Ban}
            title="Do not release"
            amount={order.total_centavos}
            rows={
                order.expired
                    ? [['Not released by', order.pick_up_by ? formatDate(order.pick_up_by) : 'its pick-up date']]
                    : [
                          ['Cancelled on', formatDateTime(order.cancelled_at)],
                          ...(order.cancel_reason ? [['Reason', order.cancel_reason] as [string, string]] : []),
                      ]
            }
        />
    );

    return (
        <Page
            top={top}
            bottom={
                order.status === 'paid' && !released ? (
                    <BottomButton
                        label="Release the Items"
                        icon={Package}
                        busy={busy}
                        error={error}
                        onPress={() => confirmRelease(order, () => void release(`/specialist/orders/${order.id}/release`))}
                    />
                ) : (
                    scanButton
                )
            }
        >
            <View className="gap-3 p-3.5">
                {answer}
                {error && order.status !== 'paid' && <Text className="font-sans-semibold text-sm text-red-600">{error}</Text>}
                {order.status === 'paid' && short.length > 0 && (
                    <Note>
                        Not paid for (sold out before payment). Do not hand over:{' '}
                        {short
                            .map(
                                (item) =>
                                    `${formatUnits(item.quantity_short, item.unit_name)} of ${item.product_name}${item.variant_label ? ` (${item.variant_label})` : ''}`,
                            )
                            .join(', ')}
                    </Note>
                )}
                {others.length > 0 && (
                    <Note
                        actions={others.map((other) => (
                            <Pressable
                                key={other.id}
                                onPress={() => router.setParams({ code: other.number ?? '' })}
                                accessibilityRole="button"
                                className="h-9 justify-center rounded-[11px] border border-amber-300 bg-white px-3 active:bg-amber-50"
                            >
                                <Text className="font-sans-bold text-sm text-amber-800">Open {other.number}</Text>
                            </Pressable>
                        ))}
                    >
                        {order.student_name.split(' ')[0]} has {others.length === 1 ? 'another order' : `${others.length} other orders`}:{' '}
                        {others.map((other) => `${other.number} (${other.status_label})`).join(', ')}
                    </Note>
                )}
                <Items
                    pieces={pieces}
                    lines={order.items.map((item) => ({
                        key: String(item.id),
                        name: item.product_name,
                        detail: [item.variant_label, formatUnits(item.quantity * item.pieces_per_unit, 'Piece')].filter(Boolean).join(' · '),
                        amount: item.line_total_centavos,
                    }))}
                />
            </View>
        </Page>
    );
}

/**
 * A scanned preorder slip: ready to release (pieces arrived and paid),
 * nothing arrived yet, waiting for payment, or do not release (released
 * already, not paid in time or closed). The cashier marks slips paid.
 */
function PreorderResult({
    lookup,
    busy,
    released,
    error,
    onRelease,
    scanButton,
}: {
    lookup: PreorderLookup;
    busy: boolean;
    released: boolean;
    error: string | null;
    onRelease: (path: string) => Promise<void>;
    scanButton: ReactNode;
}) {
    const { slip } = lookup;
    const readyPieces = lookup.ready.reduce((sum, line) => sum + line.pieces, 0);
    const piecesWord = `${readyPieces} ${readyPieces === 1 ? 'Piece' : 'Pieces'}`;
    const paidRows: [string, string][] = [...(slip.or_number ? [['OR#', slip.or_number] as [string, string]] : []), ['Paid on', formatDate(slip.paid_on)]];

    const askRelease = async (): Promise<void> => {
        const yes = await confirm({
            title: `Release ${formatUnits(readyPieces, 'Piece')} to ${slip.student_name}?`,
            message: 'This cannot be undone.',
            cancelLabel: 'Check again',
            confirmLabel: 'Release',
        });

        if (yes) {
            void onRelease(`/specialist/preorder-slips/${slip.slip_id}/release`);
        }
    };

    const answer = released ? (
        <Answer tone="navy" icon={Check} title="Released" amount={slip.total_centavos} rows={paidRows} />
    ) : lookup.can_release ? (
        <Answer
            tone="navy"
            icon={Package}
            title="Ready to release"
            amount={slip.total_centavos}
            rows={[
                ['Arrived', lookup.ready.map((line) => `${line.item} · ${formatUnits(line.pieces, 'Piece')}`).join('\n')],
                ['Paid on', formatDate(slip.paid_on)],
            ]}
        />
    ) : slip.status === 'released' ? (
        <Answer tone="red" icon={Ban} title="Do not release" amount={slip.total_centavos} rows={paidRows} />
    ) : slip.status === 'paid' ? (
        <Answer tone="amber" icon={Hourglass} title="Nothing to release yet" amount={slip.total_centavos} rows={paidRows} />
    ) : lookup.can_mark_paid ? (
        <Answer
            tone="amber"
            icon={Hourglass}
            title="Waiting for payment"
            amount={slip.total_centavos}
            rows={[['Preordered', formatDate(slip.date)], ...(slip.closed_on ? [['Pay by', formatDate(slip.closed_on)] as [string, string]] : [])]}
        />
    ) : (
        <Answer tone="red" icon={Ban} title="Do not release" amount={slip.total_centavos} rows={[['Status', slip.status_label]]} />
    );

    return (
        <Page
            top={<Top title={slip.number ?? ''} name={slip.student_name} sub="Preorder slip" />}
            bottom={
                lookup.can_release && !released ? (
                    <BottomButton label={`Release ${piecesWord}`} icon={Package} busy={busy} error={error} onPress={() => void askRelease()} />
                ) : (
                    scanButton
                )
            }
        >
            <View className="gap-3 p-3.5">
                {answer}
                {error && !lookup.can_release && <Text className="font-sans-semibold text-sm text-red-600">{error}</Text>}
                <Items
                    pieces={slip.items.reduce((sum, line) => sum + line.quantity, 0)}
                    lines={slip.items.map((line, index) => {
                        // "STI Sweatpants (XL)": the size goes under the name, as on order items.
                        const [, name, variant] = line.item.match(/^(.*) \(([^()]+)\)$/) ?? [null, line.item, null];

                        return {
                            key: String(index),
                            name,
                            detail: [variant, formatUnits(line.quantity, 'Piece')].filter(Boolean).join(' · '),
                            amount: line.amount_centavos,
                        };
                    })}
                />
            </View>
        </Page>
    );
}
