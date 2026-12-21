import type { SessionInfo } from '../types';

/** Accept a stored seat only when the room, token, and player are all present. */
export function parseSavedSession(raw: string | null | undefined): SessionInfo | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SessionInfo>;
    if (!parsed || typeof parsed !== 'object') return null;
    const code = typeof parsed.code === 'string' ? parsed.code.trim().toUpperCase() : '';
    const token = typeof parsed.token === 'string' ? parsed.token.trim() : '';
    const playerId = typeof parsed.playerId === 'string' ? parsed.playerId.trim() : '';
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    if (!/^[A-Z0-9]{4,6}$/.test(code) || token.length < 8 || !playerId) return null;
    return { code, token, playerId, name };
  } catch {
    return null;
  }
}

export function sessionExpired(status: number | null, closeCode: number | null): boolean {
  return status === 404 || status === 401 || closeCode === 4000 || closeCode === 4004;
}
