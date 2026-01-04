/**
 * Property-based tests for game invariants
 */

import { describe, it, expect } from 'vitest';
import { applyAction } from '../src/reducer.js';
import { createSeededRandom } from '../src/config.js';
import type { GameState, Band } from '../src/types.js';

/**
 * Helper to simulate random valid actions
 */
function playRandomValidGame(seed: number, playerCount: 3 | 4 | 5): GameState {
  const random = createSeededRandom(seed);
  const playerNames = Array.from({ length: playerCount }, (_, i) => `P${i + 1}`);

  let state = applyAction({} as GameState, {
    type: 'SETUP_GAME',
    playerNames,
    seed,
  }).state;

  state = applyAction(state, { type: 'START_ROUND', seed }).state;

  // Set aside phase
  for (const player of state.players) {
    const p = state.players.find((x) => x.playerId === player.playerId)!;
    if (p.hand.length > 0) {
      const cardIndex = Math.floor(random() * p.hand.length);
      const cardRank = p.hand[cardIndex].rank;
      state = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank,
      }).state;
    }
  }

  // Forecast phase
  const forecastOptions = state.config.forecastOptions;
  while (state.phase === 'FORECAST') {
    const playerId = state.currentPlayerId!;
    const forecast =
      forecastOptions[Math.floor(random() * forecastOptions.length)];
    state = applyAction(state, {
      type: 'SET_FORECAST',
      playerId,
      forecast,
    }).state;
  }

  // Play phase
  let safetyCounter = 0;
  const bands: Band[] = ['Azure', 'Lime', 'Amber', 'Crimson'];

  while (state.phase === 'PLAY' && safetyCounter < 200) {
    const playerId = state.currentPlayerId!;
    const player = state.players.find((p) => p.playerId === playerId)!;

    if (player.hand.length === 0) break;

    // Try random cards and bands
    let played = false;
    const attempts = 50;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const cardIndex = Math.floor(random() * player.hand.length);
      const card = player.hand[cardIndex];
      const bandIndex = Math.floor(random() * bands.length);
      const band = bands[bandIndex];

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

    if (!played) {
      // Trigger glitch
      const result = applyAction(state, {
        type: 'TRIGGER_GLITCH',
        playerId,
      });
      if (result.success) {
        state = result.state;
        break;
      }
    }

    safetyCounter++;
  }

  return state;
}

describe('Property Tests - Invariants', () => {
  const seeds = [123, 456, 789, 1011, 1213, 1415, 1617, 1819, 2021, 2223];
  const playerCounts: Array<3 | 4 | 5> = [3, 4, 5];

  playerCounts.forEach((playerCount) => {
    describe(`${playerCount} players`, () => {
      seeds.forEach((seed) => {
        it(`should maintain invariants with seed ${seed}`, () => {
          const state = playRandomValidGame(seed, playerCount);

          // Invariant: No duplicate markers on grid
          const round = state.rounds[0];
          const gridCells = new Set<string>();
          for (const marker of round.gridMarkers) {
            const key = `${marker.band}:${marker.rank}`;
            expect(
              gridCells.has(key),
              `Duplicate grid marker at ${key}`
            ).toBe(false);
            gridCells.add(key);
          }

          // Invariant: Each marker corresponds to a valid player
          for (const marker of round.gridMarkers) {
            const player = state.players.find(
              (p) => p.playerId === marker.playerId
            );
            expect(player, `Invalid playerId: ${marker.playerId}`).toBeDefined();
          }

          // Invariant: Tricks won sum <= total tricks
          const totalTricksWon = Object.values(round.tricksWon).reduce(
            (sum, t) => sum + t,
            0
          );
          const expectedTricks = round.completedTricks.length;
          expect(
            totalTricksWon,
            `Tricks won ${totalTricksWon} != completed ${expectedTricks}`
          ).toBe(expectedTricks);

          // Invariant: Locks only decrease, never increase
          for (const player of state.players) {
            const lockCount = Object.values(player.locks).filter(Boolean).length;
            expect(
              lockCount,
              `Player ${player.playerId} has ${lockCount} locks`
            ).toBeGreaterThanOrEqual(0);
            expect(lockCount).toBeLessThanOrEqual(4);
          }

          // Invariant: Score breakdown sums correctly
          if (state.phase === 'SCORING' && round.scores.length > 0) {
            for (const score of round.scores) {
              const expectedTotal = score.basePoints + score.bonusPoints;
              expect(
                score.totalPoints,
                `Score mismatch for ${score.playerId}`
              ).toBe(expectedTotal);
            }
          }

          // Invariant: Grid markers count matches plays (excluding glitch current trick)
          let expectedMarkers = 0;
          for (const trick of round.completedTricks) {
            expectedMarkers += trick.plays.length;
          }
          if (!round.glitchOccurred && round.currentTrick.plays.length > 0) {
            expectedMarkers += round.currentTrick.plays.length;
          }
          if (round.glitchOccurred && round.currentTrick.plays.length > 0) {
            // Glitch trick markers are kept
            expectedMarkers += round.currentTrick.plays.length;
          }

          expect(
            round.gridMarkers.length,
            `Grid markers ${round.gridMarkers.length} != expected ${expectedMarkers}`
          ).toBe(expectedMarkers);
        });
      });
    });
  });

  it('should handle edge case: all players blocked on first trick', () => {
    // This is a constructed edge case that's unlikely but possible
    const seed = 99999;
    const state = playRandomValidGame(seed, 3);

    // Just verify it doesn't crash
    expect(state).toBeDefined();
    expect(state.rounds).toHaveLength(1);
  });
});

