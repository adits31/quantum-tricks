/**
 * Lobby component
 */

import type { LobbyState } from '@quantum-trick/shared';
import './Lobby.css';

interface LobbyProps {
  lobby: LobbyState;
  myPlayerId?: string;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export function Lobby({ lobby, myPlayerId, onStartGame, onLeaveRoom }: LobbyProps) {
  const isHost = lobby.hostPlayerId === myPlayerId;

  return (
    <div className="lobby">
      <div className="lobby-header">
        <h1>Room: {lobby.roomKey}</h1>
        <p className="room-code-hint">Share this code with friends to join</p>
      </div>

      <div className="card lobby-card">
        <h2>Players ({lobby.players.length}/5)</h2>

        <div className="player-list">
          {lobby.players.map((player) => (
            <div
              key={player.playerId}
              className={`player-item ${
                player.playerId === lobby.hostPlayerId ? 'host' : ''
              }`}
            >
              <div className="player-info">
                <span className="player-name">{player.name}</span>
                {player.playerId === lobby.hostPlayerId && (
                  <span className="badge azure">Host</span>
                )}
              </div>
              <span className="player-seat">Seat {player.seatIndex + 1}</span>
            </div>
          ))}
        </div>

        {lobby.players.length < 3 && (
          <p className="waiting-text">
            Waiting for {3 - lobby.players.length} more player
            {3 - lobby.players.length !== 1 ? 's' : ''} to join...
          </p>
        )}

        <div className="button-group">
          {isHost && (
            <button
              className="primary"
              onClick={onStartGame}
              disabled={!lobby.canStart}
            >
              {lobby.canStart ? 'Start Game' : `Need ${3 - lobby.players.length} more players`}
            </button>
          )}
          <button className="secondary" onClick={onLeaveRoom}>
            Leave Room
          </button>
        </div>
      </div>
    </div>
  );
}
