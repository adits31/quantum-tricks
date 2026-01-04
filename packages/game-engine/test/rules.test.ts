/**
 * Unit tests for game rules
 */

import { describe, it, expect } from 'vitest';
import {
  isGridCellOccupied,
  isTrumpUnlocked,
  getLegalBandsForCard,
  getLegalMoves,
  determineTrickWinner,
} from '../src/rules.js';
import type { GridMarker, PlayerState, RoundState, Play } from '../src/types.js';

describe('isGridCellOccupied', () => {
  it('should return false for empty grid', () => {
    expect(isGridCellOccupied([], 'Azure', 3)).toBe(false);
  });

  it('should return true if cell is occupied', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
    ];
    expect(isGridCellOccupied(markers, 'Azure', 3)).toBe(true);
  });

  it('should return false for different cell', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
    ];
    expect(isGridCellOccupied(markers, 'Azure', 4)).toBe(false);
    expect(isGridCellOccupied(markers, 'Lime', 3)).toBe(false);
  });
});

describe('isTrumpUnlocked', () => {
  it('should return false for empty grid', () => {
    expect(isTrumpUnlocked([])).toBe(false);
  });

  it('should return false if no Crimson markers', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p2', band: 'Lime', rank: 5 },
    ];
    expect(isTrumpUnlocked(markers)).toBe(false);
  });

  it('should return true if any Crimson marker exists', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p2', band: 'Crimson', rank: 5 },
    ];
    expect(isTrumpUnlocked(markers)).toBe(true);
  });
});

describe('getLegalBandsForCard', () => {
  const createPlayer = (locks = { Azure: true, Lime: true, Amber: true, Crimson: true }): PlayerState => ({
    playerId: 'p1',
    name: 'Player 1',
    seatIndex: 0,
    hand: [{ rank: 3 }],
    locks,
    isActive: true,
  });

  const createRound = (markers: GridMarker[] = []): RoundState => ({
    roundIndex: 0,
    startPlayerId: 'p1',
    currentPhase: 'PLAY',
    setAsideCards: {},
    forecasts: {},
    currentTrickIndex: 0,
    currentTrick: {
      trickIndex: 0,
      ledBand: null,
      plays: [],
      winnerId: null,
    },
    completedTricks: [],
    tricksWon: {},
    gridMarkers: markers,
    glitchOccurred: false,
    glitchCauserId: null,
    scores: [],
  });

  it('should return all bands if all locks available and grid empty', () => {
    const player = createPlayer();
    const round = createRound();

    const bands = getLegalBandsForCard(player, 3, round, { playerCount: 5 }, true);

    // All bands except Crimson (trump locked initially)
    expect(bands.sort()).toEqual(['Amber', 'Azure', 'Lime']);
  });

  it('should exclude bands without locks', () => {
    const player = createPlayer({
      Azure: true,
      Lime: false,
      Amber: true,
      Crimson: true,
    });
    const round = createRound();

    const bands = getLegalBandsForCard(player, 3, round, { playerCount: 5 }, true);

    expect(bands).not.toContain('Lime');
  });

  it('should exclude occupied cells', () => {
    const player = createPlayer();
    const markers: GridMarker[] = [
      { playerId: 'p2', band: 'Azure', rank: 3 },
    ];
    const round = createRound(markers);

    const bands = getLegalBandsForCard(player, 3, round, { playerCount: 5 }, true);

    expect(bands).not.toContain('Azure');
  });

  it('should allow Crimson if trump unlocked', () => {
    const player = createPlayer();
    const markers: GridMarker[] = [
      { playerId: 'p2', band: 'Crimson', rank: 5 },
    ];
    const round = createRound(markers);

    const bands = getLegalBandsForCard(player, 3, round, { playerCount: 5 }, true);

    expect(bands).toContain('Crimson');
  });

  it('should allow Crimson as last resort when leading', () => {
    const player = createPlayer();
    const markers: GridMarker[] = [
      { playerId: 'p2', band: 'Azure', rank: 3 },
      { playerId: 'p2', band: 'Lime', rank: 3 },
      { playerId: 'p2', band: 'Amber', rank: 3 },
    ];
    const round = createRound(markers);

    const bands = getLegalBandsForCard(player, 3, round, { playerCount: 5 }, true);

    // Only Crimson available as last resort
    expect(bands).toEqual(['Crimson']);
  });

  it('should block rank 9 for 4 players', () => {
    const player = createPlayer();
    const round = createRound();

    const bands = getLegalBandsForCard(player, 9, round, { playerCount: 4 }, true);

    expect(bands).toEqual([]);
  });
});

