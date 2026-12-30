import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Check, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import { actionError, ApiError, loadErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showDone } from '@/lib/done';
import { formatDate, formatPeso } from '@/lib/format';
import { offlineAction } from '@/lib/no-internet';
import type { AnnounceableProduct, TellTopBuyersData } from '@/lib/types';
import { useUnsavedChanges } from '@/lib/unsaved-changes';

const NAVY = '#0b1f4d';
const AMBER = '#b45309';
const RED = '#dc2626';

/** The note's limit, as on the website (TopBuyers::NOTE_MAX). */
const NOTE_MAX = 120;

/** "at ₱1,200.00", "from ₱550.00", or nothing when the product has no price. */
function priceWords(product: AnnounceableProduct): string {
    if (product.price_from_centavos === null) {
        return '';
    }

    return product.price_from_centavos === product.price_to_centavos
        ? ` at ${formatPeso(product.price_from_centavos)}`
        : ` from ${formatPeso(product.price_from_centavos)}`;
}

/** "₱1,200.00", or "from ₱550.00" when the sizes cost differently. */
function priceShort(product: AnnounceableProduct): string | null {
    if (product.price_from_centavos === null) {
        return null;
    }

    return product.price_from_centavos === product.price_to_centavos
        ? formatPeso(product.price_from_centavos)
        : `from ${formatPeso(product.price_from_centavos)}`;
}

/**
 * Tell Top Buyers on the Specialist's phone (31 Dec 2026, the user's pick B):
 * the website's product announcement in two steps. Step 1 chooses a product
 * in stock (the latest to arrive first, with search); step 2 chooses the top
 * 10 / 20 / 50 buyers of the last 3 months, a short note, and shows what
 * they will see. Send tells them (a notice and a phone notification), at
 * most once a day per product, then the Dashboard shows the done box.
 * Buttons have words only and no small lines under the choices (user's
 * words, 31 Dec 2026).
 */
