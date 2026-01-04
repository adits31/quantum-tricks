/**
 * Main server entry point
 */

import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import { randomBytes } from 'crypto';

import { resetInGameRoomsOnStartup, cleanupOldRooms } from './db.js';
import {
  loadRoomsFromDb,
  getOrCreateRoom,
  getRoom,
  addPlayerToRoom,
  removePlayerFromRoom,
  updateRoomStatus,
  findPlayerBySocket,
  canJoinRoom,
  canStartGame,
  getAllRooms,
  type Room,
  type Player,
} from './room-manager.js';
import {
  startGame,
  loadGameState,
  applyGameAction,
  getPlayerLegalMoves,
  endGame,
} from './game-manager.js';
import {
  SOCKET_EVENTS,
  RoomJoinSchema,
  GameSetAsideSchema,
  GameSetForecastSchema,
  GamePlaySchema,
  type StateUpdate,
  type GameStateUpdate,
  type LobbyState,
} from '@quantum-trick/shared';
import type { GameState } from '@quantum-trick/game-engine';

const PORT = process.env.PORT || 3000;

const app = express();
const httpServer = createServer(app);

app.use(cors());
app.use(express.json());

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
  },
});

// Initialize database
resetInGameRoomsOnStartup();
cleanupOldRooms(); // Clean up on startup
loadRoomsFromDb();

// Cleanup old rooms periodically
setInterval(cleanupOldRooms, 5 * 60 * 1000); // Every 5 minutes

/**
 * Build lobby state for client
 */
function buildLobbyState(room: Room): LobbyState {
  const players = Array.from(room.players.values())
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      seatIndex: p.seatIndex,
      isReady: false,
    }));

  return {
    roomKey: room.roomKey,
    players,
    hostPlayerId: room.hostPlayerId || '',
    canStart: canStartGame(room),
  };
}

/**
 * Build game state update for a specific player
 */
function buildGameStateUpdate(state: GameState, playerId: string, roomKey: string): GameStateUpdate {
  const player = state.players.find((p) => p.playerId === playerId);
  const round = state.rounds[state.currentRoundIndex];

  return {
    phase: state.phase,
    currentPlayerId: state.currentPlayerId,
    currentRoundIndex: state.currentRoundIndex,
    roundCount: state.config.roundCount,

    hand: player?.hand,
    locks: player?.locks,

    players: state.players.map((p) => ({
      playerId: p.playerId,
      name: p.name,
      seatIndex: p.seatIndex,
      handSize: p.hand.length,
      locks: p.locks,
    })),

    round: round
      ? {
          roundIndex: round.roundIndex,
          startPlayerId: round.startPlayerId,
          currentPhase: round.currentPhase,

          setAsideComplete: Object.keys(round.setAsideCards).length === state.players.length,
          forecastsComplete: Object.keys(round.forecasts).length === state.players.length,

          forecasts: round.forecasts,
          tricksWon: round.tricksWon,

          currentTrick: round.currentTrick,
          completedTricks: round.completedTricks,

          gridMarkers: round.gridMarkers,

          glitchOccurred: round.glitchOccurred,
          glitchCauserId: round.glitchCauserId,

          scores: round.currentPhase === 'SCORING' ? round.scores : undefined,
        }
      : undefined,

    cumulativeScores: state.cumulativeScores,

    legalMoves:
      state.currentPlayerId === playerId
        ? getPlayerLegalMoves(roomKey, playerId)
        : undefined,
  };
}

/**
 * Build full state update for client
 */
function buildStateUpdate(room: Room, playerId?: string): StateUpdate {
  const update: StateUpdate = {
    room: {
      roomKey: room.roomKey,
      status: room.status,
    },
    myPlayerId: playerId,
  };

  if (room.status === 'LOBBY') {
    update.lobby = buildLobbyState(room);
  } else if (room.status === 'IN_GAME' && playerId) {
    const gameState = loadGameState(room.roomKey);
    if (gameState) {
      update.game = buildGameStateUpdate(gameState, playerId, room.roomKey);
    }
  }

  return update;
}

/**
 * Broadcast state update to all players in room
 */
function broadcastRoomState(room: Room) {
  for (const player of room.players.values()) {
    if (player.socketId) {
      const update = buildStateUpdate(room, player.playerId);
      io.to(player.socketId).emit(SOCKET_EVENTS.STATE_UPDATE, update);
    }
  }
}

