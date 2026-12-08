<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('leave_balances', function (Blueprint $table) {
            $table->foreignId('leave_period_id')
                ->nullable()
                ->after('id')
                ->constrained('leave_periods')
                ->cascadeOnDelete();

            $table->unique(['leave_period_id', 'user_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('leave_balances', function (Blueprint $table) {
            $table->dropUnique(['leave_period_id', 'user_id']);
            $table->dropConstrainedForeignId('leave_period_id');
        });
    }
};
