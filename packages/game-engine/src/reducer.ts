/**
 * Game state reducer - applies actions to state
 */

import type {
  GameState,
  GameAction,
  ActionResult,
  GameEvent,
  PlayerState,
  RoundState,
  Card,
  CardRank,
  Band,
} from './types.js';
import { ValidationError, ALL_BANDS } from './types.js';
import {
  getGameConfig,
  createDeck,
  createSeededRandom,
  shuffleDeck,
  dealCards,
} from './config.js';
import {
  validatePlay,
  determineTrickWinner,
  getLegalMoves,
  isRoundComplete,
} from './rules.js';
import { calculateRoundScores } from './scoring.js';

/**
 * Create initial game state
 */
function createInitialState(
  playerNames: string[],
  seed: number = Date.now()
): GameState {
  const config = getGameConfig(playerNames.length);

  const players: PlayerState[] = playerNames.map((name, index) => ({
    playerId: `player-${index}`,
    name,
    seatIndex: index,
    hand: [],
    locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
    isActive: true,
  }));

  const turnOrder = players.map((p) => p.playerId);

  return {
    gameId: `game-${seed}`,
    config,
    players,
    turnOrder,
    currentRoundIndex: -1,
    rounds: [],
    cumulativeScores: Object.fromEntries(players.map((p) => [p.playerId, 0])),
    currentPlayerId: null,
    phase: 'SETUP',
    lastError: null,
  };
}

/**
 * Start a new round
 */
function startRound(state: GameState, seed: number): GameState {
  const roundIndex = state.currentRoundIndex + 1;

  if (roundIndex >= state.config.roundCount) {
    // Game over
    return {
      ...state,
      phase: 'GAME_OVER',
    };
  }

  // Determine start player (rotates each round)
  const startPlayerIndex = roundIndex % state.players.length;
  const startPlayerId = state.turnOrder[startPlayerIndex];

  // Create and shuffle deck
  const deck = createDeck(state.config);
  const random = createSeededRandom(seed + roundIndex);
  const shuffled = shuffleDeck(deck, random);

  // Deal cards
  const hands = dealCards(
    shuffled,
    state.config.playerCount,
    state.config.cardsPerPlayer
  );

  // Reset player hands and locks
  const players = state.players.map((p, index) => ({
    ...p,
    hand: hands[index].sort((a, b) => a.rank - b.rank),
    locks: { Azure: true, Lime: true, Amber: true, Crimson: true },
  }));

  // Create new round state
  const round: RoundState = {
    roundIndex,
    startPlayerId,
    currentPhase: 'SET_ASIDE',
    setAsideCards: {},
    forecasts: {},
    currentTrickIndex: 0,
    currentTrick: {
      trickIndex: 0,
      ledBand: null,
      plays: [],
      winnerId: null,
    },
    completedTricks: [],
    tricksWon: Object.fromEntries(state.players.map((p) => [p.playerId, 0])),
    gridMarkers: [],
    glitchOccurred: false,
    glitchCauserId: null,
    scores: [],
  };

  return {
    ...state,
    players,
    currentRoundIndex: roundIndex,
    rounds: [...state.rounds, round],
    currentPlayerId: null, // Set after set-aside phase
    phase: 'SET_ASIDE',
  };
}

/**
 * Handle set-aside action
 */
