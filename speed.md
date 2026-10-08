You are a senior Laravel + Inertia.js + React performance engineer.

I have an existing production-oriented application built with:

- Laravel
- Inertia.js
- React
- Vite
- MySQL / MariaDB

Your job is to perform a **complete performance audit** of this project and then improve its performance **without changing existing business logic or breaking any functionality**.

---

## Ground Rules

- Do **NOT** blindly rewrite the application.
- Do **NOT** make large architectural changes unless they are clearly necessary and justified.
- First, inspect the existing codebase and understand its architecture.
- Measure and identify bottlenecks **before** optimizing.
- Preserve all existing features, routes, permissions, validation, UI behaviour, and database relationships.
- Prefer simple, maintainable Laravel/React solutions.
- Do **not** add unnecessary dependencies.
- Do **not** optimize code that is already sufficiently fast without evidence.

---

## Phase 1 — Project Audit

Inspect the project structure and identify:

1. Laravel version
2. PHP version requirements
3. Inertia.js version
4. React version
5. Vite version
6. Database configuration
7. Queue configuration
8. Cache configuration
9. Authentication / authorization approach
10. Major modules and pages
11. Large controllers
12. Large React components
13. Frequently accessed routes
14. Database models and relationships

**Files to inspect:**

- `composer.json`
- `package.json`
- `vite.config.*`
- `routes/web.php`
- `routes/api.php` (if present)
- `app/Http/Controllers`
- `app/Models`
- `app/Http/Middleware`
- `app/Http/Requests`
- `app/Providers`
- `resources/js`
- `database/migrations`
- `config/cache.php`
- `config/database.php`
- `config/queue.php`
- `.env.example`

> **Do NOT expose secrets from `.env`.**

Create a concise **Performance Audit Report** before making any changes.

---

## Phase 2 — Database Performance

Inspect all important Eloquent queries and look specifically for:

- N+1 queries
- `Model::all()` on large tables
- Unnecessarily broad `get()` calls
- `SELECT *` where specific columns suffice
- Missing eager loading
- Excessive or unused relationship loading
- Repeated queries
- Queries inside loops
- Unnecessary `COUNT` queries
- Inefficient `LIKE` searches
- Missing indexes
- Inefficient `ORDER BY` clauses
- Inefficient `JOIN`s
- Duplicate queries
- Loading entire datasets into memory

**Replace inefficient queries with:**

- `select()` — limit columns
- `with()` — eager load relationships
- `withCount()` — avoid N+1 counts
- `where()` — filter at the database level
- `join()` — where a join is more efficient than Eloquent
- Pagination — avoid loading all records
- Cursor pagination — for large sequential datasets
- `chunk()` — for large background processing jobs

> Do **NOT** replace Eloquent with raw SQL unless there is a measurable, justified reason.

For frequently searched, filtered, or sorted columns, inspect migrations and recommend (or implement) appropriate indexes.

**Pay special attention to:**

- Foreign keys
- Registration numbers
- UMIS numbers
- Department IDs
- Semester and academic year
- Dates and status columns
- `created_at`
- Commonly searched fields

Do **not** create duplicate or unnecessary indexes.

---

## Phase 3 — N+1 Query Elimination

Find all N+1 patterns throughout the codebase.

**Example of problematic code:**

```php
$students = Student::all();

foreach ($students as $student) {
    $student->department->name;
}
```

**Improved version using eager loading:**

```php
Student::with('department')->get();
```

Also inspect:

- Nested relationships
- API resource transformations
- Any hidden N+1 queries introduced by computed attributes or accessors

---

## Phase 4 — Inertia Performance

Audit every major Inertia response.

**Avoid sending:**

- Entire database tables
- Unnecessary model attributes
- Unused relationships
- Large datasets
- Duplicate data
- Expensive computed values

**Use instead:**

- Minimal, targeted props
- `select()` to limit columns
- Pagination
- Lazy / deferred props where appropriate
- Partial reloads where appropriate

Inspect `HandleInertiaRequests.php` carefully.

> Do **NOT** put large database queries in shared Inertia props. Shared props must remain lightweight.

---

## Phase 5 — Large Datasets

For modules such as Students, Attendance, Placement, Timetable, Staff, Admission, and Reports:

> Do **NOT** send thousands of records to React.

**Use:**

- Server-side pagination
- Server-side search
- Server-side filtering
- Server-side sorting
- Appropriate database indexes

Prefer **25–50 records per page** unless the existing UI has a justified different requirement.

For large background processing operations, use:

- `chunk()`
- `lazy()`
- `cursor()`
- Laravel Queues

…where appropriate.

---

## Phase 6 — Laravel Performance

Inspect:

- Controllers
- Services / Actions
- Middleware
- Form Requests
- Policies
- Resources
- Events and Listeners
- Jobs

**Identify:**

- Unnecessary processing
- Repeated calculations
- Duplicate queries
- Expensive loops
- Unnecessary middleware
- Expensive authorization checks
- Repeated configuration or database lookups

Use caching only where it provides a clear, measurable benefit.

**Good candidates for caching:**

