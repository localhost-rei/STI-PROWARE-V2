<?php

namespace App\Services\Shop;

use App\Models\Setting;
use App\Models\User;
use Carbon\CarbonImmutable;

/**
 * The Store Notice (13 Dec 2026): a short message the Specialist writes in
 * Maintenance, shown at the top of the store for every buyer, only from its
 * first day to its last (e.g. "The PROWARE office is closed Dec 24 to Jan 2.").
 *
 * @phpstan-type Notice array{message: string, from: string, until: string}
 */
final class StoreNotice
{
    public const MAX_LENGTH = 200;

    private const MESSAGE = 'store_notice_message';

    private const FROM = 'store_notice_from';

    private const UNTIL = 'store_notice_until';

    /**
     * The notice written, whether it shows now or not.
     *
     * @return Notice|null
     */
    public static function current(): ?array
    {
        $values = Setting::query()->whereIn('key', [self::MESSAGE, self::FROM, self::UNTIL])->pluck('value', 'key');
        $message = trim((string) ($values[self::MESSAGE] ?? ''));

        if ($message === '' || empty($values[self::FROM]) || empty($values[self::UNTIL])) {
            return null;
        }

        return ['message' => $message, 'from' => (string) $values[self::FROM], 'until' => (string) $values[self::UNTIL]];
    }

    /**
     * "showing", "waiting" (its first day is still to come) or "ended".
     */
    public static function status(array $notice): string
    {
        $today = CarbonImmutable::today()->toDateString();

        return match (true) {
            $notice['until'] < $today => 'ended',
            $notice['from'] > $today => 'waiting',
            default => 'showing',
        };
    }

    /**
     * The message buyers see now, or null.
     */
    public static function showingNow(): ?string
    {
        $notice = self::current();

        return $notice !== null && self::status($notice) === 'showing' ? $notice['message'] : null;
    }

    public static function put(string $message, string $from, string $until, User $by): void
    {
        Setting::put(self::MESSAGE, $message, $by);
        Setting::put(self::FROM, $from, $by);
        Setting::put(self::UNTIL, $until, $by);
    }

    public static function remove(): void
    {
        Setting::query()->whereIn('key', [self::MESSAGE, self::FROM, self::UNTIL])->delete();
    }

    /**
     * For Change History: the message with its dates, e.g.
     * "The office is closed. (Dec 20, 2026 to Jan 4, 2027)".
     *
     * @param  Notice|null  $notice
     */
    public static function describe(?array $notice): ?string
    {
        if ($notice === null) {
            return null;
        }

        $day = fn (string $date): string => CarbonImmutable::parse($date)->format('M j, Y');

        return "{$notice['message']} ({$day($notice['from'])} to {$day($notice['until'])})";
    }
}
