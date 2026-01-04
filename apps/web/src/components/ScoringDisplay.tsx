/**
 * Scoring display component
 */

import './ScoringDisplay.css';

interface RoundScore {
  playerId: string;
  tricksWon: number;
  forecast: number;
  isGlitchCauser: boolean;
  clusterSize: number;
  basePoints: number;
  bonusPoints: number;
  totalPoints: number;
}

interface Player {
  playerId: string;
  name: string;
}

interface ScoringDisplayProps {
  scores: RoundScore[];
  players: Player[];
  cumulativeScores: Record<string, number>;
  roundIndex: number;
  totalRounds: number;
}

export function ScoringDisplay({
  scores,
  players,
  cumulativeScores,
  roundIndex,
  totalRounds,
}: ScoringDisplayProps) {
  const getPlayerName = (playerId: string) => {
    return players.find(p => p.playerId === playerId)?.name || 'Unknown';
  };

  const isGameOver = roundIndex + 1 >= totalRounds;

  // Find winner
  const winner = isGameOver
    ? Object.entries(cumulativeScores).reduce((max, [id, score]) =>
        score > max.score ? { playerId: id, score } : max
      , { playerId: '', score: -Infinity })
    : null;

  return (
    <div className="scoring-display">
      <div className="scoring-header">
        <h3>Round {roundIndex + 1} Complete!</h3>
        {isGameOver && <h2 className="game-over-title">Game Over!</h2>}
      </div>

      <div className="scoring-table">
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Forecast</th>
              <th>Tricks</th>
              <th>Match</th>
              <th>Cluster</th>
              <th>Round</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {scores
              .sort((a, b) => b.totalPoints - a.totalPoints)
              .map((score) => {
                const forecastMatch = score.tricksWon === score.forecast;
                const cumScore = cumulativeScores[score.playerId] || 0;

                return (
                  <tr
                    key={score.playerId}
                    className={score.isGlitchCauser ? 'glitch-row' : ''}
                  >
                    <td className="player-name-cell">
                      {getPlayerName(score.playerId)}
                      {isGameOver && winner?.playerId === score.playerId && (
                        <span className="winner-badge">👑</span>
                      )}
                    </td>
                    <td>{score.forecast}</td>
                    <td>{score.tricksWon}</td>
                    <td>
                      {forecastMatch && !score.isGlitchCauser ? (
                        <span className="match-yes">✓</span>
                      ) : (
                        <span className="match-no">✗</span>
                      )}
                    </td>
                    <td>
                      {score.clusterSize > 0 ? (
                        <span className="cluster-size">+{score.clusterSize}</span>
                      ) : (
                        <span className="no-cluster">—</span>
                      )}
                    </td>
                    <td className="round-points">
                      <span className={score.totalPoints < 0 ? 'negative' : 'positive'}>
                        {score.totalPoints > 0 ? '+' : ''}{score.totalPoints}
                      </span>
                    </td>
                    <td className="total-points">
                      <strong>{cumScore}</strong>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      {!isGameOver && (
        <p className="next-round-hint">Next round starting soon...</p>
      )}

      {isGameOver && winner && (
        <div className="winner-announcement">
          <h2>{getPlayerName(winner.playerId)} wins!</h2>
          <p className="winner-score">Final Score: {winner.score}</p>
        </div>
      )}
    </div>
  );
}
