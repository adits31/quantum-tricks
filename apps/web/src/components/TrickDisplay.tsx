/**
 * Trick display component
 */

import type { Band } from '@quantum-trick/shared';
import './TrickDisplay.css';

interface Play {
  playerId: string;
  cardRank: number;
  declaredBand: Band;
}

interface TrickState {
  trickIndex: number;
  ledBand: Band | null;
  plays: Play[];
  winnerId: string | null;
}

interface Player {
  playerId: string;
  name: string;
}

interface TrickDisplayProps {
  trick: TrickState;
  players: Player[];
}

export function TrickDisplay({ trick, players }: TrickDisplayProps) {
  const getPlayerName = (playerId: string) => {
    return players.find(p => p.playerId === playerId)?.name || 'Unknown';
  };

  return (
    <div className="trick-display">
      <div className="trick-header">
        <h4>Trick {trick.trickIndex + 1}</h4>
        {trick.ledBand && (
          <span className={`trick-led-band badge ${trick.ledBand.toLowerCase()}`}>
            Led: {trick.ledBand}
          </span>
        )}
      </div>

      {trick.plays.length === 0 ? (
        <div className="trick-empty">
          <p>Waiting for first card...</p>
        </div>
      ) : (
        <div className="trick-plays">
          {trick.plays.map((play, index) => (
            <div key={index} className="trick-play">
              <div className="play-card">
                <div className="play-card-rank">{play.cardRank}</div>
                <div className={`play-card-band badge ${play.declaredBand.toLowerCase()}`}>
                  {play.declaredBand}
                </div>
              </div>
              <div className="play-player">{getPlayerName(play.playerId)}</div>
            </div>
          ))}
        </div>
      )}

      {trick.winnerId && (
        <div className="trick-winner">
          <strong>{getPlayerName(trick.winnerId)}</strong> wins this trick!
        </div>
      )}
    </div>
  );
}
