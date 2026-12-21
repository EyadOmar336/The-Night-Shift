# NIGHT SHIFT: The Abandoned Facility

**"You were never supposed to enter."**

A real-time first-person cooperative survival horror game for **1–4 players** built with **Three.js**, **TypeScript**, **Web Audio API**, and an **authoritative WebSocket multiplayer server** (`ws` + `Express`).

## Implemented Features

- **Real Online Multiplayer (`/ws`)**
  - Create **Private** or **Public** rooms with unique 6-character room codes.
  - Join by room code, invite link (`?room=CODE`), or **Quick Match** / Open Rooms list (`/api/rooms`).
  - Up to **4 players** with distinct hazmat color identities, synchronized positions/rotation/flashlight beams, shared doors, shared collectibles, shared objectives, cooperative teammate revival, ping markers (`Q`), host reassignment on disconnect, and automatic reconnection tokens.
  - Server-authoritative wall/door collision validation, objective unlocks, keypad code validation, and monster AI.
- **First-Person Controls (Desktop & Mobile)**
  - Desktop: `WASD`/Arrows move, Mouse look (PointerLock + drag fallback), `Shift` sprint, `C` crouch, `F` flashlight, `E` interact, `R` reload battery, `H` medkit, `Q` ping, `Esc`/`P` pause.
  - Mobile: Responsive virtual joystick, right-half touch camera drag, and dedicated Interact / Flashlight / Sprint / Crouch / Ping buttons.
- **7-State Monster AI ("Subject 09")**
  - `PATROL` → `INVESTIGATION` → `DETECTION` → `CHASE` → `SEARCH` → `ATTACK` (0.5s windup telegraph) → `COOLDOWN`.
  - Reacts to line-of-sight (blocked by walls & closed doors), flashlight state, crouch vs walk vs sprint noise radius, door toggles, generator power-up, and hiding lockers.
  - Obstacle-aware BFS pathfinding across the 24×20 facility floorplan.
- **Cohesive 3D Environment & Procedural Audio**
  - Reception, Main Corridors, Laboratory Alpha (glowing specimen tanks), Laboratory Beta, Security Control, Medical Bay, Storage Room, Generator Room, Maintenance Tunnel, and Emergency Exit Airlock.
  - Zero external asset dependencies — all PBR `CanvasTexture` surfaces, room signs, composite 3D models, and Web Audio sound synthesis (drone, wind, metallic clangs, surface footsteps, flashlight click, door creaks, generator startup, heartbeat, monster roars) are generated procedurally.
- **Complete UI & Localization**
  - Full English (`LTR`) and Arabic (`RTL`) language support.
  - Title Screen with live 3D camera tour, Multiplayer Lobby, in-game HUD, Exit Keypad Puzzle, Pause, Settings, How to Play, Credits, Victory & Defeat screens.

## Remaining Limitations

- **Voice chat** is not implemented (intentionally omitted rather than faked). Players coordinate via in-world pings and shared objective HUD.
- Rooms are stored in server memory (no external database required), which keeps hosting free/lightweight; restarting the server resets active lobbies.

## Running Locally

```bash
npm install
npm test        # or: npx --yes tsx --test src/shared/logic.test.ts
npm run dev     # starts Express + Vite + WebSocket server on http://localhost:3000
```

## Production Build & Deployment

```bash
npm run build
NODE_ENV=production npm start
```

Deploy on any Node.js host that supports WebSockets (Cloud Run, Render, Fly.io, Railway) listening on `PORT` (default `3000`). No API keys or paid services are required.

## Verification

Unit tests covering map connectivity, collision resolution, line-of-sight, randomized mission solvability, door/keypad locks, stamina/battery, 7-state Monster AI, and win/loss evaluation:

```bash
npx --yes tsx --test src/shared/logic.test.ts
```
