# AI_HANDOFF — AetherAR

This file lets any developer or AI assistant (Claude, ChatGPT, Gemini, …) continue the project without earlier chat history. Keep it short and update it with every significant change.

## What it is
Browser AR wave-defence game (camera + GPS + Street View). See README.md.

## Entry points
- `index.html` → `src/main.tsx` (Vite) → `src/App.tsx`
- Game engine: `src/ar-engine/ARGameEngine.ts` (plus tracking, entities, effects, audio, weather, difficulty)
- UI: `src/components/` (visor overlay, radar map, Street View layer, leaderboard, upgrade modal)

## Dependencies
React 19, Vite, Three.js, Tailwind 4, `@vis.gl/react-google-maps`, `@google/genai`, Express (server side), dotenv.
Keys come from `.env` (see `.env.example`): Gemini API key, Google Maps API key.

## Build / test
`npm install && npm run dev` · `npm run build` · `npm run lint` (type check). No automated tests yet.

## Known limitations
- Prototype; needs camera, geolocation and valid API keys.
- `.gmp_cache/` holds cached Google Maps docs, not app code.

## Next steps
Follow `ROADMAP.md` (day 2: boss waves).

## Rules
- The owner (GitHub: FenerHotspur) makes product decisions. Ask before purchases, publishing, deleting or visibility changes.
- Never commit secrets (keystores, API keys, Plex tokens, `.env`, `local.properties`).
- Work on a branch and open a pull request; never force-push the default branch.
- Keep this project separate from the owner's other projects (RetroVision, Holte Station, KarıncaTube, AntTube One, Teddy Vera).
