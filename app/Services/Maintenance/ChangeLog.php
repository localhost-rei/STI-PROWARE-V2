<?php

namespace App\Services\Maintenance;

use App\Models\MaintenanceChange;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Change History (13 Dec 2026): every change made in Maintenance (the
 * System Settings, the Purchase Limit Exceptions and the Store Notice),
 * newest first. A save that changes nothing is not written down.
 *
 * @phpstan-type ChangeRow array{id: int, at: string, by: string|null, subject: string, before: string|null, after: string}
 */
final class ChangeLog
{
    public const PER_PAGE = 20;

    public static function record(User $by, string $subject, ?string $before, string $after): void
    {
        if ($before === $after) {
            return;
        }

        MaintenanceChange::query()->create([
            'user_id' => $by->id,
            'subject' => $subject,
            'before' => $before,
            'after' => $after,
        ]);
    }

    /**
     * "1 piece", "1,000 pieces".
     *
     * @param  array{0: string, 1: string}  $unit
     */
    public static function counted(int $count, array $unit): string
    {
        return number_format($count).' '.($count === 1 ? $unit[0] : $unit[1]);
    }

    /**
     * The changes, newest first, searched by what was changed, the values
     * or who changed it.
     *
     * @return LengthAwarePaginator<int, ChangeRow>
     */
    public static function list(?string $search): LengthAwarePaginator
    {
        return MaintenanceChange::query()
            ->with('user:id,name')
            ->when($search, fn (Builder $query, string $text) => $query->where(fn (Builder $matching) => $matching
                ->whereLike('subject', "%{$text}%")
                ->orWhereLike('before', "%{$text}%")
                ->orWhereLike('after', "%{$text}%")
                ->orWhereHas('user', fn (Builder $user) => $user->whereLike('name', "%{$text}%")->orWhereLike('email', "%{$text}%"))))
            ->latest('created_at')
            ->latest('id')
            ->paginate(self::PER_PAGE)
            ->withQueryString()
            ->through(fn (MaintenanceChange $change): array => [
                'id' => $change->id,
                'at' => $change->created_at->toIso8601String(),
                'by' => $change->user?->name,
                'subject' => $change->subject,
                'before' => $change->before,
                'after' => $change->after,
            ]);
    }
}
