import { YEAR_MAX, YEAR_MIN, type WhenParts } from '../types';

export function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeap(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  if (month < 1 || month > 12) return 30;
  return 31;
}

export function clampWhen(when: WhenParts): WhenParts {
  const year = clampInt(when.year, YEAR_MIN, YEAR_MAX);
  const month = clampInt(when.month, 1, 12);
  const day = clampInt(when.day, 1, daysInMonth(year, month));
  const hour = clampInt(when.hour, 0, 23);
  const minute = clampInt(when.minute, 0, 59);
  return { year, month, day, hour, minute };
}

export function withWhen(current: WhenParts, partial: Partial<WhenParts>): WhenParts {
  return clampWhen({ ...current, ...partial });
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * MediaLibrary reports creationTime in seconds. Some callers pass milliseconds.
 * Returns null when the instant is missing or outside the years the server accepts.
 */
export function partsFromEpoch(value: number | null | undefined, timeZoneOffsetMinutes?: number): WhenParts | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  const ms = value < 1e12 ? value * 1000 : value;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  const shifted =
    timeZoneOffsetMinutes == null ? date : new Date(date.getTime() - timeZoneOffsetMinutes * 60_000);
  const year = timeZoneOffsetMinutes == null ? date.getFullYear() : shifted.getUTCFullYear();
  const month = (timeZoneOffsetMinutes == null ? date.getMonth() : shifted.getUTCMonth()) + 1;
  const day = timeZoneOffsetMinutes == null ? date.getDate() : shifted.getUTCDate();
  const hour = timeZoneOffsetMinutes == null ? date.getHours() : shifted.getUTCHours();
  const minute = timeZoneOffsetMinutes == null ? date.getMinutes() : shifted.getUTCMinutes();
  if (year < YEAR_MIN || year > YEAR_MAX) return null;
  return { year, month, day, hour, minute };
}

export function validLatLng(
  lat: number | null | undefined,
  lng: number | null | undefined,
): { lat: number; lng: number } | null {
  if (lat == null || lng == null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function cleanPlaceName(value: string): string {
  return value
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function coordinateLabel(lat: number, lng: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lng).toFixed(2)}° ${ew}`;
}

/** Dimensions that fit inside a square of `maxEdge`, or null when no resize is needed. */
export function fittedSize(
  width: number,
  height: number,
  maxEdge = 1920,
): { width: number; height: number } | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const edge = Math.max(width, height);
  if (edge <= maxEdge) return null;
  const scale = maxEdge / edge;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export interface MapPoint {
  latitude: number;
  longitude: number;
}

export interface MapRegion extends MapPoint {
  latitudeDelta: number;
  longitudeDelta: number;
}

/** Region that frames every pin, widening a single point so it is not a speck. */
export function regionForPoints(points: MapPoint[], pad = 1.6): MapRegion {
  const usable = points.filter((point) => validLatLng(point.latitude, point.longitude));
  if (!usable.length) {
    return { latitude: 20, longitude: 0, latitudeDelta: 80, longitudeDelta: 80 };
  }
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const point of usable) {
    minLat = Math.min(minLat, point.latitude);
    maxLat = Math.max(maxLat, point.latitude);
    minLng = Math.min(minLng, point.longitude);
    maxLng = Math.max(maxLng, point.longitude);
  }
  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;
  const latitudeDelta = Math.min(160, Math.max(0.08, latSpan * pad || 0.4));
  const longitudeDelta = Math.min(160, Math.max(0.08, lngSpan * pad || 0.4));
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta,
    longitudeDelta,
  };
}

type ExifBag = Record<string, unknown> | null | undefined;

/** Read GPS from an ImagePicker EXIF bag. Degrees, rationals, and "deg,min,sec" strings are accepted. */
export function exifGps(exif: ExifBag): { lat: number; lng: number } | null {
  if (!exif) return null;
  const lat = signedCoordinate(exif.GPSLatitude ?? exif.latitude, exif.GPSLatitudeRef ?? exif.latitudeRef, 'S');
  const lng = signedCoordinate(exif.GPSLongitude ?? exif.longitude, exif.GPSLongitudeRef ?? exif.longitudeRef, 'W');
  return validLatLng(lat, lng);
}

export function exifWhen(exif: ExifBag): WhenParts | null {
  if (!exif) return null;
  const raw = exif.DateTimeOriginal ?? exif.DateTimeDigitized ?? exif.DateTime ?? exif.CreateDate;
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(\d{4})[:\-/.](\d{1,2})[:\-/.](\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
  if (!match) return null;
  const when = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
  };
  if (when.year < YEAR_MIN || when.year > YEAR_MAX) return null;
  if (when.month < 1 || when.month > 12) return null;
  if (when.day < 1 || when.day > daysInMonth(when.year, when.month)) return null;
  if (when.hour < 0 || when.hour > 23 || when.minute < 0 || when.minute > 59) return null;
  return when;
}

function signedCoordinate(value: unknown, ref: unknown, negativeRef: string): number | null {
  const magnitude = coordinateMagnitude(value);
  if (magnitude == null) return null;
  const letter = String(ref ?? '').trim().toUpperCase();
  return letter.startsWith(negativeRef) ? -Math.abs(magnitude) : magnitude;
}

function coordinateMagnitude(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.abs(value);
  if (typeof value === 'string') {
    const pieces = value
      .split(/[, ]+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (!pieces.length) return null;
    const parts = pieces.map(rationalToNumber).filter((part): part is number => part != null);
    if (!parts.length) return null;
    if (parts.length === 1) return Math.abs(parts[0]);
    return Math.abs(parts[0] + (parts[1] ?? 0) / 60 + (parts[2] ?? 0) / 3600);
  }
  if (Array.isArray(value)) {
    const parts = value.map(rationalToNumber).filter((part): part is number => part != null);
    if (!parts.length) return null;
    if (parts.length === 1) return Math.abs(parts[0]);
    return Math.abs(parts[0] + (parts[1] ?? 0) / 60 + (parts[2] ?? 0) / 3600);
  }
  return null;
}

function rationalToNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const ratio = value.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
    if (ratio) {
      const den = Number(ratio[2]);
      if (!den) return null;
      return Number(ratio[1]) / den;
    }
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  if (Array.isArray(value) && value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
    if (!value[1]) return null;
    return value[0] / value[1];
  }
  return null;
}
