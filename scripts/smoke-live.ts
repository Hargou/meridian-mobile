/**
 * Live wire check against the production Meridian server.
 * Creates a room, says hello over the game socket, then disconnects.
 */
import { API_ORIGIN, wsUrl } from '../src/config';
import { createApi } from '../src/lib/api';
import { GameSocket, platformSocket } from '../src/lib/socket';
import type { ClientState } from '../src/types';

async function main() {
  const api = createApi({ origin: API_ORIGIN });
  const session = await api.createRoom('Smoke', { rounds: 5, timerSec: 60, guessOwner: false });
  if (!session.code || !session.token) throw new Error('The live server did not return a room seat.');

  const state = await new Promise<ClientState>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.stop();
      reject(new Error('Timed out waiting for the live room state.'));
    }, 12_000);
    const socket = new GameSocket(wsUrl(API_ORIGIN), platformSocket, {
      onState: (next) => {
        clearTimeout(timer);
        socket.stop();
        resolve(next);
      },
      onError: (message) => {
        clearTimeout(timer);
        socket.stop();
        reject(new Error(message));
      },
      onStatus: () => undefined,
      onUnauthorized: () => {
        clearTimeout(timer);
        reject(new Error('The live server closed the new room.'));
      },
    });
    socket.start(session);
  });

  if (state.code !== session.code) throw new Error(`Expected room ${session.code}, got ${state.code}.`);
  if (state.phase !== 'lobby') throw new Error(`Expected a lobby, got ${state.phase}.`);
  if (!Number.isFinite(state.serverNow)) throw new Error('Live state is missing serverNow.');
  console.log(`Live smoke ok: room ${state.code}, phase ${state.phase}, serverNow ${state.serverNow}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
