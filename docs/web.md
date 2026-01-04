# Web Client Documentation

The web client (`apps/web`) is a React single-page application that provides the user interface for the game. It's purely presentational—all game logic lives on the server.

## Architecture

```
apps/web/src/
├── main.tsx                 # Entry point
├── App.tsx                  # Root component, routing logic
├── App.css                  # Global styles
├── index.css                # CSS variables, reset
├── hooks/
│   └── useSocket.ts         # Socket.IO connection hook
└── components/
    ├── JoinRoom.tsx         # Landing page
    ├── Lobby.tsx            # Pre-game lobby
    ├── Game.tsx             # Main game container
    ├── Grid.tsx             # Grid visualization
    ├── Hand.tsx             # Player's hand
    ├── PlayerList.tsx       # Player info sidebar
    ├── TrickDisplay.tsx     # Current trick
    ├── SetAsidePhase.tsx    # Set aside UI
    ├── ForecastPhase.tsx    # Forecast UI
    ├── PlayPhase.tsx        # Play card UI
    └── ScoringDisplay.tsx   # Round scores
```

## Design Principles

### 1. Server-Driven UI

The client renders what the server tells it:

```typescript
// ✅ Good: Render server state
<h3>Round {game.currentRoundIndex + 1}</h3>

// ❌ Bad: Compute locally
<h3>Round {calculateCurrentRound()}</h3>
```

### 2. No Game Logic

The client never computes rules:

```typescript
// ✅ Good: Server tells us legal moves
const legalBands = game.legalMoves?.find(m => m.cardRank === selectedCard)?.legalBands;

// ❌ Bad: Client computes legality
const legalBands = calculateLegalBands(card, grid, locks);
```

### 3. Optimistic UI (Not Implemented)

Currently, we wait for server confirmation. Future enhancement:

```typescript
// Show move immediately, rollback if rejected
handlePlayCard(card, band);
setOptimisticPlay({ card, band });
// If server rejects, rollback and show error
```

## Technology Stack

- **React 18**: Component-based UI
- **Vite**: Fast dev server, instant HMR
- **TypeScript**: Type safety
- **Socket.IO Client**: Real-time communication
- **CSS**: Custom properties, no framework

### Why No UI Framework?

- **Simplicity**: Game UI is custom, doesn't need Bootstrap/Material
- **Performance**: No framework overhead
- **Learning**: Pure CSS is educational
- **Control**: Full control over styling

## State Management

### useSocket Hook

Central hook for all Socket.IO communication:

```typescript
const socket = useSocket();

// State
socket.connected      // boolean
socket.state          // StateUpdate | null
socket.error          // string | null

// Actions
socket.joinRoom({ roomKey, displayName, sessionId })
socket.startGame()
socket.setAside({ cardRank })
socket.setForecast({ value })
socket.playCard({ cardRank, band })
socket.endGame()
socket.clearError()
```

### Component State

Components only manage ephemeral UI state:

```typescript
const [selectedCard, setSelectedCard] = useState<number | null>(null);
const [selectedBand, setSelectedBand] = useState<Band | null>(null);

// Not stored: which cards are in hand (comes from server)
// Not stored: whether move is legal (comes from server)
```

## Component Hierarchy

```
App
├── JoinRoom (if not joined)
├── Lobby (if room.status === 'LOBBY')
└── Game (if room.status === 'IN_GAME')
    ├── Grid
    ├── PlayerList
    ├── TrickDisplay
    ├── Hand
    └── Phase Components (conditional):
        ├── SetAsidePhase
        ├── ForecastPhase
        ├── PlayPhase
        └── ScoringDisplay
```

## Key Components

### JoinRoom

Landing page where players enter name and room code:

```typescript
interface JoinRoomProps {
  onJoin: (roomKey: string, displayName: string) => void;
  error: string | null;
  onClearError: () => void;
}

// Features:
// - Input validation (max lengths)
// - Auto-uppercase room keys
// - Error display
// - Rules hint
```

### Lobby

Pre-game waiting room:

```typescript
interface LobbyProps {
  lobby: LobbyState;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

// Features:
// - Player list with seats
// - Host indicator
// - Start button (host only, 3-5 players)
// - Room code display
```

### Game

Main game container that orchestrates all game UI:

