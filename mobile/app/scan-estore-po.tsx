import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
    ArrowLeft,
    Check,
    CircleAlert,
    CircleCheck,
    CircleX,
    Pencil,
    type LucideIcon,
} from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { actionError, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { showDone } from "@/lib/done";
import { formatDate, formatPeso } from "@/lib/format";
import { offlineAction } from "@/lib/no-internet";
import type { ScannedEstoreOrder } from "@/lib/types";
import { useUnsavedChanges } from "@/lib/unsaved-changes";

const NAVY = "#0b1f4d";
const AMBER = "#b45309";
const RED = "#dc2626";
const GREY = "#334155";

type Item = ScannedEstoreOrder["scan"]["items"][number];

const pcs = (count: number): string =>
    `${count.toLocaleString("en-PH")} ${count === 1 ? "pc" : "pcs"}`;

/** "Dec 29, 2026 9:40 AM", or the date alone when the email has no time. */
function dateOrdered(date: string | null, time: string | null): string {
    if (!date) {
        return "—";
    }

    if (!time) {
        return formatDate(date);
    }

    const [hours, minutes] = time.split(":").map(Number);

    return `${formatDate(date)} ${((hours + 11) % 12) + 1}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

/** The website's long "cannot be read" reasons, shortened for the phone (user's pick, 29 Dec 2026). */
function shortReason(message: string): string {
    if (message.startsWith("PROWARE could not find the item table")) {
        return "The item table was not found. Copy the whole email again.";
    }

    if (message.includes("has no tabs between its column names")) {
        return "The columns of the item table could not be told apart. Copy the whole email again.";
    }

    return message;
}

/**
 * Scan eStore PO on the Specialist's phone (29 Dec 2026, the user's pick: B's
 * paste page, then A's one-page order). The order details email is pasted
 * and Scan reads it with the website's scanner; the same page then shows the
 * order (the paste box shrinks to "Email pasted · Edit"), the website's
 * checks (Everything adds up, Check N things with "Must fix", Already
 * uploaded, Already waiting on another order) and Save Purchase Order. Save
 * works only when the website would save: no "Must fix", not already in
 * PROWARE, and "I checked the warnings above" ticked when there are warnings.
 * Once saved, Stock In opens, where the order waits for delivery.
 */
export default function ScanEstorePoScreen() {
    const insets = useSafeAreaInsets();
    const { request } = useAuth();
    const [text, setText] = useState("");
    const [result, setResult] = useState<ScannedEstoreOrder | null>(null);
    const [scannedText, setScannedText] = useState("");
    const [ticked, setTicked] = useState(false);
    const [busy, setBusy] = useState<"scan" | "save" | null>(null);
    const [scanError, setScanError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const scroll = useRef<ScrollView>(null);

    useUnsavedChanges(text.trim() !== "" && busy === null && !saved);

    // Saved: Stock In, where the order waits for delivery.
    useEffect(() => {
        if (saved) {
            router.replace("/staff-deliveries");
        }
    }, [saved]);

    const empty = text.trim() === "";

    const scan = async (): Promise<void> => {
        setBusy("scan");
        setScanError(null);

        try {
            const read = await request<ScannedEstoreOrder>(
                "/specialist/purchase-orders/scan",
                { method: "POST", body: { email_text: text } },
            );
            setResult(read);
            setScannedText(text);
            setTicked(false);
            setSaveError(null);
            scroll.current?.scrollTo({ y: 0, animated: false });
        } catch (caught) {
            if (offlineAction(caught, scan)) {
                return;
            }

            const reason =
                caught instanceof ApiError
                    ? caught.fieldErrors.email_text
                    : undefined;
            setScanError(
                reason
                    ? shortReason(reason)
                    : actionError(
                          caught,
                          "The email could not be scanned. Try again.",
                      ),
            );
        } finally {
            setBusy(null);
        }
    };

    const save = async (): Promise<void> => {
        setBusy("save");
        setSaveError(null);

        try {
            const done = await request<{ message: string }>(
                "/specialist/purchase-orders",
                {
                    method: "POST",
                    body: { email_text: scannedText, warnings_checked: ticked },
                },
            );
            showDone(done.message);
            setSaved(true);
        } catch (caught) {
            if (offlineAction(caught, save)) {
                return;
            }

            const errors = caught instanceof ApiError ? caught.fieldErrors : {};
            const reason =
                errors.save ?? errors.warnings_checked ?? errors.email_text;
            setSaveError(
                reason
                    ? shortReason(reason)
                    : actionError(
                          caught,
                          "The order could not be saved. Try again.",
                      ),
            );
        } finally {
            setBusy(null);
        }
    };

    /** Edit: back to the paste box, with the email as it was. */
    const edit = (): void => {
        setResult(null);
        setSaveError(null);
        setScanError(null);
    };

    return (
        <KeyboardAvoidingView
            className="flex-1 bg-page"
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <StatusBar style="light" />
            <View
                style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }}
                className="px-4 pb-3.5"
            >
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() =>
                            router.canGoBack()
                                ? router.back()
                                : router.replace("/todo")
                        }
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: "rgba(255,255,255,0.12)" }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <Text className="flex-1 font-sans-bold text-xl text-white">
                        Scan eStore PO
                    </Text>
                </View>
            </View>

            {result === null ? (
                <>
                    <ScrollView
                        className="flex-1"
                        contentContainerStyle={{
                            padding: 14,
                            paddingBottom: 24,
                            gap: 10,
                        }}
                        keyboardShouldPersistTaps="handled"
                    >
                        <Text className="px-0.5 font-sans-semibold text-[15px] leading-[21px] text-slate-700">
                            Copy the whole order email from the eStore and paste
                            it here.
                        </Text>
                        <TextInput
                            value={text}
                            onChangeText={(value) => {
                                setText(value);
                                setScanError(null);
                            }}
                            multiline
                            editable={busy === null}
                            placeholder="Paste the order email here"
                            placeholderTextColor="#94a3b8"
                            autoCorrect={false}
                            autoCapitalize="none"
                            accessibilityLabel="The order email from the eStore"
                            className="min-h-[330px] rounded-2xl bg-white px-3.5 py-3 font-sans text-[14.5px] leading-[21px] text-slate-900"
                            style={{
                                textAlignVertical: "top",
                                borderWidth: scanError ? 2 : 1,
                                borderColor: scanError ? RED : "#e2e8f0",
                            }}
                        />
                    </ScrollView>
                    <Footer
                        insetBottom={insets.bottom}
                        line={
                            scanError
                                ? { text: scanError, color: RED }
                                : empty
                                  ? {
                                        text: "Paste the order email first.",
                                        color: AMBER,
                                    }
                                  : null
                        }
                    >
                        <MainButton
                            label={busy === "scan" ? "Scanning..." : "Scan"}
                            enabled={!empty}
                            busy={busy === "scan"}
                            onPress={() => void scan()}
                        />
                    </Footer>
                </>
            ) : (
                <OrderView
                    result={result}
                    ticked={ticked}
                    onTick={() => {
                        setTicked((current) => !current);
                        setSaveError(null);
                    }}
                    busy={busy === "save"}
                    saveError={saveError}
                    insetBottom={insets.bottom}
                    scroll={scroll}
                    onEdit={edit}
                    onSave={() => void save()}
                />
            )}
        </KeyboardAvoidingView>
    );
}

/** The scanned order on the same page: the email row, the order, its checks, the items, then Save. */
function OrderView({
    result,
    ticked,
    onTick,
    busy,
    saveError,
    insetBottom,
    scroll,
    onEdit,
    onSave,
}: {
    result: ScannedEstoreOrder;
    ticked: boolean;
    onTick: () => void;
    busy: boolean;
    saveError: string | null;
    insetBottom: number;
    scroll: React.RefObject<ScrollView | null>;
    onEdit: () => void;
    onSave: () => void;
}) {
    const { scan, duplicate, already_waiting: alreadyWaiting } = result;
    const mustFix = scan.warnings.filter((warning) => warning.blocking).length;
    const warningRows = new Set(scan.warnings.map((warning) => warning.row));
    const pieces = scan.items.reduce(
        (sum, item) => sum + (item.quantity_ordered ?? 0),
        0,
    );
    const counted = `${scan.items.length} ${scan.items.length === 1 ? "item" : "items"} · ${pcs(pieces)} ordered`;
    const blockedLine = duplicate
        ? "This order is already in PROWARE."
        : mustFix > 0
          ? "Press Edit, fix the email, then Scan again."
          : null;
    const needsTick = blockedLine === null && scan.warnings.length > 0;
    const canSave = blockedLine === null && (!needsTick || ticked);

    const line: { text: string; color: string } | null = saveError
        ? { text: saveError, color: RED }
        : blockedLine
          ? { text: blockedLine, color: RED }
          : needsTick
            ? ticked
                ? null
                : { text: "Tick the box first.", color: AMBER }
            : { text: counted, color: GREY };

    return (
        <>
            <ScrollView
                ref={scroll}
                className="flex-1"
                contentContainerStyle={{
                    padding: 14,
                    paddingBottom: 24,
                    gap: 8,
                }}
            >
                <View className="flex-row items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <Text className="flex-1 font-sans-bold text-[15px] text-slate-700">
                        Email pasted
                    </Text>
                    <Pressable
                        onPress={onEdit}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityLabel="Edit the email"
                        className="h-[38px] flex-row items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 active:bg-slate-50"
                    >
                        <Pencil size={16} color={GREY} />
                        <Text className="font-sans-bold text-[14.5px] text-slate-700">
                            Edit
                        </Text>
                    </Pressable>
                </View>

                <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <Text className="px-3.5 pt-3 font-sans-bold text-[19px] text-slate-900">
                        {scan.order_number
                            ? `Order #${scan.order_number}`
                            : "Order # not found"}
                    </Text>
                    <Text className="px-3.5 pb-1.5 font-sans text-[14px] text-slate-500">
                        {duplicate
                            ? "It is already in PROWARE."
                            : "Not saved yet."}
                    </Text>
                    <DetailLine label="School" value={scan.school} />
                    <DetailLine label="Ordered By" value={scan.ordered_by} />
                    <DetailLine
                        label="Date Ordered"
                        value={dateOrdered(
                            scan.date_ordered,
                            scan.time_ordered,
                        )}
                    />
                    <DetailLine label="Category" value={scan.category} />
                    <DetailLine
                        label="Total Amount"
                        value={
                            scan.total_amount_centavos === null
                                ? null
                                : formatPeso(scan.total_amount_centavos)
                        }
                    />
                </View>

                {duplicate && (
                    <Notice tone="red" title="Already uploaded">
                        Order #{scan.order_number} was uploaded on{" "}
                        {dateOrderedFromIso(duplicate.uploaded_at)} by{" "}
                        {duplicate.uploaded_by}, so it cannot be saved again.
                    </Notice>
                )}
                {scan.warnings.length === 0 ? (
                    !duplicate && (
                        <Notice tone="green" title="Everything adds up." />
                    )
                ) : (
                    <Notice
                        tone={mustFix > 0 ? "red" : "amber"}
                        title={`Check ${scan.warnings.length} ${scan.warnings.length === 1 ? "thing" : "things"}`}
                    >
                        {[...scan.warnings]
                            .sort(
                                (a, b) =>
                                    Number(b.blocking) - Number(a.blocking),
                            )
                            .map((warning, index) => (
                                <Text key={index}>
                                    {warning.blocking && (
                                        <Text className="font-sans-bold text-red-700">
                                            Must fix ·{" "}
                                        </Text>
                                    )}
                                    {warning.row !== null &&
                                        `Row ${warning.row}: `}
                                    {warning.message}
                                    {index < scan.warnings.length - 1
                                        ? "\n"
                                        : ""}
                                </Text>
                            ))}
                    </Notice>
                )}
                {!duplicate && alreadyWaiting.length > 0 && (
                    <Notice
                        tone="amber"
                        title={
                            alreadyWaiting.length === 1
                                ? "Already waiting on another order"
                                : "Already waiting on other orders"
                        }
                    >
                        {alreadyWaiting.map((item, index) => (
                            <Text
                                key={`${item.item_code}-${item.order_number}`}
                            >
                                <Text className="font-sans-bold">
                                    {item.item_code}
                                </Text>{" "}
                                {item.description} is already waiting on Order #
                                {item.order_number ?? "—"} (
                                {item.remaining.toLocaleString("en-PH")} not
                                arrived yet).{"\n"}
                                {index === alreadyWaiting.length - 1
                                    ? "You can still save this order if you are ordering more on purpose."
                                    : ""}
                            </Text>
                        ))}
                    </Notice>
                )}

                <Text className="px-0.5 pt-1 font-sans-bold text-[12.5px] tracking-wider text-slate-500">
                    {scan.items.length}{" "}
                    {scan.items.length === 1 ? "ITEM" : "ITEMS"}
                </Text>
                {scan.items.map((item) => (
                    <ItemCard
                        key={item.row_number}
                        item={item}
                        flagged={warningRows.has(item.row_number)}
                    />
                ))}
                {scan.total_amount_centavos !== null && (
                    <Text className="px-1 pt-1 text-right font-sans text-[15.5px] text-slate-500">
                        Total{" "}
                        <Text className="font-sans-bold text-slate-900">
                            {formatPeso(scan.total_amount_centavos)}
                        </Text>
                    </Text>
                )}
            </ScrollView>

            <Footer
                insetBottom={insetBottom}
                line={line}
                above={
                    needsTick && (
                        <Pressable
                            onPress={onTick}
                            disabled={busy}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: ticked }}
                            className="flex-row items-center justify-center gap-2.5 py-1 active:opacity-70"
                        >
                            <View
                                className="h-6 w-6 items-center justify-center rounded-[7px] border-2"
                                style={{
                                    borderColor: ticked ? NAVY : "#94a3b8",
                                    backgroundColor: ticked ? NAVY : "#ffffff",
                                }}
                            >
                                {ticked && (
                                    <Check
                                        size={16}
                                        color="#ffffff"
                                        strokeWidth={3}
                                    />
                                )}
                            </View>
                            <Text className="font-sans-bold text-[15px] text-slate-900">
                                I checked the warnings above
                            </Text>
                        </Pressable>
                    )
                }
            >
                <MainButton
                    label={busy ? "Saving..." : "Save Purchase Order"}
                    enabled={canSave}
                    busy={busy}
                    onPress={onSave}
                />
            </Footer>
        </>
    );
}

