import { YEAR_MAX, YEAR_MIN } from '../types';

/** Used only when the room has no photos yet, matching the live web client. */
export const EMPTY_BIN_MIN_YEAR = 1888;

export interface YearBounds {
  minYear: number;
  maxYear: number;
}

/**
 * Guessing years come from the room. If an older server omits them, fall back
 * the same way the website does: 1888 through the current year, widened so the
 * year already on screen stays reachable.
 */
export function guessYearBounds(
  minYear: number | null | undefined,
  maxYear: number | null | undefined,
  currentYear: number,
  nowYear = new Date().getFullYear(),
): YearBounds {
  const low = Number.isInteger(minYear) ? (minYear as number) : Math.min(EMPTY_BIN_MIN_YEAR, currentYear);
  const high = Number.isInteger(maxYear) ? (maxYear as number) : Math.max(nowYear, currentYear);
  return { minYear: Math.min(low, high), maxYear: Math.max(low, high) };
}

/** Photo dates stay inside the years the server will store. */
export function photoYearBounds(currentYear: number): YearBounds {
  return {
    minYear: Math.min(YEAR_MIN, currentYear),
    maxYear: Math.max(YEAR_MAX, currentYear),
  };
}

export function clampYear(year: number, minYear: number, maxYear: number): number {
  const low = Math.min(minYear, maxYear);
  const high = Math.max(minYear, maxYear);
  if (!Number.isFinite(year)) return low;
  return Math.min(high, Math.max(low, Math.round(year)));
}

export function singleYear(bounds: YearBounds): boolean {
  return bounds.minYear === bounds.maxYear;
}
