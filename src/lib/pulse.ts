/** Countdown haptics only at the moments that matter, not on every second. */
export function shouldPulse(seconds: number, previous: number | null): boolean {
  if (!Number.isFinite(seconds) || seconds === previous) return false;
  return seconds === 10 || seconds === 5 || seconds === 3 || seconds === 1;
}
