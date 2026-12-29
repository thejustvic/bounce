<div align="center">

# Bouncevik

**Interactive seasonal 3D worlds with live chat and real-time multiplayer (EN / UA)**

[![Live Demo](https://shields.io)](https://vercel.app)
[![GitHub Last Commit](https://shields.io)](https://github.com)
[![TypeScript](https://shields.io)](https://typescriptlang.org)
[![Next.js](https://shields.io)](https://nextjs.org)
[![Three.js](https://shields.io)](https://pmnd.rs)
[![MobX](https://shields.io)](https://js.org)
[![Supabase](https://shields.io)](https://supabase.com)

</div>

---

## Architecture & Tech Stack

- **Core & UI:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **3D & Physics:** Three.js, React Three Fiber (`@react-three/fiber`), `@react-three/drei`, `@react-three/rapier`
- **State Management:** MobX (separating reactive UI state from high-frequency 3D transforms)
- **Multiplayer & Backend:** Supabase (Auth, Realtime Broadcast & Presence, PostgreSQL)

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
src/
├── app/                  # Next.js App Router, pages, providers, API routes
├── components/
│   ├── 3d/               # R3F scene, characters (BaseCharacter, CoopPlayerMesh), models, physics
│   └── ui/               # Chat interface, settings, cards, modals
├── stores/               # MobX stores (CoopStore, scene state, UI state)
├── hooks/                # Custom hooks for 3D animations, interpolation, inputs, and audio
└── lib/                  # Supabase client, Seeded PRNG, math and physics utilities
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
