import { Megaphone } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The Store Notice as buyers see it (13 Dec 2026): a navy line at the top of
 * the store, with the message written in Maintenance.
 */
export default function StoreNoticeBar({
    message,
    faded = false,
    className,
}: {
    message: string;
    /** Only an example of where the message goes. */
    faded?: boolean;
    className?: string;
}) {
    return (
        <div
            role="status"
            data-test="store-notice-bar"
            className={cn(
                'flex items-start gap-2 bg-[#0b1f4d] px-3.5 py-2.5 text-[13px] leading-5 text-white',
                faded && 'text-white/60',
                className,
            )}
        >
            <Megaphone size={15} className="mt-0.5 shrink-0 text-[#FFD400]" />
            <span className="min-w-0 break-words">{message}</span>
        </div>
    );
}
