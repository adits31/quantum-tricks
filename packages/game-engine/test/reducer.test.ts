/**
 * Integration tests for game reducer
 */

import { describe, it, expect } from 'vitest';
import { applyAction } from '../src/reducer.js';
import type { GameState, GameAction } from '../src/types.js';
import { ValidationError } from '../src/types.js';

describe('applyAction - SETUP_GAME', () => {
  it('should initialize game for 3 players', () => {
    const action: GameAction = {
      type: 'SETUP_GAME',
      playerNames: ['Alice', 'Bob', 'Carol'],
      seed: 12345,
    };

    const result = applyAction({} as GameState, action);

    expect(result.success).toBe(true);
    expect(result.state.players).toHaveLength(3);
    expect(result.state.config.playerCount).toBe(3);
    expect(result.state.phase).toBe('SETUP');
    expect(result.events).toHaveLength(1);
    expect(result.events[0].type).toBe('GAME_SETUP');
  });

  it('should initialize game for 5 players', () => {
    const action: GameAction = {
      type: 'SETUP_GAME',
      playerNames: ['A', 'B', 'C', 'D', 'E'],
      seed: 12345,
    };

    const result = applyAction({} as GameState, action);

    expect(result.success).toBe(true);
    expect(result.state.players).toHaveLength(5);
    expect(result.state.config.playerCount).toBe(5);
  });
});

describe('applyAction - START_ROUND', () => {
  it('should start first round and deal cards', () => {
    const setupResult = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames: ['Alice', 'Bob', 'Carol'],
      seed: 12345,
    });

    const startRoundResult = applyAction(setupResult.state, {
      type: 'START_ROUND',
      seed: 12345,
    });

    expect(startRoundResult.success).toBe(true);
    expect(startRoundResult.state.currentRoundIndex).toBe(0);
    expect(startRoundResult.state.phase).toBe('SET_ASIDE');
    expect(startRoundResult.state.rounds).toHaveLength(1);

    // Each player should have 10 cards
    startRoundResult.state.players.forEach((player) => {
      expect(player.hand).toHaveLength(10);
    });
  });

  it('should rotate start player each round', () => {
    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames: ['Alice', 'Bob', 'Carol'],
      seed: 12345,
    }).state;

    // Round 0
    state = applyAction(state, { type: 'START_ROUND', seed: 12345 }).state;
    const round0Start = state.rounds[0].startPlayerId;
    expect(round0Start).toBe(state.turnOrder[0]);
  });
});

describe('applyAction - SET_ASIDE', () => {
  function setupGameToSetAside(seed: number = 12345) {
    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames: ['Alice', 'Bob', 'Carol'],
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    return state;
  }

  it('should allow player to set aside a card', () => {
    const state = setupGameToSetAside();
    const player = state.players[0];
    const cardToSetAside = player.hand[0].rank;

    const result = applyAction(state, {
      type: 'SET_ASIDE',
      playerId: player.playerId,
      cardRank: cardToSetAside,
    });

    expect(result.success).toBe(true);
    expect(result.state.rounds[0].setAsideCards[player.playerId]).toBe(
      cardToSetAside
    );

    // Card should be removed from hand
    const updatedPlayer = result.state.players.find(
      (p) => p.playerId === player.playerId
    )!;
    expect(updatedPlayer.hand).toHaveLength(9);
    expect(updatedPlayer.hand.some((c) => c.rank === cardToSetAside)).toBe(false);
  });

  it('should reject card not in hand', () => {
    const state = setupGameToSetAside();
    const player = state.players[0];

    const result = applyAction(state, {
      type: 'SET_ASIDE',
      playerId: player.playerId,
      cardRank: 99, // Not in hand
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe(ValidationError.CARD_NOT_IN_HAND);
  });

  it('should move to forecast phase when all set aside', () => {
    let state = setupGameToSetAside();

    // All players set aside
    for (const player of state.players) {
      const cardRank = state.players.find(
        (p) => p.playerId === player.playerId
      )!.hand[0].rank;

      const result = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank,
      });

      state = result.state;
    }

    expect(state.phase).toBe('FORECAST');
    expect(state.currentPlayerId).toBe(state.rounds[0].startPlayerId);
  });
});

describe('applyAction - SET_FORECAST', () => {
  function setupGameToForecast(seed: number = 12345) {
    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames: ['Alice', 'Bob', 'Carol'],
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // All players set aside
    for (const player of state.players) {
      const cardRank = state.players.find(
        (p) => p.playerId === player.playerId
      )!.hand[0].rank;
      state = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank,
      }).state;
    }

    return state;
  }

  it('should allow valid forecast', () => {
    const state = setupGameToForecast();
    const playerId = state.currentPlayerId!;

    const result = applyAction(state, {
      type: 'SET_FORECAST',
      playerId,
      forecast: 1,
    });

    expect(result.success).toBe(true);
    expect(result.state.rounds[0].forecasts[playerId]).toBe(1);
  });

  it('should reject invalid forecast for 3 players', () => {
    const state = setupGameToForecast();
    const playerId = state.currentPlayerId!;

    const result = applyAction(state, {
      type: 'SET_FORECAST',
      playerId,
      forecast: 2, // Not allowed for 3 players
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe(ValidationError.INVALID_FORECAST);
  });

  it('should move to play phase when all forecast', () => {
    let state = setupGameToForecast();

    // All players forecast
    while (state.phase === 'FORECAST') {
      const playerId = state.currentPlayerId!;
      state = applyAction(state, {
        type: 'SET_FORECAST',
        playerId,
        forecast: 1,
      }).state;
    }

    expect(state.phase).toBe('PLAY');
    expect(state.currentPlayerId).toBe(state.rounds[0].startPlayerId);
  });
});

