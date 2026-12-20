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

export interface LibraryAccess {
  granted: boolean;
  limited: boolean;
  canAskAgain: boolean;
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

export async function pullRandomPhoto(
  exclude: ReadonlySet<string>,
  onProgress?: (loaded: number, target: number) => void,
): Promise<SampledPhoto | null> {
  await ensureMediaLocation();
  const drawn = await sampleRandomAsset<AssetSummary>({
    platform: Platform.OS === 'android' ? 'android' : 'ios',
    cache,
    exclude,
    onProgress,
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
      const info = await MediaLibrary.getAssetInfoAsync(id);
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
