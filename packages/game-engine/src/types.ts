/**
 * Core types for the quantum trick-taking game engine
 */

// Game bands (colors/suits declared when playing)
export type Band = 'Azure' | 'Lime' | 'Amber' | 'Crimson';
export const ALL_BANDS: Band[] = ['Azure', 'Lime', 'Amber', 'Crimson'];
export const TRUMP_BAND: Band = 'Crimson';

// Card rank (only ranks exist on cards, not suits)
export type CardRank = number; // 1-9 depending on player count

// Grid cell coordinates
export interface GridCell {
  band: Band;
  rank: CardRank;
}

// Grid marker (player occupying a cell)
export interface GridMarker {
  playerId: string;
  band: Band;
  rank: CardRank;
}

// Player locks (one per band, removed when used off-band)
export interface PlayerLocks {
  Azure: boolean;
  Lime: boolean;
  Amber: boolean;
  Crimson: boolean;
}

// Card in hand or played
export interface Card {
  rank: CardRank;
}

// Play made in a trick
export interface Play {
  playerId: string;
  cardRank: CardRank;
  declaredBand: Band;
}

// Trick state
export interface TrickState {
  trickIndex: number;
  ledBand: Band | null; // null if no plays yet
  plays: Play[];
  winnerId: string | null; // null if incomplete or glitch
}

// Round scoring breakdown
export interface RoundScore {
  playerId: string;
  tricksWon: number;
  forecast: number;
  isGlitchCauser: boolean;
  clusterSize: number; // 0 if forecast miss or glitch causer
  basePoints: number; // tricksWon or -tricksWon if glitch
  bonusPoints: number; // clusterSize if exact forecast
  totalPoints: number;
}

// Round state
export interface RoundState {
  roundIndex: number;
  startPlayerId: string;
  currentPhase: 'SET_ASIDE' | 'FORECAST' | 'PLAY' | 'SCORING';

  // Set-aside phase
  setAsideCards: Record<string, CardRank>; // playerId -> rank

  // Forecast phase
  forecasts: Record<string, number>; // playerId -> forecast value

  // Play phase
  currentTrickIndex: number;
  currentTrick: TrickState;
  completedTricks: TrickState[];
  tricksWon: Record<string, number>; // playerId -> count

  // Grid state
  gridMarkers: GridMarker[];

  // Glitch state
  glitchOccurred: boolean;
  glitchCauserId: string | null;

  // Scoring
  scores: RoundScore[];
}

// Player state
export interface PlayerState {
  playerId: string;
  name: string;
  seatIndex: number;
  hand: Card[];
  locks: PlayerLocks;
  isActive: boolean; // false if eliminated (shouldn't happen in this game)
}

// Game configuration
export interface GameConfig {
  playerCount: number;
  minRank: number;
  maxRank: number;
  copiesPerRank: number;
  cardsPerPlayer: number;
  roundCount: number;
  forecastOptions: number[];
}

// Full game state
export interface GameState {
  gameId: string;
  config: GameConfig;
  players: PlayerState[];
  turnOrder: string[]; // player IDs in seat order

  currentRoundIndex: number;
  rounds: RoundState[];

  cumulativeScores: Record<string, number>; // playerId -> total score

  currentPlayerId: string | null; // whose turn it is
  phase: 'SETUP' | 'SET_ASIDE' | 'FORECAST' | 'PLAY' | 'SCORING' | 'GAME_OVER';

  lastError: string | null;
}

// Action types
export type GameAction =
  | { type: 'SETUP_GAME'; playerNames: string[]; seed?: number }
  | { type: 'START_ROUND'; seed?: number }
  | { type: 'SET_ASIDE'; playerId: string; cardRank: CardRank }
  | { type: 'SET_FORECAST'; playerId: string; forecast: number }
  | { type: 'PLAY_CARD'; playerId: string; cardRank: CardRank; declaredBand: Band }
  | { type: 'TRIGGER_GLITCH'; playerId: string }
  | { type: 'END_ROUND' }
  | { type: 'END_GAME' };

// Event emitted after an action
export interface GameEvent {
  type: string;
  data: any;
  timestamp: number;
}

// Result of applying an action
export interface ActionResult {
  success: boolean;
  state: GameState;
  events: GameEvent[];
  error?: string;
}

// Legal move for a player
export interface LegalMove {
  cardRank: CardRank;
  legalBands: Band[];
  canGlitch: boolean;
}

// Validation error codes
export enum ValidationError {
  INVALID_PLAYER = 'INVALID_PLAYER',
  WRONG_PHASE = 'WRONG_PHASE',
  NOT_YOUR_TURN = 'NOT_YOUR_TURN',
  CARD_NOT_IN_HAND = 'CARD_NOT_IN_HAND',
  GRID_OCCUPIED = 'GRID_OCCUPIED',
  LOCK_MISSING = 'LOCK_MISSING',
  TRUMP_LOCKED = 'TRUMP_LOCKED',
  INVALID_FORECAST = 'INVALID_FORECAST',
  ALREADY_SET_ASIDE = 'ALREADY_SET_ASIDE',
  ALREADY_FORECAST = 'ALREADY_FORECAST',
  LEGAL_MOVES_EXIST = 'LEGAL_MOVES_EXIST',
}
