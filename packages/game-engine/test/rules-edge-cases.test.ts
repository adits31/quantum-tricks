/**
 * Additional edge case tests for rules to reach 95% coverage
 */

import { describe, it, expect } from 'vitest';
import {
  validatePlay,
  shouldGlitch,
  isRoundComplete,
} from '../src/rules.js';
import type { GameState, PlayerState, RoundState } from '../src/types.js';
import { ValidationError } from '../src/types.js';
import { getGameConfig } from '../src/config.js';

describe('Rules Edge Cases', () => {
  function createMockState(): GameState {
    const config = getGameConfig(3);
    const players: PlayerState[] = [
      {
        playerId: 'p1',
        name: 'Player 1',
        seatIndex: 0,
        hand: [{ rank: 1 }, { rank: 2 }, { rank: 3 }],
        locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
        isActive: true,
      },
      {
        playerId: 'p2',
        name: 'Player 2',
        seatIndex: 1,
        hand: [{ rank: 4 }, { rank: 5 }],
        locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
        isActive: true,
      },
      {
        playerId: 'p3',
        name: 'Player 3',
        seatIndex: 2,
        hand: [{ rank: 6 }],
        locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
        isActive: true,
      },
    ];

    const round: RoundState = {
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
      gridMarkers: [],
      glitchOccurred: false,
      glitchCauserId: null,
      scores: [],
    };

    return {
      gameId: 'test-game',
      config,
      players,
      turnOrder: ['p1', 'p2', 'p3'],
      currentRoundIndex: 0,
      rounds: [round],
      cumulativeScores: {},
      currentPlayerId: 'p1',
      phase: 'PLAY',
      lastError: null,
    };
  }

  describe('validatePlay edge cases', () => {
    it('should reject if no round exists', () => {
      const state: GameState = {
        ...createMockState(),
        rounds: [],
        currentRoundIndex: 0,
      };

      const result = validatePlay('p1', 1, 'Azure', state);

      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.WRONG_PHASE);
    });

    it('should reject card not in hand', () => {
      const state = createMockState();

      const result = validatePlay('p1', 99, 'Azure', state);

      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.CARD_NOT_IN_HAND);
    });

    it('should reject if player missing lock for band', () => {
      const state = createMockState();
      state.players[0].locks.Azure = false;

      const result = validatePlay('p1', 1, 'Azure', state);

      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.LOCK_MISSING);
    });

    it('should reject blocked grid cells', () => {
      const state = createMockState();

      // For 3 players, rank 7 is blocked
      state.players[0].hand.push({ rank: 7 });

      const result = validatePlay('p1', 7, 'Azure', state);

      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.GRID_OCCUPIED);
    });

    it('should reject occupied grid cell', () => {
      const state = createMockState();
      state.rounds[0].gridMarkers.push({
        playerId: 'p2',
        band: 'Azure',
        rank: 1,
      });

      const result = validatePlay('p1', 1, 'Azure', state);

      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.GRID_OCCUPIED);
    });

    it('should reject leading Crimson when locked and alternatives exist', () => {
      const state = createMockState();

      // Leading with Crimson when it's not unlocked
      const result = validatePlay('p1', 1, 'Crimson', state);

      // Should fail because trump is not unlocked and other options exist
      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.TRUMP_LOCKED);
    });

    it('should allow leading Crimson when no alternatives', () => {
      const state = createMockState();

      // Set player to only have one card
      state.players[0].hand = [{ rank: 1 }];

      // Block all other cells for rank 1
      state.rounds[0].gridMarkers = [
        { playerId: 'p2', band: 'Azure', rank: 1 },
        { playerId: 'p2', band: 'Lime', rank: 1 },
        { playerId: 'p2', band: 'Amber', rank: 1 },
      ];

      const result = validatePlay('p1', 1, 'Crimson', state);

      // Should succeed because Crimson is the only option
      expect(result.valid).toBe(true);
    });

    it('should allow leading Crimson when unlocked', () => {
      const state = createMockState();

      // Unlock Crimson by having a Crimson marker on grid
      state.rounds[0].gridMarkers.push({
        playerId: 'p2',
        band: 'Crimson',
        rank: 5,
      });

      const result = validatePlay('p1', 1, 'Crimson', state);

      expect(result.valid).toBe(true);
    });

    it('should allow non-trump plays without restrictions', () => {
      const state = createMockState();

      const result = validatePlay('p1', 1, 'Azure', state);

      expect(result.valid).toBe(true);
    });
  });

  describe('shouldGlitch', () => {
    it('should return false when legal moves exist', () => {
      const player: PlayerState = {
        playerId: 'p1',
        name: 'Player 1',
        seatIndex: 0,
        hand: [{ rank: 1 }],
        locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
        isActive: true,
      };

      const round: RoundState = {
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
        gridMarkers: [],
        glitchOccurred: false,
        glitchCauserId: null,
        scores: [],
      };

      const result = shouldGlitch(player, round, { playerCount: 3 });

      expect(result).toBe(false);
    });

    it('should return true when no legal moves exist', () => {
      const player: PlayerState = {
        playerId: 'p1',
        name: 'Player 1',
        seatIndex: 0,
        hand: [{ rank: 1 }],
        locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
        isActive: true,
      };

      const round: RoundState = {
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
        gridMarkers: [
          { playerId: 'p2', band: 'Azure', rank: 1 },
          { playerId: 'p2', band: 'Lime', rank: 1 },
          { playerId: 'p2', band: 'Amber', rank: 1 },
          { playerId: 'p2', band: 'Crimson', rank: 1 },
        ],
        glitchOccurred: false,
        glitchCauserId: null,
        scores: [],
      };

      const result = shouldGlitch(player, round, { playerCount: 3 });

      expect(result).toBe(true);
    });
  });

  describe('isRoundComplete', () => {
    it('should return true when all players have 1 or fewer cards', () => {
      const players: PlayerState[] = [
        {
          playerId: 'p1',
          name: 'P1',
          seatIndex: 0,
          hand: [{ rank: 1 }],
          locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
          isActive: true,
        },
        {
          playerId: 'p2',
          name: 'P2',
          seatIndex: 1,
          hand: [{ rank: 2 }],
          locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
          isActive: true,
        },
        {
          playerId: 'p3',
          name: 'P3',
          seatIndex: 2,
          hand: [],
          locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
          isActive: true,
        },
      ];

      expect(isRoundComplete(players)).toBe(true);
    });

    it('should return false when any player has more than 1 card', () => {
      const players: PlayerState[] = [
        {
          playerId: 'p1',
          name: 'P1',
          seatIndex: 0,
          hand: [{ rank: 1 }, { rank: 2 }],
          locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
          isActive: true,
        },
        {
          playerId: 'p2',
          name: 'P2',
          seatIndex: 1,
          hand: [{ rank: 3 }],
          locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
          isActive: true,
        },
      ];

      expect(isRoundComplete(players)).toBe(false);
    });

    it('should return true for all empty hands', () => {
      const players: PlayerState[] = [
        {
          playerId: 'p1',
          name: 'P1',
          seatIndex: 0,
          hand: [],
          locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
          isActive: true,
        },
        {
          playerId: 'p2',
          name: 'P2',
          seatIndex: 1,
          hand: [],
          locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
          isActive: true,
        },
      ];

      expect(isRoundComplete(players)).toBe(true);
    });
  });
});
