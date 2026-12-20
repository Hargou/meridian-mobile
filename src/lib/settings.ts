import { MAX_PHOTOS_PER_PLAYER, TIMER_MAX_SEC, TIMER_MIN_SEC, type RoundSetting, type Settings } from '../types';

export function isRoundSetting(value: unknown): value is RoundSetting {
  return value === 5 || value === 8 || value === 10 || value === 'all';
}

export function clampTimer(value: number): number {
  if (!Number.isInteger(value)) {
    throw new Error('Enter the timer in whole seconds, or turn it off.');
  }
  if (value === 0) return 0;
  if (value < TIMER_MIN_SEC || value > TIMER_MAX_SEC) {
    throw new Error(`Set the timer between ${TIMER_MIN_SEC} and ${TIMER_MAX_SEC} seconds, or turn it off.`);
  }
  return value;
}

export function normalizeSettings(settings: Settings): Settings {
  if (!isRoundSetting(settings.rounds)) {
    throw new Error('Choose 5, 8, 10, or all rounds.');
  }
  return {
    rounds: settings.rounds,
    timerSec: clampTimer(settings.timerSec),
    guessOwner: Boolean(settings.guessOwner),
  };
}

/** How many photos this draw should take: the round count, or 8 when the room plays every photo. */
export function slotCount(rounds: RoundSetting, alreadyUploaded: number, perPlayerCap = MAX_PHOTOS_PER_PLAYER): number {
  const target = rounds === 'all' ? 8 : rounds;
  const room = Math.max(0, perPlayerCap - alreadyUploaded);
  return Math.max(0, Math.min(target, room));
}

export function canAdvanceReveal(canControl: boolean, revealedAt: number, now: number, serverOffset: number): boolean {
  if (canControl) return true;
  return now + serverOffset - revealedAt >= 12_000;
}

export function timerLabel(seconds: number): string {
  if (!seconds) return 'no timer';
  return `${seconds}s`;
}
