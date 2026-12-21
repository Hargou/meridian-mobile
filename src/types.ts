export type Phase = 'lobby' | 'round' | 'reveal' | 'final';
export type RoundSetting = 5 | 8 | 10 | 'all';
/** 0 turns the countdown off. Any other value is the round length in whole seconds. */
export type TimerSetting = number;

export const TIMER_MIN_SEC = 5;
export const TIMER_MAX_SEC = 600;
export const TIMER_PRESETS = [30, 45, 60, 90, 120, 180] as const;
export const MAX_PHOTOS_PER_PLAYER = 15;
export const YEAR_MIN = 1850;
export const YEAR_MAX = 2035;

export interface Settings {
  rounds: RoundSetting;
  timerSec: TimerSetting;
  guessOwner: boolean;
}

export interface PhotoMeta {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  lat: number;
  lng: number;
  placeName: string;
}

export interface YourPhoto extends PhotoMeta {
  id: string;
  url: string;
}

export interface PlayerView {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  photoCount: number;
  isHost: boolean;
  isYou: boolean;
  isBot: boolean;
  color: string;
  activity: string | null;
}

export interface GuessView {
  playerId: string;
  name: string;
  color: string;
  submitted: boolean;
  lat: number | null;
  lng: number | null;
  year: number | null;
  month: number | null;
  day: number | null;
  hour: number | null;
  minute: number | null;
  ownerGuessId: string | null;
  ownerGuessName: string | null;
  distanceKm: number | null;
  yearDiff: number | null;
  dayDiff: number | null;
  minuteDiff: number | null;
  locationPoints: number;
  timePoints: number;
  ownerPoints: number;
  total: number;
}

export interface RevealTruth {
  lat: number;
  lng: number;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  placeName: string;
  ownerId: string;
  ownerName: string;
  ownerColor: string;
}

export interface Standing {
  id: string;
  name: string;
  score: number;
  color: string;
  rank: number;
}

export interface Credit {
  title: string;
  author: string;
  license: string;
  source: string;
}

export interface DraftInput {
  lat: number | null;
  lng: number | null;
  year: number | null;
  month: number | null;
  day: number | null;
  hour: number | null;
  minute: number | null;
  ownerId: string | null;
}

export interface ClientState {
  code: string;
  demo: boolean;
  phase: Phase;
  settings: Settings;
  you: { id: string; name: string; color: string };
  players: PlayerView[];
  yourPhotos: YourPhoto[];
  canControl: boolean;
  inThisGame: boolean;
  playablePhotos: number;
  plannedRounds: number;
  /** Earliest photo year in the room. Absent on an older server. */
  minYear?: number;
  /** At least the current year, and at least the newest photo year. Absent on an older server. */
  maxYear?: number;
  serverNow: number;
  round: null | {
    index: number;
    total: number;
    photoUrl: string;
    endsAt: number | null;
    youAreOwner: boolean;
    youShouldGuess: boolean;
    lockedIds: string[];
    guesserIds: string[];
    ownerOptions: { id: string; name: string; color: string }[];
    yourGuess: null | DraftInput;
    yourDraft: null | DraftInput;
  };
  reveal: null | {
    index: number;
    total: number;
    photoUrl: string;
    truth: RevealTruth;
    guesses: GuessView[];
    leaderboard: Standing[];
    lastRound: boolean;
    revealedAt: number;
  };
  final: null | {
    standings: Standing[];
    closestPlace: null | {
      playerId: string;
      name: string;
      color: string;
      roundIndex: number;
      distanceKm: number;
    };
    closestTime: null | {
      playerId: string;
      name: string;
      color: string;
      roundIndex: number;
      yearDiff: number;
      dayDiff: number;
      minuteDiff: number;
    };
    credits: Credit[];
  };
}

export interface SessionInfo {
  code: string;
  token: string;
  playerId: string;
  name: string;
}

export interface PlaceHit {
  name: string;
  lat: number;
  lng: number;
}

export type ClientMessage =
  | { type: 'hello'; code: string; token: string }
  | { type: 'settings'; settings: Settings }
  | { type: 'start' }
  | { type: 'guess'; guess: DraftInput }
  | { type: 'draft'; guess: DraftInput }
  | { type: 'unlock' }
  | { type: 'reveal' }
  | { type: 'next' }
  | { type: 'again' }
  | { type: 'activity'; activity: 'adding photos' | null }
  | { type: 'react'; emoji: string };

export interface WhenParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export const NEUTRAL_WHEN: WhenParts = { year: 2000, month: 6, day: 15, hour: 14, minute: 0 };
