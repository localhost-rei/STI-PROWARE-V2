<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\MaintenanceChangeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One change made in Maintenance (Change History, 13 Dec 2026): what was
 * changed, by whom, and the value before and after. Never edited.
 *
 * @property int $id
 * @property int|null $user_id
 * @property string $subject
 * @property string|null $before
 * @property string $after
 * @property CarbonImmutable $created_at
 * @property-read User|null $user
 */
#[Fillable(['user_id', 'subject', 'before', 'after'])]
class MaintenanceChange extends Model
{
    /** @use HasFactory<MaintenanceChangeFactory> */
    use HasFactory;

    public const UPDATED_AT = null;

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