describe('determineTrickWinner', () => {
  it('should return null for empty plays', () => {
    expect(determineTrickWinner([], 'Azure')).toBeNull();
  });

  it('should return highest led band when no trump', () => {
    const plays: Play[] = [
      { playerId: 'p1', cardRank: 3, declaredBand: 'Azure' },
      { playerId: 'p2', cardRank: 5, declaredBand: 'Azure' },
      { playerId: 'p3', cardRank: 2, declaredBand: 'Lime' },
    ];

    const winner = determineTrickWinner(plays, 'Azure');
    expect(winner).toBe('p2');
  });

  it('should return highest Crimson when trump played', () => {
    const plays: Play[] = [
      { playerId: 'p1', cardRank: 8, declaredBand: 'Azure' },
      { playerId: 'p2', cardRank: 3, declaredBand: 'Crimson' },
      { playerId: 'p3', cardRank: 5, declaredBand: 'Crimson' },
    ];

    const winner = determineTrickWinner(plays, 'Azure');
    expect(winner).toBe('p3'); // Crimson 5 beats Crimson 3 and Azure 8
  });

  it('should handle single Crimson beating high led card', () => {
    const plays: Play[] = [
      { playerId: 'p1', cardRank: 9, declaredBand: 'Azure' },
      { playerId: 'p2', cardRank: 1, declaredBand: 'Crimson' },
    ];

    const winner = determineTrickWinner(plays, 'Azure');
    expect(winner).toBe('p2'); // Even Crimson 1 beats Azure 9
  });

  it('should ignore off-band plays when no trump', () => {
    const plays: Play[] = [
      { playerId: 'p1', cardRank: 3, declaredBand: 'Azure' },
      { playerId: 'p2', cardRank: 9, declaredBand: 'Lime' },
      { playerId: 'p3', cardRank: 5, declaredBand: 'Azure' },
    ];

    const winner = determineTrickWinner(plays, 'Azure');
    expect(winner).toBe('p3'); // Azure 5 wins (Lime 9 doesn't count)
  });
});

describe('getLegalMoves', () => {
  const createPlayer = (
    hand: number[],
    locks = { Azure: true, Lime: true, Amber: true, Crimson: true }
  ): PlayerState => ({
    playerId: 'p1',
    name: 'Player 1',
    seatIndex: 0,
    hand: hand.map((rank) => ({ rank })),
    locks,
    isActive: true,
  });

  const createRound = (markers: GridMarker[] = []): RoundState => ({
    roundIndex: 0,
    startPlayerId: 'p1',
    currentPhase: 'PLAY',
    setAsideCards: {},
    forecasts: {},
    currentTrickIndex: 0,
    currentTrick: {
      trickIndex: 0,
      ledBand: null,
      plays: [],
      winnerId: null,
    },
    completedTricks: [],
    tricksWon: {},
    gridMarkers: markers,
    glitchOccurred: false,
    glitchCauserId: null,
    scores: [],
  });

  it('should return empty array when not current turn', () => {
    const player = createPlayer([1, 2, 3]);
    const round = createRound();

    const moves = getLegalMoves(player, round, { playerCount: 5 }, false);
    expect(moves).toEqual([]);
  });

  it('should return glitch move when no legal plays exist', () => {
    const player = createPlayer([3]);
    const markers: GridMarker[] = [
      { playerId: 'p2', band: 'Azure', rank: 3 },
      { playerId: 'p2', band: 'Lime', rank: 3 },
      { playerId: 'p2', band: 'Amber', rank: 3 },
      { playerId: 'p2', band: 'Crimson', rank: 3 },
    ];
    const round = createRound(markers);

    const moves = getLegalMoves(player, round, { playerCount: 5 }, true);

    expect(moves).toHaveLength(1);
    expect(moves[0].canGlitch).toBe(true);
  });

  it('should return legal bands for each card', () => {
    const player = createPlayer([3, 4]);
    const round = createRound();

    const moves = getLegalMoves(player, round, { playerCount: 5 }, true);

    expect(moves).toHaveLength(2);
    expect(moves[0].cardRank).toBe(3);
    expect(moves[1].cardRank).toBe(4);
    expect(moves[0].legalBands.length).toBeGreaterThan(0);
  });
});
