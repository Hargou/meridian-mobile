import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createSampleCache,
  directIndexQuery,
  fetchAssetAtOffset,
  pageWindow,
  randomOffset,
  sampleRandomAsset,
  toSampledPhoto,
  type AssetPage,
  type AssetSummary,
  type PageQuery,
} from '../src/lib/sampling';
import { slotCount } from '../src/lib/settings';

function asset(id: string, creationTime = 1_600_000_000): AssetSummary {
  return { id, uri: `file://${id}.jpg`, width: 4000, height: 3000, creationTime };
}

function library(count: number) {
  const all = Array.from({ length: count }, (_, index) => asset(String(index), 1_600_000_000 + index));
  const calls: PageQuery[] = [];
  async function fetchPage(query: PageQuery): Promise<AssetPage<AssetSummary>> {
    calls.push(query);
    const start = query.after == null ? 0 : Number(query.after) + 1;
    const assets = all.slice(start, start + query.first);
    const lastIndex = assets.length ? start + assets.length - 1 : start;
    return {
      assets,
      endCursor: String(lastIndex),
      hasNextPage: start + assets.length < all.length,
      totalCount: all.length,
    };
  }
  return { all, calls, fetchPage };
}

describe('random camera roll sampling', () => {
  it('picks an offset inside the library', () => {
    assert.equal(randomOffset(0, () => 0.4), 0);
    assert.equal(randomOffset(1, () => 0), 0);
    assert.equal(randomOffset(250, () => 0), 0);
    assert.equal(randomOffset(250, () => 0.5), 125);
    assert.equal(randomOffset(250, () => 1), 249);
    assert.equal(randomOffset(250, () => -3), 0);
  });

  it('splits an offset into a page and an index', () => {
    assert.deepEqual(pageWindow(173, 50), { pageIndex: 3, indexInPage: 23, pageSize: 50 });
    assert.deepEqual(pageWindow(0, 80), { pageIndex: 0, indexInPage: 0, pageSize: 80 });
  });

  it('asks Android for the asset at that index in one page', () => {
    assert.deepEqual(directIndexQuery(0), { first: 1, mediaType: 'photo' });
    assert.deepEqual(directIndexQuery(173), { first: 1, after: '172', mediaType: 'photo' });
  });

  it('walks iOS cursors until the offset and remembers pages', async () => {
    const { fetchPage } = library(250);
    const calls: { first: number; after?: string }[] = [];
    const cache = new Map<number, string | undefined>();
    const first = await fetchAssetAtOffset(
      async (query) => {
        calls.push(query);
        return fetchPage({ ...query, mediaType: 'photo' });
      },
      173,
      50,
      cache,
    );
    assert.equal(first.asset?.id, '173');
    assert.equal(first.pagesFetched, 4);
    assert.equal(calls[0]?.after, undefined);
    assert.equal(calls[3]?.after, '149');

    const secondCalls: { after?: string }[] = [];
    const second = await fetchAssetAtOffset(
      async (query) => {
        secondCalls.push(query);
        return fetchPage({ ...query, mediaType: 'photo' });
      },
      160,
      50,
      cache,
    );
    assert.equal(second.asset?.id, '160');
    assert.equal(second.pagesFetched, 1);
    assert.equal(secondCalls[0]?.after, cache.get(3));
  });

  it('loads native location, creationTime, and localUri through getAssetInfoAsync', async () => {
    const { fetchPage, calls } = library(5);
    const infoCalls: string[] = [];
    const drawn = await sampleRandomAsset({
      platform: 'android',
      random: () => 0.5,
      fetchPage,
      getInfo: async (id) => {
        infoCalls.push(id);
        return {
          localUri: `file:///exact/${id}.jpg`,
          creationTime: 1_720_000_000,
          width: 1200,
          height: 800,
          location: { latitude: 48.8584, longitude: 2.2945 },
        };
      },
    });
    assert.equal(infoCalls.length, 1);
    assert.equal(drawn?.photo.id, infoCalls[0]);
    assert.equal(drawn?.photo.localUri, `file:///exact/${drawn?.photo.id}.jpg`);
    assert.equal(drawn?.photo.previewUri, drawn?.photo.localUri);
    assert.equal(drawn?.photo.creationTime, 1_720_000_000);
    assert.equal(drawn?.photo.latitude, 48.8584);
    assert.equal(drawn?.photo.longitude, 2.2945);
    assert.equal(drawn?.photo.width, 1200);
    assert.ok(calls.some((query) => query.after === '1' && query.first === 1));
  });

  it('skips ids the player already passed and does not read their info', async () => {
    const { fetchPage } = library(1);
    const infoCalls: string[] = [];
    const drawn = await sampleRandomAsset({
      platform: 'android',
      maxTries: 3,
      exclude: new Set(['0']),
      fetchPage,
      getInfo: async (id) => {
        infoCalls.push(id);
        return { localUri: 'file://nope' };
      },
    });
    assert.equal(drawn, null);
    assert.deepEqual(infoCalls, []);
  });

  it('draws another photo when one asset cannot be read', async () => {
    const { fetchPage } = library(3);
    let draws = 0;
    const drawn = await sampleRandomAsset({
      platform: 'android',
      fetchPage,
      random: () => {
        draws += 1;
        return draws === 1 ? 0 : 0.9;
      },
      maxTries: 3,
      getInfo: async (id) => {
        if (id === '0') throw new Error('iCloud download failed');
        return { localUri: `file://${id}.jpg`, creationTime: 1_600_000_000, location: null };
      },
    });
    assert.ok(drawn);
    assert.notEqual(drawn?.photo.id, '0');
    assert.equal(drawn?.photo.localUri.startsWith('file://'), true);
  });

  it('returns null for an empty roll', async () => {
    const drawn = await sampleRandomAsset({
      fetchPage: async () => ({ assets: [], endCursor: '', hasNextPage: false, totalCount: 0 }),
      getInfo: async () => ({}),
    });
    assert.equal(drawn, null);
  });

  it('prefers getAssetInfoAsync fields when the page summary is thinner', () => {
    const photo = toSampledPhoto(asset('p', 10), {
      localUri: 'file:///var/mobile/photo.jpg',
      creationTime: 20,
      location: { latitude: 1, longitude: 2 },
      width: 640,
      height: 480,
    });
    assert.equal(photo.localUri, 'file:///var/mobile/photo.jpg');
    assert.equal(photo.creationTime, 20);
    assert.deepEqual({ latitude: photo.latitude, longitude: photo.longitude }, { latitude: 1, longitude: 2 });
  });

  it('keeps a null place when the file has no GPS', () => {
    const photo = toSampledPhoto(asset('p'), { localUri: 'file://p.jpg', location: null });
    assert.equal(photo.latitude, null);
    assert.equal(photo.longitude, null);
  });

  it('sizes a surprise draw to the rounds still open', () => {
    assert.equal(slotCount(5, 0), 5);
    assert.equal(slotCount(8, 13), 2);
    assert.equal(slotCount('all', 0), 8);
    assert.equal(slotCount(10, 15), 0);
  });

  it('does not reuse cursors after the library size changes', async () => {
    const cache = createSampleCache();
    const { fetchPage } = library(4);
    await sampleRandomAsset({
      platform: 'ios',
      pageSize: 2,
      cache,
      random: () => 0.9,
      fetchPage,
      getInfo: async () => ({ localUri: 'file://a.jpg', location: null }),
    });
    assert.ok(cache.cursors.size > 0);
    const smaller = library(1);
    await sampleRandomAsset({
      platform: 'ios',
      pageSize: 2,
      cache,
      random: () => 0,
      fetchPage: smaller.fetchPage,
      getInfo: async () => ({ localUri: 'file://b.jpg', location: null }),
    });
    assert.equal(cache.total, 1);
  });
});