/** "Nov 19, 2026" from when the order was uploaded. */
function dateOrderedFromIso(value: string | null): string {
    return value ? formatDate(value) : "—";
}

function DetailLine({ label, value }: { label: string; value: string | null }) {
    return (
        <View className="flex-row justify-between gap-3 border-t border-slate-100 px-3.5 py-2.5">
            <Text className="font-sans text-[15px] text-slate-500">
                {label}
            </Text>
            <Text className="shrink text-right font-sans-bold text-[15px] text-slate-900">
                {value || "—"}
            </Text>
        </View>
    );
}

function ItemCard({ item, flagged }: { item: Item; flagged: boolean }) {
    return (
        <View
            className="flex-row items-center gap-2.5 rounded-2xl border px-3.5 py-2.5"
            style={{
                backgroundColor: flagged ? "#fffbeb" : "#ffffff",
                borderColor: flagged ? "#fde68a" : "#e2e8f0",
            }}
        >
            <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[15.5px] text-slate-900">
                    {item.item_code ?? "—"}
                </Text>
                <Text className="font-sans text-[14px] text-slate-600">
                    {item.description || "—"} ·{" "}
                    {formatPeso(item.unit_price_centavos)}
                </Text>
            </View>
            <View className="items-end">
                <Text className="font-sans-bold text-[16px] text-slate-900">
                    {item.quantity_ordered === null
                        ? "—"
                        : pcs(item.quantity_ordered)}
                </Text>
                <Text className="font-sans text-[13.5px] text-slate-500">
                    {formatPeso(item.amount_centavos)}
                </Text>
            </View>
        </View>
    );
}

