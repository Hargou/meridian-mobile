/** Live Meridian server. Mobile players share rooms with the website. */
export const API_ORIGIN = 'https://meridian-production-c7d2064e.up.railway.app';

export const PHOTO_LIBRARY_USAGE =
  'Meridian reads the date and place saved with your photos so friends can guess where and when a picture was taken. Nothing is uploaded until you accept a photo.';

export function apiUrl(path: string, origin = API_ORIGIN): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = origin.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function wsUrl(origin = API_ORIGIN): string {
  const url = new URL(origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = '/ws';
  url.search = '';
  url.hash = '';
  return url.toString();
}

export function roomLink(code: string, origin = API_ORIGIN): string {
  return `${origin.replace(/\/$/, '')}/?room=${encodeURIComponent(code)}`;
}

export function resolveMediaUrl(path: string, origin = API_ORIGIN): string {
  return apiUrl(path, origin);
}

/** Pull a room code out of a typed value or a shared Meridian link. */
export function normalizeRoomCode(value: string): string {
  const fromLink = roomCodeFromLink(value);
  if (fromLink) return fromLink;
  const raw = value.trim().toUpperCase();
  const fromUrl = raw.match(/ROOM(?:=|\/)([A-Z0-9]{4,6})/);
  const code = (fromUrl?.[1] ?? raw).replace(/[^A-Z0-9]/g, '');
  return code.slice(0, 6);
}

export function isRoomCode(code: string): boolean {
  return /^[A-Z0-9]{4,6}$/.test(code);
}

/**
 * Room codes from the website link, the app link, or an Expo Go link.
 * `meridian://room/CODE`, `https://…/?room=CODE`, and `exp://…/--/room/CODE` all count.
 */
export function roomCodeFromLink(url: string | null | undefined): string {
  if (!url) return '';
  let decoded = url.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // A malformed escape is still worth scanning as plain text.
  }
  const match = decoded.toUpperCase().match(/(?:[?&#]ROOM=|\/ROOM\/|ROOM=)([A-Z0-9]{4,6})(?:[^A-Z0-9]|$)/);
  if (match) return match[1];
  if (/^[A-Za-z0-9]{4,6}$/.test(decoded)) return decoded.toUpperCase();
  return '';
}

/** Text the host can drop into Messages. The partner can open the web link or type the code. */
export function inviteMessage(code: string, origin = API_ORIGIN): string {
  const clean = normalizeRoomCode(code);
  return `Join my Meridian room ${clean}\n${roomLink(clean, origin)}`;
}

export function cleanPlayerName(value: string): string {
  return value
    .replace(/[\u0000-\u001f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18);
}
