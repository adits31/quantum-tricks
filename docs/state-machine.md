# State Machine Documentation

This document describes the game's state machine: all possible states, transitions, events, and invariants.

## Overview

The game follows a strict state machine with deterministic transitions. Each action either succeeds (advancing state) or fails (returning error).

## High-Level States

```
[SETUP] → [LOBBY] → [IN_GAME] → [ENDED]
                        ↓
                   [GAME_OVER]
```

### State Descriptions

| State | Description | Duration |
|-------|-------------|----------|
| **SETUP** | Initial state, game not created | Transient |
| **LOBBY** | Players joining, waiting to start | Variable |
| **IN_GAME** | Active gameplay | 5-15 minutes |
| **GAME_OVER** | All rounds complete | Display only |
| **ENDED** | Room closed or reset | Terminal |

## Room Status Machine

```mermaid
stateDiagram-v2
    [*] --> LOBBY : createRoom()
    LOBBY --> IN_GAME : startGame()
    IN_GAME --> LOBBY : endGame()
    IN_GAME --> ENDED : serverRestart()
    LOBBY --> [*] : deleteRoom()
    ENDED --> [*] : cleanup()
```

### Room Transitions

| From | Event | To | Condition |
|------|-------|-----|-----------|
| — | `createRoom` | LOBBY | Always |
| LOBBY | `startGame` | IN_GAME | 3-5 players, host action |
| IN_GAME | `endGame` | LOBBY | Any player can trigger |
| IN_GAME | `serverRestart` | ENDED | Server restarts |
| LOBBY/ENDED | `deleteRoom` | — | Room empty or old |

## Game Phase Machine

Within IN_GAME, the game goes through phases:

```mermaid
stateDiagram-v2
    [*] --> SET_ASIDE : startRound()
    SET_ASIDE --> FORECAST : allSetAside()
    FORECAST --> PLAY : allForecast()
    PLAY --> PLAY : playCard()
    PLAY --> SCORING : roundComplete() or glitch()
    SCORING --> SET_ASIDE : startNextRound()
    SCORING --> GAME_OVER : allRoundsComplete()
    GAME_OVER --> [*]
```

### Phase Descriptions

| Phase | Description | Player Actions |
|-------|-------------|----------------|
| **SET_ASIDE** | Each player chooses 1 card to discard | `setAside(cardRank)` |
| **FORECAST** | Predict tricks won (turn order) | `setForecast(value)` |
| **PLAY** | Play cards in tricks | `playCard(rank, band)` |
| **SCORING** | Calculate and display scores | None (automatic) |

## Detailed State Transitions

### 1. Room Creation

```
Trigger: Client sends 'room:join' with new roomKey
Preconditions: None
Actions:
  1. Generate playerId
  2. Create room in DB (status: LOBBY)
  3. Add player to room
  4. Assign host (first player)
  5. Broadcast lobby state
Postconditions:
  - Room exists
  - Player is in room
  - Player is host
```

### 2. Player Join

```
Trigger: Client sends 'room:join' with existing roomKey
Preconditions:
  - Room exists
  - Room status == LOBBY
  - Room has < 5 players
Actions:
  1. Generate playerId
  2. Add player to room (next seat index)
  3. Broadcast lobby state to all players
Postconditions:
  - Player is in room
  - All players notified
Failure cases:
  - Room in IN_GAME → error: ROOM_IN_GAME
  - Room full → error: ROOM_FULL
```

### 3. Start Game

```
Trigger: Host sends 'game:start'
Preconditions:
  - Room status == LOBBY
  - 3 ≤ players ≤ 5
  - Requester is host
Actions:
  1. Update room status to IN_GAME
  2. Create game state via engine
  3. Deal cards, initialize round
  4. Save game state to DB
  5. Broadcast game state to all players
Postconditions:
  - Room status == IN_GAME
  - Game phase == SET_ASIDE
  - Each player has N cards (10 for 3-4p, 9 for 5p)
  - All locks available
```

### 4. Set Aside

```
Trigger: Player sends 'game:setAside' with cardRank
Preconditions:
  - Game phase == SET_ASIDE
  - Player hasn't already set aside
  - Card exists in player's hand
Actions:
  1. Remove card from hand
  2. Record in setAsideCards
  3. Save state to DB
  4. If all players set aside:
     - Transition to FORECAST phase
     - Set currentPlayerId to startPlayerId
  5. Broadcast state to all players
Postconditions:
  - Player has N-1 cards
  - If all set aside: phase == FORECAST
```

### 5. Forecast

