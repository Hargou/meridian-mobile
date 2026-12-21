import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { roomCodeFromLink, normalizeRoomCode } from '../src/config';
import { clockOffset, remainingMs, shouldResume } from '../src/lib/clock';
import { isDuplicateUpload, parseAssetIds, rememberAsset } from '../src/lib/duplicates';
import { formatCountdown } from '../src/lib/format';
import { PrefetchQueue } from '../src/lib/prefetch';
import { parseReaction } from '../src/lib/reactions';
import { awardsFor, memoryFromReveal, rememberRound, type MemoryRound } from '../src/lib/recap';
import { sampleRandomAsset, type AssetPage, type AssetSummary, type PageQuery } from '../src/lib/sampling';
import { parseSavedSession, sessionExpired } from '../src/lib/sessionParse';
import { GameSocket, probeSession, reconnectDelay, type SocketLike } from '../src/lib/socket';
import { surpriseProgress, surpriseTarget, surpriseTries, uploadSurpriseBatch } from '../src/lib/surprise';
import { guessYearBounds, singleYear } from '../src/lib/years';
import type { ClientState, SessionInfo } from '../src/types';

const ORIGIN = 'https://meridian-production-c7d2064e.up.railway.app';

describe('photo roulette reliability', () => {
  it('hands back a prefetched photo without waiting on a second draw', async () => {
    const queue = new PrefetchQueue<string>();
    let loads = 0;
    queue.prime(async () => {
      loads += 1;
      return 'next-photo';
    });
    const taken = await queue.take(async () => {
      loads += 1;
      return 'fallback';
    });
    assert.equal(taken, 'next-photo');
    assert.equal(loads, 1);
    assert.equal(queue.peek(), null);
  });

  it('waits for an in-flight prefetch, then draws if that prefetch failed', async () => {
    const queue = new PrefetchQueue<string>();
    queue.prime(async () => {
      throw new Error('iCloud download failed');
    });
    const taken = await queue.take(async () => 'redraw');
    assert.equal(taken, 'redraw');
  });

  it('does not refill the queue after it is cleared', async () => {
    const queue = new PrefetchQueue<string>();
    let release: (value: string) => void = () => undefined;
    queue.prime(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    queue.clear();
    release('stale');
    await Promise.resolve();
    assert.equal(queue.peek(), null);
  });

  it('treats a 409 or an already-uploaded message as a duplicate', () => {
    assert.equal(isDuplicateUpload(409, 'Conflict'), true);
    assert.equal(isDuplicateUpload(400, 'That photo is already in the room.'), true);
    assert.equal(isDuplicateUpload(400, 'Duplicate photo'), true);
    assert.equal(isDuplicateUpload(400, 'Add a date.'), false);
    assert.deepEqual(rememberAsset(['a'], 'b'), ['a', 'b']);
    assert.deepEqual(rememberAsset(['a'], 'a'), ['a']);
    assert.deepEqual(parseAssetIds('["ph1","",2]'), ['ph1']);
    assert.deepEqual(parseAssetIds('nope'), []);
  });

  it('skips an iCloud photo that will not download and deals another', async () => {
    const all: AssetSummary[] = [
      { id: 'cloud', uri: 'file://cloud.jpg', width: 100, height: 100, creationTime: 1 },
      { id: 'local', uri: 'file://local.jpg', width: 100, height: 100, creationTime: 2 },
    ];
    let draws = 0;
    const drawn = await sampleRandomAsset({
      platform: 'android',
      random: () => {
        draws += 1;
        return draws === 1 ? 0 : 0.9;
      },
      fetchPage: async (query: PageQuery): Promise<AssetPage<AssetSummary>> => {
        if (query.first === 1 && query.after == null) {
          return { assets: [all[0]!], endCursor: '0', hasNextPage: true, totalCount: 2 };
        }
        const index = query.after == null ? 0 : Number(query.after) + 1;
        return {
          assets: all[index] ? [all[index]!] : [],
          endCursor: String(index),
          hasNextPage: index + 1 < all.length,
          totalCount: all.length,
        };
      },
      getInfo: async (id) => {
        if (id === 'cloud') throw new Error('iCloud download failed');
        return { localUri: 'file://local.jpg', creationTime: 2, location: null };
      },
    });
    assert.equal(drawn?.photo.id, 'local');
  });

  it('uploads a surprise batch and reports Uploading 2 of 3', async () => {
    assert.equal(surpriseTarget(5, 3), 3);
    assert.equal(surpriseTarget(2, 3), 2);
    assert.equal(surpriseTarget(0, 3), 0);
    assert.equal(surpriseProgress(0, 3), 'Uploading 1 of 3…');
    assert.equal(surpriseProgress(1, 3), 'Uploading 2 of 3…');
    assert.equal(surpriseTries(3), 30);

    const photos = [
      { id: 'skip-me', ready: false },
      { id: 'one', ready: true },
      { id: 'dup', ready: true },
      { id: 'two', ready: true },
      { id: 'three', ready: true },
    ];
    const labels: string[] = [];
    const uploaded: string[] = [];
    const result = await uploadSurpriseBatch({
      target: 3,
      maxTries: surpriseTries(3),
      next: async () => photos.shift() ?? null,
      ready: (photo) => photo.ready,
      upload: async (photo) => {
        if (photo.id === 'dup') return 'skip';
        uploaded.push(photo.id);
        return 'kept';
      },
      onProgress: (label) => labels.push(label),
    });
    assert.equal(result.kept, 3);
    assert.deepEqual(uploaded, ['one', 'two', 'three']);
    assert.ok(labels.includes('Uploading 2 of 3…'));
  });
});

describe('session recovery', () => {
  it('backs off reconnects and caps the wait', () => {
    assert.equal(reconnectDelay(0), 400);
    assert.equal(reconnectDelay(1), 800);
    assert.equal(reconnectDelay(2), 1600);
    assert.equal(reconnectDelay(3), 3200);
    assert.equal(reconnectDelay(4), 4000);
    assert.equal(reconnectDelay(8), 4000);
  });

  it('resumes only when the app returns to the foreground', () => {
    assert.equal(shouldResume('background', 'active'), true);
    assert.equal(shouldResume('inactive', 'active'), true);
    assert.equal(shouldResume('active', 'active'), false);
    assert.equal(shouldResume('active', 'background'), false);
  });

  it('re-hellos an open socket and reopens a closed one', () => {
    const sockets: FakeSocket[] = [];
    const session: SessionInfo = { code: 'K7MQ', token: 'token-123', playerId: 'p1', name: 'Ava' };
    const game = new GameSocket(
      'wss://example.test/ws',
      () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket;
      },
      {
        onState: () => undefined,
        onError: () => undefined,
        onStatus: () => undefined,
        onUnauthorized: () => undefined,
      },
    );
    game.start(session);
    sockets[0]?.emitOpen();
    game.resume();
    assert.equal(sockets.length, 1);
    assert.deepEqual(JSON.parse(sockets[0]?.sent[1] ?? '{}'), { type: 'hello', code: 'K7MQ', token: 'token-123' });
    sockets[0]!.readyState = 3;
    game.resume();
    assert.equal(sockets.length, 2);
    sockets[1]?.emitOpen();
    assert.deepEqual(JSON.parse(sockets[1]?.sent[0] ?? '{}'), { type: 'hello', code: 'K7MQ', token: 'token-123' });
    game.stop();
  });

  it('keeps the countdown on the server clock after the phone was away', () => {
    const offset = clockOffset(1_000_000, 1_000_450);
    assert.equal(offset, -450);
    assert.equal(remainingMs(1_012_000, 1_005_000, offset), 7_450);
    assert.equal(remainingMs(null, 1_005_000, offset), null);
    assert.equal(clockOffset(undefined, 10), 0);
    const clock = formatCountdown(remainingMs(1_012_000, 1_005_000, offset) ?? 0);
    assert.equal(clock.seconds, 8);
    assert.equal(clock.urgent, true);
  });

  it('accepts a saved seat and rejects a stale or broken one', () => {
    const saved = parseSavedSession(JSON.stringify({ code: 'k7mq', token: 'token-123', playerId: 'p1', name: 'Ava' }));
    assert.deepEqual(saved, { code: 'K7MQ', token: 'token-123', playerId: 'p1', name: 'Ava' });
    assert.equal(parseSavedSession('{"code":"K7","token":"token-123","playerId":"p1"}'), null);
    assert.equal(parseSavedSession('{"code":"K7MQ","token":"short","playerId":"p1"}'), null);
    assert.equal(parseSavedSession('not-json'), null);
    assert.equal(sessionExpired(404, null), true);
    assert.equal(sessionExpired(null, 4004), true);
    assert.equal(sessionExpired(null, 4000), true);
    assert.equal(sessionExpired(200, 1006), false);
  });

  it('probes a saved seat and reports a room that is gone', async () => {
    const session: SessionInfo = { code: 'K7MQ', token: 'token-123', playerId: 'p1', name: 'Ava' };
    const live = await probeSession(
      'wss://example.test/ws',
      () => {
        const socket = new FakeSocket();
        queueMicrotask(() => {
          socket.emitOpen();
          socket.emitMessage(JSON.stringify({ type: 'state', state: { code: 'K7MQ' } }));
        });
        return socket;
      },
      session,
      200,
    );
    assert.equal(live, 'live');

    const gone = await probeSession(
      'wss://example.test/ws',
      () => {
        const socket = new FakeSocket();
        queueMicrotask(() => socket.emitClose(4004));
        return socket;
      },
      session,
      200,
    );
    assert.equal(gone, 'gone');
  });
});

