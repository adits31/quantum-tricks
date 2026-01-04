# Architecture Overview

This document provides a high-level overview of the Quantum Tricks architecture, explaining how all the pieces fit together to deliver a real-time multiplayer browser game.

## System Design Philosophy

The system follows a **clean separation of concerns**:

1. **Pure Game Logic**: All rules, scoring, and state transitions are isolated in the game engine (pure TypeScript, no side effects)
2. **Server Authority**: The server is the single source of truth for game state
3. **Client Presentation**: The React frontend is purely presentational, rendering server state
4. **Type Safety**: Shared schemas (Zod) ensure type-safe communication between client and server

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Browser Client                        │
│  ┌────────────────────────────────────────────────────────┐ │
│  │              React UI (apps/web)                       │ │
│  │  - Lobby, Game Board, Grid, Hand, Phases              │ │
│  └───────────────────┬────────────────────────────────────┘ │
│                      │ Socket.IO Client                      │
│                      │                                       │
└──────────────────────┼───────────────────────────────────────┘
                       │
                       │ WebSocket (real-time)
                       │
┌──────────────────────┼───────────────────────────────────────┐
│                      ▼                                        │
│  ┌──────────────────────────────────────────────────────┐   │
│  │         Socket.IO Server (apps/server)               │   │
│  │  - Connection handling                               │   │
│  │  - Room management                                   │   │
│  │  - Action validation & dispatch                      │   │
│  └─────┬──────────────────────────────────┬─────────────┘   │
│        │                                  │                  │
│        │                                  │                  │
│   ┌────▼───────────┐            ┌────────▼──────────┐       │
│   │ Game Engine    │            │ SQLite DB         │       │
│   │ (packages/     │            │ (persistence)     │       │
│   │  game-engine)  │            │ - rooms           │       │
│   │ Pure TS rules  │            │ - players         │       │
│   │ Deterministic  │            │ - game_state      │       │
│   └────────────────┘            └───────────────────┘       │
│                                                              │
│                    Node.js Server                            │
└──────────────────────────────────────────────────────────────┘
```

## Package Structure

The project uses a **pnpm monorepo** with the following structure:

```
/
├── apps/
│   ├── server/          # Backend server (Node + Express + Socket.IO)
│   └── web/             # Frontend app (React + Vite)
├── packages/
│   ├── game-engine/     # Pure game logic (TypeScript)
│   └── shared/          # Shared types & schemas (Zod)
└── docs/                # Documentation (you are here)
```

### Why This Structure?

- **Monorepo**: Share code easily between frontend/backend, type-check everything together
- **Packages**: Independent modules that can be tested and built separately
- **Apps**: Deployable applications that compose packages

## Data Flow

### 1. Player Joins Room

```
Client                Server                 DB
  │                     │                     │
  │──join(roomKey)─────>│                     │
  │                     │──getRoom(key)──────>│
  │                     │<──room data─────────│
  │                     │──addPlayer─────────>│
  │                     │                     │
  │<──state:update──────│                     │
  │  (lobby state)      │                     │
```

### 2. Game Action (e.g., Play Card)

```
Client                Server              Engine             DB
  │                     │                    │                │
  │──playCard(r,b)─────>│                    │                │
  │                     │──validateAction───>│                │
  │                     │<──validation OK────│                │
  │                     │──applyAction──────>│                │
  │                     │<──new state────────│                │
  │                     │──saveState────────────────────────>│
  │<──state:update──────│                    │                │
  │  (game state)       │                    │                │
  │                     │───broadcast────────>│                │
  │<──state:update──────│  (to all players)  │                │
