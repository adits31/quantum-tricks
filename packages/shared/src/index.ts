/**
 * Shared types and schemas for client-server communication
 */

export * from './schemas.js';

// Socket event names (constants)
export const SOCKET_EVENTS = {
  // Client -> Server
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  GAME_START: 'game:start',
  GAME_SET_ASIDE: 'game:setAside',
  GAME_SET_FORECAST: 'game:setForecast',
  GAME_PLAY: 'game:play',
  GAME_END: 'game:end',

  // Server -> Client
  STATE_UPDATE: 'state:update',
  ACTION_ERROR: 'action:error',
} as const;

export type SocketEvents = typeof SOCKET_EVENTS;