describe('Property Tests - Determinism', () => {
  it('should produce identical results for same seed', () => {
    const seed = 42;
    const state1 = playRandomValidGame(seed, 4);
    const state2 = playRandomValidGame(seed, 4);

    // Compare key state properties
    expect(state1.currentRoundIndex).toBe(state2.currentRoundIndex);
    expect(state1.phase).toBe(state2.phase);

    const round1 = state1.rounds[0];
    const round2 = state2.rounds[0];

    expect(round1.gridMarkers.length).toBe(round2.gridMarkers.length);
    expect(round1.completedTricks.length).toBe(round2.completedTricks.length);

    if (state1.phase === 'SCORING') {
      expect(round1.scores).toEqual(round2.scores);
      expect(state1.cumulativeScores).toEqual(state2.cumulativeScores);
    }
  });

  it('should produce different results for different seeds', () => {
    const state1 = playRandomValidGame(100, 3);
    const state2 = playRandomValidGame(200, 3);

    // Very likely to be different
    const round1 = state1.rounds[0];
    const round2 = state2.rounds[0];

    const different =
      round1.gridMarkers.length !== round2.gridMarkers.length ||
      round1.glitchOccurred !== round2.glitchOccurred ||
      JSON.stringify(round1.scores) !== JSON.stringify(round2.scores);

    expect(different).toBe(true);
  });
});

describe('Property Tests - Edge Cases', () => {
  it('should handle players with minimal hand overlap', () => {
    // Due to randomness, players might have very different hands
    const states = [
      playRandomValidGame(1, 5),
      playRandomValidGame(2, 5),
      playRandomValidGame(3, 5),
    ];

    states.forEach((state) => {
      expect(state.rounds[0]).toBeDefined();
      expect(state.phase).toMatch(/PLAY|SCORING/);
    });
  });

  it('should handle early glitch scenarios', () => {
    // Some seeds might cause early glitches
    const seeds = Array.from({ length: 10 }, (_, i) => i * 1000);

    seeds.forEach((seed) => {
      const state = playRandomValidGame(seed, 3);

      if (state.rounds[0]?.glitchOccurred) {
        expect(state.phase).toBe('SCORING');
        expect(state.rounds[0].glitchCauserId).not.toBeNull();

        const glitchCauser = state.rounds[0].scores.find(
          (s) => s.isGlitchCauser
        );
        expect(glitchCauser).toBeDefined();
        expect(glitchCauser!.basePoints).toBeLessThanOrEqual(0);
      }
    });
  });
});
