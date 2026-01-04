/**
 * Game rules and validation logic
 */

import type {
  GameState,
  PlayerState,
  RoundState,
  Band,
  CardRank,
  LegalMove,
  GridMarker,
  Play,
} from './types.js';
import { ALL_BANDS, TRUMP_BAND, ValidationError } from './types.js';
import { isGridCellBlocked } from './config.js';

/**
 * Check if a grid cell is occupied by any player
 */
export function isGridCellOccupied(
  gridMarkers: GridMarker[],
  band: Band,
  rank: CardRank
): boolean {
  return gridMarkers.some((m) => m.band === band && m.rank === rank);
}

/**
 * Check if trump (Crimson) can be led based on current grid state
 * Trump can be led if:
 * 1. Any Crimson marker exists on the grid, OR
 * 2. The leader has no legal non-Crimson plays
 */
export function isTrumpUnlocked(gridMarkers: GridMarker[]): boolean {
  return gridMarkers.some((m) => m.band === TRUMP_BAND);
}

/**
 * Get all legal bands for a specific card rank for a player
 */
export function getLegalBandsForCard(
  player: PlayerState,
  cardRank: CardRank,
  round: RoundState,
  config: { playerCount: number },
  isLeading: boolean
): Band[] {
  const legalBands: Band[] = [];

  for (const band of ALL_BANDS) {
    // Check if player has lock for this band
    if (!player.locks[band]) {
      continue;
    }

    // Check if grid cell is blocked (e.g., rank 9 for 4 players)
    if (isGridCellBlocked(cardRank, config.playerCount)) {
      continue;
    }

    // Check if grid cell is already occupied
    if (isGridCellOccupied(round.gridMarkers, band, cardRank)) {
      continue;
    }

    // If leading, check trump restriction
    if (isLeading && band === TRUMP_BAND) {
      // Can only lead trump if it's unlocked
      const trumpUnlocked = isTrumpUnlocked(round.gridMarkers);
      if (!trumpUnlocked) {
        // We'll add this band later only if no other legal moves exist
        continue;
      }
    }

    legalBands.push(band);
  }

  // Special case: if leading and trying trump, and no other legal moves exist
  // then trump is allowed even if not unlocked
  if (isLeading && legalBands.length === 0) {
    const band = TRUMP_BAND;
    if (
      player.locks[band] &&
      !isGridCellBlocked(cardRank, config.playerCount) &&
      !isGridCellOccupied(round.gridMarkers, band, cardRank)
    ) {
      legalBands.push(band);
    }
  }

  return legalBands;
}

/**
 * Get all legal moves for a player
 */
export function getLegalMoves(
  player: PlayerState,
  round: RoundState,
  config: { playerCount: number },
  isCurrentTurn: boolean
): LegalMove[] {
  if (!isCurrentTurn) {
    return [];
  }

  const isLeading = round.currentTrick.plays.length === 0;
  const moves: LegalMove[] = [];

  for (const card of player.hand) {
    const legalBands = getLegalBandsForCard(
      player,
      card.rank,
      round,
      config,
      isLeading
    );

    if (legalBands.length > 0) {
      moves.push({
        cardRank: card.rank,
        legalBands,
        canGlitch: false,
      });
    }
  }

  // Check if player can glitch (no legal moves exist)
  const canGlitch = moves.length === 0 && player.hand.length > 0;

  if (canGlitch) {
    // Return a special glitch move
    return [
      {
        cardRank: -1, // sentinel
        legalBands: [],
        canGlitch: true,
      },
    ];
  }

  return moves;
}

/**
 * Validate that a play is legal
 */
export function validatePlay(
  playerId: string,
  cardRank: CardRank,
  declaredBand: Band,
  state: GameState
): { valid: boolean; error?: ValidationError } {
  // Get current round
  const round = state.rounds[state.currentRoundIndex];
  if (!round) {
    return { valid: false, error: ValidationError.WRONG_PHASE };
  }

  // Get player
  const player = state.players.find((p) => p.playerId === playerId);
  if (!player) {
    return { valid: false, error: ValidationError.INVALID_PLAYER };
  }

  // Check if it's their turn
  if (state.currentPlayerId !== playerId) {
    return { valid: false, error: ValidationError.NOT_YOUR_TURN };
  }

  // Check if card is in hand
  const hasCard = player.hand.some((c) => c.rank === cardRank);
  if (!hasCard) {
    return { valid: false, error: ValidationError.CARD_NOT_IN_HAND };
  }

  // Check if player has lock for this band
  if (!player.locks[declaredBand]) {
    return { valid: false, error: ValidationError.LOCK_MISSING };
  }

  // Check if grid cell is blocked
  if (isGridCellBlocked(cardRank, state.config.playerCount)) {
    return { valid: false, error: ValidationError.GRID_OCCUPIED };
  }

  // Check if grid cell is occupied
  if (isGridCellOccupied(round.gridMarkers, declaredBand, cardRank)) {
    return { valid: false, error: ValidationError.GRID_OCCUPIED };
  }

  // Check trump lead restriction
  const isLeading = round.currentTrick.plays.length === 0;
  if (isLeading && declaredBand === TRUMP_BAND) {
    const trumpUnlocked = isTrumpUnlocked(round.gridMarkers);
    if (!trumpUnlocked) {
      // Check if player has any other legal moves
      const legalMoves = getLegalMoves(player, round, state.config, true);
      const hasNonTrumpMoves = legalMoves.some(
        (move) =>
          move.cardRank !== cardRank ||
          move.legalBands.some((b) => b !== TRUMP_BAND)
      );
      if (hasNonTrumpMoves) {
        return { valid: false, error: ValidationError.TRUMP_LOCKED };
      }
    }
  }

  return { valid: true };
}

/**
 * Determine the winner of a completed trick
 */
export function determineTrickWinner(
  plays: Play[],
  ledBand: Band
): string | null {
  if (plays.length === 0) {
    return null;
  }

  // Check if any Crimson was played
  const crimsonPlays = plays.filter((p) => p.declaredBand === TRUMP_BAND);

  if (crimsonPlays.length > 0) {
    // Highest Crimson wins
    const winner = crimsonPlays.reduce((max, play) =>
      play.cardRank > max.cardRank ? play : max
    );
    return winner.playerId;
  }

  // Otherwise, highest led-band wins
  const ledBandPlays = plays.filter((p) => p.declaredBand === ledBand);

  if (ledBandPlays.length > 0) {
    const winner = ledBandPlays.reduce((max, play) =>
      play.cardRank > max.cardRank ? play : max
    );
    return winner.playerId;
  }

  // Fallback (should not happen in correct game flow)
  return null;
}

/**
 * Check if a glitch should occur (no legal moves for current player)
 */
export function shouldGlitch(
  player: PlayerState,
  round: RoundState,
  config: { playerCount: number }
): boolean {
  const legalMoves = getLegalMoves(player, round, config, true);
  return legalMoves.length === 1 && legalMoves[0].canGlitch;
}

/**
 * Check if round should end (all players have 1 card left in hand)
 */
export function isRoundComplete(players: PlayerState[]): boolean {
  return players.every((p) => p.hand.length <= 1);
}
