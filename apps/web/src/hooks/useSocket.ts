/**
 * Socket.IO client hook
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  SOCKET_EVENTS,
  type StateUpdate,
  type ActionError,
  type RoomJoin,
  type GameSetAside,
  type GameSetForecast,
  type GamePlay,
} from '@quantum-trick/shared';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';

export function useSocket() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState<StateUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    // Create socket connection
    const newSocket = io(SERVER_URL, {
      autoConnect: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
    });

    socketRef.current = newSocket;

    newSocket.on('connect', () => {
      console.log('Socket connected:', newSocket.id);
      setConnected(true);
      setError(null);
    });

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected');
      setConnected(false);
    });

    newSocket.on('connect_error', (err) => {
      console.error('Connection error:', err);
      setError('Failed to connect to server');
      setConnected(false);
    });

    newSocket.on(SOCKET_EVENTS.STATE_UPDATE, (update: StateUpdate) => {
      console.log('State update:', update);
      setState(update);
      setError(null);
    });

    newSocket.on(SOCKET_EVENTS.ACTION_ERROR, (err: ActionError) => {
      console.error('Action error:', err);
      setError(err.message);

      // If room was deleted, clear state to return to join screen
      if (err.code === 'ROOM_DELETED') {
        setState(null);
      }
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, []);

  const joinRoom = useCallback(
    (payload: RoomJoin) => {
      if (socket) {
        socket.emit(SOCKET_EVENTS.ROOM_JOIN, payload);
      }
    },
    [socket]
  );

  const leaveRoom = useCallback(() => {
    if (socket) {
      socket.emit(SOCKET_EVENTS.ROOM_LEAVE, {});
    }
  }, [socket]);

  const startGame = useCallback(() => {
    if (socket) {
      socket.emit(SOCKET_EVENTS.GAME_START, {});
    }
  }, [socket]);

  const setAside = useCallback(
    (payload: GameSetAside) => {
      if (socket) {
        socket.emit(SOCKET_EVENTS.GAME_SET_ASIDE, payload);
      }
    },
    [socket]
  );

  const setForecast = useCallback(
    (payload: GameSetForecast) => {
      if (socket) {
        socket.emit(SOCKET_EVENTS.GAME_SET_FORECAST, payload);
      }
    },
    [socket]
  );

  const playCard = useCallback(
    (payload: GamePlay) => {
      if (socket) {
        socket.emit(SOCKET_EVENTS.GAME_PLAY, payload);
      }
    },
    [socket]
  );

  const endGame = useCallback(() => {
    if (socket) {
      socket.emit(SOCKET_EVENTS.GAME_END, {});
    }
  }, [socket]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    connected,
    state,
    error,
    joinRoom,
    leaveRoom,
    startGame,
    setAside,
    setForecast,
    playCard,
    endGame,
    clearError,
  };
}
