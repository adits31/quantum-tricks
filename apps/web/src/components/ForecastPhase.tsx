/**
 * Forecast phase component
 */

import { useState } from 'react';
import type { GameSetForecast } from '@quantum-trick/shared';
import './ForecastPhase.css';

interface ForecastPhaseProps {
  forecasts: Record<string, number>;
  forecastOptions: number[];
  currentPlayerId: string | null;
  myPlayerId: string | undefined;
  onSetForecast: (payload: GameSetForecast) => void;
}

export function ForecastPhase({
  forecasts,
  forecastOptions,
  currentPlayerId,
  myPlayerId,
  onSetForecast,
}: ForecastPhaseProps) {
  const [selectedForecast, setSelectedForecast] = useState<number | null>(null);

  const isMyTurn = currentPlayerId === myPlayerId;
  const alreadyForecast = myPlayerId && forecasts[myPlayerId] !== undefined;

  const handleSetForecast = () => {
    if (selectedForecast !== null) {
      onSetForecast({ value: selectedForecast });
      setSelectedForecast(null);
    }
  };

  if (alreadyForecast) {
    return (
      <div className="phase-container">
        <h3>Forecast Phase</h3>
        <p className="phase-message">
          You forecast <strong>{forecasts[myPlayerId!]}</strong> tricks.
          <br />
          Waiting for other players...
        </p>
      </div>
    );
  }

  if (!isMyTurn) {
    return (
      <div className="phase-container">
        <h3>Forecast Phase</h3>
        <p className="phase-message">Waiting for your turn to forecast...</p>
      </div>
    );
  }

  return (
    <div className="phase-container">
      <h3>Forecast Phase</h3>
      <p className="phase-instructions">
        Predict how many tricks you will win this round.
        <br />
        Exact match earns bonus points!
      </p>

      <div className="forecast-options">
        {forecastOptions.map((value) => (
          <button
            key={value}
            className={`forecast-option ${selectedForecast === value ? 'selected' : ''}`}
            onClick={() => setSelectedForecast(value)}
          >
            <div className="forecast-value">{value}</div>
            <div className="forecast-label">trick{value !== 1 ? 's' : ''}</div>
          </button>
        ))}
      </div>

      <button
        className="primary"
        onClick={handleSetForecast}
        disabled={selectedForecast === null}
      >
        Confirm Forecast
      </button>
    </div>
  );
}