```
Trigger: Player sends 'game:setForecast' with value
Preconditions:
  - Game phase == FORECAST
  - Current player's turn
  - Forecast not already set
  - Value in allowedOptions (3p: [1,3,4], 4-5p: [1,2,3])
Actions:
  1. Record forecast
  2. Advance to next player
  3. Save state to DB
  4. If all players forecast:
     - Transition to PLAY phase
     - Set currentPlayerId to startPlayerId
  5. Broadcast state to all players
Postconditions:
  - Forecast recorded
  - If all forecast: phase == PLAY
```

### 6. Play Card

```
Trigger: Player sends 'game:play' with cardRank, band
Preconditions:
  - Game phase == PLAY
  - Current player's turn
  - Card in hand
  - (band, rank) cell not occupied on grid
  - Player has lock for band
  - Trump lead rules satisfied
Actions:
  1. Remove card from hand
  2. Add to currentTrick plays
  3. Place marker on grid
  4. If off-band, remove led-band lock
  5. If trick complete:
     a. Determine winner
     b. Increment tricksWon
     c. Move to completedTricks
     d. If round complete:
        - Calculate scores
        - Transition to SCORING
     e. Else:
        - Start new trick
        - Winner leads
  6. Else:
     - Next player's turn
  7. Check if next player can move:
     - If no legal moves: trigger glitch
  8. Save state to DB
  9. Broadcast state to all players
Postconditions:
  - Card played, marker on grid
  - Trick advances or completes
  - Turn advances or scoring triggered
```

### 7. Glitch

```
Trigger: Player has no legal moves
Preconditions:
  - Game phase == PLAY
  - Current player's turn
  - No legal moves available (verified by engine)
Actions:
  1. Mark glitchOccurred = true
  2. Record glitchCauserId
  3. Current trick has no winner
  4. Markers already placed in current trick STAY on grid
  5. Calculate scores (glitch causer gets negative)
  6. Transition to SCORING
  7. Save state to DB
  8. Broadcast state to all players
Postconditions:
  - Phase == SCORING
  - Glitch causer identified
  - Round ends early
```

### 8. Scoring & Next Round

```
Trigger: Automatic after round completes
Preconditions:
  - Game phase == SCORING
Actions:
  1. Display scores for N seconds
  2. If more rounds remaining:
     a. Increment currentRoundIndex
     b. Rotate startPlayerId
     c. Start new round (back to SET_ASIDE)
  3. Else:
     - Transition to GAME_OVER
  4. Save state to DB
  5. Broadcast state to all players
Postconditions:
  - If not last round: new round started
  - If last round: game over, winner determined
```

### 9. End Game

```
Trigger: Any player sends 'game:end'
Preconditions:
  - Room status == IN_GAME
Actions:
  1. Delete game state
  2. Update room status to LOBBY
  3. Reset all player hands/locks
  4. Save to DB
  5. Broadcast lobby state to all players
Postconditions:
  - Room status == LOBBY
  - Players still in room
  - Can start new game
```

## Invariants

These properties MUST hold at all times:

### Room Invariants

1. **Unique room keys**: No two rooms have the same roomKey
2. **Valid player count**: 0 ≤ players ≤ 5
3. **Host exists**: If players > 0, hostPlayerId is valid
4. **Seat indices**: Unique and sequential (0, 1, 2, ...)
5. **Status consistency**: Room status matches game state

### Game Invariants

1. **Grid uniqueness**: No two markers at same (band, rank)
2. **Card conservation**: Total cards = deck size
3. **Hand sizes**: All players have same hand size (±1 during play)
4. **Lock monotonicity**: Locks only decrease within a round
5. **Turn order**: currentPlayerId always in turnOrder
6. **Phase progression**: Phases advance in order, never backward (except new round)
7. **Trick completion**: Completed tricks have all players' cards
8. **Score sum**: Sum of tricksWon == completed tricks count

### Round Invariants

1. **Set-aside once**: Each player sets aside max 1 card
2. **Forecast once**: Each player forecasts exactly once
3. **Turn taking**: Only currentPlayerId can play
4. **Grid growth**: gridMarkers only grows (never shrinks)
5. **Glitch finality**: After glitch, no more plays in that round

## State Validation

### Pre-Action Validation

Before applying any action, check:

```typescript
function validateAction(state: GameState, action: GameAction): ValidationError | null {
  // Phase check
  if (action.requiresPhase && state.phase !== action.requiresPhase) {
    return ValidationError.WRONG_PHASE;
  }

  // Turn check
  if (action.requiresTurn && state.currentPlayerId !== action.playerId) {
    return ValidationError.NOT_YOUR_TURN;
  }

  // Player existence
  if (!state.players.find(p => p.playerId === action.playerId)) {
    return ValidationError.INVALID_PLAYER;
  }

  // ... more checks

  return null; // Valid
}
```

