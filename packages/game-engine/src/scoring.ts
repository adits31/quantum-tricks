/**
 * Scoring logic for rounds and game
 */

import type { RoundScore, GridMarker } from './types.js';
import { getLargestClusterSize } from './cluster.js';

/**
 * Calculate score for a single player in a round
 */
export function calculatePlayerRoundScore(
  playerId: string,
  tricksWon: number,
  forecast: number,
  isGlitchCauser: boolean,
  gridMarkers: GridMarker[]
): RoundScore {
  // Get player's markers on the grid
  const playerMarkers = gridMarkers.filter((m) => m.playerId === playerId);

  // Base points: tricksWon (negative if glitch causer)
  const basePoints = isGlitchCauser ? -tricksWon : tricksWon;

  // Cluster bonus: only if exact forecast match and not glitch causer
  let clusterSize = 0;
  let bonusPoints = 0;

  if (!isGlitchCauser && tricksWon === forecast) {
    clusterSize = getLargestClusterSize(playerMarkers);
    bonusPoints = clusterSize;
  }

  const totalPoints = basePoints + bonusPoints;

  return {
    playerId,
    tricksWon,
    forecast,
    isGlitchCauser,
    clusterSize,
    basePoints,
    bonusPoints,
    totalPoints,
  };
}

/**
 * Calculate scores for all players in a round
 */
export function calculateRoundScores(
  playerIds: string[],
  tricksWon: Record<string, number>,
  forecasts: Record<string, number>,
  glitchCauserId: string | null,
  gridMarkers: GridMarker[]
): RoundScore[] {
  return playerIds.map((playerId) =>
    calculatePlayerRoundScore(
      playerId,
      tricksWon[playerId] || 0,
      forecasts[playerId] || 0,
      playerId === glitchCauserId,
      gridMarkers
    )
  );
}