```

### Key Principles

1. **Client sends intent**: "I want to play card 5 as Azure"
2. **Server validates**: Check turn, legality, rules
3. **Engine computes**: Pure function transforms state
4. **Server persists**: Save to SQLite
5. **Server broadcasts**: All clients get new state
6. **Clients render**: UI updates automatically

## Technology Choices

### Frontend (apps/web)

- **React**: Component-based UI, easy to reason about
- **Vite**: Fast dev server, instant HMR
- **Socket.IO Client**: Real-time bidirectional communication
- **CSS**: Custom variables for theming, no frameworks (keep it simple)

### Backend (apps/server)

- **Express**: Minimal HTTP server (health checks, future REST endpoints)
- **Socket.IO**: Real-time WebSocket communication with fallbacks
- **better-sqlite3**: Synchronous SQLite, simple persistence
- **TypeScript**: Type safety everywhere

### Game Engine (packages/game-engine)

- **Pure TypeScript**: No dependencies, no side effects
- **Deterministic**: Same inputs → same outputs (seeded RNG)
- **Well-tested**: 96%+ coverage with unit, property, and golden tests
- **Functional**: Immutable state transformations

### Shared (packages/shared)

- **Zod**: Runtime validation of socket payloads
- **Type exports**: Shared types between client and server

## State Management

### Server State

The server maintains:

1. **Room state** (in-memory + DB):
   - Players in room
   - Host designation
   - Room status (LOBBY, IN_GAME, ENDED)

2. **Game state** (in-memory + DB):
   - Full game state from engine
   - Current phase, round, turn
   - Player hands, grid, tricks

### Client State

The client maintains:

1. **Socket connection state**: connected/disconnected
2. **Received state**: Whatever the server sends (immutable)
3. **UI ephemeral state**: Selected card, hover effects, animations

**Important**: Clients never compute game logic. They only render server state and send actions.

## Security & Validation

### Server-Side Validation

Every client action is validated:

1. **Authentication**: Is this a valid player in the room?
2. **Authorization**: Is it their turn?
3. **Rule validation**: Is the move legal?
4. **State consistency**: Does the action make sense in current phase?

### What We DON'T Do

- **User authentication**: No passwords, no accounts (keep it simple)
- **Anti-cheat**: This is a casual game, trust players
- **Rate limiting**: Overkill for this use case
- **Encryption**: Socket.IO over HTTPS is sufficient

## Persistence Strategy

### Why SQLite?

- **Simple**: Single file database, no server to manage
- **Sufficient**: More than enough for this scale
- **Portable**: Easy to backup, move, deploy
- **Fast**: better-sqlite3 is synchronous and very fast

### What We Persist

1. **Rooms**: roomKey, status, createdAt, config
2. **Players**: roomKey, playerId, name, seatIndex, sessionId
3. **Game State**: roomKey, gameStateJson (full serialized state), updatedAt

### Persistence Flow

- **Save on every action**: Snapshot after each valid move
- **Restore on startup**: Load rooms from DB into memory
- **Reset IN_GAME rooms**: Mark as ENDED on server restart (sockets lost anyway)

## Scalability Considerations

### Current Design

- **Single server**: All rooms on one Node process
- **In-memory state**: Fast lookups, simple code
- **SQLite**: File-based, single writer

### Scaling Path (if needed)

If you need to scale beyond one server:

1. **Redis**: Move room/game state to Redis for shared memory
2. **PostgreSQL**: Replace SQLite for multi-writer scenarios
3. **Load balancer**: Sticky sessions or Redis adapter for Socket.IO
4. **Room sharding**: Route players to specific servers by room

**But**: For 100s of concurrent rooms, current architecture is fine.

## Development Workflow

### Local Development

```bash
# Install dependencies
pnpm install

# Run tests
pnpm test
pnpm test:coverage

# Start dev servers (both in parallel)
pnpm dev

# Or separately:
cd apps/server && pnpm dev
cd apps/web && pnpm dev
```

### Production Build

```bash
# Build all packages
pnpm build

# Start production server
cd apps/server
node dist/index.js
```

The server serves both the API and the static frontend.

## Error Handling

### Client Errors

- **Connection lost**: Auto-reconnect with exponential backoff
- **Action rejected**: Show error message, allow retry
- **Invalid state**: Clear error and re-fetch state

### Server Errors

- **Invalid action**: Send `action:error` event with code and message
- **Database error**: Log and return generic error to client
- **Uncaught exceptions**: Log, but keep server running

### Game Engine Errors

Engine is pure and should never throw. Invalid inputs return validation errors.

## Monitoring & Debugging

### Logs

Server logs important events:

- Player joins/leaves
- Game starts/ends
- Actions performed
- Errors

Use structured logging for production (e.g., Winston, Pino).

### Debug Tools

1. **Chrome DevTools**: Inspect WebSocket frames
2. **Socket.IO Inspector**: Browser extension for Socket.IO events
3. **SQLite Browser**: Inspect database state
4. **React DevTools**: Inspect component state

## Deployment

### Single Server Deployment

1. **Build frontend**: `cd apps/web && pnpm build`
2. **Build backend**: `cd apps/server && pnpm build`
3. **Copy frontend build**: Copy `apps/web/dist` to `apps/server/public`
4. **Start server**: `node apps/server/dist/index.js`
5. **Environment variables**:
   - `PORT`: Server port (default 3000)
   - `DB_PATH`: SQLite file path (default ./game.db)
   - `CLIENT_URL`: CORS origin for dev (production doesn't need this)

### Docker (Optional)

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY . .
RUN npm install -g pnpm
RUN pnpm install
RUN pnpm build
EXPOSE 3000
CMD ["node", "apps/server/dist/index.js"]
```

### Hosting Recommendations

- **Render**: Easy deployment, persistent disk for SQLite
- **Fly.io**: Global edge deployment, persistent volumes
- **DigitalOcean App Platform**: Simple, affordable
- **Railway**: One-click deploys

## Future Enhancements

### Nice to Have

- **Spectator mode**: Watch games without playing
- **Chat**: In-game text chat
- **Game history**: Review past games
- **Undo**: Undo last move (if all players agree)
- **Timers**: Move timers to prevent AFK
- **AI players**: Bots to fill empty seats
- **Leaderboards**: Global ranking system

### Technical Improvements

- **Optimistic updates**: Show moves instantly, rollback if rejected
- **Delta updates**: Only send state changes, not full state
- **Compression**: Compress Socket.IO payloads
- **CDN**: Serve static assets from CDN

## Summary

This architecture provides:

✅ **Separation of concerns**: Logic, server, client all independent
✅ **Type safety**: End-to-end TypeScript + Zod validation
✅ **Testability**: Pure engine with 96%+ coverage
✅ **Real-time UX**: Socket.IO for instant updates
✅ **Simplicity**: SQLite, no complex infrastructure
✅ **Scalability**: Can grow with Redis/PostgreSQL when needed

The design prioritizes **correctness** (game rules enforced server-side), **simplicity** (minimal dependencies), and **developer experience** (monorepo, TypeScript, hot reload).