function handleSetAside(
  state: GameState,
  playerId: string,
  cardRank: CardRank
): ActionResult {
  const round = state.rounds[state.currentRoundIndex];

  if (!round || round.currentPhase !== 'SET_ASIDE') {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.WRONG_PHASE,
    };
  }

  // Check if player already set aside
  if (round.setAsideCards[playerId] !== undefined) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.ALREADY_SET_ASIDE,
    };
  }

  const player = state.players.find((p) => p.playerId === playerId);
  if (!player) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.INVALID_PLAYER,
    };
  }

  // Check if card is in hand
  const cardIndex = player.hand.findIndex((c) => c.rank === cardRank);
  if (cardIndex === -1) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.CARD_NOT_IN_HAND,
    };
  }

  // Remove card from hand
  const newHand = player.hand.filter((_, i) => i !== cardIndex);
  const players = state.players.map((p) =>
    p.playerId === playerId ? { ...p, hand: newHand } : p
  );

  // Update round
  const newSetAsideCards = { ...round.setAsideCards, [playerId]: cardRank };
  const allSetAside = state.players.every(
    (p) => newSetAsideCards[p.playerId] !== undefined
  );

  let updatedRound = {
    ...round,
    setAsideCards: newSetAsideCards,
  };

  let newPhase = state.phase;
  let currentPlayerId = state.currentPlayerId;

  // If all players have set aside, move to forecast phase
  if (allSetAside) {
    updatedRound = {
      ...updatedRound,
      currentPhase: 'FORECAST',
    };
    newPhase = 'FORECAST';
    currentPlayerId = round.startPlayerId;
  }

  const newRounds = state.rounds.map((r, i) =>
    i === state.currentRoundIndex ? updatedRound : r
  );

  return {
    success: true,
    state: {
      ...state,
      players,
      rounds: newRounds,
      phase: newPhase,
      currentPlayerId,
    },
    events: [
      {
        type: 'SET_ASIDE',
        data: { playerId, cardRank },
        timestamp: Date.now(),
      },
    ],
  };
}

/**
 * Handle forecast action
 */
function handleForecast(
  state: GameState,
  playerId: string,
  forecast: number
): ActionResult {
  const round = state.rounds[state.currentRoundIndex];

  if (!round || round.currentPhase !== 'FORECAST') {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.WRONG_PHASE,
    };
  }

  if (state.currentPlayerId !== playerId) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.NOT_YOUR_TURN,
    };
  }

  // Check if player already forecast
  if (round.forecasts[playerId] !== undefined) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.ALREADY_FORECAST,
    };
  }

  // Validate forecast value
  if (!state.config.forecastOptions.includes(forecast)) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.INVALID_FORECAST,
    };
  }

  // Update forecasts
  const newForecasts = { ...round.forecasts, [playerId]: forecast };

  // Get next player in turn order
  const currentIndex = state.turnOrder.indexOf(playerId);
  const nextIndex = (currentIndex + 1) % state.turnOrder.length;
  const nextPlayerId = state.turnOrder[nextIndex];

  const allForecast = state.players.every(
    (p) => newForecasts[p.playerId] !== undefined
  );

  let updatedRound = {
    ...round,
    forecasts: newForecasts,
  };

  let newPhase = state.phase;
  let currentPlayerId = nextPlayerId;

  // If all players have forecast, move to play phase
  if (allForecast) {
    updatedRound = {
      ...updatedRound,
      currentPhase: 'PLAY',
    };
    newPhase = 'PLAY';
    currentPlayerId = round.startPlayerId; // First player leads
  }

  const newRounds = state.rounds.map((r, i) =>
    i === state.currentRoundIndex ? updatedRound : r
  );

  return {
    success: true,
    state: {
      ...state,
      rounds: newRounds,
      phase: newPhase,
      currentPlayerId,
    },
    events: [
      {
        type: 'FORECAST_SET',
        data: { playerId, forecast },
        timestamp: Date.now(),
      },
    ],
  };
}

/**
 * Handle play card action
 */
