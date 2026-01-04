/**
 * SQLite database layer for persistence
 */

import Database from 'better-sqlite3';
import type { Database as DatabaseType, Statement } from 'better-sqlite3';
import type { RoomStatus } from '@quantum-trick/shared';

const DB_PATH = process.env.DB_PATH || './game.db';

export const db: DatabaseType = new Database(DB_PATH);

// Enable WAL mode for better concurrency
db.pragma('journal_mode = WAL');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS rooms (
    roomKey TEXT PRIMARY KEY,
    createdAt INTEGER NOT NULL,
    status TEXT NOT NULL,
    config TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS room_players (
    roomKey TEXT NOT NULL,
    playerId TEXT NOT NULL,
    name TEXT NOT NULL,
    seatIndex INTEGER NOT NULL,
    sessionId TEXT,
    PRIMARY KEY (roomKey, playerId),
    FOREIGN KEY (roomKey) REFERENCES rooms(roomKey) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS room_state (
    roomKey TEXT PRIMARY KEY,
    gameStateJson TEXT NOT NULL,
    updatedAt INTEGER NOT NULL,
    FOREIGN KEY (roomKey) REFERENCES rooms(roomKey) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_room_players_roomKey ON room_players(roomKey);
  CREATE INDEX IF NOT EXISTS idx_room_players_sessionId ON room_players(sessionId);
`);

// Prepared statements
export const statements: Record<string, Statement> = {
  insertRoom: db.prepare(`
    INSERT INTO rooms (roomKey, createdAt, status, config)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(roomKey) DO UPDATE SET status = excluded.status, config = excluded.config
  `),

  getRoom: db.prepare(`
    SELECT * FROM rooms WHERE roomKey = ?
  `),

  getAllRooms: db.prepare(`
    SELECT * FROM rooms
  `),

  updateRoomStatus: db.prepare(`
    UPDATE rooms SET status = ? WHERE roomKey = ?
  `),

  insertPlayer: db.prepare(`
    INSERT INTO room_players (roomKey, playerId, name, seatIndex, sessionId)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(roomKey, playerId) DO UPDATE SET name = excluded.name, seatIndex = excluded.seatIndex, sessionId = excluded.sessionId
  `),

  getPlayers: db.prepare(`
    SELECT * FROM room_players WHERE roomKey = ? ORDER BY seatIndex
  `),

  getPlayerBySession: db.prepare(`
    SELECT * FROM room_players WHERE roomKey = ? AND sessionId = ?
  `),

  removePlayer: db.prepare(`
    DELETE FROM room_players WHERE roomKey = ? AND playerId = ?
  `),

  saveGameState: db.prepare(`
    INSERT INTO room_state (roomKey, gameStateJson, updatedAt)
    VALUES (?, ?, ?)
    ON CONFLICT(roomKey) DO UPDATE SET gameStateJson = excluded.gameStateJson, updatedAt = excluded.updatedAt
  `),

  getGameState: db.prepare(`
    SELECT * FROM room_state WHERE roomKey = ?
  `),

  deleteRoom: db.prepare(`
    DELETE FROM rooms WHERE roomKey = ?
  `),
};

export interface DbRoom {
  roomKey: string;
  createdAt: number;
  status: RoomStatus;
  config: string;
}

export interface DbPlayer {
  roomKey: string;
  playerId: string;
  name: string;
  seatIndex: number;
  sessionId: string | null;
}

export interface DbGameState {
  roomKey: string;
  gameStateJson: string;
  updatedAt: number;
}

// On server restart, mark all IN_GAME rooms as ENDED
export function resetInGameRoomsOnStartup() {
  const stmt = db.prepare(`
    UPDATE rooms SET status = 'ENDED' WHERE status = 'IN_GAME'
  `);
  const result = stmt.run();
  console.log(`Reset ${result.changes} IN_GAME rooms to ENDED on startup`);
}

// Clean up old ended rooms (older than 1 hour)
export function cleanupOldRooms() {
  const cutoff = Date.now() - 60 * 60 * 1000; // 1 hour
  const stmt = db.prepare(`
    DELETE FROM rooms WHERE status = 'ENDED' AND createdAt < ?
  `);
  const result = stmt.run(cutoff);
  if (result.changes > 0) {
    console.log(`Cleaned up ${result.changes} old ENDED rooms`);
  }
}