const NOTICES: Record<
    "green" | "amber" | "red",
    { background: string; border: string; color: string; icon: LucideIcon }
> = {
    green: {
        background: "#ecfdf5",
        border: "#a7f3d0",
        color: "#047857",
        icon: CircleCheck,
    },
    amber: {
        background: "#fffbeb",
        border: "#fde68a",
        color: "#92400e",
        icon: CircleAlert,
    },
    red: {
        background: "#fef2f2",
        border: "#fecaca",
        color: "#991b1b",
        icon: CircleX,
    },
};

/** The website's notices: green good news, amber to check, red cannot save. */
function Notice({
    tone,
    title,
    children,
}: {
    tone: keyof typeof NOTICES;
    title: string;
    children?: ReactNode;
}) {
    const look = NOTICES[tone];
    const Icon = look.icon;

    return (
        <View
            accessibilityRole={tone === "green" ? undefined : "alert"}
            className="flex-row items-start gap-2.5 rounded-2xl border px-3 py-2.5"
            style={{
                backgroundColor: look.background,
                borderColor: look.border,
            }}
        >
            <Icon size={19} color={look.color} style={{ marginTop: 1 }} />
            <View className="min-w-0 flex-1">
                <Text
                    className="font-sans-bold text-[15px]"
                    style={{ color: look.color }}
                >
                    {title}
                </Text>
                {children ? (
                    <Text
                        className="font-sans text-[14.5px] leading-[20px]"
                        style={{ color: look.color }}
                    >
                        {children}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

/** The white bottom: the line above the button (plain, centered), then the button. */
function Footer({
    insetBottom,
    line,
    above,
    children,
}: {
    insetBottom: number;
    line: { text: string; color: string } | null;
    /** Above the line, e.g. the warnings tick box. */
    above?: ReactNode;
    children: ReactNode;
}) {
    return (
        <View
            className="gap-2.5 bg-white px-4 pt-3"
            style={{ paddingBottom: insetBottom + 12 }}
        >
            {above}
            {line && (
                <Text
                    accessibilityRole={
                        line.color === GREY ? undefined : "alert"
                    }
                    className="text-center font-sans-bold text-[15px]"
                    style={{ color: line.color }}
                >
                    {line.text}
                </Text>
            )}
            {children}
        </View>
    );
}

function MainButton({
    label,
    enabled,
    busy,
    onPress,
}: {
    label: string;
    enabled: boolean;
    busy: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            disabled={!enabled || busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !enabled || busy, busy }}
            className="h-[54px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-90"
            style={{
                backgroundColor: NAVY,
                opacity: enabled && !busy ? 1 : 0.4,
            }}
        >
            {busy && <ActivityIndicator color="#ffffff" />}
            <Text className="font-sans-bold text-[16.5px] text-white">
                {label}
            </Text>
        </Pressable>
    );
}
