<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\Notice;
use App\Services\ReferenceCache;
use App\Services\ReportCache;
use Illuminate\Support\Facades\Auth;

class QuickSearchController extends Controller
{
    public function search()
    {
        $user = Auth::user();
        $q = mb_substr(mb_strtolower(trim((string) request('q', ''))), 0, 100);
        if (mb_strlen($q) < 2) {
            return response()->json(['results' => []]);
        }

        $results = [];

        // Search cached active staff in memory (inactive staff only queried for admin).
        $staffMatches = 0;
        foreach (ReferenceCache::activeEmployees() as $e) {
            if (($e['role'] ?? '') === 'admin') {
                continue;
            }
            $name = (string) ($e['name'] ?? '');
            $empId = (string) ($e['emp_id'] ?? '');
            if (str_contains(mb_strtolower($name), $q) || str_contains(mb_strtolower($empId), $q)) {
                $results[] = [
                    'type' => 'Staff',
                    'icon' => 'person',
                    'label' => $name,
                    'sub' => trim($empId . ' • ' . ($e['designation'] ?? ''), ' •'),
                    'href' => $user->isManagement() ? "/profile/{$empId}" : '/directory',
                ];
                if (++$staffMatches >= 5) {
                    break;
                }
            }
        }
        if ($user->isAdmin() && $staffMatches < 5) {
            $like = '%' . $q . '%';
            foreach (Employee::where('is_active', false)
                ->where('role', '!=', 'admin')
                ->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('emp_id', 'like', $like))
                ->limit(5 - $staffMatches)
                ->get(['emp_id', 'name', 'designation']) as $e) {
                $results[] = [
                    'type' => 'Staff',
                    'icon' => 'person',
                    'label' => $e->name . ' (Inactive)',
                    'sub' => trim("{$e->emp_id} • {$e->designation}", ' •'),
                    'href' => "/profile/{$e->emp_id}",
                ];
            }
        }

        // Search cached subjects in memory.
        $subMatches = 0;
        foreach (ReferenceCache::subjects() as $s) {
            $name = (string) ($s['name'] ?? '');
            $code = (string) ($s['code'] ?? '');
            if (str_contains(mb_strtolower($name), $q) || str_contains(mb_strtolower($code), $q)) {
                $results[] = [
                    'type' => 'Subject',
                    'icon' => 'book',
                    'label' => $name,
                    'sub' => $code ?: 'Subject',
                    'href' => '/subjects',
                ];
                if (++$subMatches >= 5) {
                    break;
                }
            }
        }

        // Search cached classes in memory.
        $clsMatches = 0;
        foreach (ReferenceCache::classes() as $c) {
            $name = (string) ($c['name'] ?? '');
            if (str_contains(mb_strtolower($name), $q)) {
                $results[] = [
                    'type' => 'Class',
                    'icon' => 'mortarboard',
                    'label' => trim($name . ' ' . ($c['year'] ?? '')),
                    'sub' => 'Class',
                    'href' => '/timetable',
                ];
                if (++$clsMatches >= 4) {
                    break;
                }
            }
        }

        // Search cached active notices in memory, strictly respecting target_role & target_department_id.
        $activeNotices = ReportCache::remember('notices.active_search', 60, function () {
            $today = now()->toDateString();

            return Notice::where(fn ($w) => $w->whereNull('expires_at')->orWhere('expires_at', '>=', $today))
                ->orderByDesc('created_at')
                ->limit(100)
                ->get(['title', 'category', 'target_role', 'target_department_id'])
                ->map(fn ($n) => [
                    'title' => (string) $n->title,
                    'category' => (string) $n->category,
                    'target_role' => $n->target_role ? (string) $n->target_role : null,
                    'target_department_id' => $n->target_department_id !== null ? (int) $n->target_department_id : null,
                ])
                ->all();
        });
        $canSeeAllNotices = $user->isAdmin() || $user->isPrincipal() || $user->isVicePrincipal() || $user->isOfficeAdmin();
        $userDeptIds = $user->actsAsHOD()
            ? $user->managedDepartmentIds()
            : array_filter([(int) $user->department_id]);
        $nMatches = 0;
        foreach ($activeNotices as $n) {
            if (! $canSeeAllNotices) {
                if (! empty($n['target_role']) && $n['target_role'] !== $user->role) {
                    continue;
                }
                if (! empty($n['target_department_id']) && ! in_array((int) $n['target_department_id'], $userDeptIds, true)) {
                    continue;
                }
            }
            if (str_contains(mb_strtolower($n['title']), $q)) {
                $results[] = [
                    'type' => 'Notice',
                    'icon' => 'megaphone',
                    'label' => $n['title'],
                    'sub' => ucfirst($n['category']),
                    'href' => '/notices',
                ];
                if (++$nMatches >= 4) {
                    break;
                }
            }
        }

        return response()->json(['results' => $results]);
    }
}