function handlePlayCard(
  state: GameState,
  playerId: string,
  cardRank: CardRank,
  declaredBand: Band
): ActionResult {
  const round = state.rounds[state.currentRoundIndex];

  if (!round || round.currentPhase !== 'PLAY') {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.WRONG_PHASE,
    };
  }

  // Validate play
  const validation = validatePlay(playerId, cardRank, declaredBand, state);
  if (!validation.valid) {
    return {
      success: false,
      state,
      events: [],
      error: validation.error,
    };
  }

  const player = state.players.find((p) => p.playerId === playerId)!;

  // Remove card from hand
  const cardIndex = player.hand.findIndex((c) => c.rank === cardRank);
  const newHand = player.hand.filter((_, i) => i !== cardIndex);

  // Update player locks if playing off-band
  let newLocks = { ...player.locks };
  const isLeading = round.currentTrick.plays.length === 0;
  const ledBand = isLeading ? declaredBand : round.currentTrick.ledBand!;

  if (!isLeading && declaredBand !== ledBand) {
    // Remove lock for led band
    newLocks[ledBand as Band] = false;
  }

  // Update players
  const players = state.players.map((p) =>
    p.playerId === playerId ? { ...p, hand: newHand, locks: newLocks } : p
  );

  // Add play to current trick
  const newPlays = [
    ...round.currentTrick.plays,
    { playerId, cardRank, declaredBand },
  ];

  // Add marker to grid
  const newGridMarkers = [
    ...round.gridMarkers,
    { playerId, band: declaredBand, rank: cardRank },
  ];

  // Update round
  let updatedRound = {
    ...round,
    currentTrick: {
      ...round.currentTrick,
      ledBand: isLeading ? declaredBand : round.currentTrick.ledBand,
      plays: newPlays,
    },
    gridMarkers: newGridMarkers,
  };

  // Check if trick is complete
  const trickComplete = newPlays.length === state.players.length;

  let newPhase = state.phase;
  let currentPlayerId: string | null = null;
  const events: GameEvent[] = [
    {
      type: 'CARD_PLAYED',
      data: { playerId, cardRank, declaredBand },
      timestamp: Date.now(),
    },
  ];

  if (trickComplete) {
    // Determine trick winner
    const winnerId = determineTrickWinner(newPlays, ledBand);

    updatedRound = {
      ...updatedRound,
      currentTrick: {
        ...updatedRound.currentTrick,
        winnerId,
      },
      completedTricks: [...updatedRound.completedTricks, {
        ...updatedRound.currentTrick,
        winnerId,
        plays: newPlays,
      }],
      tricksWon: {
        ...updatedRound.tricksWon,
        [winnerId!]: (updatedRound.tricksWon[winnerId!] || 0) + 1,
      },
    };

    events.push({
      type: 'TRICK_COMPLETE',
      data: { winnerId, trickIndex: round.currentTrickIndex },
      timestamp: Date.now(),
    });

    // Check if round is complete
    if (isRoundComplete(players)) {
      // Score round
      const scores = calculateRoundScores(
        state.turnOrder,
        updatedRound.tricksWon,
        updatedRound.forecasts,
        updatedRound.glitchCauserId,
        updatedRound.gridMarkers
      );

      updatedRound = {
        ...updatedRound,
        currentPhase: 'SCORING',
        scores,
      };

      // Update cumulative scores
      const newCumulativeScores = { ...state.cumulativeScores };
      for (const score of scores) {
        newCumulativeScores[score.playerId] += score.totalPoints;
      }

      newPhase = 'SCORING';
      currentPlayerId = null;

      events.push({
        type: 'ROUND_COMPLETE',
        data: { roundIndex: round.roundIndex, scores },
        timestamp: Date.now(),
      });

      const newRounds = state.rounds.map((r, i) =>
        i === state.currentRoundIndex ? updatedRound : r
      );

      return {
        success: true,
        state: {
          ...state,
          players,
          rounds: newRounds,
          phase: newPhase,
          currentPlayerId,
          cumulativeScores: newCumulativeScores,
        },
        events,
      };
    } else {
      // Start new trick
      updatedRound = {
        ...updatedRound,
        currentTrickIndex: updatedRound.currentTrickIndex + 1,
        currentTrick: {
          trickIndex: updatedRound.currentTrickIndex + 1,
          ledBand: null,
          plays: [],
          winnerId: null,
        },
      };

      currentPlayerId = winnerId!;
    }
  } else {
    // Next player's turn
    const currentIndex = state.turnOrder.indexOf(playerId);
    const nextIndex = (currentIndex + 1) % state.turnOrder.length;
    currentPlayerId = state.turnOrder[nextIndex];

    // Check if next player should glitch
    const nextPlayer = players.find((p) => p.playerId === currentPlayerId)!;
    const legalMoves = getLegalMoves(
      nextPlayer,
      updatedRound,
      state.config,
      true
    );

    if (legalMoves.length === 1 && legalMoves[0].canGlitch) {
      // Trigger automatic glitch
      return handleGlitch({ ...state, players, rounds: state.rounds.map((r, i) =>
        i === state.currentRoundIndex ? updatedRound : r
      ), currentPlayerId }, currentPlayerId);
    }
  }

  const newRounds = state.rounds.map((r, i) =>
    i === state.currentRoundIndex ? updatedRound : r
  );

  return {
    success: true,
    state: {
      ...state,
      players,
      rounds: newRounds,
      phase: newPhase,
      currentPlayerId,
    },
    events,
  };
}

