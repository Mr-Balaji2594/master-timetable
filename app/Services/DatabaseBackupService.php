<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use PDO;

class DatabaseBackupService
{
    public const BACKUP_DIR = 'app/backups';
    public const MAX_BACKUPS = 14;

    public static function directory(): string
    {
        $path = storage_path(self::BACKUP_DIR);
        if (! File::isDirectory($path)) {
            File::makeDirectory($path, 0755, true);
        }

        return $path;
    }

    /**
     * Pure-PHP SQL backup (no shell_exec/mysqldump required, safe on shared cPanel hosting).
     *
     * @return array{filename: string, path: string, size: int}
     */
    public static function create(): array
    {
        $dir = self::directory();
        $connection = DB::connection();
        $driver = $connection->getDriverName();
        $pdo = $connection->getPdo();

        $timestamp = now()->format('Ymd_His');
        $filename = "backup_{$timestamp}.sql";
        $fullPath = $dir . DIRECTORY_SEPARATOR . $filename;

        $handle = fopen($fullPath, 'w');
        if ($handle === false) {
            throw new \RuntimeException('Unable to write backup file to storage/app/backups.');
        }

        try {
            fwrite($handle, "-- Master Timetable Database Backup\n");
            fwrite($handle, "-- Generated: " . now()->toIso8601String() . "\n");
            fwrite($handle, "-- Driver: {$driver}\n\n");

            if ($driver === 'mysql') {
                fwrite($handle, "SET FOREIGN_KEY_CHECKS=0;\n\n");
                $tables = $connection->select('SHOW TABLES');
                foreach ($tables as $row) {
                    $table = array_values((array) $row)[0] ?? null;
                    if (! is_string($table) || $table === '') {
                        continue;
                    }
                    $createRow = $connection->select("SHOW CREATE TABLE `{$table}`");
                    $createSql = $createRow[0]->{'Create Table'} ?? null;
                    if ($createSql) {
                        fwrite($handle, "DROP TABLE IF EXISTS `{$table}`;\n{$createSql};\n\n");
                    }
                    self::dumpTableRows($handle, $connection, $pdo, $table, '`');
                }
                fwrite($handle, "SET FOREIGN_KEY_CHECKS=1;\n");
            } elseif ($driver === 'sqlite') {
                $tables = $connection->select("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
                foreach ($tables as $row) {
                    $table = (string) ($row->name ?? '');
                    $createSql = (string) ($row->sql ?? '');
                    if ($table === '') {
                        continue;
                    }
                    fwrite($handle, "DROP TABLE IF EXISTS \"{$table}\";\n{$createSql};\n\n");
                    self::dumpTableRows($handle, $connection, $pdo, $table, '"');
                }
            } else {
                throw new \RuntimeException("Backup driver '{$driver}' is not supported.");
            }
        } finally {
            fclose($handle);
        }

        self::pruneOldBackups();

        return [
            'filename' => $filename,
            'path' => $fullPath,
            'size' => (int) filesize($fullPath),
        ];
    }

    private static function dumpTableRows($handle, $connection, PDO $pdo, string $table, string $quote): void
    {
        $chunkSize = 200;
        $offset = 0;

        while (true) {
            $rows = $connection->table($table)->offset($offset)->limit($chunkSize)->get();
            if ($rows->isEmpty()) {
                break;
            }

            foreach ($rows as $row) {
                $arr = (array) $row;
                $cols = implode(', ', array_map(fn ($c) => $quote . $c . $quote, array_keys($arr)));
                $vals = implode(', ', array_map(function ($v) use ($pdo) {
                    if ($v === null) {
                        return 'NULL';
                    }
                    if (is_bool($v)) {
                        return $v ? '1' : '0';
                    }
                    if (is_int($v) || is_float($v)) {
                        return (string) $v;
                    }

                    return $pdo->quote((string) $v);
                }, array_values($arr)));

                fwrite($handle, "INSERT INTO {$quote}{$table}{$quote} ({$cols}) VALUES ({$vals});\n");
            }

            $offset += $chunkSize;
            if ($rows->count() < $chunkSize) {
                break;
            }
        }

        fwrite($handle, "\n");
    }

    /**
     * @return list<array{filename: string, size: int, created_at: string}>
     */
    public static function list(): array
    {
        $dir = self::directory();
        $files = File::files($dir);

        return collect($files)
            ->filter(fn ($f) => preg_match('/\Abackup_[A-Za-z0-9_]+\.sql\z/', $f->getFilename()) === 1)
            ->map(fn ($f) => [
                'filename' => $f->getFilename(),
                'size' => $f->getSize(),
                'mtime' => $f->getMTime(),
                'created_at' => date('d/m/Y h:i A', $f->getMTime()),
            ])
            ->sortByDesc('mtime')
            ->map(fn ($f) => [
                'filename' => $f['filename'],
                'size' => $f['size'],
                'created_at' => $f['created_at'],
            ])
            ->values()
            ->all();
    }

    public static function safePath(string $filename): ?string
    {
        $clean = basename($filename);
        if (preg_match('/\Abackup_[A-Za-z0-9_]+\.sql\z/', $clean) !== 1) {
            return null;
        }

        $path = self::directory() . DIRECTORY_SEPARATOR . $clean;

        return File::isFile($path) ? $path : null;
    }

    private static function pruneOldBackups(): void
    {
        $list = self::list();
        if (count($list) <= self::MAX_BACKUPS) {
            return;
        }

        foreach (array_slice($list, self::MAX_BACKUPS) as $old) {
            $path = self::safePath($old['filename']);
            if ($path !== null) {
                File::delete($path);
            }
        }
    }
}
