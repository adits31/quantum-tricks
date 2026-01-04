/**
 * Unit tests for configuration and deck construction
 */

import { describe, it, expect } from 'vitest';
import {
  getGameConfig,
  createDeck,
  createSeededRandom,
  shuffleDeck,
  dealCards,
  isGridCellBlocked,
  getGridRanks,
} from '../src/config.js';

describe('getGameConfig', () => {
  it('should create config for 3 players', () => {
    const config = getGameConfig(3);
    expect(config.playerCount).toBe(3);
    expect(config.minRank).toBe(1);
    expect(config.maxRank).toBe(6);
    expect(config.cardsPerPlayer).toBe(10);
    expect(config.roundCount).toBe(3);
    expect(config.forecastOptions).toEqual([1, 3, 4]);
  });

  it('should create config for 4 players', () => {
    const config = getGameConfig(4);
    expect(config.playerCount).toBe(4);
    expect(config.minRank).toBe(1);
    expect(config.maxRank).toBe(8);
    expect(config.cardsPerPlayer).toBe(10);
    expect(config.roundCount).toBe(4);
    expect(config.forecastOptions).toEqual([1, 2, 3]);
  });

  it('should create config for 5 players', () => {
    const config = getGameConfig(5);
    expect(config.playerCount).toBe(5);
    expect(config.minRank).toBe(1);
    expect(config.maxRank).toBe(9);
    expect(config.cardsPerPlayer).toBe(9);
    expect(config.roundCount).toBe(5);
    expect(config.forecastOptions).toEqual([1, 2, 3]);
  });

  it('should throw error for invalid player count', () => {
    expect(() => getGameConfig(2)).toThrow('Invalid player count');
    expect(() => getGameConfig(6)).toThrow('Invalid player count');
  });
});

describe('createDeck', () => {
  it('should create correct deck for 3 players', () => {
    const config = getGameConfig(3);
    const deck = createDeck(config);

    // 6 ranks * 5 copies = 30 cards
    expect(deck).toHaveLength(30);

    // Check rank distribution
    for (let rank = 1; rank <= 6; rank++) {
      const count = deck.filter((c) => c.rank === rank).length;
      expect(count).toBe(5);
    }

    // No cards above rank 6
    expect(deck.every((c) => c.rank >= 1 && c.rank <= 6)).toBe(true);
  });

  it('should create correct deck for 4 players', () => {
    const config = getGameConfig(4);
    const deck = createDeck(config);

    // 8 ranks * 5 copies = 40 cards
    expect(deck).toHaveLength(40);

    // Check rank distribution
    for (let rank = 1; rank <= 8; rank++) {
      const count = deck.filter((c) => c.rank === rank).length;
      expect(count).toBe(5);
    }

    // No rank 9 cards
    expect(deck.every((c) => c.rank !== 9)).toBe(true);
  });

  it('should create correct deck for 5 players', () => {
    const config = getGameConfig(5);
    const deck = createDeck(config);

    // 9 ranks * 5 copies = 45 cards
    expect(deck).toHaveLength(45);

    // Check rank distribution
    for (let rank = 1; rank <= 9; rank++) {
      const count = deck.filter((c) => c.rank === rank).length;
      expect(count).toBe(5);
    }
  });
});

describe('createSeededRandom', () => {
  it('should produce deterministic sequence', () => {
    const seed = 12345;
    const rng1 = createSeededRandom(seed);
    const rng2 = createSeededRandom(seed);

    const seq1 = [rng1(), rng1(), rng1()];
    const seq2 = [rng2(), rng2(), rng2()];

    expect(seq1).toEqual(seq2);
  });

  it('should produce different sequences for different seeds', () => {
    const rng1 = createSeededRandom(12345);
    const rng2 = createSeededRandom(54321);

    const seq1 = [rng1(), rng1(), rng1()];
    const seq2 = [rng2(), rng2(), rng2()];

    expect(seq1).not.toEqual(seq2);
  });

  it('should produce values between 0 and 1', () => {
    const rng = createSeededRandom(12345);
    for (let i = 0; i < 100; i++) {
      const val = rng();
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });
});

describe('shuffleDeck', () => {
  it('should shuffle deck deterministically', () => {
    const deck = [{ rank: 1 }, { rank: 2 }, { rank: 3 }, { rank: 4 }];
    const rng1 = createSeededRandom(123);
    const rng2 = createSeededRandom(123);

    const shuffled1 = shuffleDeck(deck, rng1);
    const shuffled2 = shuffleDeck(deck, rng2);

    expect(shuffled1).toEqual(shuffled2);
  });

  it('should not modify original deck', () => {
    const deck = [{ rank: 1 }, { rank: 2 }, { rank: 3 }];
    const original = [...deck];
    const rng = createSeededRandom(123);

    shuffleDeck(deck, rng);

    expect(deck).toEqual(original);
  });

  it('should contain all original cards', () => {
    const deck = [{ rank: 1 }, { rank: 2 }, { rank: 3 }, { rank: 4 }];
    const rng = createSeededRandom(123);

    const shuffled = shuffleDeck(deck, rng);

    expect(shuffled).toHaveLength(deck.length);
    for (const card of deck) {
      expect(shuffled).toContainEqual(card);
    }
  });
});

describe('dealCards', () => {
  it('should deal correct number of cards for 3 players', () => {
    const config = getGameConfig(3);
    const deck = createDeck(config);
    const hands = dealCards(deck, 3, 10);

    expect(hands).toHaveLength(3);
    hands.forEach((hand) => {
      expect(hand).toHaveLength(10);
    });
  });

  it('should deal correct number of cards for 5 players', () => {
    const config = getGameConfig(5);
    const deck = createDeck(config);
    const hands = dealCards(deck, 5, 9);

    expect(hands).toHaveLength(5);
    hands.forEach((hand) => {
      expect(hand).toHaveLength(9);
    });
  });

  it('should distribute cards round-robin', () => {
    const deck = [
      { rank: 1 },
      { rank: 2 },
      { rank: 3 },
      { rank: 4 },
      { rank: 5 },
      { rank: 6 },
    ];

    const hands = dealCards(deck, 3, 2);

    expect(hands[0]).toEqual([{ rank: 1 }, { rank: 4 }]);
    expect(hands[1]).toEqual([{ rank: 2 }, { rank: 5 }]);
    expect(hands[2]).toEqual([{ rank: 3 }, { rank: 6 }]);
  });
});

describe('isGridCellBlocked', () => {
  it('should not block any cells for 3 players', () => {
    for (let rank = 1; rank <= 6; rank++) {
      expect(isGridCellBlocked(rank, 3)).toBe(false);
    }
    // Ranks outside deck should be blocked
    expect(isGridCellBlocked(7, 3)).toBe(true);
    expect(isGridCellBlocked(9, 3)).toBe(true);
  });

  it('should block rank 9 for 4 players', () => {
    for (let rank = 1; rank <= 8; rank++) {
      expect(isGridCellBlocked(rank, 4)).toBe(false);
    }
    expect(isGridCellBlocked(9, 4)).toBe(true);
  });

  it('should not block any cells 1-9 for 5 players', () => {
    for (let rank = 1; rank <= 9; rank++) {
      expect(isGridCellBlocked(rank, 5)).toBe(false);
    }
  });
});

describe('getGridRanks', () => {
  it('should return 1-6 for 3 players', () => {
    expect(getGridRanks(3)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('should return 1-9 for 4 players', () => {
    expect(getGridRanks(4)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('should return 1-9 for 5 players', () => {
    expect(getGridRanks(5)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
