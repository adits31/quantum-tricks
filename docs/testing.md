# Testing Documentation

This document describes the testing philosophy, strategy, and practices for Quantum Tricks. Testing is a **first-class concern**—the game engine ships with rigorous tests as a primary deliverable.

## Testing Philosophy

### Core Principles

1. **High confidence**: Tests give us confidence that rules are correct
2. **Regression prevention**: Changes don't break existing behavior
3. **Determinism**: Same inputs always produce same outputs
4. **Documentation**: Tests serve as executable specifications
5. **Fast feedback**: Tests run quickly (< 10s for full suite)

### Test Pyramid

```
        /\
       /  \
      / E2E \         < 5% (manual, slow)
     /--------\
    /Integration\     < 15% (game flow tests)
   /--------------\
  /   Unit Tests   \  > 80% (fast, focused)
 /------------------\
```

Most tests are **unit tests** because:
- **Fast**: Run in milliseconds
- **Focused**: Test one thing at a time
- **Easy to debug**: Failures pinpoint exact issue
- **High coverage**: Test edge cases exhaustively

## Test Structure

### Game Engine Tests

Located in `packages/game-engine/test/`:

```
test/
├── config.test.ts          # Deck construction
├── rules.test.ts           # Move validation
├── rules-edge-cases.test.ts
├── cluster.test.ts         # Scoring algorithm
├── scoring.test.ts
├── reducer.test.ts         # State transitions
├── reducer-edge-cases.test.ts
├── property.test.ts        # Randomized invariant tests
└── golden.test.ts          # Determinism tests
```

### Test Framework

**Vitest**: Fast, modern test runner

```bash
# Run all tests
pnpm test

# Run with coverage
pnpm test:coverage

# Watch mode
pnpm --filter game-engine test:watch

# Run specific file
pnpm --filter game-engine test config.test.ts
```

## Test Categories

### 1. Unit Tests

Test individual functions in isolation.

#### Example: Deck Construction

```typescript
describe('createDeck', () => {
  it('should create correct deck for 3 players', () => {
    const config = getGameConfig(3);
    const deck = createDeck(config);

    // 6 ranks × 5 copies = 30 cards
    expect(deck).toHaveLength(30);

    // Verify rank distribution
    for (let rank = 1; rank <= 6; rank++) {
      const count = deck.filter((c) => c.rank === rank).length;
      expect(count).toBe(5);
    }

    // No cards above rank 6
    expect(deck.every((c) => c.rank >= 1 && c.rank <= 6)).toBe(true);
  });

  it('should create correct deck for 4 players', () => {
    const config = getGameConfig(4);
    const deck = createDeck(config);

    // 8 ranks × 5 copies = 40 cards
    expect(deck).toHaveLength(40);

    // No rank 9 cards
    expect(deck.every((c) => c.rank !== 9)).toBe(true);
  });
});
```

#### Example: Rule Validation

```typescript
describe('validatePlay', () => {
  it('should reject card not in hand', () => {
    const state = createMockState();
    const result = validatePlay('p1', 99, 'Azure', state);

    expect(result.valid).toBe(false);
    expect(result.error).toBe(ValidationError.CARD_NOT_IN_HAND);
  });

  it('should reject occupied grid cell', () => {
    const state = createMockState();
    state.rounds[0].gridMarkers.push({
      playerId: 'p2',
      band: 'Azure',
      rank: 1,
    });

    const result = validatePlay('p1', 1, 'Azure', state);

    expect(result.valid).toBe(false);
    expect(result.error).toBe(ValidationError.GRID_OCCUPIED);
  });

  it('should allow valid play', () => {
    const state = createMockState();
    const result = validatePlay('p1', 1, 'Azure', state);

    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });
});
```

### 2. Integration Tests

Test complete game flows.

#### Example: Full Round

