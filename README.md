# tidewind-rescue

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/E29A/tidewind-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/E29A/tidewind-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Tidewind Rescue** — island rescue flights at dawn. Fly rings over the coast, thread the canyon, land the short strips — and bring the stranded hiker home.

Three aircraft (Kestrel bush plane, Albatross rescue amphibian, Merlin interceptor), five missions (Ring Run, Canyon Slalom, Precision Landing, Island Rescue, Storm Delivery), one archipelago with a town, a lighthouse islet and a beach islet. Arcade flight model with throttle discipline, stall, gusts, fuel and damage; chase / cockpit / nose cameras; a lit instrument cluster, compass, minimap and mission HUD; fully synthesised WebAudio (engine, wind, ring chimes, landing thud) — no audio files, no network, plays offline in a desktop browser.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Controls: arrows pitch/roll, W/S throttle, A/D help the turn, hold mouse to steer, Space brake, C camera, P pause, R restart, M menu, 1–5 pick a mission.

## Files

- `game/` — the playable game (Three.js 0.170.0 vendored under `game/vendor/`)
- `game/src/` — one file per job: config, island, aircraft, physics, missions, weather, camera, hud, audio, input, shots, main
- `screenshots/` — 4 real renders of the game's own code
- `main.ts` — the make.fun entrypoint (writes the dossier)

---

<sub>Entered on [make.fun](https://make.fun/?ref=e29a&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
