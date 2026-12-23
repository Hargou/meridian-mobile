import { formatDistance, formatPoints, formatTimeGap } from './format';
import type { GuessView } from '../types';

export interface ScoreLine {
  key: 'place' | 'when' | 'who' | 'total';
  label: string;
  detail: string;
  points: number;
  max: number;
}

export function ownerGuessDetail(guess: GuessView, truthOwner: string): string {
  if (!guess.ownerGuessName) return 'No name guessed';
  if (guess.ownerPoints > 0) return `${guess.ownerGuessName} · correct`;
  return `${guess.ownerGuessName} · it was ${truthOwner}`;
}

/** Place, time, owner bonus, and the round total, ready to read as a scorecard. */
export function scoreLines(guess: GuessView, ownerOn: boolean, truthOwner: string): ScoreLine[] {
  const lines: ScoreLine[] = [
    {
      key: 'place',
      label: 'Place',
      detail: guess.distanceKm == null ? 'No pin' : formatDistance(guess.distanceKm),
      points: guess.locationPoints,
      max: 5000,
    },
    {
      key: 'when',
      label: 'When',
      detail:
        guess.year == null ? 'No time' : formatTimeGap(guess.yearDiff ?? 0, guess.dayDiff ?? 0, guess.minuteDiff ?? 0),
      points: guess.timePoints,
      max: 5000,
    },
  ];
  if (ownerOn) {
    lines.push({
      key: 'who',
      label: 'Who',
      detail: ownerGuessDetail(guess, truthOwner),
      points: guess.ownerPoints,
      max: 1000,
    });
  }
  lines.push({
    key: 'total',
    label: 'Total',
    detail: `${formatPoints(guess.total)} this round`,
    points: guess.total,
    max: ownerOn ? 11000 : 10000,
  });
  return lines;
}

/** Your scorecard first, then everyone else in the order the server sent. */
export function guessesForReveal<T extends { playerId: string }>(guesses: T[], youId: string): T[] {
  const mine = guesses.filter((guess) => guess.playerId === youId);
  const rest = guesses.filter((guess) => guess.playerId !== youId);
  return [...mine, ...rest];
}
