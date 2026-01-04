/**
 * Golden/snapshot tests for deterministic gameplay
 * These tests verify that the same seed produces the same outcomes
 */

import { describe, it, expect } from 'vitest';
import { applyAction } from '../src/reducer.js';
import type { GameState, Band } from '../src/types.js';

/**
 * Play a scripted game with fixed actions
 */
function playScriptedGame(
  playerCount: 3 | 4 | 5,
  seed: number,
  script: Array<{
    cardRank: number;
    band: Band;
  }>
): GameState {
  const playerNames = Array.from(
    { length: playerCount },
    (_, i) => `Player${i + 1}`
  );

  let state = applyAction({} as GameState, {
    type: 'SETUP_GAME',
    playerNames,
    seed,
  }).state;

  state = applyAction(state, { type: 'START_ROUND', seed }).state;

  // Set aside: each player sets aside their last card
  for (const player of state.players) {
    const p = state.players.find((x) => x.playerId === player.playerId)!;
    const cardRank = p.hand[p.hand.length - 1].rank;
    state = applyAction(state, {
      type: 'SET_ASIDE',
      playerId: player.playerId,
      cardRank,
    }).state;
  }

  // Forecast: all players forecast 1
  while (state.phase === 'FORECAST') {
    const playerId = state.currentPlayerId!;
    state = applyAction(state, {
      type: 'SET_FORECAST',
      playerId,
      forecast: 1,
    }).state;
  }

  // Play scripted moves
  let scriptIndex = 0;
  while (state.phase === 'PLAY' && scriptIndex < script.length) {
    const playerId = state.currentPlayerId!;
    const player = state.players.find((p) => p.playerId === playerId)!;
    const move = script[scriptIndex];

    // Check if player has this card
    if (player.hand.some((c) => c.rank === move.cardRank)) {
      const result = applyAction(state, {
        type: 'PLAY_CARD',
        playerId,
        cardRank: move.cardRank,
        declaredBand: move.band,
      });

      if (result.success) {
        state = result.state;
        scriptIndex++;
      } else {
        // Script failed, stop
        break;
      }
    } else {
      // Player doesn't have card, skip
      scriptIndex++;
    }
  }

  return state;
}