describe('deep links', () => {
  it('reads codes from app links, web links, and messy paste', () => {
    assert.equal(roomCodeFromLink('meridian://room/NO'), '');
    assert.equal(roomCodeFromLink('meridian://room/K7MQ'), 'K7MQ');
    assert.equal(roomCodeFromLink('  meridian://room/k7mqh  '), 'K7MQH');
    assert.equal(roomCodeFromLink(`${ORIGIN}/?room=k7mq`), 'K7MQ');
    assert.equal(roomCodeFromLink(`  ${ORIGIN}/?room=Ab12  `), 'AB12');
    assert.equal(roomCodeFromLink('HTTPS://MERIDIAN-PRODUCTION-C7D2064E.UP.RAILWAY.APP/?ROOM=k7mqh'), 'K7MQH');
    assert.equal(normalizeRoomCode('  k7mqh '), 'K7MQH');
    assert.equal(normalizeRoomCode('meridian://room/k7mq'), 'K7MQ');
    assert.equal(roomCodeFromLink(''), '');
    assert.equal(roomCodeFromLink(null), '');
  });
});

describe('year bounds', () => {
  it('keeps minYear and maxYear, including a single-year room', () => {
    assert.deepEqual(guessYearBounds(1998, 2024, 2010, 2026), { minYear: 1998, maxYear: 2024 });
    const one = guessYearBounds(2016, 2016, 2000, 2026);
    assert.equal(singleYear(one), true);
    assert.equal(one.minYear, 2016);
    assert.equal(one.maxYear, 2016);
  });
});

