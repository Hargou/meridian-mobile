/**
 * Uniform draws from a whole camera roll.
 *
 * expo-media-library pages with `getAssetsAsync({ first, after })`.
 * Android's `after` cursor is the last index returned, so a random offset is one query.
 * iOS's cursor is an asset id, so this walks page by page and remembers cursors.
 * Either way the chosen id is then loaded with `getAssetInfoAsync` for native
 * location, creationTime, and localUri.
 */

export const DEFAULT_PAGE_SIZE = 80;

export interface AssetSummary {
  id: string;
  uri: string;
  width: number;
  height: number;
  creationTime: number;
  filename?: string;
}

export interface AssetDetails {
  localUri?: string | null;
  uri?: string;
  width?: number;
  height?: number;
  creationTime?: number;
  location?: { latitude: number; longitude: number } | null;
}

export interface AssetPage<T> {
  assets: T[];
  endCursor: string;
  hasNextPage: boolean;
  totalCount: number;
}

export interface PageQuery {
  first: number;
  after?: string;
  mediaType: 'photo';
}

export interface SampledPhoto {
  id: string;
  localUri: string;
  previewUri: string;
  width: number;
  height: number;
  creationTime: number;
  latitude: number | null;
  longitude: number | null;
}

export interface SampleCache {
  total: number;
  cursors: Map<number, string | undefined>;
}

export function createSampleCache(): SampleCache {
  return { total: -1, cursors: new Map() };
}

export function randomOffset(totalCount: number, random: () => number = Math.random): number {
  const total = Math.floor(totalCount);
  if (!Number.isFinite(total) || total <= 0) return 0;
  const sample = random();
  const unit = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
  return Math.floor(unit * total);
}

export function pageWindow(offset: number, pageSize: number): { pageIndex: number; indexInPage: number; pageSize: number } {
  const size = Math.max(1, Math.floor(pageSize));
  const safe = Math.max(0, Math.floor(offset));
  return {
    pageIndex: Math.floor(safe / size),
    indexInPage: safe % size,
    pageSize: size,
  };
}

/** Android MediaStore cursor: `after` is the index of the last asset already returned. */
export function directIndexQuery(offset: number): PageQuery {
  const index = Math.max(0, Math.floor(offset));
  if (index === 0) return { first: 1, mediaType: 'photo' };
  return { first: 1, after: String(index - 1), mediaType: 'photo' };
}

export async function fetchAssetAtOffset<T extends { id: string }>(
  fetchPage: (query: { first: number; after?: string }) => Promise<AssetPage<T>>,
  offset: number,
  pageSize: number,
  cache?: Map<number, string | undefined>,
  onProgress?: (loaded: number, target: number) => void,
  yieldUi?: () => Promise<void>,
): Promise<{ asset: T | null; pagesFetched: number }> {
  const window = pageWindow(offset, pageSize);
  if (cache && !cache.has(0)) cache.set(0, undefined);
  let startPage = 0;
  if (cache) {
    for (let page = window.pageIndex; page >= 0; page -= 1) {
      if (cache.has(page)) {
        startPage = page;
        break;
      }
    }
  }
  let after = cache?.get(startPage);
  let pagesFetched = 0;
  for (let page = startPage; page <= window.pageIndex; page += 1) {
    const result = await fetchPage({ first: window.pageSize, after });
    pagesFetched += 1;
    if (cache) cache.set(page + 1, result.endCursor || undefined);
    const loaded = Math.min(result.totalCount, (page + 1) * window.pageSize);
    onProgress?.(loaded, Math.max(result.totalCount, offset + 1));
    if (yieldUi) await yieldUi();
    if (page === window.pageIndex) {
      return { asset: result.assets[window.indexInPage] ?? null, pagesFetched };
    }
    if (!result.hasNextPage || result.assets.length === 0) {
      return { asset: null, pagesFetched };
    }
    after = result.endCursor || result.assets[result.assets.length - 1]?.id;
  }
  return { asset: null, pagesFetched };
}

export interface SampleRequest<T extends { id: string }> {
  fetchPage: (query: PageQuery) => Promise<AssetPage<T>>;
  getInfo: (id: string) => Promise<AssetDetails>;
  random?: () => number;
  pageSize?: number;
  cache?: SampleCache;
  exclude?: ReadonlySet<string>;
  platform?: 'ios' | 'android';
  maxTries?: number;
  onProgress?: (loaded: number, target: number) => void;
  /** Lets the loading label paint between iOS pages of a large library. */
  yieldUi?: () => Promise<void>;
}

export async function sampleRandomAsset<T extends AssetSummary>(
  request: SampleRequest<T>,
): Promise<{ photo: SampledPhoto; offset: number; info: AssetDetails } | null> {
  const random = request.random ?? Math.random;
  const pageSize = request.pageSize ?? DEFAULT_PAGE_SIZE;
  const platform = request.platform ?? 'ios';
  const maxTries = request.maxTries ?? 8;
  const probe = await request.fetchPage({ first: 1, mediaType: 'photo' });
  const total = probe.totalCount;
  if (!Number.isFinite(total) || total <= 0) return null;
  if (request.cache && request.cache.total !== total) {
    request.cache.total = total;
    request.cache.cursors.clear();
    request.cache.cursors.set(0, undefined);
  }

  const skipped = new Set<string>();
  for (let attempt = 0; attempt < maxTries; attempt += 1) {
    const offset = randomOffset(total, random);
    let asset: T | null = null;
    if (platform === 'android') {
      const page = await request.fetchPage(directIndexQuery(offset));
      asset = page.assets[0] ?? null;
    } else if (total <= pageSize) {
      const page = await request.fetchPage({ first: total, mediaType: 'photo' });
      const pool = page.assets.filter((item) => !request.exclude?.has(item.id) && !skipped.has(item.id));
      if (!pool.length) return null;
      asset = pool[Math.min(pool.length - 1, randomOffset(pool.length, random))] ?? null;
      if (!asset) return null;
    } else {
      const found = await fetchAssetAtOffset(
        (query) => request.fetchPage({ ...query, mediaType: 'photo' }),
        offset,
        pageSize,
        request.cache?.cursors,
        request.onProgress,
        request.yieldUi,
      );
      asset = found.asset as T | null;
    }
    if (!asset || request.exclude?.has(asset.id) || skipped.has(asset.id)) continue;
    let info: AssetDetails;
    try {
      info = await request.getInfo(asset.id);
    } catch {
      // An iCloud photo that will not download should not stop the draw.
      skipped.add(asset.id);
      continue;
    }
    const photo = toSampledPhoto(asset, info);
    if (!photo.localUri) {
      skipped.add(asset.id);
      continue;
    }
    return { photo, offset, info };
  }
  return null;
}

export function toSampledPhoto(asset: AssetSummary, info: AssetDetails): SampledPhoto {
  const latitude = finiteOrNull(info.location?.latitude);
  const longitude = finiteOrNull(info.location?.longitude);
  const localUri = firstText(info.localUri, asset.uri, info.uri);
  return {
    id: asset.id,
    localUri,
    previewUri: localUri,
    width: positive(info.width) ?? positive(asset.width) ?? 0,
    height: positive(info.height) ?? positive(asset.height) ?? 0,
    creationTime: finiteOrNull(info.creationTime) ?? asset.creationTime,
    latitude,
    longitude,
  };
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function positive(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function firstText(...values: Array<string | null | undefined>): string {
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
}
