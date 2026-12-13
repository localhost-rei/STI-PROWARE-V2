<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Change History (13 Dec 2026): every change made in Maintenance, with
     * who made it and the value before and after. Rows are never edited.
     */
    public function up(): void
    {
        Schema::create('maintenance_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('subject', 160);
            $table->text('before')->nullable();
            $table->text('after');
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('maintenance_changes');
    }
};
