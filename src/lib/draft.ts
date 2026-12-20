import { NEUTRAL_WHEN, type DraftInput, type WhenParts } from '../types';

export function draftDelayMs(remainMs: number): number {
  if (!Number.isFinite(remainMs)) return 250;
  if (remainMs < 800) return 0;
  return 250;
}

export function buildDraft(input: {
  whereTouched: boolean;
  whenTouched: boolean;
  lat: number | null;
  lng: number | null;
  when: WhenParts;
  ownerId: string | null;
  guessOwner: boolean;
}): DraftInput {
  const where = input.whereTouched && input.lat != null && input.lng != null;
  return {
    lat: where ? input.lat : null,
    lng: where ? input.lng : null,
    year: input.whenTouched ? input.when.year : null,
    month: input.whenTouched ? input.when.month : null,
    day: input.whenTouched ? input.when.day : null,
    hour: input.whenTouched ? input.when.hour : null,
    minute: input.whenTouched ? input.when.minute : null,
    ownerId: input.guessOwner ? input.ownerId : null,
  };
}

export function whenFromDraft(draft: DraftInput | null | undefined): WhenParts {
  if (!draft || draft.year == null) return { ...NEUTRAL_WHEN };
  return {
    year: draft.year,
    month: draft.month ?? NEUTRAL_WHEN.month,
    day: draft.day ?? NEUTRAL_WHEN.day,
    hour: draft.hour ?? NEUTRAL_WHEN.hour,
    minute: draft.minute ?? NEUTRAL_WHEN.minute,
  };
}

export function draftIsArmed(draft: DraftInput): boolean {
  const where = draft.lat != null && draft.lng != null;
  const when = draft.year != null && draft.month != null && draft.day != null && draft.hour != null && draft.minute != null;
  return where || when;
}
