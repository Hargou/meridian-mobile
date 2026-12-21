import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EMPTY_BIN_MIN_YEAR, clampYear, guessYearBounds, singleYear } from '../src/lib/years';

describe('dynamic guess years', () => {
  it('uses the room span the server sends', () => {
    assert.deepEqual(guessYearBounds(2011, 2026, 2000, 2026), { minYear: 2011, maxYear: 2026 });
    assert.equal(clampYear(2000, 2011, 2026), 2011);
    assert.equal(clampYear(2018, 2011, 2026), 2018);
    assert.equal(clampYear(2030, 2011, 2026), 2026);
  });

  it('falls back when an older server omits the span', () => {
    assert.deepEqual(guessYearBounds(undefined, undefined, 2000, 2026), {
      minYear: EMPTY_BIN_MIN_YEAR,
      maxYear: 2026,
    });
    assert.deepEqual(guessYearBounds(undefined, undefined, 1862, 2026), { minYear: 1862, maxYear: 2026 });
  });

  it('keeps a single-year room on that year', () => {
    const bounds = guessYearBounds(2019, 2019, 2000, 2026);
    assert.equal(singleYear(bounds), true);
    assert.equal(clampYear(2000, bounds.minYear, bounds.maxYear), 2019);
    assert.equal(clampYear(2019, bounds.minYear, bounds.maxYear), 2019);
    assert.equal(clampYear(Number.NaN, 2019, 2019), 2019);
  });

  it('orders a reversed span instead of breaking the picker', () => {
    assert.deepEqual(guessYearBounds(2024, 2012, 2000, 2026), { minYear: 2012, maxYear: 2024 });
    assert.equal(singleYear({ minYear: 2012, maxYear: 2024 }), false);
  });
});
