/**
 * Game state management using the game engine
 */

import { applyAction, getLegalMoves, type GameState, type GameAction } from '@quantum-trick/game-engine';
import { statements } from './db.js';
import type { Room } from './room-manager.js';

// In-memory game state cache
const gameStates = new Map<string, GameState>();

/**
 * Load game state from database
 */
export function loadGameState(roomKey: string): GameState | null {
  const cached = gameStates.get(roomKey);
  if (cached) {
    return cached;
  }

  const dbState = statements.getGameState.get(roomKey) as any;
  if (!dbState) {
    return null;
  }

  try {
    const state = JSON.parse(dbState.gameStateJson) as GameState;
    gameStates.set(roomKey, state);
    return state;
  } catch (e) {
    console.error(`Failed to parse game state for room ${roomKey}:`, e);
    return null;
  }
}

/**
 * Save game state to database
 */
export function saveGameState(roomKey: string, state: GameState): void {
  gameStates.set(roomKey, state);

  statements.saveGameState.run(
    roomKey,
    JSON.stringify(state),
    Date.now()
  );
}

/**
 * Start a new game
 */
export function startGame(room: Room): GameState {
  const playerNames = Array.from(room.players.values())
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => p.name);

  const seed = Date.now();

  // Create initial game state
  let state = {} as GameState;
  let result = applyAction(state, {
    type: 'SETUP_GAME',
    playerNames,
    seed,
  });

  if (!result.success) {
    throw new Error('Failed to setup game: ' + result.error);
  }

  state = result.state;

  // Start first round
  result = applyAction(state, {
    type: 'START_ROUND',
    seed,
  });

  if (!result.success) {
    throw new Error('Failed to start round: ' + result.error);
  }

  state = result.state;

  // Map player IDs to actual player IDs
  const playerIdMap = new Map<string, string>();
  Array.from(room.players.values())
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .forEach((p, index) => {
      playerIdMap.set(`player-${index}`, p.playerId);
    });

  // Update player IDs in state
  state = remapPlayerIds(state, playerIdMap);

  saveGameState(room.roomKey, state);

  return state;
}

/**
 * Remap player IDs from game engine format to actual player IDs
 */
function remapPlayerIds(state: GameState, idMap: Map<string, string>): GameState {
  const remapId = (id: string): string => idMap.get(id) || id;

  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      playerId: remapId(p.playerId),
    })),
    turnOrder: state.turnOrder.map(remapId),
    currentPlayerId: state.currentPlayerId ? remapId(state.currentPlayerId) : null,
    cumulativeScores: Object.fromEntries(
      Object.entries(state.cumulativeScores).map(([id, score]) => [remapId(id), score])
    ),
    rounds: state.rounds.map((round) => ({
      ...round,
      startPlayerId: remapId(round.startPlayerId),
      glitchCauserId: round.glitchCauserId ? remapId(round.glitchCauserId) : null,
      setAsideCards: Object.fromEntries(
        Object.entries(round.setAsideCards).map(([id, card]) => [remapId(id), card])
      ),
      forecasts: Object.fromEntries(
        Object.entries(round.forecasts).map(([id, forecast]) => [remapId(id), forecast])
      ),
      tricksWon: Object.fromEntries(
        Object.entries(round.tricksWon).map(([id, tricks]) => [remapId(id), tricks])
      ),
      currentTrick: {
        ...round.currentTrick,
        winnerId: round.currentTrick.winnerId ? remapId(round.currentTrick.winnerId) : null,
        plays: round.currentTrick.plays.map((play) => ({
          ...play,
          playerId: remapId(play.playerId),
        })),
      },
      completedTricks: round.completedTricks.map((trick) => ({
        ...trick,
        winnerId: trick.winnerId ? remapId(trick.winnerId) : null,
        plays: trick.plays.map((play) => ({
          ...play,
          playerId: remapId(play.playerId),
        })),
      })),
      gridMarkers: round.gridMarkers.map((marker) => ({
        ...marker,
        playerId: remapId(marker.playerId),
      })),
      scores: round.scores.map((score) => ({
        ...score,
        playerId: remapId(score.playerId),
      })),
    })),
  };
}

/**
 * Apply a game action
 */
export function applyGameAction(
  roomKey: string,
  action: GameAction
): { success: boolean; state: GameState; error?: string } {
  const state = loadGameState(roomKey);
  if (!state) {
    return { success: false, state: {} as GameState, error: 'No game state found' };
  }

  const result = applyAction(state, action);

  if (result.success) {
    saveGameState(roomKey, result.state);
  }

  return result;
}

/**
 * Get legal moves for a player
 */
export function getPlayerLegalMoves(roomKey: string, playerId: string) {
  const state = loadGameState(roomKey);
  if (!state) {
    return [];
  }

  const player = state.players.find((p) => p.playerId === playerId);
  if (!player) {
    return [];
  }

  const round = state.rounds[state.currentRoundIndex];
  if (!round || round.currentPhase !== 'PLAY') {
    return [];
  }

  const isCurrentTurn = state.currentPlayerId === playerId;
  return getLegalMoves(player, round, state.config, isCurrentTurn);
}

/**
 * Delete game state
 */
export function deleteGameState(roomKey: string): void {
  gameStates.delete(roomKey);
  // DB will cascade delete via foreign key
}

/**
 * End game and reset room to lobby
 */
export function endGame(roomKey: string): void {
  deleteGameState(roomKey);
}
