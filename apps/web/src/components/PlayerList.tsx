/**
 * Player list component
 */

import './PlayerList.css';

interface Player {
  playerId: string;
  name: string;
  seatIndex: number;
  handSize: number;
  locks: {
    Azure: boolean;
    Lime: boolean;
    Amber: boolean;
    Crimson: boolean;
  };
}

interface PlayerListProps {
  players: Player[];
  currentPlayerId: string | null;
  myPlayerId: string | undefined;
  forecasts: Record<string, number>;
  tricksWon: Record<string, number>;
  cumulativeScores: Record<string, number>;
}

export function PlayerList({
  players,
  currentPlayerId,
  myPlayerId,
  forecasts,
  tricksWon,
  cumulativeScores,
}: PlayerListProps) {
  return (
    <div className="player-list-game">
      {players
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((player) => {
          const isCurrentTurn = player.playerId === currentPlayerId;
          const isMe = player.playerId === myPlayerId;

          return (
            <div
              key={player.playerId}
              className={`player-card ${isCurrentTurn ? 'active' : ''} ${isMe ? 'me' : ''}`}
            >
              <div className="player-card-header">
                <span className="player-card-name">
                  {player.name}
                  {isMe && <span className="me-badge">(You)</span>}
                </span>
                {isCurrentTurn && <span className="turn-indicator">▶</span>}
              </div>

              <div className="player-card-stats">
                <div className="stat">
                  <span className="stat-label">Cards</span>
                  <span className="stat-value">{player.handSize}</span>
                </div>
                {forecasts[player.playerId] !== undefined && (
                  <div className="stat">
                    <span className="stat-label">Forecast</span>
                    <span className="stat-value">{forecasts[player.playerId]}</span>
                  </div>
                )}
                <div className="stat">
                  <span className="stat-label">Tricks</span>
                  <span className="stat-value">{tricksWon[player.playerId] || 0}</span>
                </div>
                <div className="stat">
                  <span className="stat-label">Score</span>
                  <span className="stat-value">{cumulativeScores[player.playerId] || 0}</span>
                </div>
              </div>

              <div className="player-card-locks">
                {Object.entries(player.locks).map(([band, available]) => (
                  <div
                    key={band}
                    className={`mini-lock band-${band.toLowerCase()} ${!available ? 'used' : ''}`}
                    title={`${band}: ${available ? 'Available' : 'Used'}`}
                  />
                ))}
              </div>
            </div>
          );
        })}
    </div>
  );
}
