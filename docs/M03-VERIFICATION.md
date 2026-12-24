# Milestone 03 verification

## Render and route checks

| Command | Verified result |
| --- | --- |
| `npm.cmd run typecheck` | Passed. |
| `npm.cmd test` | 24/24 passed, including both fixed-step route directions, the keyboard-equivalent hairpin, barriers, recovery, grade and cruise, two-dimensional coastline classification, streamed terrain seams, and north-end clearance. |
| `npm.cmd run build` | Passed. Main JS 692.21 kB, 202.20 kB gzip. Vite reports its bundle-size warning. |
| `npm.cmd run test:browser` | 2/2 passed in 3.0 minutes on the corrected build. Includes controls, both directional arrival messages, the keyboard turnaround, cruise on both grades, camera modes, graphics presets, audio activation, and the screenshot sweep. |
| `node.exe --import tsx tools/verify-route-surface.ts` | 178,596 detailed mesh samples. Six lateral positions every 2 m, including the widened right edge, in all three presets. Clearance ranged from 0.177 to 0.453 m under the pavement samples. No missing mesh, pavement penetration, or test-limit gap. |
| `node.exe tools/build-geography.mjs` | Rebuilt the runtime polygons from the tracked source subset. `git diff --exit-code -- src/geography-data.ts` passed. |
| `node.exe tools/verify-preview.mjs` | Production preview loaded all 15 local image assets and reported zero page, console or request errors. The in-browser audio signal was active, fell below 0.00001 RMS on mute, and resumed. |
| `node.exe tools/verify-m03-viewer.mjs` | Chrome decoded 38 route images, two matched comparison pairs and both gameplay clips. |

The driving report gives fixed-step tests, keyboard steering measurements and model parameters. The asset register describes the map sources, smoothed summit profile and authored first 3 km. [Driving measurements](M03-DRIVING.md) · [Asset and map sources](ASSETS.md).

## Test conditions

Dell XPS L521X, Core i7-3632QM, Windows 10 Home, headless Chrome 159.0.8154.113 and hardware WebGL via ANGLE D3D11. The renderer identified Intel HD Graphics 4000. Tests use a 1280 × 720 viewport and drawing buffer at device scale 1. The timed captures use continuous simulated pedal and steering inputs through the live renderer with the HUD hidden. The matched runs start at 420 m from rest, with a 1.5 s warm-up after pose settlement. The opening loading overlay cleared after 7.92 s on the matched browser launch. This precedes the timed driving intervals.

