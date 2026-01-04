/**
 * Set aside phase component
 */

import { useState } from 'react';
import type { GameSetAside } from '@quantum-trick/shared';
import './SetAsidePhase.css';

interface Card {
  rank: number;
}

interface SetAsidePhaseProps {
  hand: Card[];
  onSetAside: (payload: GameSetAside) => void;
  isComplete: boolean;
}

export function SetAsidePhase({ hand, onSetAside, isComplete }: SetAsidePhaseProps) {
  const [selectedCard, setSelectedCard] = useState<number | null>(null);

  const handleSetAside = () => {
    if (selectedCard !== null) {
      onSetAside({ cardRank: selectedCard });
      setSelectedCard(null);
    }
  };

  if (isComplete) {
    return (
      <div className="phase-container">
        <h3>Set Aside Phase</h3>
        <p className="phase-message">Waiting for other players...</p>
      </div>
    );
  }

  return (
    <div className="phase-container">
      <h3>Set Aside Phase</h3>
      <p className="phase-instructions">
        Choose 1 card to set aside face-down. This card will not be played this round.
      </p>

      <div className="card-selection">
        {hand.map((card, index) => (
          <button
            key={index}
            className={`selectable-card ${selectedCard === card.rank ? 'selected' : ''}`}
            onClick={() => setSelectedCard(card.rank)}
          >
            <div className="card-rank-large">{card.rank}</div>
          </button>
        ))}
      </div>

      <button
        className="primary"
        onClick={handleSetAside}
        disabled={selectedCard === null}
      >
        Set Aside Card {selectedCard !== null && `(${selectedCard})`}
      </button>
    </div>
  );
}
