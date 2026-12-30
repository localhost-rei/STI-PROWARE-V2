import type { LucideIcon } from 'lucide-react';
import { Ban, Banknote, ReceiptText, Smartphone } from 'lucide-react';
import { Cards, FigureCard } from '@/components/new-look';
import { formatPeso } from '@/lib/format';
import type { PaymentFilters, PaymentTotals } from '@/types';

export type PaymentCard = 'total' | 'cash' | 'gcash' | 'void';

/** A card's amount: of the whole period, or of one day or month. */
type Amounts = Pick<
    PaymentTotals,
    'total_centavos' | 'cash_centavos' | 'gcash_centavos' | 'void_centavos'
>;

/**
 * The four totals of Payment History and Collection Report, each with the
 * payments it keeps (a method, and Paid or Voided).
 */
export const paymentCards: Record<
    PaymentCard,
    {
        label: string;
        icon: LucideIcon;
        filter: Pick<PaymentFilters, 'method' | 'status'>;
        amount: (totals: Amounts) => number;
    }
> = {
    total: {
        label: 'Total collected',
        icon: ReceiptText,
        filter: { method: '', status: '' },
        amount: (totals) => totals.total_centavos,
    },
    cash: {
        label: 'Cash',
        icon: Banknote,
        filter: { method: 'cash', status: 'paid' },
        amount: (totals) => totals.cash_centavos,
    },
    gcash: {
        label: 'GCash',
        icon: Smartphone,
        filter: { method: 'gcash', status: 'paid' },
        amount: (totals) => totals.gcash_centavos,
    },
    void: {
        label: 'Voided',
        icon: Ban,
        filter: { method: '', status: 'void' },
        amount: (totals) => totals.void_centavos,
    },
};

/** The card the filters in the address stand for, if any. */
export function chosenPaymentCard(filters: PaymentFilters): PaymentCard | null {
    return (
        (Object.keys(paymentCards) as PaymentCard[]).find(
            (card) =>
                paymentCards[card].filter.method === filters.method &&
                paymentCards[card].filter.status === filters.status,
        ) ?? null
    );
}

/**
 * The four cards: clicking one keeps only its payments on the page; clicking
 * the chosen one again shows them all.
 */
export default function PaymentCards({
    totals,
    chosen,
    onChoose,
}: {
    totals: PaymentTotals;
    chosen: PaymentCard | null;
    onChoose: (filter: Pick<PaymentFilters, 'method' | 'status'>) => void;
}) {
    return (
        <Cards>
            {(Object.keys(paymentCards) as PaymentCard[]).map((card) => {
                const { label, icon, amount } = paymentCards[card];
                const active = chosen === card;

                return (
                    <FigureCard
                        key={card}
                        label={label}
                        value={formatPeso(amount(totals))}
                        icon={icon}
                        active={active}
                        testId={`card-${card}`}
                        onClick={() =>
                            onChoose(
                                paymentCards[active ? 'total' : card].filter,
                            )
                        }
                    />
                );
            })}
        </Cards>
    );
}
