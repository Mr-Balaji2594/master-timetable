<?php

namespace App\Http\Controllers;

use App\Models\Department;
use App\Models\Employee;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TimetableSlot;
use App\Rules\StrongPassword;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Inertia\Inertia;

class BulkUploadController extends Controller
{
    private const ENTITIES = ['departments', 'employees', 'classes', 'subjects', 'timetable'];
    private const MAX_ROWS = 2000;

    private array $departmentCache = [];
    private array $classCache = [];
    private array $subjectCache = [];
    private array $employeeCache = [];
    private array $slotExistsCache = [];

    public function index()
    {
        return Inertia::render('BulkUpload/Index', [
            'entities' => self::ENTITIES,
            'templates' => [
                'departments' => ['name', 'code', 'branch_code', 'staff_count'],
                'employees' => ['emp_id', 'name', 'department', 'designation', 'mode', 'role', 'email', 'phone', 'password', 'is_active'],
                'classes' => ['name', 'department', 'program_type', 'batch_year', 'year', 'block', 'floor'],
                'subjects' => ['name', 'code', 'department', 'credits', 'lecture_hours_per_week', 'year', 'sem', 'sem_mode', 'is_common'],
                'timetable' => ['class', 'subject', 'employee', 'day_of_week', 'period_no', 'semester', 'room_no'],
            ],
            'requiredColumns' => [
                'departments' => $this->requiredColumns('departments'),
                'employees' => $this->requiredColumns('employees'),
                'classes' => $this->requiredColumns('classes'),
                'subjects' => $this->requiredColumns('subjects'),
                'timetable' => $this->requiredColumns('timetable'),
            ],
        ]);
    }

    public function import()
    {
        $user = Auth::user();
        if (!$user->isAdmin()) {
            abort(403, 'Unauthorized');
        }

        $data = request()->validate([
            'file' => 'required|file|mimes:csv,tsv,txt|max:5120',
            'type' => 'required|string|in:' . implode(',', self::ENTITIES),
            'skip_duplicates' => 'nullable|boolean',
        ]);

        $file = request()->file('file');
        $delimiter = $this->detectDelimiter($file->getPathname(), strtolower($file->getClientOriginalExtension()));

        $handle = fopen($file->getPathname(), 'r');
        $header = fgetcsv($handle, 0, $delimiter);
        if (!$header) {
            fclose($handle);
            return redirect()->back()->with('error', 'Invalid or empty file');
        }

        // Strip UTF-8 BOM from first header cell (common in Excel CSV exports).
        $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $header[0]);
        $header = array_map(fn ($h) => trim((string) $h), $header);

        $required = $this->requiredColumns($data['type']);
        $missing = array_diff($required, $header);
        if ($missing) {
            fclose($handle);
            return redirect()->back()->with('error', 'Missing required column(s): ' . implode(', ', $missing));
        }

        $skipDuplicates = filter_var($data['skip_duplicates'] ?? true, FILTER_VALIDATE_BOOLEAN);
        $imported = 0;
        $updated = 0;
        $skipped = 0;
        $errors = [];

        DB::disableQueryLog();
        DB::beginTransaction();
        try {
            $line = 1;
            $processed = 0;
            $headerCount = count($header);
            while (($row = fgetcsv($handle, 0, $delimiter)) !== false) {
                $line++;
                if ($processed >= self::MAX_ROWS) {
                    $errors[] = 'Stopped at row limit (' . self::MAX_ROWS . ' rows per upload). Split larger files into smaller batches.';
                    break;
                }
                $row = array_map(fn ($v) => trim((string) ($v ?? '')), $row);

                // Skip completely blank lines
                if (count(array_filter($row, fn ($v) => $v !== '')) === 0) {
                    continue;
                }
                $processed++;

                if (count($row) < $headerCount) {
                    $row = array_pad($row, $headerCount, '');
                } elseif (count($row) > $headerCount) {
                    $row = array_slice($row, 0, $headerCount);
                }

                $record = array_combine($header, $row);

                try {
                    $result = $this->importRecord($data['type'], $record, $skipDuplicates);
                    if ($result === 'skipped') {
                        $skipped++;
                    } elseif ($result === 'updated') {
                        $updated++;
                    } else {
                        $imported++;
                    }
                } catch (\Illuminate\Validation\ValidationException $e) {
                    $errors[] = 'Row ' . $line . ': ' . implode(', ', $e->validator->errors()->all());
                } catch (\DomainException $e) {
                    $errors[] = 'Row ' . $line . ': ' . $e->getMessage();
                } catch (\Throwable $e) {
                    report($e);
                    $errors[] = 'Row ' . $line . ': Could not import this row.';
                }
            }
            DB::commit();
        } catch (\Throwable $e) {
            DB::rollBack();
            fclose($handle);
            DB::enableQueryLog();
            throw $e;
        }