```typescript
interface GameProps {
  game: GameStateUpdate;
  onSetAside: (payload: GameSetAside) => void;
  onSetForecast: (payload: GameSetForecast) => void;
  onPlayCard: (payload: GamePlay) => void;
  onEndGame: () => void;
  error: string | null;
  onClearError: () => void;
}

// Layout:
// - Left: Grid
// - Center: Phase-specific UI + Hand
// - Right: Player list
// - Top: Round info + End Game button
```

### Grid

Visualizes the 4×N grid (bands × ranks):

```typescript
interface GridProps {
  gridMarkers: GridMarker[];
  playerCount: number;
}

// Features:
// - 4 rows (Azure, Lime, Amber, Crimson)
// - Variable columns (1-6 for 3p, 1-9 for 4-5p)
// - Player markers as colored circles
// - Blocked cells (rank 9 for 4p, ranks 7-9 for 3p)
// - Responsive (horizontal scroll on small screens)
```

### Hand

Player's cards display:

```typescript
interface HandProps {
  cards: Card[];
  locks?: Locks;
}

// Features:
// - Cards sorted by rank
// - Lock indicators (colored, crossed out if used)
// - Hover effects
```

### PlayerList

Sidebar showing all players:

```typescript
interface PlayerListProps {
  players: Player[];
  currentPlayerId: string | null;
  myPlayerId: string | undefined;
  forecasts: Record<string, number>;
  tricksWon: Record<string, number>;
  cumulativeScores: Record<string, number>;
}

// Features:
// - Turn indicator (▶)
// - Current player highlighted
// - Stats: cards, forecast, tricks, score
// - Lock indicators (mini bars)
```

### PlayPhase

Card playing interface:

```typescript
interface PlayPhaseProps {
  hand: Card[];
  legalMoves: LegalMove[];
  onPlayCard: (payload: GamePlay) => void;
  onClearError: () => void;
}

// Flow:
// 1. Select card (only legal cards enabled)
// 2. Select band (only legal bands shown)
// 3. Confirm play

// Features:
// - Cards with no legal moves are disabled
// - Band buttons are colored
// - Selected card/band highlighted
```

## Styling

### CSS Custom Properties

Defined in `index.css`:

```css
:root {
  --color-azure: #3b82f6;
  --color-lime: #84cc16;
  --color-amber: #f59e0b;
  --color-crimson: #dc2626;

  --bg-dark: #1a1a1a;
  --bg-card: #2a2a2a;
  --bg-hover: #3a3a3a;
  --text-primary: #ffffff;
  --text-secondary: #a0a0a0;
  --border: #404040;
}
```

### Utility Classes

```css
.badge.azure { background-color: var(--color-azure); }
.badge.lime { background-color: var(--color-lime); }
.badge.amber { background-color: var(--color-amber); }
.badge.crimson { background-color: var(--color-crimson); }

.card { /* Standard card styling */ }
.button-group { /* Flex row with gap */ }
```

### Component Styles

Each component has its own CSS file:

```
JoinRoom.tsx  →  JoinRoom.css
Lobby.tsx     →  Lobby.css
Game.tsx      →  Game.css
etc.
```

This keeps styles modular and scoped.

## Responsive Design

### Desktop-First

Primary target is desktop (1024px+):

```css
.game-layout {
  display: grid;
  grid-template-columns: 1fr 2fr 1fr;  /* Grid | Main | Players */
}
```

### Mobile (Basic Support)

```css
@media (max-width: 1024px) {
  .game-layout {
    grid-template-columns: 1fr;  /* Stack vertically */
  }
}
```

**Note**: Mobile is functional but not optimized. Future work could improve touch interactions and layout.

## Socket.IO Integration

### Connection Management

```typescript
useEffect(() => {
  const socket = io(SERVER_URL, {
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 5,
  });

  socket.on('connect', () => setConnected(true));
  socket.on('disconnect', () => setConnected(false));
  socket.on('state:update', (update) => setState(update));
  socket.on('action:error', (err) => setError(err.message));

  return () => socket.close();
}, []);
```

### Event Handling

```typescript
const joinRoom = useCallback((payload: RoomJoin) => {
  if (socket) {
    socket.emit('room:join', payload);
  }
}, [socket]);
```

All events are wrapped in hooks for React integration.

## Session Persistence

### SessionId