describe('final memories and awards', () => {
  it('builds a round memory from the reveal and names the closest pin', () => {
    const memory = memoryFromReveal({
      index: 2,
      total: 5,
      photoUrl: '/api/photos/ph1',
      revealedAt: 1,
      lastRound: false,
      truth: {
        lat: 38.7,
        lng: -9.1,
        year: 2019,
        month: 6,
        day: 4,
        hour: 16,
        minute: 5,
        placeName: 'Lisbon',
        ownerId: 'p1',
        ownerName: 'Ava',
        ownerColor: '#c8372d',
      },
      guesses: [
        guess('p2', 'Bo', 12.4),
        guess('p3', 'Cy', 3.2),
      ],
      leaderboard: [],
    });
    assert.equal(memory.placeName, 'Lisbon');
    assert.equal(memory.ownerName, 'Ava');
    assert.equal(memory.closestName, 'Cy');
    assert.equal(memory.closestKm, 3.2);
    assert.match(memory.when, /June 4, 2019/);

    const rounds = rememberRound([memory], { ...memory, closestKm: 1 });
    assert.equal(rounds.length, 1);
    assert.equal(rounds[0]?.closestKm, 1);
  });

  it('awards Sharpest Eye, Closest Pin, Time Traveler, and a hard photo', () => {
    const memories: MemoryRound[] = [
      {
        index: 1,
        photoUrl: '/p',
        placeName: 'Far place',
        when: 'June 4, 2019',
        ownerName: 'Ava',
        ownerColor: '#c8372d',
        closestName: 'Bo',
        closestKm: 80,
      },
    ];
    const awards = awardsFor(
      [{ id: 'p1', name: 'Ava', score: 8200, color: '#c8372d', rank: 1 }],
      {
        standings: [],
        closestPlace: { playerId: 'p2', name: 'Bo', color: '#14120e', roundIndex: 2, distanceKm: 0.4 },
        closestTime: { playerId: 'p1', name: 'Ava', color: '#c8372d', roundIndex: 1, yearDiff: 0, dayDiff: 0, minuteDiff: 4 },
        credits: [],
      },
      memories,
    );
    assert.deepEqual(
      awards.map((award) => award.title),
      ['Sharpest Eye', 'Closest Pin', 'Time Traveler', 'Hardest Photo'],
    );
    assert.equal(awards[0]?.name, 'Ava');
    assert.equal(awards[3]?.name, 'Far place');
  });

  it('reads a reaction the server echoed and ignores an unknown emoji', () => {
    assert.deepEqual(parseReaction({ type: 'react', emoji: '🔥', name: 'Bo', playerId: 'p2' }), {
      emoji: '🔥',
      name: 'Bo',
      playerId: 'p2',
    });
    assert.equal(parseReaction({ type: 'react', emoji: 'nope' }), null);
    assert.equal(parseReaction({ type: 'state' }), null);
  });
});

function guess(playerId: string, name: string, distanceKm: number): NonNullable<ClientState['reveal']>['guesses'][number] {
  return {
    playerId,
    name,
    color: '#14120e',
    submitted: true,
    lat: 1,
    lng: 2,
    year: 2019,
    month: 6,
    day: 4,
    hour: 16,
    minute: 5,
    ownerGuessId: null,
    ownerGuessName: null,
    distanceKm,
    yearDiff: 0,
    dayDiff: 0,
    minuteDiff: 0,
    locationPoints: 100,
    timePoints: 100,
    ownerPoints: 0,
    total: 200,
  };
}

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
    this.readyState = 1;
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
