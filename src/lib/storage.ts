import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseAssetIds } from './duplicates';
import { parseSavedSession } from './sessionParse';
import type { MemoryRound } from './recap';
import type { SessionInfo } from '../types';

const SESSION_KEY = 'meridian.session';
const NAME_KEY = 'meridian.name';

function assetKey(code: string) {
  return `meridian.assets.${code}`;
}

function memoryKey(code: string) {
  return `meridian.memories.${code}`;
}

export async function loadSession(): Promise<SessionInfo | null> {
  try {
    return parseSavedSession(await AsyncStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export async function saveSession(session: SessionInfo): Promise<void> {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  if (session.name) await AsyncStorage.setItem(NAME_KEY, session.name);
}

export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}

export async function clearRoomData(code: string): Promise<void> {
  if (!code) return;
  await AsyncStorage.multiRemove([assetKey(code), memoryKey(code)]);
}

export async function loadName(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(NAME_KEY)) ?? '';
  } catch {
    return '';
  }
}

export async function saveName(name: string): Promise<void> {
  await AsyncStorage.setItem(NAME_KEY, name);
}

export async function loadAssetIds(code: string): Promise<string[]> {
  try {
    return parseAssetIds(await AsyncStorage.getItem(assetKey(code)));
  } catch {
    return [];
  }
}

export async function saveAssetIds(code: string, ids: string[]): Promise<void> {
  await AsyncStorage.setItem(assetKey(code), JSON.stringify(ids));
}

export async function loadMemories(code: string): Promise<MemoryRound[]> {
  try {
    const raw = await AsyncStorage.getItem(memoryKey(code));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MemoryRound[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveMemories(code: string, memories: MemoryRound[]): Promise<void> {
  await AsyncStorage.setItem(memoryKey(code), JSON.stringify(memories));
}
