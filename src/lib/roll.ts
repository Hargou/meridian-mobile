import * as MediaLibrary from 'expo-media-library/legacy';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  createSampleCache,
  sampleRandomAsset,
  type AssetPage,
  type AssetSummary,
  type SampleCache,
  type SampledPhoto,
} from './sampling';

const cache: SampleCache = createSampleCache();
let locationAsked = false;

/** Larger pages mean fewer round trips when an iPhone library has tens of thousands of photos. */
const IOS_PAGE_SIZE = 200;

export interface LibraryAccess {
  granted: boolean;
  limited: boolean;
  canAskAgain: boolean;
}

export interface PullHooks {
  onProgress?: (loaded: number, target: number) => void;
  onStatus?: (message: string) => void;
}

/** Full photo-library prompt. iOS may still return limited access if the player chooses it. */
export async function requestLibraryAccess(): Promise<LibraryAccess> {
  const response =
    Platform.OS === 'android'
      ? await MediaLibrary.requestPermissionsAsync(false, ['photo'])
      : await MediaLibrary.requestPermissionsAsync();
  const granted = response.granted || response.status === 'granted';
  return {
    granted,
    limited: response.accessPrivileges === 'limited',
    canAskAgain: response.canAskAgain,
  };
}

async function ensureMediaLocation(): Promise<void> {
  if (Platform.OS !== 'android' || locationAsked) return;
  locationAsked = true;
  try {
    const permission = 'android.permission.ACCESS_MEDIA_LOCATION';
    const already = await PermissionsAndroid.check(permission);
    if (!already) await PermissionsAndroid.request(permission);
  } catch {
    // Location on the file is optional. The player can still drop a pin.
  }
}

function yieldUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Read one asset. iCloud originals are probed without a download first so the
 * card can say it is fetching, then downloaded. A failed download throws and
 * the sampler draws another photo.
 */
export async function readAssetInfo(id: string, onStatus?: (message: string) => void): Promise<MediaLibrary.AssetInfo> {
  if (Platform.OS === 'ios') {
    try {
      const local = await MediaLibrary.getAssetInfoAsync(id, { shouldDownloadFromNetwork: false });
      if (local.localUri && !local.isNetworkAsset) return local;
      onStatus?.('Downloading from iCloud…');
    } catch {
      onStatus?.('Downloading from iCloud…');
    }
  }
  const info = await MediaLibrary.getAssetInfoAsync(id, { shouldDownloadFromNetwork: true });
  if (!info.localUri && !info.uri) {
    throw new Error('That photo did not download.');
  }
  return info;
}

export async function pullRandomPhoto(
  exclude: ReadonlySet<string>,
  hooks?: PullHooks | ((loaded: number, target: number) => void),
): Promise<SampledPhoto | null> {
  const onProgress = typeof hooks === 'function' ? hooks : hooks?.onProgress;
  const onStatus = typeof hooks === 'function' ? undefined : hooks?.onStatus;
  await ensureMediaLocation();
  onStatus?.('Drawing a photo from your library…');
  await yieldUi();
  const drawn = await sampleRandomAsset<AssetSummary>({
    platform: Platform.OS === 'android' ? 'android' : 'ios',
    pageSize: Platform.OS === 'android' ? undefined : IOS_PAGE_SIZE,
    cache,
    exclude,
    maxTries: 16,
    onProgress,
    yieldUi,
    fetchPage: async (query) => {
      const page = await MediaLibrary.getAssetsAsync({
        first: query.first,
        after: query.after,
        mediaType: MediaLibrary.MediaType.photo,
      });
      const mapped: AssetPage<AssetSummary> = {
        assets: page.assets.map((asset) => ({
          id: asset.id,
          uri: asset.uri,
          width: asset.width,
          height: asset.height,
          creationTime: asset.creationTime,
          filename: asset.filename,
        })),
        endCursor: page.endCursor,
        hasNextPage: page.hasNextPage,
        totalCount: page.totalCount,
      };
      return mapped;
    },
    getInfo: async (id) => {
      const info = await readAssetInfo(id, onStatus);
      return {
        localUri: info.localUri,
        uri: info.uri,
        width: info.width,
        height: info.height,
        creationTime: info.creationTime,
        location: info.location ?? null,
      };
    },
  });
  return drawn?.photo ?? null;
}