### Post-Action Validation

After applying action, assert invariants:

```typescript
function assertInvariants(state: GameState): void {
  // Check grid uniqueness
  const gridCells = new Set();
  for (const marker of state.rounds[currentRound].gridMarkers) {
    const key = `${marker.band}:${marker.rank}`;
    if (gridCells.has(key)) {
      throw new Error(`Duplicate marker at ${key}`);
    }
    gridCells.add(key);
  }

  // Check player count
  if (state.players.length < 3 || state.players.length > 5) {
    throw new Error(`Invalid player count: ${state.players.length}`);
  }

  // ... more assertions
}
```

## Event Log

Each action generates events for history/debugging:

```typescript
interface GameEvent {
  type: string;
  data: any;
  timestamp: number;
}

// Examples:
{ type: 'GAME_SETUP', data: { playerCount: 3 }, timestamp: 1234567890 }
{ type: 'ROUND_STARTED', data: { roundIndex: 0 }, timestamp: 1234567891 }
{ type: 'CARD_PLAYED', data: { playerId: 'p1', cardRank: 5, declaredBand: 'Azure' }, timestamp: 1234567892 }
{ type: 'TRICK_COMPLETE', data: { winnerId: 'p2', trickIndex: 0 }, timestamp: 1234567893 }
{ type: 'GLITCH_TRIGGERED', data: { playerId: 'p3', roundIndex: 0 }, timestamp: 1234567894 }
{ type: 'ROUND_COMPLETE', data: { roundIndex: 0, scores: [...] }, timestamp: 1234567895 }
```

Events can be used for:
- **Replay**: Reconstruct game from events
- **Debugging**: Trace exact sequence of actions
- **Analytics**: Understand player behavior
- **Audit**: Verify game integrity

## Error States

### Recoverable Errors

Client can retry after fixing:

- `WRONG_PHASE`: Wait for correct phase
- `NOT_YOUR_TURN`: Wait for your turn
- `CARD_NOT_IN_HAND`: Select different card
- `GRID_OCCUPIED`: Select different band
- `LOCK_MISSING`: Select different band
- `TRUMP_LOCKED`: Select different card/band

### Fatal Errors

Require game restart:

- `INVALID_PLAYER`: Player not in room
- `CORRUPTED_STATE`: State inconsistency detected
- `DATABASE_ERROR`: Can't persist state

## State Persistence

### Save Points

State is saved after EVERY successful action:

```
Action → Validate → Apply → Save → Broadcast
```

This ensures:
- **Crash recovery**: State is always consistent
- **Audit trail**: Full history in DB
- **No rollbacks**: Each action is atomic

### Load on Restart

```
Server starts → Load rooms from DB
              → Mark IN_GAME rooms as ENDED
              → Load LOBBY rooms normally
```

## Concurrency

### Turn-Based Concurrency

Only one player can act at a time (currentPlayerId), so no race conditions.

### Exceptions

- **SET_ASIDE phase**: All players act simultaneously
  - Safe because actions are independent (no shared state)
- **Room join**: Multiple players can join concurrently
  - Safe because seat indices are assigned sequentially

## Testing State Transitions

### Unit Tests

```typescript
it('should transition SET_ASIDE → FORECAST when all players set aside', () => {
  let state = setupGame(['A', 'B', 'C']);

  // All players set aside
  for (const player of state.players) {
    state = applyAction(state, {
      type: 'SET_ASIDE',
      playerId: player.playerId,
      cardRank: player.hand[0].rank,
    }).state;
  }

  expect(state.phase).toBe('FORECAST');
  expect(state.currentPlayerId).toBe(state.rounds[0].startPlayerId);
});
```

### Property Tests

```typescript
it('should never violate invariants', () => {
  // Play 100 random games
  for (let i = 0; i < 100; i++) {
    const state = playRandomValidGame(i, 3);

    // Assert all invariants
    assertInvariants(state);
  }
});
```

## Summary

The state machine provides:

✅ **Deterministic flow**: Clear state progression
✅ **Validation at every step**: Pre and post-action checks
✅ **Invariants enforced**: Illegal states impossible
✅ **Event logging**: Full audit trail
✅ **Recovery**: Persistent state after every action
✅ **Testable**: Property tests verify all paths

Understanding this state machine is key to understanding the entire system. Every action follows these rules.
