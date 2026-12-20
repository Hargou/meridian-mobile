import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanPlaceName, coordinateLabel, daysInMonth, exifGps, exifWhen, fittedSize, partsFromEpoch, regionForPoints, validLatLng, withWhen } from '../src/lib/dates';
import { formatClock, formatCountdown, formatDistance, formatTimeGap, formatWhen, periodForHour } from '../src/lib/format';
import { NEUTRAL_WHEN } from '../src/types';

describe('date and location helpers', () => {
  it('reads creationTime in seconds or milliseconds', () => {
    const seconds = partsFromEpoch(1_577_836_800);
    const millis = partsFromEpoch(1_577_836_800_000);
    assert.ok(seconds);
    assert.deepEqual(seconds, millis);
    assert.equal(seconds?.year, 2020);
    assert.equal(partsFromEpoch(0), null);
    assert.equal(partsFromEpoch(-10), null);
    assert.equal(partsFromEpoch(null), null);
  });

  it('rejects years the server will not store', () => {
    assert.equal(partsFromEpoch(Date.UTC(1840, 0, 1) / 1000), null);
    assert.ok(partsFromEpoch(Date.UTC(2026, 11, 20, 15, 0) / 1000));
  });

  it('clamps a date to the real length of the month', () => {
    assert.equal(daysInMonth(2024, 2), 29);
    assert.equal(daysInMonth(2023, 2), 28);
    assert.equal(daysInMonth(2023, 4), 30);
    const next = withWhen({ ...NEUTRAL_WHEN, year: 2023, month: 1, day: 31 }, { month: 2 });
    assert.equal(next.day, 28);
    assert.equal(next.month, 2);
  });

  it('reads EXIF dates and GPS in decimal, rational, and string forms', () => {
    assert.deepEqual(exifWhen({ DateTimeOriginal: '2019:07:04 16:05:09' }), {
      year: 2019,
      month: 7,
      day: 4,
      hour: 16,
      minute: 5,
    });
    assert.equal(exifWhen({ DateTimeOriginal: 'not a date' }), null);
    assert.deepEqual(exifGps({ GPSLatitude: 38.7223, GPSLatitudeRef: 'N', GPSLongitude: 9.1393, GPSLongitudeRef: 'W' }), {
      lat: 38.7223,
      lng: -9.1393,
    });
    const rational = exifGps({
      GPSLatitude: [
        [48, 1],
        [51, 1],
        [30, 1],
      ],
      GPSLatitudeRef: 'N',
      GPSLongitude: '2, 17, 40',
      GPSLongitudeRef: 'E',
    });
    assert.ok(rational);
    assert.ok(Math.abs((rational?.lat ?? 0) - (48 + 51 / 60 + 30 / 3600)) < 1e-9);
    assert.ok(Math.abs((rational?.lng ?? 0) - (2 + 17 / 60 + 40 / 3600)) < 1e-6);
    assert.equal(exifGps({ GPSLatitude: 120, GPSLongitude: 0 }), null);
    assert.equal(validLatLng(Number.NaN, 10), null);
  });

  it('formats the way the table reads a guess', () => {
    assert.equal(formatWhen(2019, 7, 4, 16, 5), 'July 4, 2019 · 4:05 pm');
    assert.equal(formatClock(0, 5), '12:05 am');
    assert.equal(formatDistance(0.4), '400 m');
    assert.equal(formatDistance(3.24), '3.2 km');
    assert.equal(formatDistance(1200), '1,200 km');
    assert.equal(formatTimeGap(0, 0, 10), 'Essentially exact');
    assert.equal(formatTimeGap(2, 3, 0), '2 years, 3 days off');
    assert.equal(periodForHour(8), 'morning');
    assert.equal(periodForHour(22), 'late');
    assert.deepEqual(formatCountdown(65_100), { label: '1:06', seconds: 66, urgent: false });
    assert.equal(formatCountdown(4_000).urgent, true);
  });

  it('fits a photo inside 1920 pixels and frames the reveal map', () => {
    assert.deepEqual(fittedSize(4000, 3000), { width: 1920, height: 1440 });
    assert.deepEqual(fittedSize(1000, 800), null);
    assert.equal(fittedSize(0, 100), null);
    const region = regionForPoints([
      { latitude: 10, longitude: 10 },
      { latitude: 12, longitude: 14 },
    ]);
    assert.equal(region.latitude, 11);
    assert.equal(region.longitude, 12);
    assert.ok(region.latitudeDelta > 2);
    const single = regionForPoints([{ latitude: 41.1, longitude: -73.2 }]);
    assert.equal(single.latitudeDelta, 0.4);
    const label = cleanPlaceName('  Lisbon\n Portugal  ');
    assert.equal(label, 'Lisbon Portugal');
    assert.equal(coordinateLabel(38.72, -9.14), '38.72° N, 9.14° W');
  });
});