export default function TellTopBuyersScreen() {
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [data, setData] = useState<TellTopBuyersData | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [step, setStep] = useState<1 | 2>(1);
    const [search, setSearch] = useState('');
    const [productId, setProductId] = useState<number | null>(null);
    const [top, setTop] = useState<number>(10);
    const [note, setNote] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    // The plain line above the button: amber when something is missing, red when refused.
    const [line, setLine] = useState<{ text: string; color: string } | null>(null);
    const list = useRef<ScrollView>(null);

    const load = useCallback(
        () =>
            request<TellTopBuyersData>('/specialist/product-announcements')
                .then((answer) => {
                    setData(answer);
                    setTop((current) => (answer.sizes.includes(current) ? current : (answer.sizes[0] ?? 10)));
                    setLoadError(null);
                })
                .catch((caught) => setLoadError(loadErrorMessage(caught, 'The products could not be loaded.'))),
        [request],
    );

    useEffect(() => {
        void load();
    }, [load]);

    useUnsavedChanges((productId !== null || note.trim() !== '') && !sending && !sent);

    // Sent: back to the Dashboard, where the done box shows.
    useEffect(() => {
        if (sent) {
            if (router.canGoBack()) {
                router.back();
            } else {
                router.replace('/todo');
            }
        }
    }, [sent]);

    const products = data?.products ?? [];
    const chosen = products.find((product) => product.product_id === productId) ?? null;
    const typed = search.trim().toLowerCase();
    const shown = useMemo(
        () => (typed === '' ? products : products.filter((product) => product.product_name.toLowerCase().includes(typed))),
        [products, typed],
    );
    const buyersCount = data?.buyers_count ?? 0;
    const recipients = Math.min(top, buyersCount);

    const next = (): void => {
        if (chosen === null) {
            setLine({ text: 'Choose the product to announce.', color: AMBER });

            return;
        }

        setLine(null);
        setStep(2);
    };

    const send = async (): Promise<void> => {
        if (chosen === null) {
            return;
        }

        setSending(true);
        setLine(null);

        try {
            const answer = await request<{ message: string }>('/specialist/product-announcements', {
                method: 'POST',
                body: { product_id: chosen.product_id, top, note: note.trim() === '' ? null : note.trim() },
            });
            showDone(answer.message);
            setSent(true);
        } catch (caught) {
            if (offlineAction(caught, send)) {
                return;
            }

            const errors = caught instanceof ApiError ? caught.fieldErrors : {};
            setLine({
                text: errors.product_id ?? errors.top ?? errors.note ?? actionError(caught, 'The announcement could not be sent. Try again.'),
                color: RED,
            });
        } finally {
            setSending(false);
        }
    };

    const back = (): void => (router.canGoBack() ? router.back() : router.replace('/todo'));

    return (
        <KeyboardAvoidingView className="flex-1 bg-page" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <StatusBar style="light" />
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-3.5">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={back}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <View className="min-w-0 flex-1">
                        <Text className="font-sans-bold text-xl text-white">Tell Top Buyers</Text>
                        <Text className="font-sans text-[14px] text-slate-300">
                            {step === 1 ? 'Step 1 of 2 · choose a product' : 'Step 2 of 2 · who and what'}
                        </Text>
                    </View>
                </View>
                {step === 1 && data !== null && products.length > 0 && (
                    <View className="mt-3 h-12 flex-row items-center gap-2.5 rounded-xl bg-white px-3.5">
                        <Search size={19} color="#94a3b8" />
                        <TextInput
                            value={search}
                            onChangeText={setSearch}
                            placeholder="Search products"
                            placeholderTextColor="#94a3b8"
                            autoCorrect={false}
                            returnKeyType="search"
                            maxLength={60}
                            accessibilityLabel="Search products"
                            className="h-11 flex-1 font-sans text-[16px] text-slate-900"
                        />
                        {search !== '' && (
                            <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10}>
                                <X size={18} color="#64748b" />
                            </Pressable>
                        )}
                    </View>
                )}
            </View>

            {data === null ? (
                loadError ? (
                    <LoadError message={loadError} onRetry={load} />
                ) : (
                    <View className="p-3.5">
                        <SkeletonCards />
                    </View>
                )
            ) : step === 1 ? (
                <>
                    <ScrollView ref={list} className="flex-1" contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 9 }} keyboardShouldPersistTaps="handled">
                        {products.length === 0 ? (
                            <EmptyBox title="No product is in stock" text="Only products in stock can be announced." />
                        ) : shown.length === 0 ? (
                            <EmptyBox title={`No product matches “${search.trim()}”`} text="Only products in stock can be announced.">
                                <Pressable
                                    onPress={() => setSearch('')}
                                    accessibilityRole="button"
                                    className="mt-3.5 h-11 items-center justify-center self-center rounded-xl border border-slate-200 bg-white px-5 active:bg-slate-50"
                                >
                                    <Text className="font-sans-bold text-[15px] text-slate-700">Clear search</Text>
                                </Pressable>
                            </EmptyBox>
                        ) : (
                            <>
                                <Text className="px-0.5 font-sans-bold text-[12.5px] uppercase tracking-wide text-slate-500">
                                    {typed === ''
                                        ? `In stock · ${products.length.toLocaleString('en-PH')} · latest first`
                                        : `${shown.length.toLocaleString('en-PH')} ${shown.length === 1 ? 'product' : 'products'}`}
                                </Text>
                                <View className="overflow-hidden rounded-[18px] border border-slate-200 bg-white">
                                    {shown.map((product, index) => (
                                        <ProductRow
                                            key={product.product_id}
                                            product={product}
                                            first={index === 0}
                                            picked={product.product_id === productId}
                                            onPress={() => {
                                                setProductId(product.product_id);
                                                setLine(null);
                                            }}
                                        />
                                    ))}
                                </View>
                            </>
                        )}
                    </ScrollView>
                    <Footer insetBottom={insets.bottom} line={line}>
                        <MainButton label="Next" enabled={products.length > 0} busy={false} onPress={next} />
                    </Footer>
                </>
            ) : (
                <>
                    <ScrollView className="flex-1" contentContainerStyle={{ padding: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
                        <View className="flex-row items-center gap-3 rounded-[18px] border border-slate-200 bg-white px-3.5 py-3">
                            <View className="min-w-0 flex-1">
                                <Text className="font-sans-bold text-[12.5px] text-slate-500">Product</Text>
                                <Text className="font-sans-bold text-[16px] text-slate-900">
                                    {chosen?.product_name}
                                    {chosen && priceShort(chosen) ? ` · ${priceShort(chosen)}` : ''}
                                </Text>
                            </View>
                            <Pressable
                                onPress={() => {
                                    setStep(1);
                                    setLine(null);
                                }}
                                disabled={sending}
                                accessibilityRole="button"
                                accessibilityLabel="Change the product"
                                className="h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 active:bg-slate-50"
                            >
                                <Text className="font-sans-bold text-[14.5px] text-slate-700">Change</Text>
                            </Pressable>
                        </View>

                        <Text className="mb-1.5 mt-4 font-sans-bold text-[14.5px] text-slate-700">Tell</Text>
                        <View className="flex-row gap-2">
                            {data.sizes.map((size) => {
                                const on = size === top;

                                return (
                                    <Pressable
                                        key={size}
                                        onPress={() => {
                                            setTop(size);
                                            setLine(null);
                                        }}
                                        disabled={sending}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected: on }}
                                        className={`will-change-pressable h-12 flex-1 items-center justify-center rounded-xl ${on ? '' : 'border border-slate-200 bg-white active:bg-slate-50'}`}
                                        style={on ? { backgroundColor: NAVY } : undefined}
                                    >
                                        <Text className={`font-sans-bold text-[15.5px] ${on ? 'text-white' : 'text-slate-600'}`}>Top {size}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Text className="mb-1.5 mt-4 font-sans-bold text-[14.5px] text-slate-700">Note (optional)</Text>
                        <TextInput
                            value={note}
                            onChangeText={(value) => {
                                setNote(value);
                                setLine(null);
                            }}
                            editable={!sending}
                            maxLength={NOTE_MAX}
                            placeholder="e.g. Limited stock."
                            placeholderTextColor="#94a3b8"
                            accessibilityLabel="Note (optional)"
                            className="h-12 rounded-xl border border-slate-300 bg-white px-3.5 font-sans text-[16px] text-slate-900"
                        />

                        <View className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                            <Text className="font-sans-bold text-[13px] text-slate-500">What they will see</Text>
                            <Text className="mt-0.5 font-sans-bold text-[15.5px] text-slate-900">New in the store: {chosen?.product_name}</Text>
                            <Text className="font-sans text-[14.5px] leading-5 text-slate-600">
                                It is in stock now{chosen ? priceWords(chosen) : ''}.{note.trim() ? ` ${note.trim()}` : ''}
                            </Text>
                        </View>
                    </ScrollView>
                    <Footer
                        insetBottom={insets.bottom}
                        line={
                            line ??
                            (buyersCount === 0 ? { text: 'No one has bought anything in the last 3 months, so there is no one to tell yet.', color: AMBER } : null)
                        }
                    >
                        <MainButton
                            label={sending ? 'Sending…' : `Send to ${recipients} ${recipients === 1 ? 'buyer' : 'buyers'}`}
                            enabled={buyersCount > 0}
                            busy={sending}
                            onPress={() => void send()}
                        />
                    </Footer>
                </>
            )}
        </KeyboardAvoidingView>
    );
}

/** A product to choose: its name, when it arrived, its price, and when it was last announced. */
function ProductRow({ product, first, picked, onPress }: { product: AnnounceableProduct; first: boolean; picked: boolean; onPress: () => void }) {
    const details = [
        product.arrived_on ? `Arrived ${formatDate(product.arrived_on)}` : 'In stock',
        priceShort(product),
        product.announced_at ? `Announced ${formatDate(product.announced_at.slice(0, 10))}` : null,
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="radio"
            accessibilityState={{ selected: picked }}
            accessibilityLabel={`${product.product_name}, ${details}`}
            className={`will-change-pressable flex-row items-center gap-3 px-3.5 py-3 ${first ? '' : 'border-t border-slate-100'} ${picked ? 'bg-indigo-50' : 'active:bg-slate-50'}`}
        >
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[15.5px] text-slate-900">{product.product_name}</Text>
                <Text className="font-sans text-[13.5px] text-slate-500">{details}</Text>
            </View>
            {picked ? (
                <View className="h-[26px] w-[26px] items-center justify-center rounded-full" style={{ backgroundColor: NAVY }}>
                    <Check size={16} color="#ffffff" strokeWidth={3} />
                </View>
            ) : (
                <View className="h-6 w-6 rounded-full border-2 border-slate-300" />
            )}
        </Pressable>
    );
}

function EmptyBox({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
    return (
        <View className="rounded-[18px] border border-slate-200 bg-white px-5 py-6">
            <Text className="text-center font-sans-bold text-[16px] text-slate-900">{title}</Text>
            <Text className="mt-1 text-center font-sans text-[14px] text-slate-500">{text}</Text>
            {children}
        </View>
    );
}

/** The white bottom: the plain line above the button (centered, no box), then the button. */
function Footer({ insetBottom, line, children }: { insetBottom: number; line: { text: string; color: string } | null; children: ReactNode }) {
    return (
        <View className="gap-2.5 bg-white px-4 pt-3" style={{ paddingBottom: insetBottom + 12 }}>
            {line && (
                <Text accessibilityRole="alert" className="text-center font-sans-bold text-[15px] leading-[21px]" style={{ color: line.color }}>
                    {line.text}
                </Text>
            )}
            {children}
        </View>
    );
}

/** The navy button: words only (Sending… while it waits). */
function MainButton({ label, enabled, busy, onPress }: { label: string; enabled: boolean; busy: boolean; onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            disabled={!enabled || busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !enabled || busy, busy }}
            className="h-[54px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
            style={{ backgroundColor: NAVY, opacity: enabled && !busy ? 1 : 0.6 }}
        >
            <Text className="font-sans-bold text-[16.5px] text-white">{label}</Text>
        </Pressable>
    );
}