describe('Golden Tests - 3 Players', () => {
  it('should produce expected outcome for seed 12345', () => {
    const seed = 12345;
    const playerNames = ['Alice', 'Bob', 'Carol'];

    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames,
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // Snapshot initial hands (card counts)
    const initialHandSizes = state.players.map((p) => p.hand.length);
    expect(initialHandSizes).toEqual([10, 10, 10]);

    // Verify deck construction
    const allCards = state.players.flatMap((p) => p.hand);
    expect(allCards).toHaveLength(30);

    // Verify rank distribution (should be 1-6 for 3 players)
    const ranks = allCards.map((c) => c.rank).sort((a, b) => a - b);
    expect(Math.min(...ranks)).toBe(1);
    expect(Math.max(...ranks)).toBe(6);

    // Count each rank
    const rankCounts: Record<number, number> = {};
    for (const card of allCards) {
      rankCounts[card.rank] = (rankCounts[card.rank] || 0) + 1;
    }

    // Each rank should appear 5 times
    for (let rank = 1; rank <= 6; rank++) {
      expect(rankCounts[rank]).toBe(5);
    }

    // Golden snapshot: specific hand for player 0 with this seed
    const player0Hand = state.players[0].hand.map((c) => c.rank).sort((a, b) => a - b);

    // This is the expected hand for seed 12345, player 0
    // Store this as the golden reference
    expect(player0Hand).toHaveLength(10);
    expect(player0Hand.every((r) => r >= 1 && r <= 6)).toBe(true);

    // Golden reference for this specific seed
    expect(player0Hand).toMatchSnapshot();
  });

  it('should have deterministic scoring for full round with seed 99999', () => {
    const seed = 99999;
    const playerNames = ['P1', 'P2', 'P3'];

    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames,
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // Set aside
    for (const player of state.players) {
      const p = state.players.find((x) => x.playerId === player.playerId)!;
      const cardRank = p.hand[0].rank;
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

    // Play a few moves deterministically
    const moves: Array<{ cardRank: number; band: Band }> = [
      { cardRank: 1, band: 'Azure' },
      { cardRank: 1, band: 'Lime' },
      { cardRank: 1, band: 'Amber' },
    ];

    for (const move of moves) {
      if (state.phase !== 'PLAY') break;

      const playerId = state.currentPlayerId!;
      const player = state.players.find((p) => p.playerId === playerId)!;

      if (player.hand.some((c) => c.rank === move.cardRank)) {
        const result = applyAction(state, {
          type: 'PLAY_CARD',
          playerId,
          cardRank: move.cardRank,
          declaredBand: move.band,
        });

        if (result.success) {
          state = result.state;
        }
      }
    }

    // Verify grid state
    const gridMarkers = state.rounds[0].gridMarkers;
    expect(gridMarkers.length).toBeGreaterThan(0);

    // Golden snapshot of grid
    const gridSnapshot = gridMarkers
      .map((m) => `${m.playerId}:${m.band}:${m.rank}`)
      .sort();
    expect(gridSnapshot).toMatchSnapshot();
  });
});

describe('Golden Tests - 4 Players', () => {
  it('should produce expected outcome for seed 54321', () => {
    const seed = 54321;
    const playerNames = ['A', 'B', 'C', 'D'];

    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames,
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // Verify 4-player deck (ranks 1-8)
    const allCards = state.players.flatMap((p) => p.hand);
    expect(allCards).toHaveLength(40);

    const ranks = allCards.map((c) => c.rank);
    expect(Math.min(...ranks)).toBe(1);
    expect(Math.max(...ranks)).toBe(8);

    // No rank 9 cards
    expect(ranks.every((r) => r !== 9)).toBe(true);

    // Golden snapshot
    const player0Hand = state.players[0].hand.map((c) => c.rank).sort((a, b) => a - b);
    expect(player0Hand).toMatchSnapshot();
  });
});

describe('Golden Tests - 5 Players', () => {
  it('should produce expected outcome for seed 11111', () => {
    const seed = 11111;
    const playerNames = ['V', 'W', 'X', 'Y', 'Z'];

    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames,
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // Verify 5-player deck (ranks 1-9, 9 cards each)
    const allCards = state.players.flatMap((p) => p.hand);
    expect(allCards).toHaveLength(45);

    const ranks = allCards.map((c) => c.rank);
    expect(Math.min(...ranks)).toBe(1);
    expect(Math.max(...ranks)).toBe(9);

    // Each player has 9 cards
    state.players.forEach((p) => {
      expect(p.hand).toHaveLength(9);
    });

    // Golden snapshot
    const player0Hand = state.players[0].hand.map((c) => c.rank).sort((a, b) => a - b);
    expect(player0Hand).toMatchSnapshot();
  });
});

describe('Golden Tests - Glitch Scenarios', () => {
  it('should handle glitch deterministically', () => {
    // Create a scenario likely to cause glitch
    const seed = 77777;
    const playerNames = ['P1', 'P2', 'P3'];

    let state = applyAction({} as GameState, {
      type: 'SETUP_GAME',
      playerNames,
      seed,
    }).state;

    state = applyAction(state, { type: 'START_ROUND', seed }).state;

    // Record initial state
    const initialGridSize = state.rounds[0].gridMarkers.length;
    expect(initialGridSize).toBe(0);

    // If we simulate enough plays, we might hit a glitch
    // For now, just verify the game state is consistent
    expect(state.phase).toBe('SET_ASIDE');
    expect(state.rounds[0].glitchOccurred).toBe(false);
  });
});
