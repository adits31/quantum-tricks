/**
 * Zod schemas for socket payloads and validation
 */

import { z } from 'zod';

// Enum schemas
export const BandSchema = z.enum(['Azure', 'Lime', 'Amber', 'Crimson']);
export const PhaseSchema = z.enum(['SETUP', 'SET_ASIDE', 'FORECAST', 'PLAY', 'SCORING', 'GAME_OVER']);
export const RoomStatusSchema = z.enum(['LOBBY', 'IN_GAME', 'ENDED']);

// Basic types
export const PlayerSchema = z.object({
  playerId: z.string(),
  name: z.string(),
  seatIndex: z.number(),
  isReady: z.boolean().optional(),
});

export const CardSchema = z.object({
  rank: z.number().min(1).max(9),
});

export const GridMarkerSchema = z.object({
  playerId: z.string(),
  band: BandSchema,
  rank: z.number(),
});

export const PlaySchema = z.object({
  playerId: z.string(),
  cardRank: z.number(),
  declaredBand: BandSchema,
});

export const TrickStateSchema = z.object({
  trickIndex: z.number(),
  ledBand: BandSchema.nullable(),
  plays: z.array(PlaySchema),
  winnerId: z.string().nullable(),
});

export const RoundScoreSchema = z.object({
  playerId: z.string(),
  tricksWon: z.number(),
  forecast: z.number(),
  isGlitchCauser: z.boolean(),
  clusterSize: z.number(),
  basePoints: z.number(),
  bonusPoints: z.number(),
  totalPoints: z.number(),
});

// Client -> Server events
export const RoomJoinSchema = z.object({
  roomKey: z.string().min(1).max(20),
  displayName: z.string().min(1).max(30),
  sessionId: z.string().optional(),
});

export const RoomLeaveSchema = z.object({});

export const GameStartSchema = z.object({});

export const GameSetAsideSchema = z.object({
  cardRank: z.number().min(1).max(9),
});

export const GameSetForecastSchema = z.object({
  value: z.number().min(0).max(10),
});

export const GamePlaySchema = z.object({
  cardRank: z.number().min(1).max(9),
  band: BandSchema,
});

export const GameEndSchema = z.object({});

// Server -> Client events
export const LobbyStateSchema = z.object({
  roomKey: z.string(),
  players: z.array(PlayerSchema),
  hostPlayerId: z.string(),
  canStart: z.boolean(),
});

export const GameStateUpdateSchema = z.object({
  phase: PhaseSchema,
  currentPlayerId: z.string().nullable(),
  currentRoundIndex: z.number(),
  roundCount: z.number(),

  // Current player's hand
  hand: z.array(CardSchema).optional(),

  // Current player's locks
  locks: z.object({
    Azure: z.boolean(),
    Lime: z.boolean(),
    Amber: z.boolean(),
    Crimson: z.boolean(),
  }).optional(),

  // Public state
  players: z.array(
    z.object({
      playerId: z.string(),
      name: z.string(),
      seatIndex: z.number(),
      handSize: z.number(),
      locks: z.object({
        Azure: z.boolean(),
        Lime: z.boolean(),
        Amber: z.boolean(),
        Crimson: z.boolean(),
      }),
    })
  ),

  // Round state (if in game)
  round: z.object({
    roundIndex: z.number(),
    startPlayerId: z.string(),
    currentPhase: z.enum(['SET_ASIDE', 'FORECAST', 'PLAY', 'SCORING']),

    setAsideComplete: z.boolean(),
    forecastsComplete: z.boolean(),

    forecasts: z.record(z.string(), z.number()),
    tricksWon: z.record(z.string(), z.number()),

    currentTrick: TrickStateSchema,
    completedTricks: z.array(TrickStateSchema),

    gridMarkers: z.array(GridMarkerSchema),

    glitchOccurred: z.boolean(),
    glitchCauserId: z.string().nullable(),

    scores: z.array(RoundScoreSchema).optional(),
  }).optional(),

  cumulativeScores: z.record(z.string(), z.number()),

  // Legal moves for current player (if it's their turn)
  legalMoves: z.array(
    z.object({
      cardRank: z.number(),
      legalBands: z.array(BandSchema),
      canGlitch: z.boolean(),
    })
  ).optional(),
});

export const ActionErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.any().optional(),
});

export const EventMessageSchema = z.object({
  type: z.string(),
  message: z.string(),
  data: z.any().optional(),
});

// Combined state update
export const StateUpdateSchema = z.object({
  room: z.object({
    roomKey: z.string(),
    status: RoomStatusSchema,
  }),
  myPlayerId: z.string().optional(),
  lobby: LobbyStateSchema.optional(),
  game: GameStateUpdateSchema.optional(),
  lastEvent: EventMessageSchema.optional(),
});

// Type exports
export type RoomJoin = z.infer<typeof RoomJoinSchema>;
export type RoomLeave = z.infer<typeof RoomLeaveSchema>;
export type GameStart = z.infer<typeof GameStartSchema>;
export type GameSetAside = z.infer<typeof GameSetAsideSchema>;
export type GameSetForecast = z.infer<typeof GameSetForecastSchema>;
export type GamePlay = z.infer<typeof GamePlaySchema>;
export type GameEnd = z.infer<typeof GameEndSchema>;

export type LobbyState = z.infer<typeof LobbyStateSchema>;
export type GameStateUpdate = z.infer<typeof GameStateUpdateSchema>;
export type ActionError = z.infer<typeof ActionErrorSchema>;
export type EventMessage = z.infer<typeof EventMessageSchema>;
export type StateUpdate = z.infer<typeof StateUpdateSchema>;

export type Band = z.infer<typeof BandSchema>;
export type Phase = z.infer<typeof PhaseSchema>;
export type RoomStatus = z.infer<typeof RoomStatusSchema>;