/**
 * Socket.IO connection handler
 */
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  let currentRoom: Room | null = null;
  let currentPlayer: Player | null = null;

  /**
   * Join room
   */
  socket.on(SOCKET_EVENTS.ROOM_JOIN, (payload) => {
    try {
      const data = RoomJoinSchema.parse(payload);

      // Check if room exists
      let room = getRoom(data.roomKey);

      // Check if player with same name already exists (for reconnection)
      let existingPlayer: Player | null = null;
      if (room) {
        for (const player of room.players.values()) {
          if (player.name === data.displayName) {
            existingPlayer = player;
            break;
          }
        }
      }

      // Only check if room is joinable for NEW players (not reconnections)
      if (room && !existingPlayer && !canJoinRoom(room)) {
        socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
          code: 'ROOM_IN_GAME',
          message: 'Game already started. Create a new room.',
        });
        return;
      }

      // Create or get room
      room = getOrCreateRoom(data.roomKey);

      // Re-check for existing player after room is created
      if (!existingPlayer) {
        for (const player of room.players.values()) {
          if (player.name === data.displayName) {
            existingPlayer = player;
            break;
          }
        }
      }

      // Check player count (only if not reconnecting)
      if (!existingPlayer && room.players.size >= 5) {
        socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
          code: 'ROOM_FULL',
          message: 'Room is full (max 5 players)',
        });
        return;
      }

      // Use existing playerId if reconnecting, otherwise generate new one
      const playerId = existingPlayer ? existingPlayer.playerId : `p-${randomBytes(8).toString('hex')}`;

      // Add player to room (will reconnect if name exists)
      const player = addPlayerToRoom(room, playerId, data.displayName, data.sessionId || socket.id, socket.id);

      currentRoom = room;
      currentPlayer = player;

      if (existingPlayer) {
        console.log(`Player ${data.displayName} reconnected to room ${room.roomKey}`);
      } else {
        console.log(`Player ${data.displayName} joined room ${room.roomKey}`);
      }

      // Send state to all players
      broadcastRoomState(room);
    } catch (error) {
      console.error('Join room error:', error);
      socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
        code: 'INVALID_REQUEST',
        message: error instanceof Error ? error.message : 'Invalid request',
      });
    }
  });

  /**
   * Leave room
   */
  socket.on(SOCKET_EVENTS.ROOM_LEAVE, () => {
    if (currentRoom && currentPlayer) {
      removePlayerFromRoom(currentRoom, currentPlayer.playerId);
      console.log(`Player ${currentPlayer.name} left room ${currentRoom.roomKey}`);

      // Broadcast to remaining players
      if (currentRoom.players.size > 0) {
        broadcastRoomState(currentRoom);
      }

      currentRoom = null;
      currentPlayer = null;
    }
  });

  /**
   * Start game
   */
  socket.on(SOCKET_EVENTS.GAME_START, () => {
    try {
      if (!currentRoom || !currentPlayer) {
        throw new Error('Not in a room');
      }

      // Check if host
      if (currentRoom.hostPlayerId !== currentPlayer.playerId) {
        throw new Error('Only host can start game');
      }

      // Check if can start
      if (!canStartGame(currentRoom)) {
        throw new Error('Cannot start game (need 3-5 players)');
      }

      // Start game
      updateRoomStatus(currentRoom, 'IN_GAME');
      const gameState = startGame(currentRoom);

      console.log(`Game started in room ${currentRoom.roomKey}`);

      // Broadcast game state
      broadcastRoomState(currentRoom);
    } catch (error) {
      console.error('Start game error:', error);
      socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
        code: 'START_GAME_FAILED',
        message: error instanceof Error ? error.message : 'Failed to start game',
      });
    }
  });

  /**
   * Set aside card
   */
  socket.on(SOCKET_EVENTS.GAME_SET_ASIDE, (payload) => {
    try {
      if (!currentRoom || !currentPlayer) {
        throw new Error('Not in a room');
      }

      const data = GameSetAsideSchema.parse(payload);

      const result = applyGameAction(currentRoom.roomKey, {
        type: 'SET_ASIDE',
        playerId: currentPlayer.playerId,
        cardRank: data.cardRank,
      });

      if (!result.success) {
        throw new Error(result.error || 'Action failed');
      }

      console.log(`Player ${currentPlayer.name} set aside card ${data.cardRank}`);

      broadcastRoomState(currentRoom);
    } catch (error) {
      console.error('Set aside error:', error);
      socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
        code: 'ACTION_FAILED',
        message: error instanceof Error ? error.message : 'Action failed',
      });
    }
  });

  /**
   * Set forecast
   */
  socket.on(SOCKET_EVENTS.GAME_SET_FORECAST, (payload) => {
    try {
      if (!currentRoom || !currentPlayer) {
        throw new Error('Not in a room');
      }

      const data = GameSetForecastSchema.parse(payload);

      const result = applyGameAction(currentRoom.roomKey, {
        type: 'SET_FORECAST',
        playerId: currentPlayer.playerId,
        forecast: data.value,
      });

      if (!result.success) {
        throw new Error(result.error || 'Action failed');
      }

      console.log(`Player ${currentPlayer.name} forecast ${data.value}`);

      broadcastRoomState(currentRoom);
    } catch (error) {
      console.error('Set forecast error:', error);
      socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
        code: 'ACTION_FAILED',
        message: error instanceof Error ? error.message : 'Action failed',
      });
    }
  });

  /**
   * Play card
   */
  socket.on(SOCKET_EVENTS.GAME_PLAY, (payload) => {
    try {
      if (!currentRoom || !currentPlayer) {
        throw new Error('Not in a room');
      }

      const data = GamePlaySchema.parse(payload);

      const result = applyGameAction(currentRoom.roomKey, {
        type: 'PLAY_CARD',
        playerId: currentPlayer.playerId,
        cardRank: data.cardRank,
        declaredBand: data.band,
      });

      if (!result.success) {
        throw new Error(result.error || 'Action failed');
      }

      console.log(
        `Player ${currentPlayer.name} played ${data.cardRank} as ${data.band}`
      );

      broadcastRoomState(currentRoom);
    } catch (error) {
      console.error('Play card error:', error);
      socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
        code: 'ACTION_FAILED',
        message: error instanceof Error ? error.message : 'Action failed',
      });
    }
  });

  /**
   * End game
   */
  socket.on(SOCKET_EVENTS.GAME_END, () => {
    try {
      if (!currentRoom) {
        throw new Error('Not in a room');
      }

      endGame(currentRoom.roomKey);
      updateRoomStatus(currentRoom, 'LOBBY');

      console.log(`Game ended in room ${currentRoom.roomKey}`);

      broadcastRoomState(currentRoom);
    } catch (error) {
      console.error('End game error:', error);
      socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
        code: 'END_GAME_FAILED',
        message: error instanceof Error ? error.message : 'Failed to end game',
      });
    }
  });

  /**
   * Disconnect handler
   */
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);

    if (currentRoom && currentPlayer) {
      // Remove player immediately from lobby
      if (currentRoom.status === 'LOBBY') {
        console.log(`Removing ${currentPlayer.name} from room ${currentRoom.roomKey}`);
        removePlayerFromRoom(currentRoom, currentPlayer.playerId);
        if (currentRoom.players.size > 0) {
          broadcastRoomState(currentRoom);
        }
      } else if (currentRoom.status === 'IN_GAME') {
        // For in-game, just clear socket - they can't rejoin anyway
        currentPlayer.socketId = null;
      }
    }
  });
});

// Get all active rooms
app.get('/api/rooms', (req, res) => {
  const rooms = getAllRooms();
  const roomList = rooms.map(room => ({
    roomKey: room.roomKey,
    status: room.status,
    playerCount: room.players.size,
    players: Array.from(room.players.values()).map(p => ({
      name: p.name,
      seatIndex: p.seatIndex,
    })),
    createdAt: room.createdAt,
  }));

  res.json(roomList);
});

// Delete a room
app.delete('/api/rooms/:roomKey', (req, res) => {
  try {
    const { roomKey } = req.params;
    const room = getRoom(roomKey);

    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }

    // Notify all players in the room that it's being deleted
    for (const player of room.players.values()) {
      if (player.socketId) {
        io.to(player.socketId).emit(SOCKET_EVENTS.ACTION_ERROR, {
          code: 'ROOM_DELETED',
          message: 'This room has been deleted.',
        });
      }
    }

    // Remove all players and delete the room
    const playerIds = Array.from(room.players.keys());
    for (const playerId of playerIds) {
      removePlayerFromRoom(room, playerId);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Delete room error:', error);
    res.status(500).json({ error: 'Failed to delete room' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Start server
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
