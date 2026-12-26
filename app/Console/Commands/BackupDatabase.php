<?php

namespace App\Console\Commands;

use App\Services\DatabaseBackupService;
use Illuminate\Console\Command;

class BackupDatabase extends Command
{
    protected $signature = 'backups:database';

    protected $description = 'Create a pure-PHP SQL database backup in storage/app/backups and keep the latest 14 backups.';

    public function handle(): int
    {
        $backup = DatabaseBackupService::create();
        $sizeKb = number_format($backup['size'] / 1024, 1);

        $this->info("Created backup {$backup['filename']} ({$sizeKb} KB).");

        return self::SUCCESS;
    }
}