```typescript
describe('Full Round Flow', () => {
  it('should complete full round and score', () => {
    const seed = 12345;
    let state = setupGame(['Alice', 'Bob', 'Carol'], seed);

    // Set aside phase
    for (const player of state.players) {
      state = applyAction(state, {
        type: 'SET_ASIDE',
        playerId: player.playerId,
        cardRank: player.hand[0].rank,
      }).state;
    }

    expect(state.phase).toBe('FORECAST');

    // Forecast phase
    while (state.phase === 'FORECAST') {
      const playerId = state.currentPlayerId!;
      state = applyAction(state, {
        type: 'SET_FORECAST',
        playerId,
        forecast: 1,
      }).state;
    }

    expect(state.phase).toBe('PLAY');

    // Play until round ends
    while (state.phase === 'PLAY') {
      const playerId = state.currentPlayerId!;
      const player = state.players.find((p) => p.playerId === playerId)!;

      // Find legal move
      let played = false;
      for (const card of player.hand) {
        for (const band of ['Azure', 'Lime', 'Amber', 'Crimson'] as const) {
          const result = applyAction(state, {
            type: 'PLAY_CARD',
            playerId,
            cardRank: card.rank,
            declaredBand: band,
          });

          if (result.success) {
            state = result.state;
            played = true;
            break;
          }
        }
        if (played) break;
      }

      if (!played) {
        // Trigger glitch
        state = applyAction(state, {
          type: 'TRIGGER_GLITCH',
          playerId,
        }).state;
        break;
      }
    }

    expect(state.phase).toBe('SCORING');
    expect(state.rounds[0].scores).toHaveLength(3);
  });
});
```

### 3. Property Tests

Test invariants hold across random inputs.

#### Example: Grid Uniqueness

```typescript
describe('Property Tests', () => {
  const seeds = [123, 456, 789, 1011, 1213];

  seeds.forEach((seed) => {
    it(`should maintain grid uniqueness with seed ${seed}`, () => {
      const state = playRandomValidGame(seed, 3);
      const round = state.rounds[0];

      // No duplicate markers on grid
      const gridCells = new Set<string>();
      for (const marker of round.gridMarkers) {
        const key = `${marker.band}:${marker.rank}`;
        expect(gridCells.has(key), `Duplicate at ${key}`).toBe(false);
        gridCells.add(key);
      }
    });
  });

  it('should never exceed player card limits', () => {
    for (let i = 0; i < 50; i++) {
      const state = playRandomValidGame(i, 4);

      state.players.forEach((player) => {
        expect(player.hand.length).toBeLessThanOrEqual(10);
        expect(player.hand.length).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('should conserve total cards in system', () => {
    const state = playRandomValidGame(999, 5);
    const round = state.rounds[0];

    const cardsInHands = state.players.reduce(
      (sum, p) => sum + p.hand.length,
      0
    );
    const cardsSetAside = Object.keys(round.setAsideCards).length;
    const cardsPlayed = round.gridMarkers.length;

    const totalCards = cardsInHands + cardsSetAside + cardsPlayed;

    // 5 players × 9 cards = 45
    expect(totalCards).toBe(45);
  });
});
```

### 4. Golden Tests

Verify deterministic outcomes.

#### Example: Deterministic Shuffle

```typescript
describe('Golden Tests', () => {
  it('should produce expected hand for seed 12345', () => {
    const seed = 12345;
    const state = setupGame(['Alice', 'Bob', 'Carol'], seed);

    const player0Hand = state.players[0].hand
      .map((c) => c.rank)
      .sort((a, b) => a - b);

    // This will create a snapshot file the first time
    expect(player0Hand).toMatchSnapshot();
  });

  it('should produce identical results for same seed', () => {
    const seed = 42;
    const state1 = playFullRound(seed, 4);
    const state2 = playFullRound(seed, 4);

    expect(state1.rounds[0].scores).toEqual(state2.rounds[0].scores);
    expect(state1.cumulativeScores).toEqual(state2.cumulativeScores);
  });

  it('should produce different results for different seeds', () => {
    const state1 = playFullRound(100, 3);
    const state2 = playFullRound(200, 3);

    // Very unlikely to be identical
    const same =
      JSON.stringify(state1.rounds[0].scores) ===
      JSON.stringify(state2.rounds[0].scores);

    expect(same).toBe(false);
  });
});
```