Stored in localStorage for reconnection:

```typescript
const [sessionId] = useState(() => {
  let id = localStorage.getItem('sessionId');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('sessionId', id);
  }
  return id;
});
```

Future: Server can use this to restore player state on reconnect.

## Error Handling

### Error Display

```tsx
{error && (
  <div className="game-error">
    {error}
    <button onClick={onClearError}>×</button>
  </div>
)}
```

Errors are shown as dismissable toasts at top of screen.

### Error Recovery

```typescript
// On action error, user can retry
const handlePlayCard = () => {
  try {
    onPlayCard({ cardRank, band });
  } catch (err) {
    // Error will appear in UI
    // User can select different card/band
  }
};
```

## Performance

### Rendering

React's built-in optimization is sufficient:

- **Memoization**: Not needed yet (small component tree)
- **virtualization**: Not needed (max 9 cards in hand)
- **Code splitting**: Could add route-based splitting later

### Network

- **Socket.IO**: Binary protocol, efficient
- **State updates**: Full state sent each time (< 10KB)
- **Compression**: Not implemented (overkill for this scale)

## Development

### Running Locally

```bash
cd apps/web
pnpm dev

# Opens http://localhost:5173
# Hot reload on file changes
```

### Environment Variables

```bash
# .env.local
VITE_SERVER_URL=http://localhost:3000
```

Access via `import.meta.env.VITE_SERVER_URL`.

### Building

```bash
pnpm build

# Creates dist/ directory
# Static files ready to serve
```

## Testing

### Manual Testing

1. Open 3-5 browser tabs
2. Join same room with different names
3. Play through a complete game
4. Test edge cases (glitch, disconnect, etc.)

### E2E Testing (Future)

Could add Playwright/Cypress:

```typescript
test('full game flow', async ({ page }) => {
  await page.goto('http://localhost:5173');
  await page.fill('[name="displayName"]', 'Alice');
  await page.fill('[name="roomKey"]', 'TEST');
  await page.click('button:has-text("Join Room")');

  await expect(page.locator('.lobby')).toBeVisible();
  // ... etc
});
```

## Accessibility

### Current State

- **Semantic HTML**: `<button>`, `<input>`, `<table>`
- **Keyboard nav**: Buttons are focusable
- **Screen readers**: Basic support (labels, aria-labels)

### Improvements Needed

- **Focus management**: Trap focus in modals
- **ARIA**: More comprehensive aria-* attributes
- **Keyboard shortcuts**: Hotkeys for actions
- **High contrast**: Better for visually impaired
- **Screen reader announcements**: "It's your turn"

## Deployment

### Static Hosting

Build and deploy to any static host:

```bash
pnpm build
# Upload dist/ to Netlify, Vercel, Cloudflare Pages, etc.
```

### With Server

Or serve from the Node server:

```typescript
// In apps/server/index.ts
app.use(express.static('../web/dist'));

app.get('*', (req, res) => {
  res.sendFile('index.html', { root: '../web/dist' });
});
```

Single deployment, simpler.

## Future Enhancements

### UX Improvements

- **Animations**: Smooth card movements, trick winner reveal
- **Sound effects**: Card play, trick win, glitch sounds
- **Confetti**: Celebrate game winner
- **Card flip**: Reveal animation for set-aside cards
- **Tooltips**: Explain rules on hover
- **Tutorial**: First-time user walkthrough

### Technical Improvements

- **Optimistic updates**: Show moves immediately
- **State diffing**: Only send changes
- **PWA**: Installable app, offline support
- **i18n**: Multi-language support
- **Theme**: Dark/light mode toggle

### Features

- **Chat**: In-game text chat
- **Emotes**: Quick reactions (thumbs up, etc.)
- **Game history**: Review past moves
- **Replay**: Watch game replay
- **Spectator mode**: Watch without playing

## Summary

The web client provides:

✅ **Clean separation**: No game logic, pure presentation
✅ **Real-time updates**: Socket.IO keeps everyone in sync
✅ **Type safety**: Full TypeScript coverage
✅ **Responsive**: Works on desktop, basic mobile support
✅ **Maintainable**: Modular components, clear hierarchy
✅ **Fast**: Vite dev server, instant HMR

The client is intentionally simple. Complexity lives in the engine and server, making the UI easy to modify and extend.
