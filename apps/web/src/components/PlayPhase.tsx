/**
 * Play phase component
 */

import { useState } from 'react';
import type { Band, GamePlay } from '@quantum-trick/shared';
import './PlayPhase.css';

interface Card {
  rank: number;
}

interface LegalMove {
  cardRank: number;
  legalBands: Band[];
  canGlitch: boolean;
}

interface PlayPhaseProps {
  hand: Card[];
  legalMoves: LegalMove[];
  onPlayCard: (payload: GamePlay) => void;
  onClearError: () => void;
}

export function PlayPhase({ hand, legalMoves, onPlayCard, onClearError }: PlayPhaseProps) {
  const [selectedCard, setSelectedCard] = useState<number | null>(null);
  const [selectedBand, setSelectedBand] = useState<Band | null>(null);

  const selectedMove = legalMoves.find(m => m.cardRank === selectedCard);

  const handlePlayCard = () => {
    if (selectedCard !== null && selectedBand !== null) {
      onClearError();
      onPlayCard({ cardRank: selectedCard, band: selectedBand });
      setSelectedCard(null);
      setSelectedBand(null);
    }
  };

  const handleCardSelect = (rank: number) => {
    setSelectedCard(rank);
    setSelectedBand(null); // Reset band selection when card changes
  };

  return (
    <div className="play-phase">
      <h3>Your Turn</h3>
      <p className="phase-instructions">
        Select a card and declare a Band (color).
      </p>

      <div className="play-card-selection">
        {hand.map((card, index) => {
          const hasLegalMoves = legalMoves.some(m => m.cardRank === card.rank);

          return (
            <button
              key={index}
              className={`play-card ${selectedCard === card.rank ? 'selected' : ''} ${!hasLegalMoves ? 'disabled' : ''}`}
              onClick={() => hasLegalMoves && handleCardSelect(card.rank)}
              disabled={!hasLegalMoves}
            >
              <div className="play-card-rank">{card.rank}</div>
              {!hasLegalMoves && (
                <div className="no-moves-badge">No moves</div>
              )}
            </button>
          );
        })}
      </div>

      {selectedMove && selectedMove.legalBands.length > 0 && (
        <div className="band-selection">
          <h4>Choose Band:</h4>
          <div className="band-buttons">
            {selectedMove.legalBands.map(band => (
              <button
                key={band}
                className={`band-button band-${band.toLowerCase()} ${selectedBand === band ? 'selected' : ''}`}
                onClick={() => setSelectedBand(band)}
              >
                {band}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        className="primary"
        onClick={handlePlayCard}
        disabled={selectedCard === null || selectedBand === null}
      >
        Play Card
      </button>
    </div>
  );
}