- Departments
- Academic years
- Static configuration
- Dashboard statistics
- Rarely changing reference data

Use `Cache::remember()` with an appropriate TTL.

> Do **NOT** cache user-specific or frequently changing data incorrectly.

---

## Phase 7 — Queues

Identify operations that should **not** run synchronously during an HTTP request.

**Examples:**

- PDF generation
- Bulk certificate generation
- Large Excel exports
- Email sending
- Bulk notifications
- Large report generation
- Image processing
- Data imports

Recommend or implement Laravel Jobs where appropriate.

> Do **not** move simple, fast operations to queues unnecessarily.

---

## Phase 8 — React Performance

Audit the React / Inertia frontend.

**Look for:**

- Unnecessary re-renders
- Oversized components that should be split
- Duplicated state
- Expensive calculations performed during render
- Unnecessary `useEffect()` calls
- Unnecessary or repeated API / Inertia requests
- Large tables rendering thousands of DOM nodes
- Unnecessary context updates

**Use the following only when justified:**

- `React.memo()`
- `useMemo()`
- `useCallback()`
- Lazy loading
- Component splitting

> Do **NOT** blindly add memoization everywhere.

For very large tables, investigate virtualization if server-side pagination alone is insufficient.

---

## Phase 9 — JavaScript / Vite

Inspect the Vite configuration and frontend dependencies.

**Check for:**

- Unnecessarily large dependencies
- Duplicate libraries
- Large chart or icon libraries with no tree-shaking
- Unnecessary global imports
- A huge initial JavaScript bundle
- Missing code splitting

Use dynamic imports / lazy loading for large pages or heavy libraries where appropriate.

> Do **not** remove dependencies unless you confirm they are genuinely unused.

---

## Phase 10 — Assets

Inspect:

- Images
- Fonts
- CSS
- JavaScript
- Icons

**Recommend or implement:**

- WebP / AVIF image formats
- Correct image dimensions (avoid serving oversized images)
- Lazy loading for below-the-fold images
- Font subsetting and optimization
- Asset compression (Brotli / gzip)
- Code splitting

> Do **not** modify branding or UI appearance.

---

## Phase 11 — Production Optimization

Check the production configuration and verify the following are in place:

```env
APP_ENV=production
APP_DEBUG=false
```

**Laravel optimization commands:**

```bash
php artisan optimize
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

**Also consider:**

- PHP OPcache — verify it is enabled and correctly configured.
- Redis — evaluate whether it would meaningfully improve cache, queues, or sessions.

> Do **not** recommend Redis if the application does not genuinely need it.

---

## Phase 12 — Performance Baseline & Measurement

Before changing important code, establish a baseline where possible.

**Record for key pages:**

- Number of database queries
- Approximate request duration
- Response payload size
- Number of frontend requests
- JavaScript bundle size
- Obvious rendering bottlenecks

After optimization, compare results against the baseline.

Use Laravel's built-in tooling and browser DevTools-compatible methods where available.

> Do **not** invent or fabricate performance numbers.

---

## Phase 13 — Safe Implementation

After completing the audit:

1. Create a prioritized optimization plan.
2. Start with **high-impact / low-risk** fixes.
3. Implement those fixes.
4. Run tests.
5. Run Laravel static / code checks if available.
6. Run `npm run build`.
7. Check for broken imports.
8. Check routes.
9. Check migrations.
10. Check database query correctness.
11. Check Inertia props.
12. Check React functionality.

> Do **not** modify unrelated functionality.

---

## Priority Order

Prioritize optimizations in this order:

| Priority | Area |
|----------|------|
| 1 | N+1 queries |
| 2 | Missing database indexes |
| 3 | Huge database queries / result sets |
| 4 | Inertia payload size |
| 5 | Server-side pagination, search, and filtering |
| 6 | Expensive Laravel processing |
| 7 | Caching |
| 8 | Queuing heavy operations |
| 9 | React unnecessary re-rendering |
| 10 | JavaScript bundle / code splitting |
| 11 | Asset optimization |
| 12 | PHP / server-level tuning |

---

## Expected Output

### Performance Audit

Organize findings into:

#### Critical Issues
#### High Impact Issues
#### Medium Impact Issues
#### Low Impact Issues

For every issue include:

- **File** — path to the relevant file
- **Location** — line number or function name if identifiable
- **Problem** — what is wrong
- **Impact** — why it affects performance
- **Recommended Fix** — what to change
- **Risk Level** — low / medium / high

---

### Optimization Plan

List all planned changes ordered by priority before beginning implementation.

---

### Changes Made

For every change, explain:

- **File changed**
- **What changed**
- **Why**
- **Expected benefit**

---

### Validation

Report:

- Tests run and their results
- Build result (`npm run build`)
- Any errors or warnings
- Any remaining performance concerns

---

> **Final Rule:** Do **not** claim the application is "optimized" merely because code was changed. Only state that a performance improvement is confirmed when there is evidence from measurement or testing.

Start by inspecting the repository. Do **not** ask for an explanation of the project structure unless the repository genuinely lacks the information you need.