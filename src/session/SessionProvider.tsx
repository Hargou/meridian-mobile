import * as Linking from 'expo-linking';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { API_ORIGIN, cleanPlayerName, roomCodeFromLink, wsUrl } from '../config';
import { createApi } from '../lib/api';
import { clockOffset, shouldResume } from '../lib/clock';
import { rememberAsset } from '../lib/duplicates';
import { memoryFromReveal, rememberRound, type MemoryRound } from '../lib/recap';
import type { ReactionEvent } from '../lib/reactions';
import {
  clearRoomData,
  clearSession,
  loadAssetIds,
  loadMemories,
  loadName,
  loadSession,
  saveAssetIds,
  saveMemories,
  saveName,
  saveSession,
} from '../lib/storage';
import { GameSocket, platformSocket, probeSession } from '../lib/socket';
import type { ClientMessage, ClientState, PhotoMeta, SessionInfo, Settings, YourPhoto } from '../types';

export interface Toast {
  id: number;
  text: string;
}

export interface SessionApi {
  status: 'home' | 'connecting' | 'live' | 'reconnecting';
  state: ClientState | null;
  serverOffset: number;
  savedName: string;
  savedSession: SessionInfo | null;
  rejoinReady: boolean;
  initialCode: string;
  uploadedAssetIds: string[];
  memories: MemoryRound[];
  reactions: ReactionEvent[];
  toasts: Toast[];
  toast: (text: string) => void;
  dismissToast: (id: number) => void;
  createRoom: (name: string, settings: Settings) => Promise<void>;
  joinRoom: (code: string, name: string) => Promise<void>;
  startDemo: (name: string) => Promise<void>;
  rejoin: () => Promise<void>;
  leave: () => void;
  forgetRoom: () => void;
  send: (message: ClientMessage) => void;
  react: (emoji: string) => void;
  rememberUpload: (assetId: string) => void;
  uploadPhoto: (imageBase64: string, meta: PhotoMeta) => Promise<YourPhoto>;
  updatePhoto: (id: string, meta: PhotoMeta) => Promise<YourPhoto>;
  removePhoto: (id: string) => Promise<void>;
}

