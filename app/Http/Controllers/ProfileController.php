<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Intervention\Image\Laravel\Facades\Image;

class ProfileController extends Controller
{
    public function show(?Employee $employee = null)
    {
        $user = Auth::user();

        $target = $employee ?: $user;

        if (! $target) {
            abort(404);
        }

        if ($employee && $employee->emp_id !== $user->emp_id) {
            $canView = false;
            if ($user->isAdmin()) {
                $canView = true;
            } elseif ($user->isPrincipal() || $user->isVicePrincipal()) {
                $canView = $user->canManageAccount($target);
            } elseif ($user->actsAsHOD()) {
                $canView = $user->canManageAccount($target)
                    && $user->managesDepartment($target->department_id !== null ? (int) $target->department_id : null);
            }
            if (! $canView) {
                abort(403, 'You are not authorized to view this profile.');
            }
        }

        $target->load('department:id,name');

        return Inertia::render('Profile/Show', [
            'profile' => $target,
            'canEdit' => $target->emp_id === $user->emp_id || $user->canManageAccount($target),
            'totpConfigured' => $target->hasTotpConfigured(),
        ]);
    }

    public function update(Request $request, ?Employee $employee = null)
    {
        $user = Auth::user();
        $target = $employee ?: $user;

        if (! $target) {
            abort(404);
        }

        if ($target->emp_id !== $user->emp_id && ! $user->canManageAccount($target)) {
            abort(403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:20'],
            'bio' => ['nullable', 'string', 'max:2000'],
            'research_interests' => ['nullable', 'string', 'max:2000'],
            'skills' => ['nullable', 'string', 'max:1000'],
            'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'qualifications' => ['nullable', 'array'],
            'qualifications.*.degree' => ['nullable', 'string', 'max:150'],
            'qualifications.*.institution' => ['nullable', 'string', 'max:150'],
            'qualifications.*.year' => ['nullable', 'string', 'max:10'],
            'experience' => ['nullable', 'array'],
            'experience.*.title' => ['nullable', 'string', 'max:150'],
            'experience.*.organization' => ['nullable', 'string', 'max:150'],
            'experience.*.from' => ['nullable', 'string', 'max:20'],
            'experience.*.to' => ['nullable', 'string', 'max:20'],
            'experience.*.description' => ['nullable', 'string', 'max:500'],
            'publications' => ['nullable', 'array'],
            'publications.*.title' => ['nullable', 'string', 'max:250'],
            'publications.*.journal' => ['nullable', 'string', 'max:150'],
            'publications.*.year' => ['nullable', 'string', 'max:10'],
            'publications.*.url' => ['nullable', 'url:http,https', 'max:250'],
        ]);

        if ($request->hasFile('photo')) {
            $file = $request->file('photo');
            $realPath = $file->getRealPath();

            if (! $realPath || @getimagesize($realPath) === false) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'photo' => 'Uploaded file is not a valid JPG, PNG, or WebP image.',
                ]);
            }

            $oldPhoto = $target->photo_path;
            $newPath = null;

            try {
                $image = Image::read($realPath)->orient()->scaleDown(width: 400, height: 400);
                try {
                    if (function_exists('imagewebp')) {
                        $encoded = $image->toWebp(80);
                        $ext = 'webp';
                    } else {
                        $encoded = $image->toJpeg(82);
                        $ext = 'jpg';
                    }
                } catch (\Throwable) {
                    $encoded = $image->toJpeg(82);
                    $ext = 'jpg';
                }

                $newPath = 'profiles/' . Str::uuid() . '.' . $ext;
                Storage::disk('public')->put($newPath, (string) $encoded);
            } catch (\Throwable $e) {
                Log::warning('Profile image Intervention processing failed, using verified file store: ' . $e->getMessage());
                $newPath = $file->store('profiles', 'public');
            }

            if ($newPath) {
                $validated['photo_path'] = $newPath;
                if ($oldPhoto && $oldPhoto !== $newPath) {
                    Storage::disk('public')->delete($oldPhoto);
                }
            }
        }

        unset($validated['photo']);

        // Remove empty rows from arrays
        foreach (['qualifications', 'experience', 'publications'] as $key) {
            if (isset($validated[$key]) && is_array($validated[$key])) {
                $validated[$key] = array_values(array_filter($validated[$key], function ($row) {
                    return is_array($row) && count(array_filter($row, fn ($v) => filled($v))) > 0;
                }));
            }
        }

        $target->fill($validated);
        $target->save();

        return redirect()->back()->with('success', 'Profile updated successfully');
    }

    public function photo(string $filename)
    {
        $safeName = basename($filename);
        $ext = strtolower(pathinfo($safeName, PATHINFO_EXTENSION));
        if (! in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif'], true)) {
            abort(404);
        }

        $path = 'profiles/' . $safeName;
        $headers = ['X-Content-Type-Options' => 'nosniff'];

        if (Storage::disk('public')->exists($path)) {
            $baseDir = realpath(Storage::disk('public')->path('profiles'));
            $fullPath = realpath(Storage::disk('public')->path($path));
            if ($baseDir && $fullPath && str_starts_with($fullPath, $baseDir . DIRECTORY_SEPARATOR)) {
                return response()->file($fullPath, $headers);
            }
        }

        $publicDir = realpath(public_path('storage/profiles'));
        $publicFallback = realpath(public_path('storage/profiles/' . $safeName));
        if ($publicDir && $publicFallback && is_file($publicFallback) && str_starts_with($publicFallback, $publicDir . DIRECTORY_SEPARATOR)) {
            return response()->file($publicFallback, $headers);
        }

        abort(404);
    }
}
