import { apiUrl } from '../config';
import type { PhotoMeta, PlaceHit, SessionInfo, Settings, YourPhoto } from '../types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface HttpResponse {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}

export interface HttpInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export type HttpRequest = (url: string, init?: HttpInit) => Promise<HttpResponse>;

export interface ApiClient {
  createRoom: (name: string, settings?: Settings) => Promise<SessionInfo>;
  joinRoom: (code: string, name: string) => Promise<SessionInfo>;
  startDemo: (name: string) => Promise<SessionInfo>;
  geocode: (q: string) => Promise<{ results: PlaceHit[] }>;
  reverse: (lat: number, lng: number) => Promise<{ name: string }>;
  uploadPhoto: (code: string, token: string, imageBase64: string, meta: PhotoMeta) => Promise<{ photo: YourPhoto }>;
  updatePhoto: (code: string, token: string, id: string, meta: PhotoMeta) => Promise<{ photo: YourPhoto }>;
  removePhoto: (code: string, token: string, id: string) => Promise<{ ok: boolean }>;
}

async function fromFetch(url: string, init?: HttpInit): Promise<HttpResponse> {
  const response = await fetch(url, init);
  return {
    ok: response.ok,
    status: response.status,
    text: () => response.text(),
  };
}

export function createApi(options: { origin: string; fetch?: HttpRequest }): ApiClient {
  const request = options.fetch ?? fromFetch;

  async function call<T>(path: string, init: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
    const response = await request(apiUrl(path, options.origin), {
      method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const text = await response.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      const message =
        data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
          ? (data as { error: string }).error
          : 'Something went wrong.';
      throw new ApiError(response.status, message);
    }
    return data as T;
  }

  return {
    createRoom: (name, settings) => call<SessionInfo>('/api/rooms', { body: settings ? { name, settings } : { name } }),
    joinRoom: (code, name) => call<SessionInfo>('/api/rooms/join', { body: { code, name } }),
    startDemo: (name) => call<SessionInfo>('/api/demo', { body: { name } }),
    geocode: (q) => call<{ results: PlaceHit[] }>(`/api/geocode?q=${encodeURIComponent(q)}`),
    reverse: (lat, lng) => call<{ name: string }>(`/api/reverse?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`),
    uploadPhoto: (code, token, imageBase64, meta) =>
      call<{ photo: YourPhoto }>(`/api/rooms/${encodeURIComponent(code)}/photos`, {
        token,
        body: { imageBase64, meta },
      }),
    updatePhoto: (code, token, id, meta) =>
      call<{ photo: YourPhoto }>(`/api/rooms/${encodeURIComponent(code)}/photos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        token,
        body: { meta },
      }),
    removePhoto: (code, token, id) =>
      call<{ ok: boolean }>(`/api/rooms/${encodeURIComponent(code)}/photos/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token,
      }),
  };
}
