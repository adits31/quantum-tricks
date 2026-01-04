/**
 * Grid visualization component
 */

import type { Band } from '@quantum-trick/shared';
import './Grid.css';

interface GridMarker {
  playerId: string;
  band: Band;
  rank: number;
}

interface GridProps {
  gridMarkers: GridMarker[];
  playerCount: number;
}

const BANDS: Band[] = ['Azure', 'Lime', 'Amber', 'Crimson'];

function getGridRanks(playerCount: number): number[] {
  if (playerCount === 3) {
    return [1, 2, 3, 4, 5, 6];
  }
  return [1, 2, 3, 4, 5, 6, 7, 8, 9];
}

function isBlocked(rank: number, playerCount: number): boolean {
  if (playerCount === 4 && rank === 9) {
    return true;
  }
  if (playerCount === 3 && rank > 6) {
    return true;
  }
  return false;
}

export function Grid({ gridMarkers, playerCount }: GridProps) {
  const ranks = getGridRanks(playerCount);

  const getMarker = (band: Band, rank: number) => {
    return gridMarkers.find(m => m.band === band && m.rank === rank);
  };

  const getPlayerColor = (playerId: string): string => {
    // Simple hash to generate consistent colors
    const hash = playerId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const hue = hash % 360;
    return `hsl(${hue}, 70%, 60%)`;
  };

  return (
    <div className="grid">
      <div className="grid-table">
        {/* Header row with ranks */}
        <div className="grid-row grid-header">
          <div className="grid-cell grid-corner"></div>
          {ranks.map(rank => (
            <div key={rank} className="grid-cell grid-rank-header">
              {rank}
            </div>
          ))}
        </div>

        {/* Band rows */}
        {BANDS.map(band => (
          <div key={band} className="grid-row">
            <div className={`grid-cell grid-band-header band-${band.toLowerCase()}`}>
              {band}
            </div>
            {ranks.map(rank => {
              const marker = getMarker(band, rank);
              const blocked = isBlocked(rank, playerCount);

              return (
                <div
                  key={rank}
                  className={`grid-cell ${marker ? 'occupied' : ''} ${blocked ? 'blocked' : ''}`}
                >
                  {marker && (
                    <div
                      className="marker"
                      style={{ backgroundColor: getPlayerColor(marker.playerId) }}
                      title={`Player ${marker.playerId}`}
                    />
                  )}
                  {blocked && <span className="blocked-icon">×</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
