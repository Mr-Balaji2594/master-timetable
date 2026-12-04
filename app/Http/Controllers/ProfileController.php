<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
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

        if ($employee && $employee->emp_id !== $user->emp_id && ! $user->isManagement()) {
            abort(403);
        }

        $target->load('department:id,name');

        return Inertia::render('Profile/Show', [
            'profile' => $target,
            'canEdit' => $target->emp_id === $user->emp_id || $user->canManageAccount($target),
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
            'publications.*.url' => ['nullable', 'url', 'max:250'],
        ]);

        if ($request->hasFile('photo')) {
            if ($target->photo_path) {
                Storage::disk('public')->delete($target->photo_path);
            }

            $file = $request->file('photo');
            try {
                $image = Image::read($file)->orient()->scaleDown(width: 400, height: 400);
                $encoded = function_exists('imagewebp')
                    ? $image->toWebp(80)
                    : $image->toJpeg(82);
                $ext = function_exists('imagewebp') ? 'webp' : 'jpg';
                $path = 'profiles/' . Str::uuid() . '.' . $ext;
                Storage::disk('public')->put($path, (string) $encoded);
                $validated['photo_path'] = $path;
            } catch (\Throwable) {
                $validated['photo_path'] = $file->store('profiles', 'public');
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
        $path = 'profiles/' . basename($filename);

        if (! Storage::disk('public')->exists($path)) {
            abort(404);
        }

        return Storage::disk('public')->response($path, null, [
            'Cache-Control' => 'public, max-age=604800',
        ]);
    }
}
