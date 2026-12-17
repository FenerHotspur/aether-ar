# AetherAR

A browser-based augmented-reality wave-defence game. It uses the device camera and GPS: you defend against 3D drone waves, collect power-ups and walk real streets with a Google Street View layer.

**Platform:** modern mobile/desktop browser (camera + geolocation permissions)
**Stack:** React 19, TypeScript, Vite, Three.js, Tailwind CSS, Google Maps / Street View, Google Gemini API (`@google/genai`)

## Features
- Modular AR engine (`src/ar-engine/`): tracking, entity factory, combat effects, adaptive music, weather, difficulty scaling, achievements, weapon upgrades
- Street View layer and walking radar map
- Power-up drops and a 2× damage mode
- Leaderboard and HUD overlays

## Status
Experimental prototype (started Nov 2026). `ROADMAP.md` (Turkish) lists the planned daily steps; day 1 is done.

## Run locally
```bash
cp .env.example .env    # add your own Gemini and Google Maps API keys
npm install
npm run dev             # http://localhost:3000
```
`npm run build` creates a production build. Never commit `.env`.

## For developers and AI assistants
See [AI_HANDOFF.md](AI_HANDOFF.md).

## Licence
All rights reserved by the owner (FenerHotspur).
