/**
 * Unit tests for cluster detection
 */

import { describe, it, expect } from 'vitest';
import { findClusters, getLargestClusterSize } from '../src/cluster.js';
import type { GridMarker } from '../src/types.js';

describe('findClusters', () => {
  it('should return empty array for no markers', () => {
    const markers: GridMarker[] = [];
    expect(findClusters(markers)).toEqual([]);
  });

  it('should return single cluster of 1 for isolated marker', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
    ];
    expect(findClusters(markers)).toEqual([1]);
  });

  it('should detect horizontal adjacency', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Azure', rank: 4 },
      { playerId: 'p1', band: 'Azure', rank: 5 },
    ];
    expect(findClusters(markers)).toEqual([3]);
  });

  it('should detect vertical adjacency', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Lime', rank: 3 },
      { playerId: 'p1', band: 'Amber', rank: 3 },
    ];
    expect(findClusters(markers)).toEqual([3]);
  });

  it('should not connect diagonal markers', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Lime', rank: 4 },
    ];
    expect(findClusters(markers).sort()).toEqual([1, 1]);
  });

  it('should detect L-shaped cluster', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Azure', rank: 4 },
      { playerId: 'p1', band: 'Lime', rank: 4 },
    ];
    expect(findClusters(markers)).toEqual([3]);
  });

  it('should separate multiple clusters', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 1 },
      { playerId: 'p1', band: 'Azure', rank: 2 },
      { playerId: 'p1', band: 'Amber', rank: 5 },
      { playerId: 'p1', band: 'Amber', rank: 6 },
      { playerId: 'p1', band: 'Crimson', rank: 9 },
    ];
    const clusters = findClusters(markers).sort((a, b) => a - b);
    expect(clusters).toEqual([1, 2, 2]);
  });

  it('should detect large connected component', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Azure', rank: 4 },
      { playerId: 'p1', band: 'Lime', rank: 3 },
      { playerId: 'p1', band: 'Lime', rank: 4 },
      { playerId: 'p1', band: 'Amber', rank: 3 },
    ];
    expect(findClusters(markers)).toEqual([5]);
  });

  it('should handle complex grid pattern', () => {
    // Create a grid pattern:
    // A: 1-2-3
    // L:   2
    // A:   5
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 1 },
      { playerId: 'p1', band: 'Azure', rank: 2 },
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Lime', rank: 2 },
      { playerId: 'p1', band: 'Amber', rank: 5 },
    ];
    const clusters = findClusters(markers).sort((a, b) => b - a);
    expect(clusters).toEqual([4, 1]);
  });
});

describe('getLargestClusterSize', () => {
  it('should return 0 for no markers', () => {
    expect(getLargestClusterSize([])).toBe(0);
  });

  it('should return size of single cluster', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Azure', rank: 4 },
    ];
    expect(getLargestClusterSize(markers)).toBe(2);
  });

  it('should return largest cluster when multiple exist', () => {
    const markers: GridMarker[] = [
      // Cluster 1: size 3
      { playerId: 'p1', band: 'Azure', rank: 1 },
      { playerId: 'p1', band: 'Azure', rank: 2 },
      { playerId: 'p1', band: 'Azure', rank: 3 },
      // Cluster 2: size 2
      { playerId: 'p1', band: 'Lime', rank: 5 },
      { playerId: 'p1', band: 'Lime', rank: 6 },
      // Cluster 3: size 1
      { playerId: 'p1', band: 'Crimson', rank: 9 },
    ];
    expect(getLargestClusterSize(markers)).toBe(3);
  });

  it('should handle all bands connected', () => {
    const markers: GridMarker[] = [
      { playerId: 'p1', band: 'Azure', rank: 3 },
      { playerId: 'p1', band: 'Lime', rank: 3 },
      { playerId: 'p1', band: 'Amber', rank: 3 },
      { playerId: 'p1', band: 'Crimson', rank: 3 },
    ];
    expect(getLargestClusterSize(markers)).toBe(4);
  });
});