## Coverage Requirements

### Enforced Thresholds

```typescript
// vitest.config.ts
coverage: {
  lines: 95,
  functions: 95,
  branches: 90,
  statements: 95,
  thresholds: {
    autoUpdate: false // Don't auto-lower thresholds
  }
}
```

### Current Coverage

```
File        | % Stmts | % Branch | % Funcs | % Lines
------------|---------|----------|---------|----------
All files   |   96.19 |    97.16 |     100 |   96.19
cluster.ts  |     100 |      100 |     100 |     100
config.ts   |    97.9 |    92.85 |     100 |    97.9
reducer.ts  |   93.66 |    98.11 |     100 |   93.66
rules.ts    |   97.01 |    96.15 |     100 |   97.01
scoring.ts  |     100 |      100 |     100 |     100
types.ts    |     100 |      100 |     100 |     100
```

✅ **All thresholds met**

### Uncovered Code

Small amount of uncovered code is acceptable if:

1. **Error handling for impossible cases**:
   ```typescript
   // This should never happen if validation is correct
   if (!player) {
     throw new Error('Player not found'); // Uncovered
   }
   ```

2. **Defensive programming**:
   ```typescript
   // Safeguard against future bugs
   default:
     console.error('Unknown action type'); // Uncovered
     return state;
   ```

Document exceptions in code comments.

## Test Helpers

### Setup Functions

```typescript
// Create mock game state
function createMockState(): GameState {
  const config = getGameConfig(3);
  const players = [
    { playerId: 'p1', hand: [{ rank: 1 }], locks: { ... } },
    { playerId: 'p2', hand: [{ rank: 2 }], locks: { ... } },
    { playerId: 'p3', hand: [{ rank: 3 }], locks: { ... } },
  ];

  return {
    gameId: 'test',
    config,
    players,
    // ... rest of state
  };
}

// Play random valid game
function playRandomValidGame(seed: number, playerCount: 3 | 4 | 5): GameState {
  const random = createSeededRandom(seed);
  // ... implementation
}
```

### Assertions

```typescript
// Assert invariants
function assertInvariants(state: GameState): void {
  // Grid uniqueness
  const gridCells = new Set();
  for (const marker of state.rounds[0].gridMarkers) {
    const key = `${marker.band}:${marker.rank}`;
    expect(gridCells.has(key)).toBe(false);
    gridCells.add(key);
  }

  // Player count
  expect(state.players.length).toBeGreaterThanOrEqual(3);
  expect(state.players.length).toBeLessThanOrEqual(5);

  // ... more checks
}
```

## Running Tests

### Commands

```bash
# Run all tests
pnpm test

# Run with coverage
pnpm test:coverage

# Watch mode (re-run on file change)
pnpm --filter game-engine test:watch

# Run specific test file
pnpm --filter game-engine test reducer.test.ts

# Run tests matching pattern
pnpm --filter game-engine test --grep "glitch"

# Update snapshots
pnpm --filter game-engine test -u
```

### CI/CD

```yaml
# .github/workflows/test.yml
name: Test
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm install -g pnpm
      - run: pnpm install
      - run: pnpm test:coverage
      - name: Upload coverage
        uses: codecov/codecov-action@v3
```

Fail the build if coverage drops below thresholds.

## Writing Good Tests

### Test Naming

```typescript
// ✅ Good: Describes behavior
it('should reject card not in hand', () => { ... });

// ❌ Bad: Describes implementation
it('calls validateCard with params', () => { ... });
```

### Arrange-Act-Assert

