/**
 * Unit tests for scoring logic
 */

import { describe, it, expect } from 'vitest';
import { calculatePlayerRoundScore, calculateRoundScores } from '../src/scoring.js';
import type { GridMarker } from '../src/types.js';

describe('calculatePlayerRoundScore', () => {
  it('should calculate base points from tricks won', () => {
    const score = calculatePlayerRoundScore('p1', 3, 2, false, []);

    expect(score.tricksWon).toBe(3);
    expect(score.basePoints).toBe(3);
    expect(score.bonusPoints).toBe(0);
    expect(score.totalPoints).toBe(3);
  });

  it('should give bonus for exact forecast match', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 1 },
      { playerId: 'p1', band: 'Azure', rank: 2 },
      { playerId: 'p1', band: 'Azure', rank: 3 },
    ];

    const score = calculatePlayerRoundScore('p1', 3, 3, false, markers);

    expect(score.clusterSize).toBe(3);
    expect(score.bonusPoints).toBe(3);
    expect(score.totalPoints).toBe(6); // 3 base + 3 bonus
  });

  it('should give no bonus for forecast miss', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 1 },
      { playerId: 'p1', band: 'Azure', rank: 2 },
    ];

    const score = calculatePlayerRoundScore('p1', 2, 3, false, markers);

    expect(score.clusterSize).toBe(0);
    expect(score.bonusPoints).toBe(0);
    expect(score.totalPoints).toBe(2); // Only base points
  });

  it('should negate points for glitch causer', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 1 },
    ];

    const score = calculatePlayerRoundScore('p1', 2, 2, true, markers);

    expect(score.isGlitchCauser).toBe(true);
    expect(score.basePoints).toBe(-2);
    expect(score.bonusPoints).toBe(0); // No bonus for glitch causer
    expect(score.clusterSize).toBe(0);
    expect(score.totalPoints).toBe(-2);
  });

  it('should calculate largest cluster only', () => {
    const markers: GridMarker[] = [
      // Cluster 1: size 3
      { playerId: 'p1', band: 'Azure', rank: 1 },
      { playerId: 'p1', band: 'Azure', rank: 2 },
      { playerId: 'p1', band: 'Azure', rank: 3 },
      // Cluster 2: size 2
      { playerId: 'p1', band: 'Lime', rank: 7 },
      { playerId: 'p1', band: 'Lime', rank: 8 },
    ];

    const score = calculatePlayerRoundScore('p1', 2, 2, false, markers);

    expect(score.clusterSize).toBe(3); // Largest cluster
    expect(score.bonusPoints).toBe(3);
    expect(score.totalPoints).toBe(5); // 2 base + 3 bonus
  });

  it('should handle zero tricks won', () => {
    const score = calculatePlayerRoundScore('p1', 0, 0, false, []);

    expect(score.basePoints).toBe(0);
    expect(score.bonusPoints).toBe(0); // 0 cluster size
    expect(score.totalPoints).toBe(0);
  });
});

describe('calculateRoundScores', () => {
  it('should calculate scores for all players', () => {
    const playerIds = ['p1', 'p2', 'p3'];
    const tricksWon = { p1: 2, p2: 1, p3: 1 };
    const forecasts = { p1: 2, p2: 1, p3: 2 };
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 1 },
      { playerId: 'p1', band: 'Azure', rank: 2 },
      { playerId: 'p2', band: 'Lime', rank: 3 },
    ];

    const scores = calculateRoundScores(
      playerIds,
      tricksWon,
      forecasts,
      null,
      markers
    );

    expect(scores).toHaveLength(3);
    expect(scores[0].playerId).toBe('p1');
    expect(scores[0].totalPoints).toBe(4); // 2 base + 2 cluster bonus
    expect(scores[1].playerId).toBe('p2');
    expect(scores[1].totalPoints).toBe(2); // 1 base + 1 cluster bonus
    expect(scores[2].playerId).toBe('p3');
    expect(scores[2].totalPoints).toBe(1); // 1 base, no bonus (missed forecast)
  });

  it('should apply glitch penalty to causer', () => {
    const playerIds = ['p1', 'p2'];
    const tricksWon = { p1: 2, p2: 1 };
    const forecasts = { p1: 2, p2: 1 };
    const markers: GridMarker[] = [];

    const scores = calculateRoundScores(
      playerIds,
      tricksWon,
      forecasts,
      'p1', // p1 caused glitch
      markers
    );

    expect(scores[0].isGlitchCauser).toBe(true);
    expect(scores[0].totalPoints).toBe(-2); // Negative points
    expect(scores[1].isGlitchCauser).toBe(false);
    expect(scores[1].totalPoints).toBe(1);
  });

  it('should handle missing tricks/forecasts with defaults', () => {
    const playerIds = ['p1', 'p2'];
    const tricksWon = { p1: 2 }; // p2 missing
    const forecasts = { p1: 2, p2: 0 };
    const markers: GridMarker[] = [];

    const scores = calculateRoundScores(
      playerIds,
      tricksWon,
      forecasts,
      null,
      markers
    );

    expect(scores[1].tricksWon).toBe(0);
    expect(scores[1].totalPoints).toBe(0);
  });
});