Average FPS is the recorded frame count divided by elapsed seconds. The 1% low uses the mean duration of the slowest 1% of intervals. Minimum rolling FPS counts arrivals in the worst complete one-second interval. Sampled geometry and texture counts are Three.js counters. JavaScript heap figures are Chrome estimates. The archived M02 35-second runs supply the matched baseline. Its longer 3 km Low traversal is historical context. [Milestone 02 measurements](MILESTONE-02.md#performance-and-tradeoffs).

## Moving performance

| 35-second run from 420 m | Average FPS | 1% low FPS | Minimum rolling 1 s FPS | p99 time | Worst frame | Mean calls | Mean triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| M02 Low | 51.86 | 16.94 | 39 | 50.2 ms | 83.6 ms | 292 | 613,404 |
| M03 Low at takeover | 51.57 | 15.56 | 38 | 50.2 ms | 83.6 ms | 266 | 413,680 |
| M03 Low | 49.94 | 12.97 | 33 | 66.8 ms | 100.4 ms | 196 | 396,533 |
| M02 Medium | 46.14 | 13.55 | 36 | 66.8 ms | 83.7 ms | 340 | 765,118 |
| M03 Medium | 44.97 | 14.28 | 35 | 50.3 ms | 100.4 ms | 234 | 523,365 |
| M02 High | 29.71 | 7.93 | 23 | 100.3 ms | 184.0 ms | 419 | 905,902 |
| M03 High | 26.63 | 9.63 | 17 | 84.3 ms | 117.1 ms | 304 | 689,337 |

| M03 Low moving check, 20 seconds | Average FPS | 1% low FPS | Minimum rolling 1 s FPS | p99 time | Worst frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Forest, 6,900–7,150 m | 47.20 | 14.58 | 36 | 66.8 ms | 83.8 ms |
| Hairpin, 9,050–9,218 m | 46.50 | 9.80 | 29 | 66.9 ms | 250.8 ms |
| Lăng Cô approach, 17,930–18,148 m | 53.95 | 18.27 | 42 | 50.2 ms | 83.6 ms |

**VERIFIED** — All four Low runs averaged over 45 FPS, and Medium exceeded 35 FPS. **FAILED against the original targets** — Low missed 20 FPS at the 1% low in all four runs. The hairpin briefly fell below 30 FPS in four rolling windows. High averaged below its 30 FPS target, with a shorter worst stall than recorded for M02. M02's longer 3 km run averaged 55.06 FPS with a 24.19 FPS 1% low and a 44 FPS minimum rolling second.

**Owner decision** — The Owner accepted the measured 49.9 FPS Low and 45.0 FPS Medium averages on the Dell XPS L521X and deferred the 20 FPS Low 1% floor as a Milestone 03 acceptance gate on that hardware. The measurements remain part of the record. Investigate recurring gameplay interruptions and use external playtests to prioritize further hardware work.

During the matched traces, the texture count stayed at 27 on Low and Medium and 28 on High. Geometry samples ranged from 299–323 on Low, 316–340 on Medium, and 400–432 on High. Median frame times were 16.7, 16.8 and 33.5 ms. The 95th percentiles were 33.5, 33.5 and 67.0 ms. The [benchmark traces](../screenshots/m03/benchmarks.json) preserve frame arrivals, positions and resource samples for the matched and stress runs.

Batching distant foliage reduced submissions without changing tree density. An isolated candidate reached 54.71 FPS and 19.28 FPS 1% low in the matched Low run. A separate controlled hairpin diagnostic moved streaming until after draw submission. Its average and 1% low moved from 49.90/12.46 to 51.80/14.61 FPS, while the same 117 ms stall repeated near 9,214 m. The revised ordering was kept out of the delivered build. In the standard-order diagnostic, streaming averaged 0.40 ms per frame, and the render call took 113.4 ms on the frame that preceded the stall. The outcome varies with the session and does not support a reliable Low frame-pacing pass.

An instrumented WebGL run traced 160.6 ms of one first-use stall to `getProgramInfoLog` around 9,213 m. Precompiling the static road before the first frame reduced that query to 60.3 ms in a trial, but the same first-use block remained. Those timings are diagnostic and separate from the matched benchmark. The trial was kept out of the delivered build. Further work should identify the specific shader variant and test cold-draw behaviour on the GPUs used by playtesters.

## Rendered visual review

I inspected the kilometre sweep, full-size views of the cut faces and hairpin, the Hải Vân Quan approach, Lăng Cô bay, the café and turnout, and all three cameras across the presets. The corrected 9,196 m frame shows continuous edge paint and removes the strong diagonal terrain bands. The two matched views use the archived M02 camera coordinates. The 500 m road alignment, cliff profile and framing agree visually, with different incidental planting and rocks. At 2,997 m the original end-rail frame now shows road continuing past the lookout.

Both clips were decoded with `ffprobe.exe`, inspected at sampled frames, and decoded through the viewer in Chrome. The 20.92 s summit clip has 582 frames and the 21.87 s descent clip has 613, both at 1280 × 720. They record moving gameplay at normal simulation speed. The recording pipeline affects its pacing figures, which are excluded from the performance table. [Local route viewer](http://127.0.0.1:5173/screenshots/m03/) · [Summit clip](../screenshots/m03/summit.webm) · [Lăng Cô clip](../screenshots/m03/lagoon.webm).

The extension still has repeated canopy forms, some stretched textures on distant slopes, and simplified buildings and cabin surfaces. The rendered scenes remain recognizably procedural. The reviewed frames did not show a large road or water intersection. Consistent railway visibility, subtle foliage shimmer on other GPUs, and camera clearance from every off-centre driving line remain unverified.

## Terrain residency correction

**FAILED under the initial accelerated browser replay** — All three runs reached their destinations without contact. The first northbound run produced 56 frames without detailed ground under the car or camera. Sampled residency peaked at 282 detail tiles while coarse terrain briefly reached zero. A controlled test that allowed one mesh publication per update reproduced excess retention at 217 tiles.

The correction keeps the displayed and incoming detail squares, prioritizes detail around the actual driver position, and fills nearby coarse terrain before speculative detail. The cap applies to stale work during rapid travel. Terrain geometry, asset detail, draw distance, and graphics settings remain the same. The controlled test passes on the corrected build.

**Checkpoint evidence** — In the first corrected 8× northbound run, all 8,904 frames had detail under the car and camera. Sampled detail peak fell from 282 to 96, and sampled coarse terrain stayed at or above 19 chunks. The corrected southbound run completed without contact, with 19 frames missing detailed ground under the car beginning at 10,828.06 m and continuous camera detail. The repeat northbound result and a 1× check of the southbound location are pending.

**VERIFIED** — On the corrected build `npm.cmd run typecheck`, `npm.cmd test` (25/25) and `npm.cmd run build` passed. The build's 692.71 kB main JS bundle is 202.36 kB gzip and still triggers Vite's size warning. `Get-FileHash` matched all 15 production image files to `public/`. The benchmark traces above retain the measured pre-residency-correction build and the Owner's recorded decision.

**VERIFIED** — The corrected source passed `npm.cmd run test:browser` again (2/2 in 2.8 minutes), `node.exe tools/verify-preview.mjs`, and `node.exe --import tsx tools/verify-route-surface.ts`. The production preview again loaded 15 images and reported zero errors. The repeated terrain probe measured the same 0.177–0.453 m range over all 178,596 samples. Newly rendered hairpin and lagoon frames retained the reviewed composition.

## Reproduce the captures

Run `npm.cmd run dev -- --port 5173 --strictPort` before the following PowerShell commands. The capture tool intercepts the development module in its own browser and supplies regular throttle, brake and steering inputs.

```powershell
$env:START = '420'
node.exe tools/drive-qa.mjs .vite/m03-takeover/final 5173 bench 35 'low,medium,high'
node.exe tools/drive-stats.mjs .vite/m03-takeover/final/low-bench.json
node.exe tools/drive-qa.mjs .vite/m03-takeover/matched 5173 match-m02 0 low
$env:QA_RATE = '8'
$env:QA_REPEAT = '1'
node.exe tools/drive-qa.mjs .vite/m03-takeover/traversal-fixed 5173 traverse-m03 360 low
```

The matched-performance table uses runtime commit `0cae7c62eed99b8e6eeb3572ed2c3c052e97a8db`. Use separate output directories to keep historical traces. The accelerated replay checks world streaming and driving coverage. Its frame times use the accelerated schedule and are excluded from the matched-performance table.
