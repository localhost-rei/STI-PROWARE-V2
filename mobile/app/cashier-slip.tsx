import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Ban, Banknote, Check, ScanLine, SearchX, Smartphone, Undo2 } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BottomSheet from '@/components/BottomSheet';
import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import SheetButton from '@/components/SheetButton';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { showDone } from '@/lib/done';
import { formatClock, formatDate, formatDateTime, formatPeso, waitingText } from '@/lib/format';
import type { CashierLookup, PaymentRow } from '@/lib/types';
import { offlineAction } from '@/lib/no-internet';

const NAVY = '#0b1f4d';
const YELLOW = '#FFD400';

/** Up to ₱100,000.00, as the server allows. */
const MAX_RECEIVED_CENTAVOS = 10_000_000;

/** "500", "500.5", "₱1,250.00" → centavos; null when it is not an amount with up to 2 decimals. */
function toCentavos(typed: string): number | null {
    const clean = typed.replace(/[₱,\s]/g, '');

    return /^\d+(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

/**
 * A slip the cashier scanned (or typed), like the website's Record Payment.
 * New look (23 Dec 2026, the user's choice): the navy top with the slip
 * number and the buyer, then the items, then the Amount due, then Cash
 * (amount received, Exact amount, the change) or GCash (its 13-digit
 * reference), the OR# of the official receipt, and Mark as Paid fixed at
 * the bottom (asked first). Once paid, the page is the receipt: Payment
 * Successful, the OR#, how it was paid, and Scan the Next Slip. A payment
 * recorded by mistake can be undone the same day, before release, with a
 * reason.
 */
export default function CashierSlipScreen() {
    const { code, from } = useLocalSearchParams<{ code: string; from?: string }>();
    const { request } = useAuth();
    const [result, setResult] = useState<CashierLookup | null>(null);
    const [notFound, setNotFound] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [method, setMethod] = useState<'' | 'cash' | 'gcash'>('');
    const [received, setReceived] = useState('');
    const [reference, setReference] = useState('');
    const [fieldError, setFieldError] = useState<string | null>(null);
    const [orNumber, setOrNumber] = useState('');
    const [orError, setOrError] = useState<string | null>(null);

    const load = useCallback(async (): Promise<void> => {
        try {
            setResult(await request<CashierLookup>(`/cashier/slip?code=${encodeURIComponent(code)}`));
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
        setError(null);
        void load();
    }, [load]);

    const scanNext = (): void => {
        // Back to the camera only when the slip was opened from it; a typed or listed slip opens the camera.
        if (from === 'scan' && router.canGoBack()) {
            router.back();
        } else {
            router.replace('/scan-slip');
        }
    };

    if (notFound) {
        return (
            <Page top={<Top title={code} sub="Slip not found" />}>
                <CenterState
                    icon={SearchX}
                    circle="#e0e7ff"
                    color={NAVY}
                    title="Slip not found"
                    line={`No PROWARE slip matches ${code}. Check the number or scan the QR code again.`}
                    action={<CenterButton label="Scan Again" onPress={scanNext} />}
                />
            </Page>
        );
    }

    if (result === null) {
        return (
            <Page top={<Top title={code} sub={loadError ? 'Could not open the slip' : 'Opening the slip…'} />}>
                {loadError ? <LoadError message={loadError} onRetry={load} className="mx-3.5 mt-6" /> : <View className="p-3.5"><SkeletonCards /></View>}
            </Page>
        );
    }

    const isOrder = result.kind === 'order';
    const number = (isOrder ? result.order?.number : result.slip.number) ?? code;
    const buyer = result.slip.student_name;
    const amount = result.to_collect_centavos ?? 0;
    const alreadyPaid = isOrder
        ? result.order?.status === 'paid' || result.order?.status === 'picked_up'
        : result.slip.status === 'paid' || result.slip.status === 'released';
    const sub = `${buyer} · ${alreadyPaid ? 'Paid' : result.can_mark_paid ? (isOrder ? 'Order' : 'Preorder') : (result.slip.status_label ?? '')}`;

    // What the cashier entered, checked as it is typed (the server checks it again).
    const receivedCentavos = toCentavos(received);
    const digits = reference.replace(/[\s-]/g, '');
    const cashProblem =
        method !== 'cash' || received.trim() === ''
            ? null
            : receivedCentavos === null
              ? 'Enter the amount received as a number with up to 2 decimal places, e.g. 500 or 500.50.'
              : receivedCentavos === 0
                ? 'The amount received must be more than ₱0.00.'
                : receivedCentavos > MAX_RECEIVED_CENTAVOS
                  ? 'The amount received cannot be more than ₱100,000.00.'
                  : receivedCentavos < amount
                    ? `The amount received (${formatPeso(receivedCentavos)}) is less than the amount due (${formatPeso(amount)}).`
                    : null;
    const gcashProblem =
        method !== 'gcash' || digits === '' || /^\d{13}$/.test(digits) ? null : 'The GCash reference number must be exactly 13 digits.';
    // The official receipt's OR#: letters, numbers and dashes (the server checks it was not used before).
    const or = orNumber.trim();
    const orProblem =
        or === '' || /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(or) ? null : 'The OR# can have only letters, numbers and dashes, e.g. 0012345 or A-0012345.';
    const orReady = or !== '' && orProblem === null;
    const paymentReady =
        (method === 'cash' && receivedCentavos !== null && cashProblem === null) || (method === 'gcash' && /^\d{13}$/.test(digits));
    const ready = paymentReady && orReady;
    const change = receivedCentavos === null ? null : receivedCentavos - amount;

    const markPaid = async (): Promise<void> => {
        setBusy(true);
        setError(null);
        setFieldError(null);
        setOrError(null);

        try {
            const answer = await request<{ message: string; result: CashierLookup | null }>(
                isOrder ? `/cashier/orders/${result.order?.id}/paid` : `/cashier/preorder-slips/${result.slip.slip_id}/paid`,
                {
                    method: 'POST',
                    body:
                        method === 'cash'
                            ? { method: 'cash', amount_received: received.trim(), or_number: or }
                            : { method: 'gcash', gcash_reference: digits, or_number: or },
                },
            );

            showDone('Payment recorded');
            setMethod('');
            setReceived('');
            setReference('');
            setOrNumber('');

            if (answer.result) {
                setResult(answer.result);
            } else {
                await load();
            }
        } catch (caught) {
            if (offlineAction(caught, markPaid)) {
                return;
            }

            const message = caught instanceof ApiError ? caught.message : 'The payment could not be recorded. Try again.';

            // A used or badly typed OR# belongs under the OR# field.
            if (caught instanceof ApiError && caught.status === 422 && /^(OR#|The OR#|Enter the OR#)/.test(message)) {
                setOrError(message);
            } else if (caught instanceof ApiError && caught.status === 422 && /amount received|GCash reference/i.test(message)) {
                // A short amount or a used GCash reference belongs under its field.
                setFieldError(message);
            } else {
                setError(message);
                await load();
            }
        } finally {
            setBusy(false);
        }
    };

    const confirmPaid = async (): Promise<void> => {
        const paidBy =
            method === 'cash' ? `${formatPeso(amount)} cash · ${formatPeso(change)} change` : `${formatPeso(amount)} GCash · Ref ${digits}`;

        if (await confirm({ title: `Record the payment for ${number}?`, message: `${paidBy}\nOR# ${or}`, confirmLabel: 'Mark as Paid' })) {
            void markPaid();
        }
    };

    // Neither waiting nor paid (cancelled, or nothing left): why it cannot be accepted.
    if (!result.can_mark_paid && !alreadyPaid) {
        return (
            <Page top={<Top title={number} sub={sub} />}>
                <CenterState
                    icon={Ban}
                    circle="#fee2e2"
                    color="#b91c1c"
                    title="Cannot be accepted"
                    line={result.refusal ?? ''}
                    action={<CenterButton label="Scan the Next Slip" onPress={scanNext} />}
                />
            </Page>
        );
    }

    if (alreadyPaid) {
        return (
            <Page
                top={<Top title={number} sub={sub} />}
                bottom={<BottomButton label="Scan the Next Slip" icon={<ScanLine size={20} color="#ffffff" />} enabled onPress={scanNext} />}
            >
                <View className="gap-3.5 p-3.5">
                    {error && <Text className="font-sans-semibold text-sm text-red-600">{error}</Text>}
                    <Receipt payment={result.payment} fallbackCentavos={result.slip.total_centavos} />
                    {result.can_undo && (
                        <UndoPayment
                            path={isOrder ? `/cashier/orders/${result.order?.id}/undo-payment` : `/cashier/preorder-slips/${result.slip.slip_id}/undo-payment`}
                            number={number}
                            buyer={buyer}
                            isOrder={isOrder}
                            onUndone={(next) => {
                                setError(null);

                                if (next) {
                                    setResult(next);
                                } else {
                                    void load();
                                }
                            }}
                        />
                    )}
                </View>
            </Page>
        );
    }

    // Why Mark as Paid cannot be pressed yet, above it (as on Stock In).
    const notReady =
        method === ''
            ? 'Choose Cash or GCash first.'
            : !paymentReady
              ? method === 'cash'
                  ? 'Enter the amount received first.'
                  : 'Enter the GCash reference number first.'
              : !orReady
                ? 'Enter the OR# of the official receipt first.'
                : null;

    return (
        <Page
            top={<Top title={number} sub={sub} />}
            bottom={
                <BottomButton
                    label="Mark as Paid"
                    icon={<Check size={20} color="#ffffff" strokeWidth={2.6} />}
                    enabled={ready}
                    busy={busy}
                    error={error}
                    notReady={notReady}
                    onPress={() => void confirmPaid()}
                />
            }
        >
            <View className="gap-3.5 p-3.5">
                {/* The items first, then what to collect. */}
                <View className="gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-3">
                    {result.slip.items.map((line, index) => (
                        <View key={index} className="flex-row items-start justify-between gap-3">
                            <Text className="flex-1 font-sans-bold text-sm text-slate-900">
                                {line.item} × {line.quantity}
                            </Text>
                            <Text className="font-sans-bold text-sm text-slate-900">{formatPeso(line.amount_centavos)}</Text>
                        </View>
                    ))}
                    {result.slip.date && (
                        <Text className="font-sans text-[12.5px] text-slate-500">
                            Placed {formatDate(result.slip.date)} · <Text className="font-sans-semibold text-amber-700">{waitingText(result.slip.date)}</Text>
                        </Text>
                    )}
                </View>

                <View className="flex-row items-center justify-between rounded-2xl px-4 py-3" style={{ backgroundColor: NAVY }}>
                    <Text className="font-sans-semibold text-sm text-slate-200">Amount due</Text>
                    <Text className="font-sans-bold text-[26px]" style={{ color: YELLOW }}>
                        {formatPeso(amount)}
                    </Text>
                </View>
                {result.short.length > 0 && (
                    <Text className="rounded-xl bg-amber-50 px-3 py-2 font-sans-semibold text-sm leading-5 text-amber-900">
                        Not charged (sold out before payment): {result.short.join(', ')}.
                    </Text>
                )}

                <View>
                    <Label text="Payment method" />
                    <View className="flex-row rounded-xl bg-slate-200 p-[3px]">
                        {(
                            [
                                ['cash', 'Cash', Banknote],
                                ['gcash', 'GCash', Smartphone],
                            ] as const
                        ).map(([value, label, Icon]) => {
                            const on = method === value;

                            return (
                                <Pressable
                                    key={value}
                                    onPress={() => {
                                        setMethod(value);
                                        setFieldError(null);
                                    }}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: on }}
                                    className="h-10 flex-1 flex-row items-center justify-center gap-2 rounded-[9px]"
                                    style={on ? { backgroundColor: '#ffffff', elevation: 1 } : undefined}
                                >
                                    <Icon size={17} color={on ? '#0f172a' : '#64748b'} />
                                    <Text className="font-sans-bold text-sm" style={{ color: on ? '#0f172a' : '#64748b' }}>
                                        {label}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                </View>

                {method === 'cash' && (
                    <View>
                        <Label
                            text="Amount received"
                            right={
                                /* The buyer handed over exactly the amount due: no typing, no change. */
                                <Pressable
                                    onPress={() => {
                                        setReceived((amount / 100).toFixed(2));
                                        setFieldError(null);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Exact amount, ${formatPeso(amount)}`}
                                    className="h-8 flex-row items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 active:bg-slate-100"
                                >
                                    <Banknote size={14} color="#0f172a" />
                                    <Text className="font-sans-bold text-[12.5px] text-slate-900">Exact amount</Text>
                                </Pressable>
                            }
                        />
                        <View
                            className="h-12 flex-row items-center gap-1.5 rounded-xl border bg-white px-3.5"
                            style={{ borderColor: cashProblem ?? fieldError ? '#f87171' : '#cbd5e1' }}
                        >
                            <Text className="font-sans-semibold text-base text-slate-500">₱</Text>
                            <TextInput
                                value={received}
                                onChangeText={(value) => {
                                    setReceived(value);
                                    setFieldError(null);
                                }}
                                keyboardType="decimal-pad"
                                maxLength={12}
                                placeholder={(amount / 100).toFixed(2)}
                                placeholderTextColor="#94a3b8"
                                accessibilityLabel="Amount received"
                                className="h-12 flex-1 font-sans-bold text-base text-slate-900"
                            />
                        </View>
                        {(cashProblem ?? fieldError) && <FieldError text={(cashProblem ?? fieldError) as string} />}
                        {receivedCentavos !== null && cashProblem === null && (
                            <View className="mt-2 h-[42px] flex-row items-center justify-between rounded-xl bg-emerald-50 px-3.5">
                                <Text className="font-sans-bold text-sm text-emerald-700">Change</Text>
                                <Text className="font-sans-bold text-[17px] text-emerald-700">{formatPeso(change)}</Text>
                            </View>
                        )}
                    </View>
                )}

                {method === 'gcash' && (
                    <View>
                        <Label
                            text="GCash reference number"
                            right={<Text className="font-sans text-[12.5px] text-slate-500">{digits.replace(/\D/g, '').length} of 13 digits</Text>}
                        />
                        <TextInput
                            value={reference}
                            onChangeText={(value) => {
                                setReference(value);
                                setFieldError(null);
                            }}
                            keyboardType="number-pad"
                            maxLength={17}
                            placeholder="13 digits"
                            placeholderTextColor="#94a3b8"
                            accessibilityLabel="GCash reference number"
                            className="h-12 rounded-xl border bg-white px-3.5 font-sans-bold text-base tracking-wider text-slate-900"
                            style={{ borderColor: gcashProblem ?? fieldError ? '#f87171' : '#cbd5e1', paddingHorizontal: 14 }}
                        />
                        {(gcashProblem ?? fieldError) ? (
                            <FieldError text={(gcashProblem ?? fieldError) as string} />
                        ) : (
                            <Text className="mt-1.5 font-sans text-[12.5px] text-slate-500">Copy it from the buyer&apos;s GCash receipt.</Text>
                        )}
                    </View>
                )}

                {method !== '' && (
                    <View>
                        <Label text="OR#" right={<Text className="font-sans text-[12.5px] text-slate-500">From the official receipt</Text>} />
                        <TextInput
                            value={orNumber}
                            onChangeText={(value) => {
                                setOrNumber(value.toUpperCase());
                                // A refusal is about what was typed before.
                                setOrError(null);
                            }}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            maxLength={20}
                            placeholder="e.g. 0012345"
                            placeholderTextColor="#94a3b8"
                            accessibilityLabel="OR#"
                            className="h-12 rounded-xl border bg-white px-3.5 font-sans-bold text-base tracking-wider text-slate-900"
                            style={{ borderColor: orProblem ?? orError ? '#f87171' : '#cbd5e1', paddingHorizontal: 14 }}
                        />
                        {(orProblem ?? orError) && <FieldError text={(orProblem ?? orError) as string} />}
                    </View>
                )}
            </View>
        </Page>
    );
}

/** Once paid: Payment Successful, the amount, the OR#, how it was paid, who recorded it and when. */
function Receipt({ payment, fallbackCentavos }: { payment: PaymentRow | null; fallbackCentavos: number }) {
    const recordedToday = payment !== null && new Date(payment.paid_at).toDateString() === new Date().toDateString();

    return (
        <View className="rounded-2xl border border-slate-200 bg-white px-4 pb-1.5 pt-4">
            <View className="items-center">
                <View className="h-[52px] w-[52px] items-center justify-center rounded-full bg-emerald-500">
                    <Check size={28} color="#ffffff" strokeWidth={3} />
                </View>
                <Text accessibilityRole="header" className="mt-2 font-sans-bold text-[15px] text-emerald-700">
                    Payment Successful
                </Text>
                <Text className="mb-2.5 mt-0.5 font-sans-bold text-[30px] text-slate-900">{formatPeso(payment?.amount_centavos ?? fallbackCentavos)}</Text>
            </View>
            {payment && (
                <>
                    {/* Payments from before OR#s were typed keep their old receipt number. */}
                    <ReceiptRow label={payment.or_number ? 'OR#' : 'Receipt'} value={payment.or_number ?? payment.receipt_number ?? '—'} />
                    <ReceiptRow label="Method" value={payment.method_label} />
                    {payment.method === 'cash' ? (
                        <>
                            <ReceiptRow label="Amount received" value={formatPeso(payment.amount_received_centavos)} />
                            <ReceiptRow label="Change" value={formatPeso(payment.change_centavos)} />
                        </>
                    ) : (
                        <ReceiptRow label="GCash reference" value={payment.gcash_reference ?? '—'} />
                    )}
                    <ReceiptRow
                        label="Recorded by"
                        value={`${payment.cashier ?? '—'} · ${recordedToday ? formatClock(payment.paid_at) : formatDateTime(payment.paid_at)}`}
                    />
                </>
            )}
        </View>
    );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
    return (
        <View className="flex-row items-center justify-between gap-3 border-t border-slate-100 py-2.5">
            <Text className="font-sans text-sm text-slate-500">{label}</Text>
            <Text numberOfLines={1} className="flex-shrink font-sans-bold text-sm text-slate-900">
                {value}
            </Text>
        </View>
    );
}

/**
 * Undo a payment recorded by mistake, like the website's: a reason is
 * required (at least 5 characters); the buyer and the Specialist are told.
 */
function UndoPayment({
    path,
    number,
    buyer,
    isOrder,
    onUndone,
}: {
    path: string;
    number: string;
    buyer: string;
    isOrder: boolean;
    onUndone: (next: CashierLookup | null) => void;
}) {
    const { request } = useAuth();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const ready = reason.trim().length >= 5;
    const firstName = buyer.split(' ')[0];

    const close = (): void => {
        setOpen(false);
        setReason('');
        setError(null);
    };

    const undo = async (): Promise<void> => {
        setBusy(true);
        setError(null);

        try {
            const answer = await request<{ message: string; result: CashierLookup | null }>(path, {
                method: 'POST',
                body: { reason: reason.trim() },
            });
            close();
            showDone('Payment undone');
            onUndone(answer.result);
        } catch (caught) {
            if (offlineAction(caught, undo)) {
                return;
            }

            setError(caught instanceof ApiError ? caught.message : 'The payment could not be undone. Try again.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <View>
            <Pressable
                onPress={() => setOpen(true)}
                accessibilityRole="button"
                className="h-11 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white active:bg-red-50"
            >
                <Undo2 size={17} color="#b91c1c" />
                <Text className="font-sans-bold text-sm text-red-700">Undo Payment</Text>
            </Pressable>
            <Text className="mt-1.5 text-center font-sans text-[12.5px] text-slate-500">
                Recorded by mistake? It can be undone today, before {isOrder ? 'release' : 'the items arrive'}.
            </Text>

            <BottomSheet
                plain
                open={open}
                onClose={close}
                unsaved={reason.trim() !== '' && !busy}
                title={`Undo the Payment for ${number}?`}
                subtitle={`${isOrder ? 'The order' : 'The slip'} goes back to waiting for payment. ${firstName} and the Specialist are told.`}
                footer={
                    <SheetButton
                        tone="red"
                        label="Undo Payment"
                        icon={<Undo2 size={19} color="#ffffff" />}
                        enabled={ready}
                        busy={busy}
                        error={error}
                        onPress={() => void undo()}
                    />
                }
            >
                <View>
                    <Text className="mb-1.5 font-sans-bold text-sm text-slate-900">Reason</Text>
                    <TextInput
                        value={reason}
                        onChangeText={setReason}
                        maxLength={200}
                        multiline
                        placeholder="e.g. Scanned the wrong slip."
                        placeholderTextColor="#94a3b8"
                        accessibilityLabel="Reason"
                        className="min-h-[86px] rounded-xl border border-slate-300 bg-white px-3.5 py-3 font-sans text-sm text-slate-900"
                        style={{ textAlignVertical: 'top' }}
                    />
                    <Text className={`mt-1.5 font-sans text-[12.5px] ${reason.trim() !== '' && !ready ? 'text-amber-700' : 'text-slate-500'}`}>
                        {reason.trim() !== '' && !ready ? `Write at least 5 characters (${reason.trim().length} of 5).` : 'At least 5 characters.'}
                    </Text>
                </View>
            </BottomSheet>
        </View>
    );
}

/** The navy top: Back, the slip number and one line under it. */
function Top({ title, sub }: { title: string; sub: string }) {
    const insets = useSafeAreaInsets();

    return (
        <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 px-4 pb-4">
            <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={6}
                className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
            >
                <ArrowLeft size={20} color="#ffffff" />
            </Pressable>
            <View className="flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-xl text-white">
                    {title}
                </Text>
                <Text numberOfLines={1} className="font-sans text-xs text-slate-300">
                    {sub}
                </Text>
            </View>
        </View>
    );
}

/** The page: the navy top, what scrolls, and a button fixed at the bottom. */
function Page({ top, bottom, children }: { top: ReactNode; bottom?: ReactNode; children: ReactNode }) {
    const insets = useSafeAreaInsets();

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {top}
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: bottom ? 24 : insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
                {children}
            </ScrollView>
            {bottom && (
                <View className="border-t border-slate-100 bg-white px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
                    {bottom}
                </View>
            )}
        </View>
    );
}

function BottomButton({
    label,
    icon,
    enabled,
    busy = false,
    error = null,
    notReady = null,
    onPress,
}: {
    label: string;
    icon: ReactNode;
    enabled: boolean;
    busy?: boolean;
    error?: string | null;
    /** Why the button cannot be pressed yet. */
    notReady?: string | null;
    onPress: () => void;
}) {
    return (
        <View>
            {/* What went wrong (red) or what is still missing (amber): plain, centered, just above the button. */}
            {error ? (
                <Text accessibilityRole="alert" className="mb-2 text-center font-sans-bold text-[13.5px] text-red-600">
                    {error}
                </Text>
            ) : notReady ? (
                <Text className="mb-2 text-center font-sans-bold text-[13.5px] text-amber-700">{notReady}</Text>
            ) : null}
            <Pressable
                onPress={onPress}
                disabled={!enabled || busy}
                accessibilityRole="button"
                accessibilityState={{ disabled: !enabled || busy, busy }}
                className="h-[52px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
                style={{ backgroundColor: NAVY, opacity: enabled ? 1 : 0.4 }}
            >
                {busy ? <ActivityIndicator color="#ffffff" /> : icon}
                <Text className="font-sans-bold text-base text-white">{label}</Text>
            </Pressable>
        </View>
    );
}

/** Not found / cannot be accepted: a soft circle, the title, one line and a button, in the middle. */
function CenterState({ icon: Icon, circle, color, title, line, action }: { icon: LucideIcon; circle: string; color: string; title: string; line: string; action: ReactNode }) {
    return (
        <View className="items-center px-8 pt-24" accessibilityRole="alert">
            <View className="h-[72px] w-[72px] items-center justify-center rounded-full" style={{ backgroundColor: circle }}>
                <Icon size={32} color={color} strokeWidth={2.2} />
            </View>
            <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text>
            {action}
        </View>
    );
}

function CenterButton({ label, onPress }: { label: string; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            className="mt-5 h-12 w-[220px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
            style={{ backgroundColor: NAVY }}
        >
            <ScanLine size={19} color="#ffffff" />
            <Text className="font-sans-bold text-[15px] text-white">{label}</Text>
        </Pressable>
    );
}

function Label({ text, right }: { text: string; right?: ReactNode }) {
    return (
        <View className="min-h-[30px] flex-row items-center justify-between pb-1.5">
            <Text className="font-sans-bold text-sm text-slate-900">
                {text} <Text className="text-red-600">*</Text>
            </Text>
            {right}
        </View>
    );
}

function FieldError({ text }: { text: string }) {
    return <Text className="mt-1.5 font-sans-semibold text-[13px] leading-[18px] text-red-600">{text}</Text>;
}
