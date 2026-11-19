export const NATIONAL_SYNC_QUEUE = 'national-prescription-sync';
export const NATIONAL_SYNC_JOB_SUBMIT = 'submit-prescription';

/**
 * Exponential Backoff Retry Schedule theo yêu cầu nghiệp vụ:
 * - Lần retry 1: sau 1 phút (60,000 ms)
 * - Lần retry 2: sau 5 phút (300,000 ms)
 * - Lần retry 3: sau 15 phút (900,000 ms)
 */
export const RETRY_DELAYS_MS = [60_000, 300_000, 900_000] as const;
export const MAX_SYNC_ATTEMPTS = RETRY_DELAYS_MS.length + 1; // 1 lần đầu + 3 lần retry

export function getRetryDelayMs(attemptsMade: number): number {
  const idx = Math.max(0, Math.min(attemptsMade - 1, RETRY_DELAYS_MS.length - 1));
  return RETRY_DELAYS_MS[idx];
}