/**
 * Handle glitch trigger
 */
function handleGlitch(state: GameState, playerId: string): ActionResult {
  const round = state.rounds[state.currentRoundIndex];

  if (!round || round.currentPhase !== 'PLAY') {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.WRONG_PHASE,
    };
  }

  if (state.currentPlayerId !== playerId) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.NOT_YOUR_TURN,
    };
  }

  const player = state.players.find((p) => p.playerId === playerId)!;

  // Verify player has no legal moves
  const legalMoves = getLegalMoves(player, round, state.config, true);
  if (legalMoves.length > 0 && !legalMoves[0].canGlitch) {
    return {
      success: false,
      state,
      events: [],
      error: ValidationError.LEGAL_MOVES_EXIST,
    };
  }

  // Trigger glitch - round ends immediately
  const updatedRound = {
    ...round,
    currentPhase: 'SCORING' as const,
    glitchOccurred: true,
    glitchCauserId: playerId,
  };

  // Score round (current trick has no winner)
  const scores = calculateRoundScores(
    state.turnOrder,
    updatedRound.tricksWon,
    updatedRound.forecasts,
    playerId,
    updatedRound.gridMarkers
  );

  const finalRound = {
    ...updatedRound,
    scores,
  };

  // Update cumulative scores
  const newCumulativeScores = { ...state.cumulativeScores };
  for (const score of scores) {
    newCumulativeScores[score.playerId] += score.totalPoints;
  }

  const newRounds = state.rounds.map((r, i) =>
    i === state.currentRoundIndex ? finalRound : r
  );

  return {
    success: true,
    state: {
      ...state,
      rounds: newRounds,
      phase: 'SCORING',
      currentPlayerId: null,
      cumulativeScores: newCumulativeScores,
    },
    events: [
      {
        type: 'GLITCH_TRIGGERED',
        data: { playerId, roundIndex: round.roundIndex },
        timestamp: Date.now(),
      },
      {
        type: 'ROUND_COMPLETE',
        data: { roundIndex: round.roundIndex, scores },
        timestamp: Date.now(),
      },
    ],
  };
}

/**
 * Main reducer function
 */
export function applyAction(
  state: GameState,
  action: GameAction
): ActionResult {
  switch (action.type) {
    case 'SETUP_GAME':
      const newState = createInitialState(action.playerNames, action.seed);
      return {
        success: true,
        state: newState,
        events: [
          {
            type: 'GAME_SETUP',
            data: { playerCount: action.playerNames.length },
            timestamp: Date.now(),
          },
        ],
      };

    case 'START_ROUND':
      const roundState = startRound(state, action.seed || Date.now());
      return {
        success: true,
        state: roundState,
        events: [
          {
            type: 'ROUND_STARTED',
            data: { roundIndex: roundState.currentRoundIndex },
            timestamp: Date.now(),
          },
        ],
      };

    case 'SET_ASIDE':
      return handleSetAside(state, action.playerId, action.cardRank);

    case 'SET_FORECAST':
      return handleForecast(state, action.playerId, action.forecast);

    case 'PLAY_CARD':
      return handlePlayCard(
        state,
        action.playerId,
        action.cardRank,
        action.declaredBand
      );

    case 'TRIGGER_GLITCH':
      return handleGlitch(state, action.playerId);

    case 'END_ROUND':
      // Move to next round or game over
      if (state.currentRoundIndex + 1 >= state.config.roundCount) {
        return {
          success: true,
          state: { ...state, phase: 'GAME_OVER' },
          events: [
            {
              type: 'GAME_OVER',
              data: { finalScores: state.cumulativeScores },
              timestamp: Date.now(),
            },
          ],
        };
      }
      return {
        success: true,
        state: { ...state, phase: 'SETUP' },
        events: [],
      };

    case 'END_GAME':
      return {
        success: true,
        state: { ...state, phase: 'GAME_OVER' },
        events: [
          {
            type: 'GAME_ENDED',
            data: {},
            timestamp: Date.now(),
          },
        ],
      };

    default:
      return {
        success: false,
        state,
        events: [],
        error: 'Unknown action type',
      };
  }
}
