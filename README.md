# Quantum Tricks

A multiplayer browser-based trick-taking card game with quantum mechanics, featuring unique gameplay where cards have no suits until played.

## Features

- **3-5 Players**: Supports 3, 4, or 5 players per game
- **Quantum Mechanics**: Cards have no printed suits - players declare "Bands" (colors) when playing
- **Grid System**: Track which band/rank combinations have been used
- **Lock System**: Players have limited uses of each band
- **Forecast Scoring**: Predict tricks won and earn bonus points from connected grid clusters
- **Glitch Mechanic**: When no legal moves exist, the round ends with penalties

## Tech Stack

- **Monorepo**: pnpm workspaces
- **Game Engine**: Pure TypeScript with comprehensive test coverage
- **Server**: Node.js + Express + Socket.IO + SQLite
- **Client**: React + Vite + TypeScript
- **Shared**: Zod schemas for type-safe socket communication

## Project Structure

```
/apps
  /server      - Backend server with Socket.IO and SQLite persistence
  /web         - React frontend
/packages
  /game-engine - Pure game logic and rules (95%+ test coverage)
  /shared      - Shared types and Zod schemas
/docs          - Comprehensive documentation
```

## Quick Start

### Prerequisites

- Node.js >= 18
- pnpm >= 8

### Installation

```bash
# Install dependencies
pnpm install

# Run tests
pnpm test

# Run with coverage
pnpm test:coverage

# Start development servers
pnpm dev
```

### Development

- **Web app**: http://localhost:5173
- **Server**: http://localhost:3000

## Testing with Multiple Players

### Option 1: Multiple Browser Tabs (Easiest)

1. Open **3-5 tabs** in your browser, all at **http://localhost:5173**
2. In each tab, enter a different player name
3. Use the **same room code** (e.g., "TEST") in all tabs
4. Once 3-5 players have joined, the **host** (first player) can click "Start Game"

### Option 2: Different Browsers

For better visibility, use different browsers:
- Chrome → Player "Alice"
- Firefox → Player "Bob"
- Safari → Player "Carol"

All use the same room code to join the same game.

### Player Management

- **Name-Based Reconnection**: Join with the same name to reconnect to your existing player slot
- **Disconnect Handling**: When a player closes their browser tab, they are automatically removed from the lobby
- **Host Transfer**: If the host leaves, the next player in the room becomes host
- **Real-time Sync**: All players see updates instantly via WebSocket
- **Active Room List**: See all active games on the join screen, with player counts and status

## Game Rules Summary

### Setup
- Each round, players receive cards (rank numbers only)
- Players simultaneously set aside 1 card face-down
- Players forecast how many tricks they'll win (in turn order)

### Gameplay
- Play proceeds in tricks (like traditional trick-taking games)
- When playing a card, declare a **Band** (Azure, Lime, Amber, or Crimson)
- **Grid Rule**: The (Band, Rank) combination must not be occupied on the Grid
- **Lock Rule**: You must have your Lock available for that Band
- **Off-Band Penalty**: If you declare a Band different from the led Band, you lose your Lock for the led Band
- **Trump Rule**: Crimson is trump but can only be led after it's "unlocked" (appears on the Grid) or if you have no other legal moves

### Scoring
- **Base**: +1 point per trick won
- **Forecast Bonus**: If you win exactly your forecast, add the size of your largest connected cluster on the Grid
- **Glitch Penalty**: If you cause a Glitch (no legal moves), score negative points equal to tricks won and no bonus

### Winning
- Play a number of rounds equal to player count
- Highest cumulative score wins

## Testing

The game engine has rigorous test coverage:

- **Unit Tests**: Core functions tested in isolation
- **Integration Tests**: Full game flow scenarios
- **Property Tests**: Randomized testing for invariants
- **Golden Tests**: Deterministic snapshot testing

```bash
# Run all tests
pnpm test

# Run with coverage report
pnpm test:coverage

# Watch mode
pnpm --filter game-engine test:watch
```

Coverage thresholds (enforced):
- Lines: 95%
- Functions: 95%
- Branches: 90%
- Statements: 95%

## Documentation

- [Architecture Overview](./docs/CLAUDE-ARCHITECTURE.md)
- [Game Engine](./docs/game-engine.md)
- [Server Design](./docs/server.md)
- [Web Client](./docs/web.md)
- [State Machine](./docs/state-machine.md)
- [Persistence](./docs/persistence.md)
- [Testing Strategy](./docs/testing.md)

## Deployment

The application consists of two separate services:

**Backend (Node.js server):**
```bash
# Build all packages
pnpm build

# Start production server
cd apps/server
node dist/index.js
```

**Frontend (Static site):**
```bash
# Build frontend
cd apps/web
pnpm build
# Output in dist/ directory
```

For production, deploy:
- Backend to a service that supports WebSockets (Railway, Render, etc.)
- Frontend to a static host (Vercel, Netlify, etc.)
- Set `VITE_SERVER_URL` environment variable in frontend build to point to backend URL
- Set `CLIENT_URL` environment variable in backend to allow CORS from frontend URL

## License

MIT

## Original Terminology

This game uses original terminology to avoid copyright issues:

- **Bands**: Azure, Lime, Amber, Crimson (not "suits" or "colors")
- **Grid**: The tracking board (not "research board")
- **Locks**: Band usage tokens (not "X tokens")
- **Glitch**: Paradox state (not "paradox")
- **Forecast**: Trick prediction (not "bid")

All artwork, UI design, and wording are original. Only the core mechanics are inspired by existing games.
