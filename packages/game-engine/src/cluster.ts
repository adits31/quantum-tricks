/**
 * Grid cluster detection for scoring
 * Find the largest orthogonally-connected cluster of markers for a player
 */

import type { Band, GridMarker } from './types.js';
import { ALL_BANDS } from './types.js';

interface GridPosition {
  band: Band;
  rank: number;
}

/**
 * Get orthogonal neighbors (up, down, left, right) for a grid position
 */
function getOrthogonalNeighbors(pos: GridPosition): GridPosition[] {
  const neighbors: GridPosition[] = [];
  const bandIndex = ALL_BANDS.indexOf(pos.band);

  // Up (previous band)
  if (bandIndex > 0) {
    neighbors.push({ band: ALL_BANDS[bandIndex - 1], rank: pos.rank });
  }

  // Down (next band)
  if (bandIndex < ALL_BANDS.length - 1) {
    neighbors.push({ band: ALL_BANDS[bandIndex + 1], rank: pos.rank });
  }

  // Left (rank - 1)
  if (pos.rank > 1) {
    neighbors.push({ band: pos.band, rank: pos.rank - 1 });
  }

  // Right (rank + 1)
  neighbors.push({ band: pos.band, rank: pos.rank + 1 });

  return neighbors;
}

/**
 * Create a key for a grid position
 */
function positionKey(pos: GridPosition): string {
  return `${pos.band}:${pos.rank}`;
}

/**
 * Find all clusters of markers for a player using BFS
 * Returns array of cluster sizes
 */
export function findClusters(
  playerMarkers: GridMarker[]
): number[] {
  if (playerMarkers.length === 0) {
    return [];
  }

  const visited = new Set<string>();
  const clusters: number[] = [];

  // Convert markers to positions
  const positions: GridPosition[] = playerMarkers.map((m) => ({
    band: m.band,
    rank: m.rank,
  }));

  // Build a set of all marker positions for quick lookup
  const markerSet = new Set(positions.map(positionKey));

  // BFS from each unvisited marker
  for (const startPos of positions) {
    const startKey = positionKey(startPos);
    if (visited.has(startKey)) {
      continue;
    }

    // BFS to find cluster size
    let clusterSize = 0;
    const queue: GridPosition[] = [startPos];
    visited.add(startKey);

    while (queue.length > 0) {
      const current = queue.shift()!;
      clusterSize++;

      // Check all orthogonal neighbors
      for (const neighbor of getOrthogonalNeighbors(current)) {
        const neighborKey = positionKey(neighbor);

        // Skip if already visited
        if (visited.has(neighborKey)) {
          continue;
        }

        // Skip if not in player's markers
        if (!markerSet.has(neighborKey)) {
          continue;
        }

        // Add to queue and mark visited
        visited.add(neighborKey);
        queue.push(neighbor);
      }
    }

    clusters.push(clusterSize);
  }

  return clusters;
}

/**
 * Find the largest cluster size for a player
 */
export function getLargestClusterSize(
  playerMarkers: GridMarker[]
): number {
  const clusters = findClusters(playerMarkers);
  if (clusters.length === 0) {
    return 0;
  }
  return Math.max(...clusters);
}
