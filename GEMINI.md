@'

# Project Instructions

## Stack

- Laravel 13, PHP, React, Inertia.js, Tailwind CSS.
- Database: MySQL/MariaDB.
- Hosting: Shared cPanel.

## Token Efficiency

- Inspect only files relevant to the requested task.
- Never scan the entire repository without a clear reason.
- Do not read vendor/, node_modules/, .git/, storage/logs/ or generated build files.
- Avoid repeatedly reading unchanged files.
- Prefer targeted searches over recursive repository searches.
- Do not output entire files unless explicitly requested.
- Keep explanations and tool output concise.

## Development

- Follow existing architecture and coding conventions.
- Make minimal, targeted changes.
- Reuse existing components, services and dependencies.
- Avoid unnecessary packages and abstractions.
- Preserve existing functionality.
- Consider database indexes and query efficiency.
- Avoid N+1 queries.
- Maintain compatibility with shared hosting.

## Testing

- Run only relevant tests.
- Do not run full test suites unless necessary.
- Report failed tests honestly.
- Do not modify unrelated files.

## Safety

- Never expose .env credentials or secrets.
- Ask before destructive database operations.
- Do not execute production migrations without approval.

## Response Format

1. Brief implementation summary.
2. Changed files.
3. Test results.
4. Remaining issues, if any.
   '@ | Set-Content -Path GEMINI.md -Encoding utf8
