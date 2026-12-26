/**
 * Lightweight client error logger that avoids leaking tokens or credentials.
 */
export function logClientError(context: string, error: unknown): void {
  if (!__DEV__) {
    return;
  }
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : 'Unknown error';
  console.warn(`[MasterTimetable:${context}]`, message);
}
