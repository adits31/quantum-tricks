/**
 * Join room component
 */

import { useState, useEffect } from 'react';
import './JoinRoom.css';

interface RoomInfo {
  roomKey: string;
  status: 'LOBBY' | 'IN_GAME' | 'ENDED';
  playerCount: number;
  players: { name: string; seatIndex: number }[];
  createdAt: number;
}

interface JoinRoomProps {
  onJoin: (roomKey: string, displayName: string) => void;
  error: string | null;
  onClearError: () => void;
}

export function JoinRoom({ onJoin, error, onClearError }: JoinRoomProps) {
  const [displayName, setDisplayName] = useState('');
  const [roomKey, setRoomKey] = useState('');
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Fetch active rooms
  const fetchRooms = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/rooms');
      const data = await response.json();
      setRooms(data);
    } catch (err) {
      console.error('Failed to fetch rooms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRooms();
    const interval = setInterval(fetchRooms, 3000); // Refresh every 3 seconds

    return () => clearInterval(interval);
  }, []);

  const handleDeleteRoom = async (roomKeyToDelete: string) => {
    if (!confirm(`Are you sure you want to delete room ${roomKeyToDelete}?`)) {
      return;
    }

    setDeleting(roomKeyToDelete);
    try {
      const response = await fetch(`http://localhost:3000/api/rooms/${roomKeyToDelete}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete room');
      }

      // Refresh room list immediately
      await fetchRooms();
    } catch (err) {
      console.error('Failed to delete room:', err);
      alert('Failed to delete room. Please try again.');
    } finally {
      setDeleting(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim() && roomKey.trim()) {
      onClearError();
      onJoin(roomKey.trim().toUpperCase(), displayName.trim());
    }
  };

  return (
    <div className="join-room">
      <h1>Quantum Tricks</h1>

      <div className="card join-card">
        <h2>Join a Room</h2>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="displayName">Your Name</label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your name"
              maxLength={30}
              autoFocus
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="roomKey">Room Code</label>
            <input
              id="roomKey"
              type="text"
              value={roomKey}
              onChange={(e) => setRoomKey(e.target.value.toUpperCase())}
              placeholder="Enter or create room code"
              maxLength={20}
              required
            />
            <p className="help-text">
              Enter an existing room code or create a new one
            </p>
          </div>

          {error && (
            <div className="error">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="primary"
            disabled={!displayName.trim() || !roomKey.trim()}
          >
            Join Room
          </button>
        </form>

        <div className="rules-hint">
          <h3>How to Play</h3>
          <ul>
            <li>3-5 players required to start</li>
            <li>Cards have only ranks (no suits printed)</li>
            <li>Declare a <strong>Band</strong> (color) when playing</li>
            <li>Crimson is trump (but locked initially)</li>
            <li>Predict tricks for bonus points</li>
          </ul>
        </div>
      </div>

      {/* Active Rooms List */}
      <div className="card join-card">
        <h2>Active Rooms</h2>

        {loading ? (
          <p>Loading rooms...</p>
        ) : rooms.length === 0 ? (
          <p className="help-text">No active rooms. Create one above!</p>
        ) : (
          <div className="room-list">
            {rooms.map(room => (
              <div key={room.roomKey} className="room-item">
                <div className="room-info">
                  <div className="room-header">
                    <strong className="room-key">{room.roomKey}</strong>
                    <span className={`status-badge status-${room.status.toLowerCase()}`}>
                      {room.status === 'LOBBY' ? 'Waiting' : room.status === 'IN_GAME' ? 'In Progress' : 'Ended'}
                    </span>
                  </div>
                  <div className="room-details">
                    <span>{room.playerCount} player{room.playerCount !== 1 ? 's' : ''}</span>
                    {room.players.length > 0 && (
                      <span className="player-names">
                        {room.players.map(p => p.name).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="room-actions">
                  {room.status === 'LOBBY' && displayName.trim() && (
                    <>
                      <button
                        className="primary small"
                        onClick={() => {
                          onClearError();
                          onJoin(room.roomKey, displayName.trim());
                        }}
                      >
                        Join
                      </button>
                      <button
                        className="danger small"
                        onClick={() => handleDeleteRoom(room.roomKey)}
                        disabled={deleting === room.roomKey}
                      >
                        {deleting === room.roomKey ? 'Deleting...' : 'Delete'}
                      </button>
                    </>
                  )}
                  {room.status === 'LOBBY' && !displayName.trim() && (
                    <>
                      <button className="secondary small" disabled>
                        Enter name to join
                      </button>
                      <button
                        className="danger small"
                        onClick={() => handleDeleteRoom(room.roomKey)}
                        disabled={deleting === room.roomKey}
                      >
                        {deleting === room.roomKey ? 'Deleting...' : 'Delete'}
                      </button>
                    </>
                  )}
                  {room.status === 'IN_GAME' && (
                    <>
                      <button className="secondary small" disabled>
                        In Progress
                      </button>
                      <button
                        className="danger small"
                        onClick={() => handleDeleteRoom(room.roomKey)}
                        disabled={deleting === room.roomKey}
                      >
                        {deleting === room.roomKey ? 'Ending...' : 'End Game'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
