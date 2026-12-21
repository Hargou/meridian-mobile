import { formatWhen } from './format';
import type { ClientState, RevealTruth, Standing } from '../types';

export interface MemoryRound {
  index: number;
  photoUrl: string;
  placeName: string;
  when: string;
  ownerName: string;
  ownerColor: string;
  closestName: string | null;
  closestKm: number | null;
}

export interface Award {
  title: string;
  name: string;
  detail: string;
}

type Reveal = NonNullable<ClientState['reveal']>;

export function memoryFromReveal(reveal: Reveal): MemoryRound {
  let closestName: string | null = null;
  let closestKm: number | null = null;
  for (const guess of reveal.guesses) {
    if (!guess.submitted || guess.distanceKm == null) continue;
    if (closestKm == null || guess.distanceKm < closestKm) {
      closestKm = guess.distanceKm;
      closestName = guess.name;
    }
  }
  const truth: RevealTruth = reveal.truth;
  return {
    index: reveal.index,
    photoUrl: reveal.photoUrl,
    placeName: truth.placeName || 'Dropped pin',
    when: formatWhen(truth.year, truth.month, truth.day, truth.hour, truth.minute),
    ownerName: truth.ownerName,
    ownerColor: truth.ownerColor,
    closestName,
    closestKm,
  };
}

export function rememberRound(rounds: MemoryRound[], next: MemoryRound): MemoryRound[] {
  const without = rounds.filter((round) => round.index !== next.index);
  return [...without, next].sort((a, b) => a.index - b.index);
}

export function awardsFor(
  standings: Standing[],
  final: NonNullable<ClientState['final']>,
  memories: MemoryRound[],
): Award[] {
  const awards: Award[] = [];
  const winner = standings[0];
  if (winner) {
    awards.push({
      title: 'Sharpest Eye',
      name: winner.name,
      detail: `${Math.round(winner.score).toLocaleString('en-US')} points`,
    });
  }
  if (final.closestPlace) {
    awards.push({
      title: 'Closest Pin',
      name: final.closestPlace.name,
      detail: `Round ${final.closestPlace.roundIndex}`,
    });
  }
  if (final.closestTime) {
    awards.push({
      title: 'Time Traveler',
      name: final.closestTime.name,
      detail: `Round ${final.closestTime.roundIndex}`,
    });
  }
  const hardest = [...memories]
    .filter((round) => round.closestKm != null)
    .sort((a, b) => (b.closestKm ?? 0) - (a.closestKm ?? 0))[0];
  if (hardest && hardest.closestKm != null && hardest.closestKm >= 50) {
    awards.push({
      title: 'Hardest Photo',
      name: hardest.placeName,
      detail: `Round ${hardest.index}`,
    });
  }
  return awards;
}