```typescript
it('should award bonus for exact forecast match', () => {
  // Arrange
  const markers = [
    { playerId: 'p1', band: 'Azure', rank: 1 },
    { playerId: 'p1', band: 'Azure', rank: 2 },
  ];

  // Act
  const score = calculatePlayerRoundScore('p1', 2, 2, false, markers);

  // Assert
  expect(score.bonusPoints).toBe(2);
  expect(score.totalPoints).toBe(4); // 2 base + 2 bonus
});
```

### One Assertion Per Test (Usually)

```typescript
// ✅ Good: Focused
it('should return correct deck size for 3 players', () => {
  const deck = createDeck(getGameConfig(3));
  expect(deck).toHaveLength(30);
});

// ⚠️ Acceptable: Related assertions
it('should create valid deck for 3 players', () => {
  const deck = createDeck(getGameConfig(3));
  expect(deck).toHaveLength(30);
  expect(deck.every(c => c.rank >= 1 && c.rank <= 6)).toBe(true);
});

// ❌ Bad: Testing multiple things
it('should handle all player counts', () => {
  expect(createDeck(getGameConfig(3))).toHaveLength(30);
  expect(createDeck(getGameConfig(4))).toHaveLength(40);
  expect(createDeck(getGameConfig(5))).toHaveLength(45);
});
// Split into 3 separate tests
```

### Test Doubles

Use minimal mocking:

```typescript
// ✅ Good: Real implementations
it('should apply action', () => {
  const state = createInitialState(['A', 'B', 'C'], 123);
  const result = applyAction(state, { type: 'START_ROUND' });
  expect(result.success).toBe(true);
});

// ⚠️ Use sparingly: Mock only external dependencies
const mockDb = {
  save: vi.fn(),
  load: vi.fn(() => mockState),
};
```

Game engine is pure, so mocks are rarely needed.

## Debugging Tests

### Isolate Failing Test

```bash
# Run only one test
pnpm test -t "should reject card not in hand"

# Run one file
pnpm test reducer.test.ts
```

### Inspect State

```typescript
it('should transition correctly', () => {
  const state = setupGame(['A', 'B', 'C'], 123);

  // Log state for debugging
  console.log(JSON.stringify(state, null, 2));

  const result = applyAction(state, { type: 'START_ROUND' });

  // Use debugger
  debugger;

  expect(result.success).toBe(true);
});
```

### Increase Timeout

```typescript
// For slow tests
it('should complete 100 random games', () => {
  // ... test code
}, 30000); // 30 second timeout
```

## Performance

### Test Speed

```bash
$ pnpm test

Test Files  9 passed (9)
     Tests  152 passed (152)
  Duration  362ms
```

**Target**: < 1 second for full suite

### Coverage Speed

```bash
$ pnpm test:coverage

Test Files  9 passed (9)
     Tests  152 passed (152)
  Duration  500ms (with coverage)
```

**Target**: < 2 seconds with coverage

If tests get slow:
1. Profile: `pnpm test --reporter=verbose`
2. Parallelize: Tests run in parallel by default
3. Optimize helpers: Reduce setup complexity

## Continuous Improvement

### Adding Tests

When adding new features:

1. **Write tests first** (TDD)
2. **Ensure coverage** remains > 95%
3. **Add property test** if applicable
4. **Update golden tests** if behavior changes

### Maintaining Tests

- **Review failing tests** immediately
- **Don't skip tests**: Fix or remove them
- **Update snapshots** carefully (review diffs)
- **Refactor tests** alongside code

### Test Smells

Watch out for:

- **Flaky tests**: Sometimes pass, sometimes fail
- **Slow tests**: Take > 1 second
- **Brittle tests**: Break on unrelated changes
- **Unclear tests**: Hard to understand what they test

## Summary

The testing strategy provides:

✅ **High confidence**: 96%+ coverage, 150+ tests
✅ **Fast feedback**: < 1 second test runs
✅ **Determinism**: Golden tests verify consistency
✅ **Regression prevention**: Property tests catch edge cases
✅ **Documentation**: Tests explain behavior
✅ **CI integration**: Automated on every push

Testing is not an afterthought—it's a core deliverable. The engine is only as good as its tests.
