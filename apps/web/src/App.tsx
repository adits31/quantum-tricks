/**
 * Main application component
 */

import { useState, useEffect } from 'react';
import { useSocket } from './hooks/useSocket';
import { JoinRoom } from './components/JoinRoom';
import { Lobby } from './components/Lobby';
import { Game } from './components/Game';
import './App.css';

function App() {
  const socket = useSocket();
  const [sessionId] = useState(() => {
    let id = localStorage.getItem('sessionId');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('sessionId', id);
    }
    return id;
  });

  const [joined, setJoined] = useState(false);

  useEffect(() => {
    if (socket.state) {
      setJoined(true);
    }
  }, [socket.state]);

  if (!socket.connected) {
    return (
      <div className="container">
        <div className="connection-status">
          <h1>Connecting to server...</h1>
          {socket.error && (
            <p className="error">{socket.error}</p>
          )}
        </div>
      </div>
    );
  }

  if (!joined || !socket.state) {
    return (
      <div className="container">
        <JoinRoom
          onJoin={(roomKey, displayName) => {
            socket.joinRoom({ roomKey, displayName, sessionId });
          }}
          error={socket.error}
          onClearError={socket.clearError}
        />
      </div>
    );
  }

  const { room, lobby, game } = socket.state;

  if (room.status === 'LOBBY' && lobby) {
    return (
      <div className="container">
        <Lobby
          lobby={lobby}
          myPlayerId={socket.state.myPlayerId}
          onStartGame={socket.startGame}
          onLeaveRoom={() => {
            socket.leaveRoom();
            setJoined(false);
          }}
        />
      </div>
    );
  }

  if (room.status === 'IN_GAME' && game) {
    return (
      <div className="container-game">
        <Game
          game={game}
          myPlayerId={socket.state.myPlayerId}
          onSetAside={socket.setAside}
          onSetForecast={socket.setForecast}
          onPlayCard={socket.playCard}
          onEndGame={socket.endGame}
          error={socket.error}
          onClearError={socket.clearError}
        />
      </div>
    );
  }

  return (
    <div className="container">
      <div className="loading">
        <h2>Loading...</h2>
      </div>
    </div>
  );
}

export default App;