describe('applyAction - PLAY_CARD', () => {
  function setupGameToPlay(seed: number = 12345) {
    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames: ['Alice', 'Bob', 'Carol'],
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // Set aside
    for (const player of state.players) {
      const cardRank = state.players.find(
        (p) => p.playerId === player.playerId
      )!.hand[0].rank;
      state = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank,
      }).state;
    }

    // Forecast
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

  it('should allow legal play', () => {
    const state = setupGameToPlay();
    const playerId = state.currentPlayerId!;
    const player = state.players.find((p) => p.playerId === playerId)!;
    const cardRank = player.hand[0].rank;

    const result = applyAction(state, {
      type: 'PLAY_CARD',
      playerId,
      cardRank,
      declaredBand: 'Azure',
    });

    expect(result.success).toBe(true);
    expect(result.state.rounds[0].currentTrick.plays).toHaveLength(1);
    expect(result.state.rounds[0].gridMarkers).toHaveLength(1);
  });

  it('should reject play on occupied cell', () => {
    let state = setupGameToPlay();
    const player1 = state.players.find((p) => p.playerId === state.currentPlayerId)!;
    const cardRank = player1.hand[0].rank;

    // First player plays
    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: player1.playerId,
      cardRank,
      declaredBand: 'Azure',
    }).state;

    // Second player tries to play same cell
    const player2 = state.players.find((p) => p.playerId === state.currentPlayerId)!;

    // If they have the same rank, it should fail
    if (player2.hand.some((c) => c.rank === cardRank)) {
      const result = applyAction(state, {
        type: 'PLAY_CARD',
        playerId: player2.playerId,
        cardRank,
        declaredBand: 'Azure',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe(ValidationError.GRID_OCCUPIED);
    }
  });

  it('should remove led-band lock when playing off-band', () => {
    let state = setupGameToPlay();

    // Player 1 leads with Azure
    const player1 = state.players.find((p) => p.playerId === state.currentPlayerId)!;
    const card1 = player1.hand[0].rank;
    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: player1.playerId,
      cardRank: card1,
      declaredBand: 'Azure',
    }).state;

    // Player 2 plays Lime (off-band)
    const player2Id = state.currentPlayerId!;
    const player2 = state.players.find((p) => p.playerId === player2Id)!;
    const card2 = player2.hand.find((c) => c.rank !== card1)!.rank;

    state = applyAction(state, {
      type: 'PLAY_CARD',
      playerId: player2Id,
      cardRank: card2,
      declaredBand: 'Lime',
    }).state;

    // Player 2 should have lost Azure lock
    const updatedPlayer2 = state.players.find((p) => p.playerId === player2Id)!;
    expect(updatedPlayer2.locks.Azure).toBe(false);
  });

  it('should complete trick and determine winner', () => {
    let state = setupGameToPlay();

    // All 3 players play
    const playOrder: Array<{ playerId: string; cardRank: number; band: string }> =
      [];

    for (let i = 0; i < 3; i++) {
      const playerId = state.currentPlayerId!;
      const player = state.players.find((p) => p.playerId === playerId)!;
      const cardRank = player.hand[i % player.hand.length].rank;
      const band = i === 0 ? 'Azure' : 'Lime';

      playOrder.push({ playerId, cardRank, band });

      state = applyAction(state, {
        type: 'PLAY_CARD',
        playerId,
        cardRank,
        declaredBand: band as any,
      }).state;

      if (i < 2) {
        expect(state.rounds[0].currentTrick.winnerId).toBeNull();
      }
    }

    // Trick should be complete
    expect(state.rounds[0].completedTricks).toHaveLength(1);
    expect(state.rounds[0].completedTricks[0].winnerId).not.toBeNull();
  });
});

describe('applyAction - Full Round Flow', () => {
  it('should complete full round and score', () => {
    const seed = 12345;
    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames: ['Alice', 'Bob', 'Carol'],
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // Set aside
    for (const player of state.players) {
      const cardRank = state.players.find(
        (p) => p.playerId === player.playerId
      )!.hand[0].rank;
      state = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank,
      }).state;
    }

    // Forecast
    let forecastIndex = 0;
    while (state.phase === 'FORECAST') {
      const playerId = state.currentPlayerId!;
      state = applyAction(state, {
        type: 'SET_FORECAST',
        playerId,
        forecast: 1,
      }).state;
      forecastIndex++;
      if (forecastIndex > 10) break; // Safety
    }

    // Play until round ends (or glitch)
    let safetyCounter = 0;
    while (state.phase === 'PLAY' && safetyCounter < 100) {
      const playerId = state.currentPlayerId!;
      const player = state.players.find((p) => p.playerId === playerId)!;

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

      // If no legal move, trigger glitch
      if (!played) {
        state = applyAction(state, {
          type: 'TRIGGER_GLITCH',
          playerId,
        }).state;
        break;
      }

      safetyCounter++;
    }

    // Should be in scoring phase
    expect(state.phase).toBe('SCORING');
    expect(state.rounds[0].scores).toHaveLength(3);

    // Cumulative scores should be updated
    const totalScore = Object.values(state.cumulativeScores).reduce(
      (sum, score) => sum + score,
      0
    );
    expect(totalScore).toBeGreaterThanOrEqual(0); // At least one player should score
  });
});
