/**
 * Main game component
 */

import type { GameStateUpdate, GameSetAside, GameSetForecast, GamePlay } from '@quantum-trick/shared';
import { Grid } from './Grid';
import { Hand } from './Hand';
import { PlayerList } from './PlayerList';
import { TrickDisplay } from './TrickDisplay';
import { SetAsidePhase } from './SetAsidePhase';
import { ForecastPhase } from './ForecastPhase';
import { PlayPhase } from './PlayPhase';
import { ScoringDisplay } from './ScoringDisplay';
import './Game.css';

interface GameProps {
  game: GameStateUpdate;
  myPlayerId?: string;
  onSetAside: (payload: GameSetAside) => void;
  onSetForecast: (payload: GameSetForecast) => void;
  onPlayCard: (payload: GamePlay) => void;
  onEndGame: () => void;
  error: string | null;
  onClearError: () => void;
}

export function Game({
  game,
  myPlayerId,
  onSetAside,
  onSetForecast,
  onPlayCard,
  onEndGame,
  error,
  onClearError,
}: GameProps) {
  const isMyTurn = game.currentPlayerId === myPlayerId;

  return (
    <div className="game">
      {error && (
        <div className="game-error">
          {error}
          <button onClick={onClearError} className="error-close">×</button>
        </div>
      )}

      <div className="game-header">
        <div className="game-info">
          <h2>Round {game.currentRoundIndex + 1} / {game.roundCount}</h2>
          {game.round && (
            <span className="phase-badge">{game.round.currentPhase}</span>
          )}
        </div>

        <button className="danger" onClick={onEndGame}>
          End Game
        </button>
      </div>

      <div className="game-layout">
        {/* Left: Grid */}
        <div className="game-section grid-section">
          <h3>Grid</h3>
          {game.round && (
            <Grid
              gridMarkers={game.round.gridMarkers}
              playerCount={game.players.length}
            />
          )}
        </div>

        {/* Center: Main play area */}
        <div className="game-section main-section">
          {/* Current trick */}
          {game.round && game.round.currentPhase === 'PLAY' && (
            <TrickDisplay
              trick={game.round.currentTrick}
              players={game.players}
            />
          )}

          {/* Phase-specific UI */}
          {game.round?.currentPhase === 'SET_ASIDE' && game.hand && (
            <SetAsidePhase
              hand={game.hand}
              onSetAside={onSetAside}
              isComplete={game.round.setAsideComplete}
            />
          )}

          {game.round?.currentPhase === 'FORECAST' && (
            <ForecastPhase
              forecasts={game.round.forecasts}
              forecastOptions={game.players.length === 3 ? [1, 3, 4] : [1, 2, 3]}
              currentPlayerId={game.currentPlayerId}
              myPlayerId={myPlayerId}
              onSetForecast={onSetForecast}
            />
          )}

          {game.round?.currentPhase === 'PLAY' && game.hand && isMyTurn && (
            <PlayPhase
              hand={game.hand}
              legalMoves={game.legalMoves || []}
              onPlayCard={onPlayCard}
              onClearError={onClearError}
            />
          )}

          {game.round?.currentPhase === 'PLAY' && !isMyTurn && (
            <div className="waiting-message">
              <p>Waiting for {game.players.find(p => p.playerId === game.currentPlayerId)?.name}...</p>
            </div>
          )}

          {game.round?.currentPhase === 'SCORING' && game.round.scores && (
            <ScoringDisplay
              scores={game.round.scores}
              players={game.players}
              cumulativeScores={game.cumulativeScores}
              roundIndex={game.currentRoundIndex}
              totalRounds={game.roundCount}
            />
          )}

          {/* Player's hand (if not in set-aside phase) */}
          {game.hand && game.round?.currentPhase !== 'SET_ASIDE' && game.round?.currentPhase !== 'SCORING' && (
            <Hand
              cards={game.hand}
              locks={game.locks}
            />
          )}
        </div>

        {/* Right: Players */}
        <div className="game-section players-section">
          <h3>Players</h3>
          <PlayerList
            players={game.players}
            currentPlayerId={game.currentPlayerId}
            myPlayerId={myPlayerId}
            forecasts={game.round?.forecasts || {}}
            tricksWon={game.round?.tricksWon || {}}
            cumulativeScores={game.cumulativeScores}
          />
        </div>
      </div>
    </div>
  );
}