        DB::enableQueryLog();
        fclose($handle);

        audit_log('bulk_import', "Imported {$imported}, updated {$updated}, skipped {$skipped} {$data['type']} record(s)");

        $parts = ["Imported {$imported} {$data['type']} record(s)."];
        if ($updated) {
            $parts[] = "Updated {$updated} existing record(s).";
        }
        if ($skipped) {
            $parts[] = "Skipped {$skipped} duplicate(s).";
        }
        if ($errors) {
            $parts[] = count($errors) . ' row(s) had errors.';
        }

        return redirect()->back()
            ->with($imported > 0 || $updated > 0 || empty($errors) ? 'success' : 'error', implode(' ', $parts))
            ->with('bulkResult', [
                'entity' => $data['type'],
                'imported' => $imported,
                'updated' => $updated,
                'skipped' => $skipped,
                'errors' => array_slice($errors, 0, 25),
                'totalErrors' => count($errors),
            ]);
    }

    private function detectDelimiter(string $path, string $extension): string
    {
        if ($extension === 'tsv') {
            return "\t";
        }
        if ($extension === 'csv') {
            return ',';
        }
        $handle = fopen($path, 'r');
        $first = fgets($handle);
        fclose($handle);
        $tabs = substr_count((string) $first, "\t");
        $commas = substr_count((string) $first, ',');
        return $tabs > $commas ? "\t" : ',';
    }

    private function requiredColumns(string $type): array
    {
        return match ($type) {
            'departments' => ['name'],
            'employees' => ['emp_id', 'name', 'department'],
            'classes' => ['name', 'department'],
            'subjects' => ['name', 'code', 'department'],
            'timetable' => ['class', 'subject', 'employee', 'day_of_week', 'period_no'],
            default => [],
        };
    }

    private function importRecord(string $type, array $record, bool $skipDuplicates): string
    {
        return match ($type) {
            'departments' => $this->importDepartment($record, $skipDuplicates),
            'employees' => $this->importEmployee($record, $skipDuplicates),
            'classes' => $this->importClass($record, $skipDuplicates),
            'subjects' => $this->importSubject($record, $skipDuplicates),
            'timetable' => $this->importTimetable($record, $skipDuplicates),
        };
    }

    private function resolveDepartment(string $value): Department
    {
        $value = trim($value);
        if ($value === '') {
            throw new \DomainException('Department is required.');
        }

        if (array_key_exists($value, $this->departmentCache)) {
            $cached = $this->departmentCache[$value];
        } else {
            $cached = Department::where('name', $value)
                ->orWhere('code', $value)
                ->first();
            $this->departmentCache[$value] = $cached;
        }

        if (!$cached) {
            throw new \DomainException("Department '{$value}' not found.");
        }

        return $cached;
    }

    private function findClass(string $value): ?SchoolClass
    {
        $key = trim($value);
        if (!array_key_exists($key, $this->classCache)) {
            $this->classCache[$key] = SchoolClass::where('name', $key)->first();
        }
        return $this->classCache[$key];
    }

    private function findSubject(string $value): ?Subject
    {
        $key = trim($value);
        if (!array_key_exists($key, $this->subjectCache)) {
            $this->subjectCache[$key] = Subject::where('code', $key)->orWhere('name', $key)->first();
        }
        return $this->subjectCache[$key];
    }

    private function findEmployee(string $value): ?Employee
    {
        $key = trim($value);
        if (!array_key_exists($key, $this->employeeCache)) {
            $this->employeeCache[$key] = Employee::where('emp_id', $key)->first();
        }
        return $this->employeeCache[$key];
    }

    private function importDepartment(array $record, bool $skipDuplicates): string
    {
        $name = trim($record['name']);
        if ($name === '') {
            throw new \DomainException('Department name is required.');
        }

        $existing = Department::where('name', $name)->first();
        $payload = [
            'name' => $name,
            'code' => trim($record['code'] ?? '') ?: strtoupper(substr($name, 0, 3)),
            'branch_code' => ($record['branch_code'] ?? '') !== '' ? $record['branch_code'] : null,
            'staff_count' => ($record['staff_count'] ?? '') !== '' ? (int) $record['staff_count'] : null,
        ];

        if ($existing) {
            if ($skipDuplicates) {
                return 'skipped';
            }
            $existing->update($payload);
            return 'updated';
        }

        Department::create($payload);
        return 'created';
    }

    private function importEmployee(array $record, bool $skipDuplicates): string
    {
        $empId = trim($record['emp_id']);
        $name = trim($record['name']);
        if ($empId === '' || $name === '') {
            throw new \DomainException('emp_id and name are required.');
        }

        $existing = Employee::where('emp_id', $empId)->first();
        if ($existing && $skipDuplicates) {
            return 'skipped';
        }

        $dept = $this->resolveDepartment($record['department']);

        $role = trim((string) ($record['role'] ?? '')) ?: 'staff';
        if (!array_key_exists($role, Employee::allRoleLevels())) {
            throw new \DomainException("Invalid role '{$role}'.");
        }

        $mode = trim((string) ($record['mode'] ?? '')) ?: 'permanent';
        if (!in_array($mode, ['permanent', 'temporary', 'contract'], true)) {
            throw new \DomainException("Invalid mode '{$mode}' (use permanent, temporary, or contract).");
        }

        $payload = [
            'emp_id' => $empId,
            'department_id' => $dept->id,
            'name' => $name,
            'designation' => trim((string) ($record['designation'] ?? '')),
            'mode' => $mode,
            'role' => $role,
            'email' => ($record['email'] ?? '') !== '' ? $record['email'] : null,
            'phone' => ($record['phone'] ?? '') !== '' ? $record['phone'] : null,
            'is_active' => ($record['is_active'] ?? '') !== ''
                ? filter_var($record['is_active'], FILTER_VALIDATE_BOOLEAN)
                : true,
        ];

        $password = trim((string) ($record['password'] ?? ''));
        if ($password !== '') {
            $validator = Validator::make(['password' => $password], ['password' => ['required', 'string', new StrongPassword]]);
            if ($validator->fails()) {
                throw new \DomainException('Password for ' . $empId . ': ' . $validator->errors()->first('password'));
            }
            $payload['password'] = Hash::make($password);
            $payload['must_change_password'] = true;
        }

        if ($existing) {
            $existing->update($payload);
            return 'updated';
        }

        if ($password === '') {
            $payload['password'] = Hash::make(bin2hex(random_bytes(16)));
            $payload['must_change_password'] = true;
        }

        Employee::create($payload);
        return 'created';
    }

    private function importClass(array $record, bool $skipDuplicates): string
    {
        $dept = $this->resolveDepartment($record['department']);
        $name = trim($record['name']);
        if ($name === '') {
            throw new \DomainException('Class name is required.');
        }

        $existing = SchoolClass::where('name', $name)
            ->where('department_id', $dept->id)
            ->first();
        if ($existing && $skipDuplicates) {
            return 'skipped';
        }

        $programType = strtoupper(trim((string) ($record['program_type'] ?? ''))) ?: 'UG';
        if (!in_array($programType, ['UG', 'PG'], true)) {
            $programType = 'UG';
        }

        $batchYear = trim((string) ($record['batch_year'] ?? ''));
        $year = trim((string) ($record['year'] ?? ''));
        if ($year === '' && $batchYear !== '') {
            $year = SchoolClass::resolveAcademicYear($batchYear, $programType) ?? '';
        }

        $payload = [
            'name' => $name,
            'department_id' => $dept->id,
            'program_type' => $programType,
            'batch_year' => $batchYear,
            'year' => $year !== '' ? $year : null,
            'block' => ($record['block'] ?? '') !== '' ? $record['block'] : null,
            'floor' => ($record['floor'] ?? '') !== '' ? $record['floor'] : null,
        ];

        if ($existing) {
            $existing->update($payload);
            return 'updated';
        }

        SchoolClass::create($payload);
        return 'created';
    }

    private function importSubject(array $record, bool $skipDuplicates): string
    {
        $dept = $this->resolveDepartment($record['department']);
        $code = trim($record['code']);
        $name = trim($record['name']);
        if ($code === '' || $name === '') {
            throw new \DomainException('Subject name and code are required.');
        }

        $existing = Subject::where('code', $code)->first();
        if ($existing && $skipDuplicates) {
            return 'skipped';
        }

        $payload = [
            'name' => $name,
            'code' => $code,
            'department_id' => $dept->id,
            'credits' => ($record['credits'] ?? '') !== '' ? (int) $record['credits'] : null,
            'lecture_hours_per_week' => ($record['lecture_hours_per_week'] ?? '') !== '' ? (int) $record['lecture_hours_per_week'] : null,
            'year' => ($record['year'] ?? '') !== '' ? $record['year'] : null,
            'sem' => ($record['sem'] ?? '') !== '' ? $record['sem'] : null,
            'sem_mode' => ($record['sem_mode'] ?? '') !== '' ? $record['sem_mode'] : null,
            'is_common' => filter_var($record['is_common'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ];

        if ($existing) {
            $existing->update($payload);
            return 'updated';
        }

        Subject::create($payload);
        return 'created';
    }

    private function importTimetable(array $record, bool $skipDuplicates): string
    {
        $class = $this->findClass($record['class']);
        if (!$class) {
            throw new \DomainException("Class '{$record['class']}' not found.");
        }
        $subject = $this->findSubject($record['subject']);
        if (!$subject) {
            throw new \DomainException("Subject '{$record['subject']}' not found.");
        }
        $employee = $this->findEmployee($record['employee']);
        if (!$employee) {
            throw new \DomainException("Employee '{$record['employee']}' not found.");
        }

        $day = $this->normalizeDay($record['day_of_week']);
        $period = (int) trim($record['period_no']);
        if ($period < 1 || $period > 12) {
            throw new \DomainException("Invalid period_no '{$record['period_no']}' (must be 1-12).");
        }

        $semester = trim((string) ($record['semester'] ?? '')) ?: setting('academic_semester', 'Odd');
        $slotKey = $class->id . '|' . $day . '|' . $period . '|' . $semester;

        if ($skipDuplicates && isset($this->slotExistsCache[$slotKey])) {
            return 'skipped';
        }

        $existing = TimetableSlot::where('class_id', $class->id)
            ->where('day_of_week', $day)
            ->where('period_no', $period)
            ->forActiveSemester($semester)
            ->first();

        if ($existing) {
            if ($skipDuplicates) {
                $this->slotExistsCache[$slotKey] = true;
                return 'skipped';
            }
            $existing->update([
                'subject_id' => $subject->id,
                'employee_id' => $employee->id,
                'room_no' => ($record['room_no'] ?? '') !== '' ? $record['room_no'] : null,
                'status' => 'approved',
            ]);
            return 'updated';
        }

        TimetableSlot::create([
            'class_id' => $class->id,
            'subject_id' => $subject->id,
            'employee_id' => $employee->id,
            'day_of_week' => $day,
            'period_no' => $period,
            'semester' => $semester,
            'room_no' => ($record['room_no'] ?? '') !== '' ? $record['room_no'] : null,
            'status' => 'approved',
        ]);

        $this->slotExistsCache[$slotKey] = true;

        return 'created';
    }

    private function normalizeDay(string $day): int
    {
        $day = strtolower(trim($day));
        $map = [
            '1' => 1, '2' => 2, '3' => 3, '4' => 4, '5' => 5, '6' => 6,
            'mon' => 1, 'monday' => 1,
            'tue' => 2, 'tues' => 2, 'tuesday' => 2,
            'wed' => 3, 'wednesday' => 3,
            'thu' => 4, 'thur' => 4, 'thurs' => 4, 'thursday' => 4,
            'fri' => 5, 'friday' => 5,
            'sat' => 6, 'saturday' => 6,
        ];
        if (!isset($map[$day])) {
            throw new \DomainException("Invalid day '{$day}' (use 1-6 or Mon-Sat).");
        }
        return $map[$day];
    }
}
