<div align="center">

# Bouncevik

**Interactive seasonal 3D worlds with live chat and real-time multiplayer (EN / UA)**

[![Live Demo](https://img.shields.io/badge/Live_Demo-bouncevik.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://bouncevik.vercel.app)
[![GitHub Last Commit](https://img.shields.io/github/last-commit/thejustvic/bouncevik?style=for-the-badge&color=2ea44f&logo=github)](https://github.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Three.js](https://img.shields.io/badge/Three.js_%2F_R3F-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://docs.pmnd.rs/react-three-fiber)
[![MobX](https://img.shields.io/badge/MobX-FF9955?style=for-the-badge&logo=mobx&logoColor=white)](https://mobx.js.org)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)

</div>

---

## Architecture & Tech Stack

- **Core & UI:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **3D & Physics:** Three.js, React Three Fiber (`@react-three/fiber`), `@react-three/drei`, `@react-three/rapier`
- **State Management:** MobX (separating reactive UI state from high-frequency 3D transforms)
- **Multiplayer & Backend:** Supabase (Auth, Realtime Broadcast & Presence, PostgreSQL)

## Why This Architecture?

Most open-source React Three Fiber multiplayer examples rely on dedicated Node.js/WebSocket game servers (like Colyseus or Socket.io) or outdated React 18 setups. **Bouncevik** demonstrates a serverless-friendly, modern approach to combining a full productivity workspace with a real-time 3D sandbox:

- **Zero Dedicated Game Server:** Uses **Supabase Realtime (Broadcast + Presence)** instead of maintaining a separate WebSocket backend. Room state, player joins/leaves, and 20 Hz transform streams run over a single managed channel.
- **Decoupled UI & 60 FPS Render Loop:** **MobX** handles reactive workspace state (cards, checklists, chat, drawers), while high-frequency 3D transforms bypass React's reconciliation entirely via a non-reactive `Map` read directly inside R3F's `useFrame`.
- **Deterministic Worlds Without Network Bloat:** Instead of syncing hundreds of environment rigid bodies over the network, world layouts (trees, terrain props, seasonal variations) are generated deterministically on each client using a **Seeded PRNG** derived from the room's card data.
- **Domain-Driven Modularity:** The 3D engine (`components/scene`), networking (`components/coop`), and workspace UI (`components/cards`, `chat`, `team`) are strictly separated so heavy WebGL/Rapier code never leaks into standard Next.js UI components.

---

## Multiplayer & Synchronization

To maintain a stable **60 FPS** without unnecessary React re-renders, the networking layer (`CoopStore`) is split into two data streams:

1.  **Low-frequency events & metadata (MobX + Supabase Presence / Broadcast):**
    - Room player list (`coop:${teamId}:${activeCardId}`), display names, sync status, avatar/vehicle form changes (`human`, `bunny`, `car`, `sleigh`), and discrete actions (`isShooting`, `isSitting`, `isFlying`, `is3DSceneLocked`).
    - Stored in a reactive MobX store to drive UI updates and 3D model mounting/unmounting.
2.  **High-frequency transforms — 20 Hz (Non-reactive `Map` + `useFrame`):**
    - Position, rotation, velocity, and wheel steering angle (`steer`) are throttled and sent at **20 Hz** via Supabase Broadcast.
    - Incoming data is written to a plain JS `Map` (`liveTransforms`) excluded from `makeAutoObservable`.
    - Remote player components (`CoopPlayerMesh`) read directly from this `Map` inside `useFrame` and apply exponential interpolation (`1 - Math.exp(-15 * delta)`).

```mermaid
flowchart LR
    subgraph LocalPlayer [Local Client]
        Physics[Rapier RigidBody / BaseCharacter]
        Store[CoopStore]
    end

    subgraph Realtime [Supabase Realtime]
        Presence[Presence: Join / Leave / State]
        Broadcast[Broadcast: 20Hz Transforms & Actions]
    end

    subgraph RemotePlayer [Remote Client]
        LiveMap[(liveTransforms Map\nNon-reactive)]
        MobX[(MobX State\nReactive)]
        Mesh[CoopPlayerMesh\nuseFrame Interpolation]
        UI[React UI & Chat]
    end

    Physics -- "20 Hz" --> Store
    Physics -- "Discrete Actions" --> Store
    Store --> Broadcast
    Store --> Presence
    Broadcast --> LiveMap
    Broadcast --> MobX
    Presence --> MobX
    LiveMap -- "60 FPS (No React re-render)" --> Mesh
    MobX --> UI
    MobX --> Mesh
```

---

## Deterministic World Generation

All participants in a room see the exact same placement of environment objects (trees, rocks, seasonal props) without transmitting coordinates for every mesh over the network:

- Room parameters (card ID, checklist length, active season) are used as a **seed** for a deterministic pseudo-random number generator (**Seeded PRNG**).
- Player spawn coordinates are deterministically derived from `userId` to prevent collisions when multiple users join simultaneously.

---

## Project Structure

```text
├── app/                      # Next.js App Router: (landing), (protected)/cards, auth, API routes
├── components/
│   ├── scene/                # 3D engine (R3F + Rapier)
│   │   ├── core/             # Canvas, BaseScene, lighting, terrain utils, main sequence
│   │   ├── entities/         # BaseCharacter, characters (human, bunny), vehicles (car, sleigh)
│   │   ├── environments/     # Seasonal worlds (autumn, winter, summer, spring) & custom shaders
│   │   ├── canopy/           # Procedural canopy builder, asset loader & object pool
│   │   ├── minigames/        # Isolated 3D mini-games (tetromino)
│   │   ├── hud/              # 2D overlays over canvas (joysticks, buttons, crosshair, info logger)
│   │   └── utils/            # 3D helpers, model actions, procedural textures
│   ├── coop/                 # Real-time multiplayer sync (CoopStore, CoopPlayerMesh, CoopEntities)
│   ├── cards/                # Cards workspace, checklists, card info & seasonal previews
│   ├── chat/                 # Live room chat & emoji reactions
│   ├── team/                 # Team management & member permissions
│   ├── landing/              # Landing page, animations & auth flows (email login, captcha)
│   ├── ui/                   # Reusable UI system
│   │   ├── layout/           # Navbar, resizable drawers, theme switcher, parallax containers
│   │   ├── feedback/         # Loaders (3D & SVG), modals, custom scrollbars
│   │   └── primitives/       # DaisyUI base wrappers
│   └── global-provider/      # Root MobX GlobalStore & context provider
├── hooks/                    # Shared React hooks (input, resize, AFK tracker, Supabase fetch)
├── utils/                    # MobX helpers (makeAutoPersist), Supabase types, math/array utilities
├── scss/                     # Global styles, Tailwind & DaisyUI overrides
└── public/                   # 3D models (.glb), PBR textures, fonts & static assets
```

---

## Getting Started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Create a `.env.local` file in the root directory:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

_(Optionally enable GitHub, Google, and Anonymous Sign-Ins in your Supabase Authentication settings)._

### 3. Run the development server

```bash
pnpm dev
```

Open `http://localhost:3000` in your browser.

https://github.com/user-attachments/assets/fe58088f-3021-4f80-848b-7bc23942d267
