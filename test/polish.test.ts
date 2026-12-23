import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { roomLink } from '../src/config';
import { layoutScale } from '../src/lib/layout';
import { modalAnimation, motionMs } from '../src/lib/motion';
import { shouldPulse } from '../src/lib/pulse';
import { hasFinderPattern, qrDark, qrMatrix } from '../src/lib/qr';
import { guessesForReveal, scoreLines } from '../src/lib/scoreboard';
import type { GuessView } from '../src/types';

describe('lobby QR', () => {
  it('encodes the room web link as a scannable matrix on device', () => {
    const url = roomLink('K7MQH');
    assert.equal(url, 'https://meridian-production-c7d2064e.up.railway.app/?room=K7MQH');
    const matrix = qrMatrix(url);
    assert.equal(matrix.modules.length, matrix.size * matrix.size);
    assert.ok(matrix.size >= 21);
    assert.equal(hasFinderPattern(matrix), true);
    assert.equal(qrDark(matrix, 0, 0), true);
    assert.equal(qrDark(matrix, -1, 0), false);
  });

  it('rejects an empty payload', () => {
    assert.throws(() => qrMatrix('   '));
  });
});

describe('reveal scorecard', () => {
  it('lists place, time, owner bonus, and the total', () => {
    const lines = scoreLines(sampleGuess(), true, 'Ava');
    assert.deepEqual(
      lines.map((line) => line.key),
      ['place', 'when', 'who', 'total'],
    );
    assert.equal(lines[0]?.detail, '3.2 km');
    assert.equal(lines[0]?.points, 4100);
    assert.equal(lines[1]?.points, 3320);
    assert.equal(lines[2]?.detail, 'Ava · correct');
    assert.equal(lines[2]?.points, 1000);
    assert.equal(lines[3]?.points, 8420);
  });

  it('omits the owner row when that bonus is off', () => {
    const lines = scoreLines(sampleGuess(), false, 'Ava');
    assert.deepEqual(
      lines.map((line) => line.key),
      ['place', 'when', 'total'],
    );
  });

  it('puts your scorecard first', () => {
    const ordered = guessesForReveal(
      [
        { playerId: 'p2', name: 'Bo' },
        { playerId: 'p1', name: 'Ava' },
      ],
      'p1',
    );
    assert.deepEqual(
      ordered.map((guess) => guess.playerId),
      ['p1', 'p2'],
    );
  });
});

describe('phone layout and motion', () => {
  it('shrinks the home title, room code, maps, and QR on an iPhone SE', () => {
    const se = layoutScale(375, 667);
    const island = layoutScale(393, 852);
    assert.equal(se.short, true);
    assert.equal(island.short, false);
    assert.ok(se.homeTitle < island.homeTitle);
    assert.ok(se.roomCode < island.roomCode);
    assert.ok(se.playMap < island.playMap);
    assert.ok(se.qrSize < island.qrSize);
    assert.ok(se.qrSize >= 160);
  });

  it('drops animation time when reduced motion is on', () => {
    assert.equal(motionMs(false, 420), 420);
    assert.equal(motionMs(true, 420), 0);
    assert.equal(modalAnimation(true), 'none');
    assert.equal(modalAnimation(false), 'slide');
  });

  it('pulses the countdown only at 10, 5, 3, and 1', () => {
    assert.equal(shouldPulse(10, null), true);
    assert.equal(shouldPulse(10, 10), false);
    assert.equal(shouldPulse(9, 10), false);
    assert.equal(shouldPulse(5, 6), true);
    assert.equal(shouldPulse(3, 4), true);
    assert.equal(shouldPulse(1, 2), true);
    assert.equal(shouldPulse(0, 1), false);
  });
});

function sampleGuess(): GuessView {
  return {
    playerId: 'p1',
    name: 'Ava',
    color: '#c8372d',
    submitted: true,
    lat: 1,
    lng: 2,
    year: 2019,
    month: 6,
    day: 4,
    hour: 16,
    minute: 5,
    ownerGuessId: 'p1',
    ownerGuessName: 'Ava',
    distanceKm: 3.2,
    yearDiff: 0,
    dayDiff: 2,
    minuteDiff: 10,
    locationPoints: 4100,
    timePoints: 3320,
    ownerPoints: 1000,
    total: 8420,
  };
}
