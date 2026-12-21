/** Offset that turns a phone clock into the server clock. */
export function clockOffset(serverNow: number | null | undefined, clientNow: number): number {
  if (serverNow == null || !Number.isFinite(serverNow) || !Number.isFinite(clientNow)) return 0;
  return serverNow - clientNow;
}

/** Milliseconds left in the round, using the last server offset. Null when the round is untimed. */
export function remainingMs(endsAt: number | null | undefined, clientNow: number, offset: number): number | null {
  if (endsAt == null || !Number.isFinite(endsAt)) return null;
  const safeOffset = Number.isFinite(offset) ? offset : 0;
  return endsAt - (clientNow + safeOffset);
}

/** True when returning to the foreground should refresh the socket and the clock. */
export function shouldResume(previous: string, next: string): boolean {
  return next === 'active' && previous !== 'active';
}
