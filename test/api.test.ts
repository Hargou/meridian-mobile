import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { apiUrl, inviteMessage, isRoomCode, normalizeRoomCode, resolveMediaUrl, roomCodeFromLink, roomLink, wsUrl } from '../src/config';
import { ApiError, createApi, type HttpRequest } from '../src/lib/api';
import { buildDraft, draftDelayMs, draftIsArmed } from '../src/lib/draft';
import { canAdvanceReveal, clampTimer, normalizeSettings } from '../src/lib/settings';
import { GameSocket, decideClose, parseServerMessage, reconnectDelay, type SocketLike } from '../src/lib/socket';
import { NEUTRAL_WHEN, type ClientState, type SessionInfo } from '../src/types';

const ORIGIN = 'https://meridian-production-c7d2064e.up.railway.app';

function mockFetch(handler: (url: string, body?: unknown, init?: { method?: string; headers?: Record<string, string> }) => { status: number; json: unknown }): HttpRequest {
  return async (url, init) => {
    const body = init?.body ? (JSON.parse(init.body) as unknown) : undefined;
    const result = handler(url, body, init);
    return {
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      text: async () => (result.json == null ? '' : JSON.stringify(result.json)),
    };
  };
}

describe('API and WebSocket client', () => {
  it('builds the live REST and socket URLs', () => {
    assert.equal(apiUrl('/api/rooms', ORIGIN), `${ORIGIN}/api/rooms`);
    assert.equal(wsUrl(ORIGIN), 'wss://meridian-production-c7d2064e.up.railway.app/ws');
    assert.equal(wsUrl('http://localhost:8787'), 'ws://localhost:8787/ws');
    assert.equal(roomLink('K7MQ', ORIGIN), `${ORIGIN}/?room=K7MQ`);
    assert.equal(resolveMediaUrl('/api/photos/abc?t=tok', ORIGIN), `${ORIGIN}/api/photos/abc?t=tok`);
    assert.equal(resolveMediaUrl('https://cdn.example/p.jpg', ORIGIN), 'https://cdn.example/p.jpg');
  });

  it('reads room codes from shared links', () => {
    assert.equal(roomCodeFromLink(`${ORIGIN}/?room=ab12`), 'AB12');
    assert.equal(roomCodeFromLink(`${ORIGIN}/?room=K7MQH&from=text`), 'K7MQH');
    assert.equal(roomCodeFromLink('meridian://room/k7mqh'), 'K7MQH');
    assert.equal(roomCodeFromLink('meridian:///room/K7MQ'), 'K7MQ');
    assert.equal(roomCodeFromLink('exp://192.168.1.8:8081/--/room/k7mqh'), 'K7MQH');
    assert.equal(normalizeRoomCode('  k7mq '), 'K7MQ');
    assert.equal(normalizeRoomCode(`${ORIGIN}/?room=k7mqh`), 'K7MQH');
    assert.equal(isRoomCode('K7MQ'), true);
    assert.equal(isRoomCode('NO'), false);
    assert.equal(roomCodeFromLink('https://example.com/about'), '');
    assert.equal(
      inviteMessage('k7mqh', ORIGIN),
      `Join my Meridian room K7MQH\n${ORIGIN}/?room=K7MQH`,
    );
  });

  it('creates, joins, searches, and uploads against the room routes', async () => {
    const seen: { url: string; body?: unknown; method?: string; auth?: string }[] = [];
    const api = createApi({
      origin: ORIGIN,
      fetch: mockFetch((url, body, init) => {
        seen.push({ url, body, method: init?.method, auth: init?.headers?.Authorization });
        if (url.endsWith('/api/rooms')) {
          return { status: 200, json: { code: 'K7MQ', token: 'abc', playerId: 'p1', name: 'Ava' } };
        }
        if (url.endsWith('/api/rooms/join')) return { status: 200, json: { code: 'K7MQ', token: 'abc', playerId: 'p2', name: 'Bo' } };
        if (url.endsWith('/api/demo')) return { status: 200, json: { code: 'DEMO', token: 'abc', playerId: 'p1', name: 'Ava' } };
        if (url.includes('/api/geocode')) return { status: 200, json: { results: [{ name: 'Lisbon', lat: 38.7, lng: -9.1 }] } };
        if (url.includes('/api/reverse')) return { status: 200, json: { name: 'Lisbon, Portugal' } };
        if (init?.method === 'PATCH') return { status: 200, json: { photo: { id: 'ph1' } } };
        if (init?.method === 'DELETE') return { status: 200, json: { ok: true } };
        if (url.includes('/photos')) return { status: 200, json: { photo: { id: 'ph1', url: '/api/photos/ph1?t=abc' } } };
        return { status: 500, json: { error: 'nope' } };
      }),
    });

    const created = await api.createRoom('Ava', { rounds: 5, timerSec: 60, guessOwner: false });
    assert.equal(created.code, 'K7MQ');
    assert.equal(seen[0]?.method, 'POST');
    await api.joinRoom('k7mq', 'Bo');
    await api.startDemo('Ava');
    const places = await api.geocode('Lisbon');
    assert.equal(places.results[0]?.name, 'Lisbon');
    const place = await api.reverse(38.7, -9.1);
    assert.equal(place.name, 'Lisbon, Portugal');
    const uploaded = await api.uploadPhoto('K7MQ', 'abc', 'data:image/jpeg;base64,aGVsbG8=', {
      year: 2019,
      month: 6,
      day: 4,
      hour: 16,
      minute: 5,
      lat: 38.7,
      lng: -9.1,
      placeName: 'Lisbon',
    });
    assert.equal(uploaded.photo.id, 'ph1');
    assert.equal(seen.find((call) => String(call.url).includes('/photos') && call.method !== 'PATCH')?.auth, 'Bearer abc');
    const patched = await api.updatePhoto('K7MQ', 'abc', 'ph1', {
      year: 2019,
      month: 6,
      day: 4,
      hour: 16,
      minute: 5,
      lat: 1,
      lng: 2,
      placeName: 'Pin',
    });
    assert.equal(patched.photo.id, 'ph1');
    const removed = await api.removePhoto('K7MQ', 'abc', 'ph1');
    assert.equal(removed.ok, true);
  });

  it('surfaces the server error string', async () => {
    const api = createApi({
      origin: ORIGIN,
      fetch: mockFetch(() => ({ status: 400, json: { error: 'Enter a name to play.' } })),
    });
    await assert.rejects(() => api.createRoom(''), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 400);
      assert.equal(error.message, 'Enter a name to play.');
      return true;
    });
  });

  it('keeps timer settings inside the live rules', () => {
    assert.equal(clampTimer(0), 0);
    assert.equal(clampTimer(90), 90);
    assert.throws(() => clampTimer(3));
    assert.throws(() => clampTimer(601));
    assert.deepEqual(normalizeSettings({ rounds: 8, timerSec: 45, guessOwner: true }).rounds, 8);
  });

  it('builds a partial guess and debounces the draft', () => {
    const empty = buildDraft({
      whereTouched: false,
      whenTouched: false,
      lat: 1,
      lng: 2,
      when: NEUTRAL_WHEN,
      ownerId: 'x',
      guessOwner: true,
    });
    assert.equal(empty.lat, null);
    assert.equal(empty.year, null);
    assert.equal(empty.ownerId, 'x');
    assert.equal(draftIsArmed(empty), false);
    const armed = buildDraft({
      whereTouched: true,
      whenTouched: true,
      lat: 10,
      lng: 20,
      when: { year: 2018, month: 4, day: 2, hour: 9, minute: 30 },
      ownerId: null,
      guessOwner: false,
    });
    assert.equal(armed.lat, 10);
    assert.equal(armed.year, 2018);
    assert.equal(armed.ownerId, null);
    assert.equal(draftDelayMs(Number.POSITIVE_INFINITY), 250);
    assert.equal(draftDelayMs(5000), 250);
    assert.equal(draftDelayMs(100), 0);
  });

  it('lets a guest advance the reveal after twelve seconds', () => {
    assert.equal(canAdvanceReveal(true, 1_000, 2_000, 0), true);
    assert.equal(canAdvanceReveal(false, 10_000, 15_000, 0), false);
    assert.equal(canAdvanceReveal(false, 10_000, 22_000, 0), true);
  });

  it('parses state and error frames', () => {
    assert.equal(parseServerMessage('not-json'), null);
    assert.equal(parseServerMessage({}), null);
    const state = parseServerMessage(JSON.stringify({ type: 'state', state: { code: 'K7MQ', phase: 'lobby' } }));
    assert.equal(state?.type, 'state');
    assert.equal(state?.state?.code, 'K7MQ');
    const error = parseServerMessage({ type: 'error', message: 'Sit this one out.' });
    assert.equal(error?.message, 'Sit this one out.');
  });

  it('says hello, applies state, and reconnects with backoff', () => {
    const sockets: FakeSocket[] = [];
    const statuses: string[] = [];
    const states: string[] = [];
    const errors: string[] = [];
    let unauthorized = 0;
    const pending: { fn: () => void; ms: number }[] = [];
    const session: SessionInfo = { code: 'K7MQ', token: 'tok', playerId: 'p1', name: 'Ava' };
    const game = new GameSocket(
      wsUrl(ORIGIN),
      () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket;
      },
      {
        onState: (next) => states.push(next.code),
        onError: (message) => errors.push(message),
        onStatus: (status) => statuses.push(status),
        onUnauthorized: () => {
          unauthorized += 1;
        },
      },
      {
        set: (fn, ms) => {
          pending.push({ fn, ms });
          return pending.length;
        },
        clear: () => undefined,
      },
    );
    game.start(session);
    assert.equal(statuses[0], 'connecting');
    sockets[0]?.emitOpen();
    assert.deepEqual(JSON.parse(sockets[0]?.sent[0] ?? '{}'), { type: 'hello', code: 'K7MQ', token: 'tok' });
    const state = { code: 'K7MQ', serverNow: 10 } as ClientState;
    sockets[0]?.emitMessage(JSON.stringify({ type: 'state', state }));
    assert.deepEqual(states, ['K7MQ']);
    sockets[0]?.emitMessage({ type: 'error', message: 'Add a photo first.' });
    assert.deepEqual(errors, ['Add a photo first.']);
    assert.equal(game.send({ type: 'start' }), true);

    sockets[0]?.emitClose(1006);
    assert.equal(pending[0]?.ms, reconnectDelay(0));
    pending[0]?.fn();
    sockets[1]?.emitClose(1006);
    assert.equal(pending[1]?.ms, reconnectDelay(1));
    assert.equal(decideClose(4000, false), 'home');
    assert.equal(decideClose(4001, false), 'stop');
    pending[1]?.fn();
    sockets[2]?.emitClose(4004);
    assert.equal(unauthorized, 1);
    assert.equal(sockets.length, 3);
  });
});

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  emitOpen() {
    this.onopen?.();
  }
  emitMessage(data: unknown) {
    this.onmessage?.({ data });
  }
  emitClose(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}
