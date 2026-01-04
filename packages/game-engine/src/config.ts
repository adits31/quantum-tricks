/**
 * Game configuration and deck construction rules
 */

import type { GameConfig, Card, CardRank } from './types.js';

/**
 * Get game configuration based on player count
 */
export function getGameConfig(playerCount: number): GameConfig {
  if (playerCount < 3 || playerCount > 5) {
    throw new Error(`Invalid player count: ${playerCount}. Must be 3-5.`);
  }

  switch (playerCount) {
    case 3:
      return {
        playerCount: 3,
        minRank: 1,
        maxRank: 6,
        copiesPerRank: 5,
        cardsPerPlayer: 10,
        roundCount: 3,
        forecastOptions: [1, 3, 4], // No 2 for 3 players
      };
    case 4:
      return {
        playerCount: 4,
        minRank: 1,
        maxRank: 8,
        copiesPerRank: 5,
        cardsPerPlayer: 10,
        roundCount: 4,
        forecastOptions: [1, 2, 3],
      };
    case 5:
      return {
        playerCount: 5,
        minRank: 1,
        maxRank: 9,
        copiesPerRank: 5,
        cardsPerPlayer: 9,
        roundCount: 5,
        forecastOptions: [1, 2, 3],
      };
    default:
      throw new Error(`Unsupported player count: ${playerCount}`);
  }
}

/**
 * Create a deck of cards based on config
 */
export function createDeck(config: GameConfig): Card[] {
  const deck: Card[] = [];

  for (let rank = config.minRank; rank <= config.maxRank; rank++) {
    for (let copy = 0; copy < config.copiesPerRank; copy++) {
      deck.push({ rank });
    }
  }

  return deck;
}

/**
 * Seeded random number generator (LCG)
 * Returns a deterministic random function
 */
export function createSeededRandom(seed: number = Date.now()): () => number {
  let state = seed;
  return function random() {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/**
 * Shuffle array using Fisher-Yates with seeded RNG
 */
export function shuffleDeck<T>(array: T[], random: () => number): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Deal cards to players
 */
export function dealCards(
  deck: Card[],
  playerCount: number,
  cardsPerPlayer: number
): Card[][] {
  const hands: Card[][] = [];

  for (let p = 0; p < playerCount; p++) {
    hands.push([]);
  }

  for (let i = 0; i < deck.length && i < playerCount * cardsPerPlayer; i++) {
    const playerIndex = i % playerCount;
    hands[playerIndex].push(deck[i]);
  }

  return hands;
}

/**
 * Check if a grid cell is blocked/unplayable for a given player count
 */
export function isGridCellBlocked(
  rank: CardRank,
  playerCount: number
): boolean {
  const config = getGameConfig(playerCount);

  // Cells with ranks higher than maxRank are blocked
  if (rank > config.maxRank) {
    return true;
  }

  // For 4 players, rank 9 cells are blocked
  if (playerCount === 4 && rank === 9) {
    return true;
  }

  return false;
}

/**
 * Get all valid grid ranks for display (includes blocked cells for 4p)
 */
export function getGridRanks(playerCount: number): number[] {
  if (playerCount === 3) {
    return [1, 2, 3, 4, 5, 6];
  }
  // For 4 and 5 players, show full grid 1-9
  return [1, 2, 3, 4, 5, 6, 7, 8, 9];
}
