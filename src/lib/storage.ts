import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SessionInfo } from '../types';

const SESSION_KEY = 'meridian.session';
const NAME_KEY = 'meridian.name';

export async function loadSession(): Promise<SessionInfo | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionInfo;
    if (!parsed?.code || !parsed.token || !parsed.playerId) return null;
    return parsed;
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
