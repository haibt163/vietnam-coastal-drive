# HẢI VÂN

**Vietnam Coastal Drive · Milestone 02**

An original, browser-based scenic driving prototype inspired by the southern ascent of Hải Vân Pass above Đà Nẵng Bay. Follow a continuous 3 km mountain road through coastal slopes, tropical vegetation and a tight switchback to a fictional mountain lookout. The route and scenery are geographically inspired approximations.

[Compare before and after in the local viewer](http://127.0.0.1:5173/screenshots/m02/index.html) once the development server is running. The [Milestone 02 report](docs/MILESTONE-02.md) covers the reference study, measurements, limitations and Owner review.

## Start on Windows

1. Install [Node.js 22 LTS](https://nodejs.org/), including npm.
2. Double-click `Start-Drive.cmd`. The launcher installs the locked dependencies if needed, starts the local Vite server and opens the browser.
3. Choose **Start drive**. Low quality is the default. Use Settings for other quality levels.

Keep the launcher window open while playing. Press Ctrl+C to stop the server.

From a terminal in this folder, the equivalent commands are:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the URL printed by Vite, usually [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse |
| A / D / ← / → | Steer |
| Space | Handbrake |
| C | Chase, hood and driver cameras |
| V | Toggle cruise control while moving forward |
| R | Recover on the nearest lane, facing the closest travel direction |
| H | Toggle HUD |
| M | Toggle audio |
| Esc | Pause / resume |
| F | Fullscreen |

Slow down before the sharp switchback. The final widened stopping area offers space to park and turn around. Audio is synthesized locally and starts after clicking Start drive.

## Graphics

| Preset | Rendering |
| --- | --- |
| Low | 720p height cap, detailed leaf clusters near the car, baked shade and contact shadows |
| Medium | 900p height cap, longer detailed vegetation range, baked shade and contact shadows |
| High | 1440p height cap, up to 1.5× pixel ratio, fuller vegetation, selectively updated 1536px shadows and longer draw distance |

The Settings panel can show FPS, render calls and triangle count. Actual performance depends on the browser and its selected GPU.

## Developer commands

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
npm.cmd run preview
```

Browser verification uses the installed desktop Chrome via Playwright. To use Edge instead, set `$env:DRIVE_BROWSER = 'msedge'` before running the test. `$env:DRIVE_SOFTWARE = '1'` forces SwiftShader for diagnosis, and `$env:DRIVE_HEADED = '1'` runs a visible browser. Browser tests generate disposable screenshots in `test-results/drive/` and record the renderer and performance samples. The full-road simulation tests drive the actual simulation in both directions using continuous steering and pedal inputs. Screenshot placement uses development-only inspection controls.

## Project layout

- `src/route.ts` — shared distance-sampled road and terrain profile
- `src/simulation.ts` — fixed-step driving model, barrier constraints and recovery
- `src/road.ts` — cambered road surface, signs, drainage, guardrails and lookout
- `src/environment/` — terrain, water, distant scenery and instanced vegetation
- `src/vehicle.ts`, `src/audio.ts` — original car and synthesized soundscape
- `src/main.ts`, `src/ui.ts` — renderer, camera, controls and interface
- `tests/` — simulation and browser verification
- `screenshots/` — screenshot evidence and render sample data

See [research and reference provenance](docs/RESEARCH.md), [asset attribution](docs/ASSETS.md), [Milestone 02](docs/MILESTONE-02.md) and the historical [Milestone 01 assessment](docs/MILESTONE-01.md).
