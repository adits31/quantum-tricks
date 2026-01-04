/**
 * Hand display component
 */

import './Hand.css';

interface Card {
  rank: number;
}

interface Locks {
  Azure: boolean;
  Lime: boolean;
  Amber: boolean;
  Crimson: boolean;
}

interface HandProps {
  cards: Card[];
  locks?: Locks;
}

export function Hand({ cards, locks }: HandProps) {
  return (
    <div className="hand-container">
      <div className="hand-header">
        <h4>Your Hand</h4>
        {locks && (
          <div className="locks">
            <span className="locks-label">Locks:</span>
            <div className="lock-indicators">
              {Object.entries(locks).map(([band, available]) => (
                <div
                  key={band}
                  className={`lock-indicator band-${band.toLowerCase()} ${!available ? 'used' : ''}`}
                  title={`${band}: ${available ? 'Available' : 'Used'}`}
                >
                  {band[0]}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="hand">
        {cards.map((card, index) => (
          <div key={index} className="card-in-hand">
            <div className="card-rank">{card.rank}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
