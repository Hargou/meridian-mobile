import * as Linking from 'expo-linking';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { API_ORIGIN, cleanPlayerName, roomCodeFromLink, wsUrl } from '../config';
import { createApi } from '../lib/api';
import { clearSession, loadName, loadSession, saveName, saveSession } from '../lib/storage';
import { GameSocket, platformSocket } from '../lib/socket';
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
  initialCode: string;
  toasts: Toast[];
  toast: (text: string) => void;
  dismissToast: (id: number) => void;
  createRoom: (name: string, settings: Settings) => Promise<void>;
  joinRoom: (code: string, name: string) => Promise<void>;
  startDemo: (name: string) => Promise<void>;
  leave: () => void;
  send: (message: ClientMessage) => void;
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
  const [initialCode, setInitialCode] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const sessionRef = useRef<SessionInfo | null>(null);
  const socketRef = useRef<GameSocket | null>(null);
  const busyRef = useRef(false);
  const toastId = useRef(1);

  const toast = useCallback((text: string) => {
    const id = toastId.current++;
    setToasts((current) => [...current.slice(-3), { id, text }]);
    setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const leave = useCallback(() => {
    socketRef.current?.stop();
    socketRef.current = null;
    sessionRef.current = null;
    setState(null);
    setStatus('home');
    void clearSession();
  }, []);

  const openSocket = useCallback(
    (session: SessionInfo) => {
      socketRef.current?.stop();
      const socket = new GameSocket(wsUrl(API_ORIGIN), platformSocket, {
        onState: (next) => {
          setState(next);
          setServerOffset(next.serverNow - Date.now());
        },
        onError: (message) => toast(message),
        onStatus: (next) => setStatus(next),
        onUnauthorized: () => {
          sessionRef.current = null;
          setState(null);
          setStatus('home');
          void clearSession();
          toast('That room is no longer open.');
        },
      });
      socketRef.current = socket;
      socket.start(session);
    },
    [toast],
  );

  const connect = useCallback(
    async (session: SessionInfo) => {
      sessionRef.current = session;
      await saveSession(session);
      setSavedName(session.name);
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
      if (saved && (!code || saved.code === code)) void connect(saved);
    })();
    const sub = Linking.addEventListener('url', ({ url }) => {
      const code = roomCodeFromLink(url);
      if (!code) return;
      setInitialCode(code);
      const current = sessionRef.current;
      if (current && current.code !== code) leave();
    });
    return () => {
      cancel = true;
      sub.remove();
    };
  }, [connect]);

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
      initialCode,
      toasts,
      toast,
      dismissToast,
      createRoom: (name, settings) => enter(() => api.createRoom(cleanPlayerName(name), settings)),
      joinRoom: (code, name) => enter(() => api.joinRoom(code, cleanPlayerName(name))),
      startDemo: (name) => enter(() => api.startDemo(cleanPlayerName(name) || 'Guest')),
      leave,
      send: (message) => {
        socketRef.current?.send(message);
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
    [status, state, serverOffset, savedName, initialCode, toasts, toast, dismissToast, leave, connect],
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
