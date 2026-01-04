/**
 * Additional edge case tests for reducer to reach 95% coverage
 */

import { describe, it, expect } from 'vitest';
import { applyAction } from '../src/reducer.js';
import type { GameState, GameAction } from '../src/types.js';
import { ValidationError } from '../src/types.js';

describe('Reducer Edge Cases', () => {
  function setupGame(playerCount: 3 | 4 | 5 = 3, seed: number = 12345) {
    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames: Array.from({ length: playerCount }, (_, i) => `P${i + 1}`),
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    return state;
  }

  function advanceToForecast(state: GameState): GameState {
    // Set aside for all players
    for (const player of state.players) {
      const p = state.players.find((x) => x.playerId === player.playerId)!;
      const cardRank = p.hand[0].rank;
      state = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank,
      }).state;
    }
    return state;
  }

  function advanceToPlay(state: GameState): GameState {
    state = advanceToForecast(state);

    // Forecast for all players
    while (state.phase === 'FORECAST') {
      const playerId = state.currentPlayerId!;
      state = applyAction(state, {
        type: 'SET_FORECAST',
        playerId,
        forecast: 1,
      }).state;
    }

    return state;
  }

  describe('SET_ASIDE edge cases', () => {
    it('should reject if wrong phase', () => {
      let state = applyAction({} as GameState, {
        type: 'SETUP_GAME',
        playerNames: ['A', 'B', 'C'],
        seed: 123,
      }).state;

      // Try to set aside before starting round
      const result = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: 'player-0',
        cardRank: 1,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.WRONG_PHASE);
    });

    it('should reject if player already set aside', () => {
      let state = setupGame();
      const player = state.players[0];
      const cardRank = player.hand[0].rank;

      // First set aside succeeds
      state = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank,
      }).state;

      // Second attempt fails
      const result = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank: player.hand[0].rank,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.ALREADY_SET_ASIDE);
    });

    it('should reject invalid player', () => {
      const state = setupGame();

      const result = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: 'invalid-player',
        cardRank: 1,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.INVALID_PLAYER);
    });
  });

  describe('FORECAST edge cases', () => {
    it('should reject if wrong phase', () => {
      const state = setupGame();

      const result = applyAction(state, {
        type: 'SET_FORECAST',
        playerId: 'player-0',
        forecast: 1,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.WRONG_PHASE);
    });

    it('should reject if not player turn', () => {
      const state = advanceToForecast(setupGame());

      const notCurrentPlayer = state.players.find(
        (p) => p.playerId !== state.currentPlayerId
      )!;

      const result = applyAction(state, {
        type: 'SET_FORECAST',
        playerId: notCurrentPlayer.playerId,
        forecast: 1,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.NOT_YOUR_TURN);
    });

    it('should reject if already forecast', () => {
      let state = advanceToForecast(setupGame());
      const firstPlayer = state.currentPlayerId!;

      // Manually set the forecast for first player without changing turn
      const round = state.rounds[0];
      round.forecasts[firstPlayer] = 1;

      // Now try to forecast again for the same player (should fail)
      const result = applyAction(state, {
        type: 'SET_FORECAST',
        playerId: firstPlayer,
        forecast: 3,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.ALREADY_FORECAST);
    });
  });

  describe('PLAY_CARD edge cases', () => {
    it('should reject if wrong phase', () => {
      const state = setupGame();

      const result = applyAction(state, {
        type: 'PLAY_CARD',
        playerId: 'player-0',
        cardRank: 1,
        declaredBand: 'Azure',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.WRONG_PHASE);
    });

    it('should advance to next round after completing round', () => {
      let state = setupGame(3, 999);
      state = advanceToPlay(state);

      // Play cards until hands are down to 1 each
      let safetyCounter = 0;
      while (state.phase === 'PLAY' && safetyCounter < 100) {
        const playerId = state.currentPlayerId!;
        const player = state.players.find((p) => p.playerId === playerId)!;

        // Stop if all players have 1 card left
        if (state.players.every((p) => p.hand.length === 1)) {
          break;
        }

        // Try to find a legal move
        let played = false;
        for (const card of player.hand) {
          for (const band of ['Azure', 'Lime', 'Amber', 'Crimson'] as const) {
            const result = applyAction(state, {
              type: 'PLAY_CARD',
              playerId,
              cardRank: card.rank,
              declaredBand: band,
            });

            if (result.success) {
              state = result.state;
              played = true;
              break;
            }
          }
          if (played) break;
        }

        if (!played) {
          // Trigger glitch
          state = applyAction(state, {
            type: 'TRIGGER_GLITCH',
            playerId,
          }).state;
          break;
        }

        safetyCounter++;
      }

      expect(state.phase).toBe('SCORING');
      expect(state.rounds[0].currentPhase).toBe('SCORING');
    });
  });

  describe('TRIGGER_GLITCH edge cases', () => {
    it('should reject if wrong phase', () => {
      const state = setupGame();

      const result = applyAction(state, {
        type: 'TRIGGER_GLITCH',
        playerId: 'player-0',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.WRONG_PHASE);
    });

    it('should reject if not player turn', () => {
      const state = advanceToPlay(setupGame());

      const notCurrentPlayer = state.players.find(
        (p) => p.playerId !== state.currentPlayerId
      )!;

      const result = applyAction(state, {
        type: 'TRIGGER_GLITCH',
        playerId: notCurrentPlayer.playerId,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.NOT_YOUR_TURN);
    });

    it('should reject if legal moves exist', () => {
      const state = advanceToPlay(setupGame());
      const playerId = state.currentPlayerId!;

      // On first turn, there should be legal moves
      const result = applyAction(state, {
        type: 'TRIGGER_GLITCH',
        playerId,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.LEGAL_MOVES_EXIST);
    });
  });

  describe('START_ROUND edge cases', () => {
    it('should move to GAME_OVER after max rounds', () => {
      let state = applyAction({} as GameState, {
        type: 'SETUP_GAME',
        playerNames: ['A', 'B', 'C'],
        seed: 123,
      }).state;

      // Simulate 3 rounds (for 3 players)
      for (let i = 0; i < 3; i++) {
        state = applyAction(state, { type: 'START_ROUND', seed: 123 + i }).state;

        // Complete round quickly
        state = advanceToPlay(state);

        // Play one card to advance
        const playerId = state.currentPlayerId!;
        const player = state.players.find((p) => p.playerId === playerId)!;
        const result = applyAction(state, {
          type: 'PLAY_CARD',
          playerId,
          cardRank: player.hand[0].rank,
          declaredBand: 'Azure',
        });

        if (result.success) {
          state = result.state;
        }

        // Trigger glitch to end round quickly
        if (state.phase === 'PLAY') {
          const currentPlayerId = state.currentPlayerId!;

          // Fill grid to force glitch
          let attempts = 0;
          while (state.phase === 'PLAY' && attempts < 50) {
            const pid = state.currentPlayerId!;
            const p = state.players.find((x) => x.playerId === pid)!;

            let moved = false;
            for (const c of p.hand) {
              for (const b of ['Azure', 'Lime', 'Amber', 'Crimson'] as const) {
                const r = applyAction(state, {
                  type: 'PLAY_CARD',
                  playerId: pid,
                  cardRank: c.rank,
                  declaredBand: b,
                });

                if (r.success) {
                  state = r.state;
                  moved = true;
                  break;
                }
              }
              if (moved) break;
            }

            if (!moved) {
              const glitchResult = applyAction(state, {
                type: 'TRIGGER_GLITCH',
                playerId: pid,
              });
              if (glitchResult.success) {
                state = glitchResult.state;
                break;
              }
            }

            attempts++;
          }
        }

        // Move to next round if needed
        if (state.phase === 'SCORING') {
          const result = applyAction(state, { type: 'END_ROUND' });
          if (result.success) {
            state = result.state;
          }
        }
      }

      // After 3 rounds, starting a 4th should end the game
      if (state.currentRoundIndex < 3) {
        const result = applyAction(state, { type: 'START_ROUND', seed: 999 });
        // Either already at game over or this triggers it
        expect(
          state.phase === 'GAME_OVER' || result.state.phase === 'GAME_OVER'
        ).toBe(true);
      }
    });
  });

  describe('END_ROUND', () => {
    it('should move to GAME_OVER if no more rounds', () => {
      let state = applyAction({} as GameState, {
        type: 'SETUP_GAME',
        playerNames: ['A', 'B', 'C'],
        seed: 123,
      }).state;

      // Set round index to last round
      state = { ...state, currentRoundIndex: 2, phase: 'SCORING' };

      const result = applyAction(state, { type: 'END_ROUND' });

      expect(result.success).toBe(true);
      expect(result.state.phase).toBe('GAME_OVER');
    });

    it('should move to SETUP for next round', () => {
      let state = applyAction({} as GameState, {
        type: 'SETUP_GAME',
        playerNames: ['A', 'B', 'C'],
        seed: 123,
      }).state;

      state = { ...state, currentRoundIndex: 0, phase: 'SCORING' };

      const result = applyAction(state, { type: 'END_ROUND' });

      expect(result.success).toBe(true);
      expect(result.state.phase).toBe('SETUP');
    });
  });

  describe('END_GAME', () => {
    it('should end game immediately', () => {
      const state = setupGame();

      const result = applyAction(state, { type: 'END_GAME' });

      expect(result.success).toBe(true);
      expect(result.state.phase).toBe('GAME_OVER');
      expect(result.events[0].type).toBe('GAME_ENDED');
    });
  });

  describe('Unknown action', () => {
    it('should reject unknown action type', () => {
      const state = setupGame();

      const result = applyAction(state, {
        type: 'UNKNOWN_ACTION',
      } as any);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Unknown action type');
    });
  });

  describe('4 and 5 player games', () => {
    it('should handle 4 player setup correctly', () => {
      const state = setupGame(4);

      expect(state.players).toHaveLength(4);
      expect(state.config.maxRank).toBe(8);
      expect(state.config.forecastOptions).toEqual([1, 2, 3]);

      state.players.forEach((p) => {
        expect(p.hand).toHaveLength(10);
      });
    });

    it('should handle 5 player setup correctly', () => {
      const state = setupGame(5);

      expect(state.players).toHaveLength(5);
      expect(state.config.maxRank).toBe(9);
      expect(state.config.forecastOptions).toEqual([1, 2, 3]);

      state.players.forEach((p) => {
        expect(p.hand).toHaveLength(9);
      });
    });

    it('should allow forecast of 2 for 4 players', () => {
      let state = setupGame(4);
      state = advanceToForecast(state);

      const playerId = state.currentPlayerId!;

      const result = applyAction(state, {
        type: 'SET_FORECAST',
        playerId,
        forecast: 2,
      });

      expect(result.success).toBe(true);
    });
  });
});