const Ctx = createContext<SessionApi | null>(null);
const api = createApi({ origin: API_ORIGIN });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionApi['status']>('home');
  const [state, setState] = useState<ClientState | null>(null);
  const [serverOffset, setServerOffset] = useState(0);
  const [savedName, setSavedName] = useState('');
  const [savedSession, setSavedSession] = useState<SessionInfo | null>(null);
  const [rejoinReady, setRejoinReady] = useState(false);
  const [initialCode, setInitialCode] = useState('');
  const [uploadedAssetIds, setUploadedAssetIds] = useState<string[]>([]);
  const [memories, setMemories] = useState<MemoryRound[]>([]);
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const sessionRef = useRef<SessionInfo | null>(null);
  const savedRef = useRef<SessionInfo | null>(null);
  const socketRef = useRef<GameSocket | null>(null);
  const busyRef = useRef(false);
  const toastId = useRef(1);
  const appState = useRef(AppState.currentState);
  const memoriesRef = useRef<MemoryRound[]>([]);

  const toast = useCallback((text: string) => {
    const id = toastId.current++;
    setToasts((current) => [...current.slice(-3), { id, text }]);
    setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const forgetRoom = useCallback(() => {
    const code = savedRef.current?.code ?? sessionRef.current?.code;
    socketRef.current?.stop();
    socketRef.current = null;
    sessionRef.current = null;
    savedRef.current = null;
    setSavedSession(null);
    setRejoinReady(false);
    setState(null);
    setStatus('home');
    setUploadedAssetIds([]);
    setMemories([]);
    memoriesRef.current = [];
    void clearSession();
    if (code) void clearRoomData(code);
  }, []);

  const leave = useCallback(() => {
    socketRef.current?.stop();
    socketRef.current = null;
    sessionRef.current = null;
    setState(null);
    setStatus('home');
    setRejoinReady(Boolean(savedRef.current));
  }, []);

  const openSocket = useCallback(
    (session: SessionInfo) => {
      socketRef.current?.stop();
      const socket = new GameSocket(wsUrl(API_ORIGIN), platformSocket, {
        onState: (next) => {
          setState(next);
          setServerOffset(clockOffset(next.serverNow, Date.now()));
          if (next.reveal) {
            const merged = rememberRound(memoriesRef.current, memoryFromReveal(next.reveal));
            memoriesRef.current = merged;
            setMemories(merged);
            void saveMemories(next.code, merged);
          }
          if (next.phase === 'lobby') {
            memoriesRef.current = [];
            setMemories([]);
            void saveMemories(next.code, []);
          }
        },
        onError: (message) => {
          if (/react/i.test(message)) return;
          toast(message);
        },
        onReaction: (reaction) => {
          const mine = sessionRef.current;
          if (mine && (reaction.playerId === mine.playerId || (!reaction.playerId && reaction.name === mine.name))) return;
          setReactions((current) => [...current.slice(-4), reaction]);
          toast(`${reaction.name} ${reaction.emoji}`);
        },
        onStatus: (next) => setStatus(next),
        onUnauthorized: () => {
          forgetRoom();
          toast('That room is no longer open.');
        },
      });
      socketRef.current = socket;
      socket.start(session);
    },
    [forgetRoom, toast],
  );

  const connect = useCallback(
    async (session: SessionInfo) => {
      sessionRef.current = session;
      savedRef.current = session;
      setSavedSession(session);
      setRejoinReady(false);
      await saveSession(session);
      setSavedName(session.name);
      const [ids, savedMemories] = await Promise.all([loadAssetIds(session.code), loadMemories(session.code)]);
      setUploadedAssetIds(ids);
      memoriesRef.current = savedMemories;
      setMemories(savedMemories);
      setStatus('connecting');
      openSocket(session);
    },
    [openSocket],
  );

  useEffect(() => {
    let cancel = false;
    void (async () => {
      const [name, saved, url] = await Promise.all([loadName(), loadSession(), Linking.getInitialURL()]);
      if (cancel) return;
      setSavedName(name);
      const code = roomCodeFromLink(url);
      if (code) setInitialCode(code);
      if (!saved) return;
      savedRef.current = saved;
      setSavedSession(saved);
      const verdict = await probeSession(wsUrl(API_ORIGIN), platformSocket, saved);
      if (cancel) return;
      if (verdict === 'gone') {
        forgetRoom();
        toast('That room is no longer open.');
        return;
      }
      setRejoinReady(verdict === 'live' || verdict === 'unreachable');
    })();
    const sub = Linking.addEventListener('url', ({ url }) => {
      const code = roomCodeFromLink(url);
      if (!code) return;
      setInitialCode(code);
      const current = sessionRef.current;
      if (current && current.code !== code) leave();
    });
    const app = AppState.addEventListener('change', (next) => {
      const previous = appState.current;
      appState.current = next;
      if (!shouldResume(String(previous ?? ''), String(next))) return;
      if (!sessionRef.current) return;
      socketRef.current?.resume();
    });
    return () => {
      cancel = true;
      sub.remove();
      app.remove();
    };
  }, [forgetRoom, leave, toast]);

  async function enter(run: () => Promise<SessionInfo>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus('connecting');
    try {
      const session = await run();
      await connect(session);
    } catch (error) {
      setStatus('home');
      setState(null);
      throw error;
    } finally {
      busyRef.current = false;
    }
  }

  const value = useMemo<SessionApi>(
    () => ({
      status,
      state,
      serverOffset,
      savedName,
      savedSession,
      rejoinReady,
      initialCode,
      uploadedAssetIds,
      memories,
      reactions,
      toasts,
      toast,
      dismissToast,
      createRoom: (name, settings) => enter(() => api.createRoom(cleanPlayerName(name), settings)),
      joinRoom: (code, name) => enter(() => api.joinRoom(code, cleanPlayerName(name))),
      startDemo: (name) => enter(() => api.startDemo(cleanPlayerName(name) || 'Guest')),
      rejoin: async () => {
        const saved = savedSession ?? (await loadSession());
        if (!saved) {
          toast('No room to rejoin.');
          return;
        }
        const verdict = await probeSession(wsUrl(API_ORIGIN), platformSocket, saved);
        if (verdict === 'gone') {
          forgetRoom();
          toast('That room is no longer open.');
          return;
        }
        await connect(saved);
      },
      leave,
      forgetRoom,
      send: (message) => {
        const sent = socketRef.current?.send(message) ?? false;
        if (!sent) toast('Still reconnecting. Try that again in a moment.');
      },
      react: (emoji) => {
        const session = sessionRef.current;
        const sent = socketRef.current?.send({ type: 'react', emoji }) ?? false;
        const reaction = { emoji: emoji as ReactionEvent['emoji'], name: session?.name || 'You', playerId: session?.playerId || '' };
        setReactions((current) => [...current.slice(-4), reaction]);
        toast(sent ? `You ${emoji}` : 'Still reconnecting. Try that again in a moment.');
      },
      rememberUpload: (assetId) => {
        const code = sessionRef.current?.code;
        if (!code || !assetId) return;
        setUploadedAssetIds((current) => {
          const next = rememberAsset(current, assetId);
          void saveAssetIds(code, next);
          return next;
        });
      },
      uploadPhoto: async (imageBase64, meta) => {
        const session = sessionRef.current;
        if (!session) throw new Error('Rejoin the room and try that photo again.');
        const result = await api.uploadPhoto(session.code, session.token, imageBase64, meta);
        return result.photo;
      },
      updatePhoto: async (id, meta) => {
        const session = sessionRef.current;
        if (!session) throw new Error('Rejoin the room and try that again.');
        const result = await api.updatePhoto(session.code, session.token, id, meta);
        return result.photo;
      },
      removePhoto: async (id) => {
        const session = sessionRef.current;
        if (!session) return;
        await api.removePhoto(session.code, session.token, id);
      },
    }),
    [
      status,
      state,
      serverOffset,
      savedName,
      savedSession,
      rejoinReady,
      initialCode,
      uploadedAssetIds,
      memories,
      reactions,
      toasts,
      toast,
      dismissToast,
      leave,
      forgetRoom,
      connect,
      forgetRoom,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionApi {
  const value = useContext(Ctx);
  if (!value) throw new Error('Session missing');
  return value;
}

export async function rememberName(name: string) {
  await saveName(name);
}
