import { parseReaction, type ReactionEvent } from './reactions';
import type { ClientMessage, ClientState, SessionInfo } from '../types';

export interface SocketLike {
  readyState: number;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: (() => void) | null;
}

export type SocketFactory = (url: string) => SocketLike;

export interface Scheduler {
  set: (fn: () => void, ms: number) => number;
  clear: (id: number) => void;
}

export const defaultScheduler: Scheduler = {
  set: (fn, ms) => setTimeout(fn, ms) as unknown as number,
  clear: (id) => clearTimeout(id),
};

export function reconnectDelay(attempt: number): number {
  const step = Math.max(0, Math.floor(attempt));
  return Math.min(4000, 400 * 2 ** step);
}

export type CloseDecision = 'stop' | 'home' | 'retry';

export function decideClose(code: number, stopped: boolean): CloseDecision {
  if (stopped || code === 4001) return 'stop';
  if (code === 4000 || code === 4004) return 'home';
  return 'retry';
}

export interface ServerEnvelope {
  type: string;
  state?: ClientState;
  message?: string;
}

export function parseServerMessage(data: unknown): ServerEnvelope | null {
  let value = data;
  if (typeof data === 'string') {
    try {
      value = JSON.parse(data) as unknown;
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.type !== 'string') return null;
  const state =
    record.state && typeof record.state === 'object' ? (record.state as ClientState) : undefined;
  const message = typeof record.message === 'string' ? record.message : undefined;
  return { type: record.type, state, message };
}

export interface SocketHandlers {
  onState: (state: ClientState) => void;
  onError: (message: string) => void;
  onStatus: (status: 'connecting' | 'live' | 'reconnecting') => void;
  onUnauthorized: () => void;
  onReaction?: (reaction: ReactionEvent) => void;
}

export class GameSocket {
  private socket: SocketLike | null = null;
  private stopped = false;
  private attempt = 0;
  private retry: number | null = null;
  private session: SessionInfo | null = null;

  constructor(
    private readonly url: string,
    private readonly factory: SocketFactory,
    private readonly handlers: SocketHandlers,
    private readonly scheduler: Scheduler = defaultScheduler,
  ) {}

  start(session: SessionInfo) {
    this.session = session;
    this.stopped = false;
    this.attempt = 0;
    this.clearRetry();
    this.handlers.onStatus('connecting');
    this.open();
  }

  stop() {
    this.stopped = true;
    this.clearRetry();
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }

  send(message: ClientMessage): boolean {
    if (!this.socket || this.socket.readyState !== 1) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  /** Coming back from the background: say hello again, or open a fresh socket. */
  resume() {
    const session = this.session;
    if (!session || this.stopped) return;
    if (this.socket && this.socket.readyState === 1) {
      this.socket.send(JSON.stringify({ type: 'hello', code: session.code, token: session.token }));
      return;
    }
    this.clearRetry();
    const stale = this.socket;
    this.socket = null;
    stale?.close();
    this.handlers.onStatus('reconnecting');
    this.open();
  }

  get connected(): boolean {
    return this.socket?.readyState === 1;
  }

  private open() {
    const session = this.session;
    if (!session || this.stopped) return;
    const socket = this.factory(this.url);
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket || this.stopped) return;
      this.attempt = 0;
      socket.readyState = 1;
      socket.send(JSON.stringify({ type: 'hello', code: session.code, token: session.token }));
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      const raw = decodeMessage(event.data);
      const reaction = parseReaction(raw);
      if (reaction) {
        this.handlers.onReaction?.(reaction);
        return;
      }
      const message = parseServerMessage(raw ?? event.data);
      if (!message) return;
      if (message.type === 'state' && message.state) {
        this.handlers.onState(message.state);
        this.handlers.onStatus('live');
      } else if (message.type === 'error' && message.message) {
        this.handlers.onError(message.message);
      }
    };
    socket.onerror = () => undefined;
    socket.onclose = (event) => {
      if (this.socket !== socket) return;
      this.socket = null;
      const decision = decideClose(event.code, this.stopped);
      if (decision === 'stop') return;
      if (decision === 'home') {
        this.stopped = true;
        this.handlers.onUnauthorized();
        return;
      }
      this.handlers.onStatus('reconnecting');
      const delay = reconnectDelay(this.attempt);
      this.attempt += 1;
      this.retry = this.scheduler.set(() => {
        this.retry = null;
        this.open();
      }, delay);
    };
  }

  private clearRetry() {
    if (this.retry != null) this.scheduler.clear(this.retry);
    this.retry = null;
  }
}

function decodeMessage(data: unknown): unknown {
  if (typeof data !== 'string') return data;
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return null;
  }
}

/** Open a socket, say hello, and report whether the saved seat is still in the room. */
export function probeSession(
  url: string,
  factory: SocketFactory,
  session: SessionInfo,
  timeoutMs = 6000,
): Promise<'live' | 'gone' | 'unreachable'> {
  return new Promise((resolve) => {
    let settled = false;
    const socket = factory(url);
    const finish = (result: 'live' | 'gone' | 'unreachable') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.close();
      resolve(result);
    };
    const timer = setTimeout(() => finish('unreachable'), timeoutMs);
    socket.onopen = () => {
      socket.readyState = 1;
      socket.send(JSON.stringify({ type: 'hello', code: session.code, token: session.token }));
    };
    socket.onmessage = (event) => {
      const message = parseServerMessage(event.data);
      if (message?.type === 'state' && message.state) finish('live');
    };
    socket.onclose = (event) => {
      if (event.code === 4000 || event.code === 4004) finish('gone');
      else finish('unreachable');
    };
    socket.onerror = () => undefined;
  });
}

/** Adapt the platform WebSocket to the small interface the game client owns. */
export function platformSocket(url: string): SocketLike {
  const ws = new WebSocket(url);
  const wrapper: SocketLike = {
    readyState: ws.readyState,
    send: (data) => ws.send(data),
    close: (code, reason) => ws.close(code, reason),
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
  };
  ws.onopen = () => {
    wrapper.readyState = ws.readyState;
    wrapper.onopen?.();
  };
  ws.onmessage = (event) => {
    wrapper.onmessage?.({ data: event.data });
  };
  ws.onclose = (event) => {
    wrapper.readyState = ws.readyState;
    wrapper.onclose?.({ code: event.code });
  };
  ws.onerror = () => {
    wrapper.onerror?.();
  };
  return wrapper;
}
