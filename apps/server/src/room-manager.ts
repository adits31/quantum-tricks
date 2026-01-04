/**
 * Room and lobby management
 */

import { statements, type DbRoom, type DbPlayer } from './db.js';
import type { RoomStatus } from '@quantum-trick/shared';
import { randomBytes } from 'crypto';

export interface Room {
  roomKey: string;
  status: RoomStatus;
  players: Map<string, Player>;
  hostPlayerId: string | null;
  createdAt: number;
}

export interface Player {
  playerId: string;
  name: string;
  seatIndex: number;
  sessionId: string | null;
  socketId: string | null;
}

// In-memory room cache
const rooms = new Map<string, Room>();

/**
 * Generate a unique room key
 */
function generateRoomKey(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

/**
 * Load rooms from database on startup
 */
export function loadRoomsFromDb() {
  const dbRooms = statements.getAllRooms.all() as DbRoom[];

  for (const dbRoom of dbRooms) {
    const room: Room = {
      roomKey: dbRoom.roomKey,
      status: dbRoom.status,
      players: new Map(),
      hostPlayerId: null,
      createdAt: dbRoom.createdAt,
    };

    // Load players
    const dbPlayers = statements.getPlayers.all(dbRoom.roomKey) as DbPlayer[];
    for (const dbPlayer of dbPlayers) {
      room.players.set(dbPlayer.playerId, {
        playerId: dbPlayer.playerId,
        name: dbPlayer.name,
        seatIndex: dbPlayer.seatIndex,
        sessionId: dbPlayer.sessionId,
        socketId: null, // Will be set when they reconnect
      });
    }

    if (room.players.size > 0) {
      // First player is host
      room.hostPlayerId = Array.from(room.players.keys())[0];
    }

    rooms.set(room.roomKey, room);
  }

  console.log(`Loaded ${rooms.size} rooms from database`);
}

/**
 * Get or create a room
 */
export function getOrCreateRoom(roomKey?: string): Room {
  if (roomKey) {
    const existing = rooms.get(roomKey);
    if (existing) {
      // If room exists but is ENDED, delete it and create new one
      if (existing.status === 'ENDED') {
        rooms.delete(roomKey);
        statements.deleteRoom.run(roomKey);
      } else {
        return existing;
      }
    }
  }

  // Create new room
  const newRoomKey = roomKey || generateRoomKey();
  const room: Room = {
    roomKey: newRoomKey,
    status: 'LOBBY',
    players: new Map(),
    hostPlayerId: null,
    createdAt: Date.now(),
  };

  rooms.set(newRoomKey, room);

  // Save to DB
  statements.insertRoom.run(
    newRoomKey,
    room.createdAt,
    room.status,
    JSON.stringify({})
  );

  return room;
}

/**
 * Get room by key
 */
export function getRoom(roomKey: string): Room | undefined {
  return rooms.get(roomKey);
}

/**
 * Find player by name in room
 */
export function findPlayerByName(room: Room, name: string): Player | undefined {
  for (const player of room.players.values()) {
    if (player.name === name) {
      return player;
    }
  }
  return undefined;
}

/**
 * Add player to room or reconnect if name already exists
 */
export function addPlayerToRoom(
  room: Room,
  playerId: string,
  name: string,
  sessionId: string,
  socketId: string
): Player {
  // Check if player already exists by playerId (reconnect)
  const existingById = room.players.get(playerId);
  if (existingById) {
    existingById.socketId = socketId;
    existingById.sessionId = sessionId;
    return existingById;
  }

  // Check if player with same name already exists (reconnect by name)
  const existingByName = findPlayerByName(room, name);
  if (existingByName) {
    existingByName.socketId = socketId;
    existingByName.sessionId = sessionId;
    console.log(`Player reconnected to existing slot: ${name} (${existingByName.playerId})`);
    return existingByName;
  }

  // Assign seat index
  const seatIndex = room.players.size;

  const player: Player = {
    playerId,
    name,
    seatIndex,
    sessionId,
    socketId,
  };

  room.players.set(playerId, player);

  // Set host if first player
  if (room.players.size === 1) {
    room.hostPlayerId = playerId;
  }

  // Save to DB
  statements.insertPlayer.run(
    room.roomKey,
    playerId,
    name,
    seatIndex,
    sessionId
  );

  return player;
}

/**
 * Remove player from room
 */
export function removePlayerFromRoom(room: Room, playerId: string): void {
  room.players.delete(playerId);
  statements.removePlayer.run(room.roomKey, playerId);

  // Reassign host if needed
  if (room.hostPlayerId === playerId && room.players.size > 0) {
    room.hostPlayerId = Array.from(room.players.keys())[0];
  }

  // Delete room if empty
  if (room.players.size === 0) {
    rooms.delete(room.roomKey);
    statements.deleteRoom.run(room.roomKey);
  }
}

/**
 * Update room status
 */
export function updateRoomStatus(room: Room, status: RoomStatus): void {
  room.status = status;
  statements.updateRoomStatus.run(status, room.roomKey);
}

/**
 * Find player by socket ID
 */
export function findPlayerBySocket(socketId: string): { room: Room; player: Player } | null {
  for (const room of rooms.values()) {
    for (const player of room.players.values()) {
      if (player.socketId === socketId) {
        return { room, player };
      }
    }
  }
  return null;
}

/**
 * Check if player can join room (only in LOBBY)
 */
export function canJoinRoom(room: Room): boolean {
  return room.status === 'LOBBY';
}

/**
 * Check if can start game (3-5 players, all in lobby)
 */
export function canStartGame(room: Room): boolean {
  const playerCount = room.players.size;
  return room.status === 'LOBBY' && playerCount >= 3 && playerCount <= 5;
}

/**
 * Get all rooms (for debugging)
 */
export function getAllRooms(): Room[] {
  return Array.from(rooms.values());
}
