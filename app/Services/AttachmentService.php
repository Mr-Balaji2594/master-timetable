<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class AttachmentService
{
    public const ALLOWED_MIMES = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'doc', 'docx', 'ppt', 'pptx'];

    public const MAX_KB = 5120; // 5 MB

    public static function validationRule(): array
    {
        return ['nullable', 'file', 'mimes:' . implode(',', self::ALLOWED_MIMES), 'max:' . self::MAX_KB];
    }

    /**
     * Store a private attachment on the local (non-public) disk using a UUID filename.
     *
     * @return array{path: string, name: string}
     */
    public static function store(UploadedFile $file, string $folder): array
    {
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'bin');
        if (! in_array($ext, self::ALLOWED_MIMES, true)) {
            $ext = 'bin';
        }

        $safeFolder = trim(preg_replace('/[^a-zA-Z0-9_\/-]/', '', $folder), '/');
        $filename = Str::uuid()->toString() . '.' . $ext;
        $path = $safeFolder . '/' . $filename;

        $stored = Storage::disk('local')->putFileAs($safeFolder, $file, $filename);
        if ($stored === false || ! Storage::disk('local')->exists($path)) {
            throw new \RuntimeException('Failed to store attachment file on disk. Check storage/app/private permissions.');
        }

        $originalName = basename(str_replace(['\\', '/'], '_', (string) $file->getClientOriginalName()));
        $originalName = preg_replace('/[\r\n\0]+/', '', $originalName) ?: $filename;

        return [
            'path' => $path,
            'name' => mb_substr($originalName, 0, 200),
        ];
    }

    public static function delete(?string $path): void
    {
        if (! $path) {
            return;
        }
        try {
            Storage::disk('local')->delete($path);
        } catch (\Throwable) {
            // Best-effort cleanup.
        }
    }

    public static function serve(?string $path, ?string $downloadName = null): Response
    {
        if (! $path || str_contains($path, '..') || ! Storage::disk('local')->exists($path)) {
            abort(404, 'Attachment not found.');
        }

        $baseRoot = realpath(Storage::disk('local')->path(''));
        $fullPath = realpath(Storage::disk('local')->path($path));
        if (! $baseRoot || ! $fullPath || ! is_file($fullPath) || ! str_starts_with($fullPath, $baseRoot . DIRECTORY_SEPARATOR)) {
            abort(404, 'Attachment not found.');
        }

        $ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
        $name = preg_replace('/[^A-Za-z0-9._ -]/', '_', (string) ($downloadName ?: basename($path)));
        $inline = in_array($ext, ['pdf', 'jpg', 'jpeg', 'png', 'webp'], true);

        return response()->file($fullPath, [
            'Content-Disposition' => ($inline ? 'inline' : 'attachment') . '; filename="' . $name . '"',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => 'sandbox',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
