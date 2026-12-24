# Milestone 03 — Complete Hải Vân Pass

Progress record for resumable engineering work. Owner acceptance remains pending.
Last updated: 2026-12-24 (engineering takeover in progress).

## Takeover preflight

- **VERIFIED** — Worktree `C:\Projects\vietnam-coastal-drive`, branch `feature/m03-full-hai-van-pass`. `git fetch origin`, `git ls-remote` and GitHub commit lookups confirm that `34c3c09` is an ancestor of the handover head `a3fc3c843212fca427e1f2fb81e7d072e0bc0fa9`, on the remote branch as well as locally. `origin/main` is `5e2304df96c9b0703806132350496efa527ce718`, the accepted M02 evidence commit. No tracked edits at takeover. All local research files and the ZIP remain in place.
- **VERIFIED** — GitHub authentication is active. Public repository, [PR #1](https://github.com/haibt163/vietnam-coastal-drive/pull/1) open and ready for review, feature branch into `main`, no configured Actions workflows or check runs. Owner acceptance and approval to merge are pending.
- **VERIFIED** — `npm.cmd run typecheck`, `npm.cmd test` (18/18), and `npm.cmd run build` passed. Vite reported 661.22 kB main JS and the existing chunk-size warning. Screenshot inspection works. Actual machine is the Dell XPS L521X, Core i7-3632QM, Windows 10 Home, with Intel HD 4000 and NVIDIA GT 640M adapters enumerated.
- **FAILED at handover** — In the matched 35 s Low run from 420 m, Intel HD 4000 and 1280×720 Chrome averaged 51.57 FPS with a 15.56 FPS 1% low, 50.2 ms p99, 83.6 ms worst, and a minimum rolling second of 38 FPS. Mean 266 calls and 413,680 triangles. The run reached 893.36 m without contact. The 1% low missed 20 FPS. The earlier 10 s result remains below.
- **Latest verified remote checkpoint before driving** — `dd028f05ebaadbcff54c49ec5e3f79b1d30c55ed` records preflight and the standing sync rule in `AGENTS.md`.

## Driving checkpoint

- **VERIFIED** — `npx.cmd tsx --test tests/simulation.test.ts` passed 11/11. The car uses progressive pedal response and speed-sensitive steering, with grade-dependent gravity and cruise, a combined tyre grip limit, resistance, engine braking and constrained pitch and roll. The existing tyre, engine, wind and coastal sounds respond to cornering and location. Full fixed-step runs reached both ends with zero contacts. Binary steering and pedal inputs negotiated the 9.01 m centreline hairpin in both directions.
- See [M03 driving measurements](M03-DRIVING.md) for the controlled acceleration, braking, gradient and cornering checks. Camera and sound integration are being verified in the rendered browser.
- **Latest verified remote checkpoint before integration** — `c0fdcef41435ac431ff453eb40251e3af1bc82b1` carries the handling changes and measurement fixture.

## World and streaming integration

- Added an original Hải Vân Quan, Vietnamese signs and distance posts, coastal railway, northern scenery and café, lagoon-specific water, and a paved turnaround at Lăng Cô. The old lookout is an intermediate stop with the M02 centreline preserved. The HUD follows route sections and heading, and the hood and driver views mount to the chassis. Chase clearance samples rendered terrain under the smoothed camera boom.
- **VERIFIED** — Comparative Node probes kept nearest-road and capped shoreline results identical at 9,615 positions. Summit Low cold terrain and vegetation flush dropped from 6.84 to 3.35 s in the same headless probe. Shoreline and projection searches, redundant outcrop jobs and repeated instance uploads were reduced. The far foliage batch retains the previous silhouettes and atlas textures. It uses one draw per occupied block for the three distant species. The coast source subset is tracked under `data/`. The generator reproduces the existing runtime polygons with no source diff.
- **FAILED in intermediate run** — Batching recovered 54.71 FPS average and a 41 FPS minimum rolling second in the matched 35 s Low test, at 198 calls and 396,822 triangles. The measured 19.28 FPS 1% low was 0.72 FPS below target. The isolated pre-batch run had 243 calls and 14.31 FPS 1% low. The final integrated shaders and expanded scenic work require separate measurements.
- **VERIFIED** — 475.04 m modeled summit at 10,002 m. Follow-up 30 m SRTM data returned 484 m along the fitted road and 489 m at the gate. The municipal pass estimate is approximately 500 m. The grade-capped driving profile is retained as a gameplay approximation. See [asset and geographical notes](ASSETS.md).
- **VERIFIED** — Integrated `npm.cmd run typecheck`, `npm.cmd test` (24/24) and `npm.cmd run build` pass. Vite output is 690.37 kB main JS, 201.59 kB gzip, with the existing chunk-size warning. The browser controls test passed, including north and south finish notices, the keyboard turnaround at Lăng Cô, southbound recovery, both directions of cruise on the southern grade, preset changes and the running audio context.
- **Latest verified remote integration checkpoint** — `161a3cd31c7d7b04af92c1a4c0dd66e9a03054f6` carries the complete route, camera and streaming integration.

## Visual correction checkpoint

- **VERIFIED** — The integrated browser suite passed 2/2 before the second visual pass. In the original 9,196 m capture, thin white edge strips intermittently cut into the asphalt. Deep terrain skirts affected the slope normals along tile boundaries. The corrected Low capture shows continuous edge paint and no dark diagonal bands at the inspected hairpin. The extension now shades worn edge paint on the pavement itself and computes top-surface normals separately from skirt triangles. The accepted southern edge markings retain their original geometry.
- **VERIFIED** — On the corrected build, `npm.cmd run typecheck`, `npm.cmd test` (24/24), and `npm.cmd run build` pass. The 692.21 kB main bundle still triggers Vite's chunk-size warning. The terrain regression compares the surface edge normals against a skirt-free reference.
- **Latest verified remote correction** — `0cae7c62eed99b8e6eeb3572ed2c3c052e97a8db`.
- **Owner decision** — The measured 49.9 FPS Low and 45.0 FPS Medium averages on the Dell XPS L521X are accepted. The original 20 FPS Low 1% low threshold is deferred as an acceptance gate for this hardware. Historical misses remain documented. Gameplay-breaking interruptions, leaks, missing scenery and crashes remain in scope. Overall milestone acceptance and merge require separate Owner approval.
- **VERIFIED** — Corrected build passed the full browser suite (2/2), production preview with audio and mute checks, and 178,596 mesh clearance samples. The viewer passed browser decoding for 38 images, the two M02 camera comparisons and both moving clips. I inspected the route sweep, camera samples and frames from both clips.
- **FAILED under accelerated traversal** — The pre-correction 8× run reached both ends with zero contacts. Northbound, 56 rendered frames lacked detailed ground under the car or camera, and sampled residency reached 282 detail tiles while the far-terrain count briefly reached zero. The new queue-pressure fixture also reproduced excess residency on the previous code at 217 tiles. The isolated correction keeps only displayed and incoming detail squares and serves foreground ground and nearby coarse terrain ahead of speculative work. Both targeted tests pass in `.vite/m03-takeover/stream-candidate`.
- **VERIFIED** — The bounded-residency correction is integrated. `npm.cmd run typecheck`, `npm.cmd test` (25/25) and `npm.cmd run build` passed. The new test kept the queue busy with one mesh publication per update, checked retention of nearby coarse terrain and enforced the two-square detail bound. Main JS is 692.71 kB, 202.36 kB gzip, with the existing Vite warning.
- **VERIFIED** — The latest runtime checkpoint `5d6e4b5e2514e9764e85fcf8d02db5d9c810ab75` is pushed. Its browser suite passed 2/2, production preview passed with all 15 local image assets, and the separate 178,596-sample mesh probe passed. I re-inspected the newly rendered hairpin and lagoon views.
- **VERIFIED** — First corrected 8× northbound pass reached 19,837.11 m with zero contacts and detailed terrain under the car and camera in all 8,904 frames. Peak sampled detail tiles fell from 282 to 96 and minimum sampled coarse chunks rose from zero to 19.
- **FAILED in accelerated stress** — The corrected southbound pass reached 4.97 m with zero contacts. There were 19 frames without detailed terrain under the car out of 8,908, beginning at 10,828.06 m. The camera's detail probe stayed covered. This test runs at 8× normal simulation speed. Reproduction at normal speed is unverified.
- **Session checkpoint** — `C:\Projects\vietnam-coastal-drive`, branch `feature/m03-full-hai-van-pass`. The last runtime commit is `5d6e4b5e2514e9764e85fcf8d02db5d9c810ab75`. The development server returned HTTP 200 at `http://127.0.0.1:5173/` and remains running. The third corrected pass was still running in Node process 19440. Original captures are in `.vite/m03-takeover/traversal` and corrected traces write to `.vite/m03-takeover/traversal-fixed`.
- **Next action** — Recheck Git/PR state and the third trace. Run the local `probe-m03` QA tool change at normal speed with `$env:DIRECTION='-1'` and `$env:START='11200'`, then `node.exe tools/drive-qa.mjs .vite/m03-takeover/probe-normal 5173 probe-m03 38 low`. It currently passes `node.exe --check` only and is intentionally uncommitted. Investigate any normal-speed ground miss. Then use `.vite/m03-takeover/replay-report.mjs` to collect the original and corrected traces into review evidence, verify `Start-Drive.cmd`, push the tested QA tool and final record, update PR #1, and confirm the server stays up. Owner acceptance and merge approval are pending.

## Handover checkpoint — full-route simulation tests verified

Changed after the streaming checkpoint:

- `tests/simulation.test.ts` updated from the old 3 km contract to the full
  19,842 m station route:
  - continuity test now checks route length bounds, 3D surface length,
    maximum grade, the surveyed ~9.0 m minimum radius, heading continuity and
    self-separation;
  - nearest-projection test checks exact centreline projection plus lane-offset
    projection and terrain clearance across the whole route, with an explicit
    allowance for adjacent-segment projection at the tight hairpins;
  - both autonomous pure-pursuit traversals now run for up to 2,400 simulated
    seconds and assert full-route completion (northbound and southbound).

VERIFIED in this handover checkpoint:

- `npm.cmd test` — **18/18 pass**. Full-route simulation traversals:
  - northbound: 1,452.2 s, 19,834.0 m travelled, max offset 3.02 m,
    0 collisions;
  - southbound: 1,453.8 s, 19,834.2 m travelled, max offset 2.78 m,
    0 collisions.
- `npm.cmd run typecheck` — pass.

Still UNVERIFIED / outstanding from this checkpoint (no code changes here):
full-route browser tests (`tests/browser.spec.ts` still contains 3 km
finish/inspection assumptions), full-route browser traversal both directions,
Medium/High benchmarks, Low 1% low improvement, Step 3 route identity/materials,
Step 4 handling/camera/audio measurements, and production preview/launcher.
The local dev server was stopped and no session background jobs remain running.

## Streaming + performance checkpoint (committed on top of 4c59e2e)

Changed in this checkpoint:

- `src/route.ts`: replaced the per-vertex global terrain kernel with a fast hybrid
  model: a 64 m bilinear macro grid of road elevation and road-to-shore distance
  (built by splatting 32 m road samples in the constructor), analytic ridge /
  ravine / shoreline relief, a local distance-kernel cross-section limited to
  the 72 m road corridor, and a near-pavement anchor so pavement never floats or
  sinks. Station cut parameters are precomputed per 4 m station. Accepted M02
  first-3 km uses the original M02 terrain maths (lookout spur preserved) and
  heading-normal cross-sections up to 3000 m, easing to segment normals by
  3250 m. Added shared `isOpenVista()` windows (first 3 km identical to M02,
  then summit / northern coastal sections only).
- `src/environment/terrain.ts`: lazy `TerrainSystem` replacing eager full-bbox
  construction. 128 m detail tiles are loaded in an active square around the
  streamed centre (half 3 tiles Low/Medium = 896 m, half 4 High = 1152 m),
  with static seam-safe edge resolutions, outer skirts, 1024 m far chunks on
  a 64 m grid (far fragments discarded inside the active detail rectangle by
  shader uniform), and 256 m streamed cliff-outcrop chunks. Tile generation is
  generator-based so frame budgets stop between rows. `flush(position)` loads
  a complete set synchronously; jumps >120 m reset detail coverage.
- `src/environment/vegetation.ts`: lazy 128 m block `VegetationSystem`.
  Roadside understory is generated per road station from a fixed per-station
  RNG and only plants belonging to the current block are added; forest uses
  the block-coordinate seed (`73856093/19349663 ^ 718`) independent of load
  order. Near/far LOD instancing and per-batch culling are preserved; new
  blocks are culled individually, full cull every 16 m. Block generation is
  incremental with a generator budget.
- `src/environment.ts`: look-ahead centre (110/145/185 m by preset), streaming
  budgets (terrain 2.6–4.2 ms, vegetation 2.0–3.2 ms), synchronous flush on
  far jumps (>220 m), environment stats, resource disposal.
- `src/main.ts`: `inspect()` flushes the streamed world before the frame and
  snapshot exposes environment stats.
- `src/environment/foliage-texture.ts`: safe base URL and 1×1 DataTexture
  fallback for headless tests.
- `tests/terrain.test.ts`: rewritten for streamed `createTerrain` (`flush`,
  raycast clearance, tile seams, incremental streaming/unload bound, outcrops).

VERIFIED in this checkpoint:

- `npm.cmd run typecheck` — pass.
- `npx.cmd tsx --test tests/geography.test.ts tests/terrain.test.ts` — 11/11 pass.
  Includes full-route terrain/nearest checks, hairpin continuity, M02 regression,
  all three presets' streamed mesh clearance/seams/outcrops, and incremental
  streaming/unload.
- `npm.cmd run build` — pass (661.22 kB JS, 189.69 kB gzip; Vite >500 kB warning).
- First 3 km vs accepted M02 (`5e2304d`): sampled `route.at()` difference
  0.0000 m for s <= 3000 m; terrain mean difference 0.000 m, max 0.044 m up to
  s = 2900 m.
- Dev server browser smoke (Playwright, Chrome, 1280×720, ANGLE Intel HD
  Graphics 4000, Low, 1280×720, generated screenshots under ignored
  `.vite/m03-check/`): no page errors or console errors. Visual inspection of
  `500`, `3000`, `7000`, `9200`, `10000`, `15000` chase views: 500 m scene
  matches the accepted M02 composition; 7 km and 15 km show dense forest;
  9.2 km hairpin shows cut faces, guardrail and road; 10 km is the open summit
  section. Water plane renders blue south of the climb; northern lagoon/sea
  was NOT yet inspected at close range.
- Streaming flush timings observed in browser `inspect()` (terrain + vegetation
  + outcrops, cold jump, Low): 500 m ~0.9 s, 3 km ~1.7 s, 7 km ~4.8–5.0 s,
  9.2 km ~2.9 s, 10 km ~6.7–7.0 s, 15 km ~4.1 s. Dev page ready in ~6.2–6.3 s.
- Low moving-pilot quick benchmark (10 s from 500 m, 1280×720, HD 4000):
  **47.1 average FPS, 13.0 FPS 1% low, 66.9 ms p99, 289 draw calls,
  461,695 triangles, 28 textures, 261 geometries, 105.9 m travelled**.
  Initial 8 s run: 46.2 average FPS, 14.1 1% low. These are below the Low
  1% low 20+ / sustained target; 50–67 ms frames recur during streaming and
  even with idle streaming (`pending 0`, `queued false`), so responsiveness
  work remains. Medium/High FPS not measured.
- Draw-call/triangle snapshots elsewhere (Low, static inspect): 3 km 153 calls
  / 286k tris; 7 km 285 / 342–392k; 9.2 km 191 / 244k; 10 km 323–326 / 382–389k;
  15 km 296 / 380k.
- Water map Node fallback builds in ~130 ms; no raster water asset is added.

Known defects / limitations from this checkpoint:

- Terrain full-route mesh clearance is tested at 500 m for all presets and
  terrain heights at 20 m steps full route; rendered mesh clearance was not
  re-raycast at every station/preset.
- Far chunks overlap outside the active detail square; at the square frontier
  near the road, 64 m far interpolation can differ from adjacent high-resolution
  detail tile edges (mitigated by 8 m skirts and the far fragment discard,
  not eliminated). Seam near-road at frontier not inspected visually.
- Vegetation blocks outside loaded terrain use `route.terrainHeight` fallback;
  far mesh vs plant-height mismatch can sink/raise far impostors slightly.
  Canopy shading (`ground.shade`) is baked only into currently loaded terrain
  tiles; reloaded tiles lose baked plant occlusion. Understory RNG is
  per-station/per-entry, so first-3 km plant positions are not byte-identical to
  M02 (density/style preserved).
- Full `npm.cmd test` still fails baseline simulation tests expecting a 3 km
  route and southbound autopilot stop near 13,133.8 m; not addressed here.
  Browser tests still hardcode 3 km inspections/finish notice and were not
  updated or run. Preview smoke, Start-Drive.cmd, full 19.8 km traversal,
  memory-growth and camera-clearance checks not run.
- Streaming active-square transitions and culling can coincide with 50–67 ms
  frames; no hitch-free guarantee yet. Initial `inspect`/jump flush blocks the
  main thread for roughly 1–7 s depending on location and preset.
- Step 3 identity work is not done: road-materials still has the untapered
  right-edge GLSL formula and 3 km `roadShade` windows; legacy finish sign at
  ~2967 m and hardcoded lookout walls/stall remain; no summit Hải Vân Quan,
  Lăng Cô approach identity, km markers, extra cafés, railway cues, contextual
  signs, northern distant land/city, or full-route vegetation species tuning.
- Step 4 vehicle/camera/audio refinement and measured handling tests are not
  done; UI still says 3 km / southern ascent / lookout.
- Summit 475 m vs real ~500 m pass has not been re-audited against the SRTM
  samples since handover.

## Step 1 checkpoint — land/water and nearest-road model

Added:

- `src/geography-data.ts` (generated by `tools/build-geography.mjs`): composite
  2D ocean boundary, Đầm Lập An lagoon polygon and Hòn Sơn Chà island from the
  OSM extract, fitted to the extension with an affine transform (mean control
  residual 0.038 m, max 0.067 m). The accepted M02 southern coast is preserved
  until z = 2,950 m and joined smoothly to the OSM coast near z = 3.74 km.
- `src/geography.ts`: z-bucketed 2D point-in-polygon water classification
  (`ocean` / `lagoon` / `land`) and an indexed shoreline-distance lookup.
- `tests/geography.test.ts`: 2D land/sea/lagoon checks, submerged sea/lagoon
  beds, dry Lăng Cô causeway, full-route terrain clearance, brute-force nearest
  road checks at hairpins, hairpin/loop terrain continuity and M02 first-3 km
  regression values.
- `Route.nearest()` now has an exact coarse segment-grid fallback outside the
  dense local cells; `Route.at()` keeps M02 heading-normal cross-sections in
  the first 3 km and eases to segment normals on the extension.
- `Route.terrainHeight()` keeps the accepted M02 terrain math for z <= 3.35 km
  (cross-faded to the new field by 4.75 km). The new field is a continuous
  distance-kernel cross-section blend of nearby 4 m road stations, with smooth
  uphill/seaward side transitions, so stacked hairpins no longer step in
  elevation. Shoreline slope and water depth come from the real 2D map.
- `src/environment/water.ts` now renders a 1024² 2D water/depth field
  (ocean, lagoon, signed shore distance) over the whole peninsula and both bays,
  with land fragments discarded from the water plane; boats placed in verified
  southern, northern and lagoon water positions.
- Terrain, vegetation and distant-city consumers replaced `coastX` / `westCoastX`
  usage with the 2D land mask.

VERIFIED in this checkpoint:

- `npm.cmd run typecheck` passes.
- `npx.cmd tsx --test tests/geography.test.ts` -> 5/5 pass.
- First 3 km vs accepted M02 (`5e2304d`): `route.at()` difference 0.0000 m for
  s <= 3000 m; terrain difference mean 0.000 m, max 0.044 m over sampled points
  within 2.9 km. M02 lookout widening/terrain regression values asserted in test.
- Full-route terrain clearance (s 5..length-5 step 20, 8 offsets) passes
  without road penetration or shoulder gap failure.
- Water map fallback builds in ~130 ms in Node; browser canvas/Chamfer path is
  used at runtime.

NOT YET DONE from this checkpoint: terrain/vegetation streaming, water visual
in-browser verification, full terrain mesh tests, simulation/UI updates.

## Repository state

- Branch: `feature/m03-full-hai-van-pass`
- Base: `5e2304d` (Milestone 02 evidence), with `96687c0` and `916334b` in history.
- M03 commits:
  - `eaef075` — extend route model to the real-data Hải Vân Pass alignment.
  - `6eca05a` — complete surveyed Hải Vân route alignment and grade-capped profile.
- Before this progress-record update, the tracked working tree was clean; no source changes are uncommitted.
- Untracked Owner asset: `vietnam-coastal-drive.zip` — preserve; never commit or remove.
- Untracked research files remain in the repository root. Preserve useful provenance; clean disposable files later.
- Temporary research output under `.vite/` (including OSM tile images) is ignored and must not be bundled.

## VERIFIED

- `npm.cmd run typecheck` passes on the current tracked tree.
- Route geometry (`npx.cmd tsx .vite/route-metrics.ts`):
  - Length: **19,842 m**, 9,922 samples at 2 m spacing.
  - Maximum grade: **8.66%** on the accepted legacy prefix; **8.00%** on the extension.
  - Summit: **475.0 m at 10,002 m**; start 16.0 m; northern terminus 9.0 m.
  - Minimum curve radius: **9.01 m** at ~9,196 m (first mountain hairpin).
  - Maximum 2 m heading change: **12.79°**.
  - Minimum self-separation: **21.63 m** at ~9,140/9,270 m.
- Accepted 3 km prefix control points are unchanged. Lookout widening at
  2,835–3,210 m is retained and tapers back to 4.0 m.
- `rightEdgeWidth(s)` is exported from `src/route.ts` and `Route.rightEdge()` delegates to it.
- The route is a real-data QL.1 Đèo Hải Vân alignment, not a stretched 3 km curve.

## New geographical research (this checkpoint)

- Retrieved OSM coastline and water features for the Hải Vân/Lăng Cô area into
  `research-coast-water.json` (29 coastline ways, 163 water ways). Source:
  OpenStreetMap via the `maps.mail.ru` Overpass mirror, ODbL 1.0.
- Đầm Lập An lagoon is OSM way `139993850` (501 points). Under the current
  approximate game/OSM similarity fit its game-space bounding box is roughly
  x = −9,560…−3,661, z = 11,123…16,521.
- The route end maps near OSM `16.22397, 108.08272` (Lăng Cô town/railway
  approach). Route stations around 19,500–19,750 m fall inside or immediately
  beside the lagoon polygon under the approximate fit.
- A temporary stitched OSM tile image (not bundled) was inspected visually. It
  confirms that the Lăng Cô lagoon/bay lies west/south-west of the northern
  descent, with the road approaching the lagoon inlet and town near the
  northern terminus. The game route also loops and reverses in z between
  roughly 17,000 and 19,842 m.
- The similarity fit between game route and OSM chain has approximately 100–123 m
  residual. Treat shoreline/landmark positions as approximate, not surveyed.

## Critical architecture finding

The current `coastX(z)` / `westCoastX(z)` model is **not valid for the full
winding route** and must be replaced before streaming or visual verification:

- For the southern climb, the sea is east of the route and the accepted 3 km
  analytic coast should be preserved.
- North of roughly z = 5,400 m, a single x-vs-z coast function switches to the
  west side. The road itself winds and reverses in z, so the coast can end up
  east of the road at some stations (for example, near z ≈ 11,172 m the road is
  around x ≈ −3,903 while `westCoastX` is around −3,028).
- `terrainHeight()` uses `atNorthing(z)` to choose a cross-section. That is
  invalid where multiple road segments share a z value, especially at
  switchbacks and the northern loop.
- `createTerrain()` skips tiles with `x > coast + 130`; with the current
  northern `coastX`, tiles containing the northern road can be skipped.
- `water.ts` assumes ocean is east of the road, its coastline texture covers
  only z ≈ −3,200…6,000, and its plane is centered for the southern bay.
- `createDistantLand`, `createDistantCity`, and boat positions are still
  hardcoded for the southern bay.

## Data sources and provenance

- OpenStreetMap QL.1 Đèo Hải Vân chain: `research-osm-chain.json` (19,312.6 m,
  893 south-to-north points), ODbL 1.0.
- OpenStreetMap coastline/water extract: `research-coast-water.json`, ODbL 1.0.
- OpenTopoData SRTM 30 m elevation: `research-srtm-samples.json` and
  `research-srtm-samples-response.json` (south→north, d = 1,500–19,000 m).
- OSM landmarks: `research-landmarks.json`; North–South Railway:
  `research-rail.json`.
- Hải Vân Quan OSM way `466418347` centre: 16.1877471, 108.1312899.
- Lăng Cô viewpoint OSM node `4943668921`; Lăng Cô railway station node
  `14041478565`.
- `research-srtm-response.json` is north→south; do not use it for south→north
  station mapping.

## Geographical compromises

- Original 3 km fictional prefix preserved per Owner instruction; extension
  joins it with a tangent-continuous transition and documented re-alignment.
- Route distance is derived from the final smoothed polyline, not artificial
  stretching.
- SRTM 30 m samples (about 30 m horizontal resolution, several metres vertical
  uncertainty under forest) are resampled and lightly smoothed; the coastal
  terminus is clamped to a 9 m datum. This is not a surveyed road profile.
- OSM landmark and shoreline coordinates are approximate after the game
  similarity fit; do not claim surveyed accuracy.
- The accepted 3 km coastline is an authored visual compromise and should be
  preserved as closely as practical while the extension uses the real-data
  orientation.

## Remaining work — ordered resume plan

### 1. Fix land/water orientation and terrain field (highest priority)

- Replace the single `coastX`/`westCoastX` assumption with a route-aware land /
  water model that supports:
  - southern/eastern Đà Nẵng Bay coast (preserve accepted 3 km appearance);
  - northern Lăng Cô lagoon/bay west/south-west of the descent;
  - land and mountain terrain around hairpins and the northern loop;
  - a smooth transition between southern and northern coastal regimes.
- Prefer a compact, deterministic 2D water mask or OSM-derived simplified
  coastline/lagoon polygons with ODbL attribution. Keep the road corridor and
  shoulders always above water.
- Replace `atNorthing(z)` in `terrainHeight()` with route-nearest logic or a
  route-aware terrain field. Ensure `terrainHeight()` returns below-water
  values in ocean/lagoon areas and that terrain tile skipping uses the land
  mask rather than `x > coast`.
- Make nearest-road lookup efficient for points outside the current cell
  radius (current `findNearest()` can scan all 9,922 points when no cell is
  found). Add a coarse fallback or larger spatial index before terrain
  streaming.
- Re-run road/terrain clearance checks along the full route, including the
  northern loop and hairpins.

### 2. Terrain streaming

- Replace eager full-bbox terrain construction in `src/environment/terrain.ts`
  with lazy 128 m tile creation around the current route position.
- Add predictive loading ahead, retention behind, deterministic resolution,
  seam-safe boundary interpolation, resource disposal, and shared materials.
- Make `createRockOutcrops()` lazy/chunked rather than looping the full route.
- Integrate streaming into `src/environment.ts`; remove the current prebuilt
  tile distance culling (`terrainDistance` 4600/6900/8200).
- Expose a flush/update hook for tests and screenshot inspection.

### 3. Vegetation streaming

- Convert `src/environment/vegetation.ts` from eager full-route bins to lazy,
  deterministic 128 m blocks seeded by block coordinates.
- Preserve near/far LOD materials and existing instanced batching.
- Load ahead, retain around the vehicle, dispose far behind, and avoid global
  RNG ordering so presets and reverse traversal remain deterministic.
- Verify no missing scenery during reverse traversal and no abrupt tree
  appearance at chunk boundaries.

### 4. Water, distant scenery, and boats

- Extend `src/environment/water.ts` plane and coast mask to cover the full
  southern bay and northern Lăng Cô lagoon/coast.
- Fix shader orientation/foam so water is correct on both sides of the route.
- Update boat positions for the full route; add justified northern/coastal
  vessels.
- Generalize `createDistantLand` headlands and `createDistantCity` for the
  northern/Lăng Cô horizon while preserving the southern Đà Nẵng identity.

### 5. Road materials and Vietnamese identity

- Import shared `rightEdgeWidth` into `src/road-materials.ts` instead of the
  hardcoded `4.0 + 5.5 * smoothstep(2835, 2895, ...)` formula.
- Generalize `roadShade()` woodland windows beyond the original 3 km.
- Keep the original 3 km lookout as an intermediate stopping area; remove the
  legacy “finish” sign at ~2,967 m and the end-of-route rail/parking logic that
  assumes the old endpoint.
- Add Hải Vân Quan summit identity, Lăng Cô approach identity, distance markers,
  red/white delineators, railway cues, and a small summit/Lăng Cô café or
  stopping area where justified.
- Preserve existing road geometry, markings, guardrails, drainage, and accepted
  M02 materials.

### 6. UI and main integration

- Update `src/ui.ts` and `src/main.ts` from `3 KM`, `SOUTHERN ASCENT`,
  `3.00 km remaining`, and “YOU'VE REACHED THE LOOKOUT” to the complete pass
  identity and Lăng Cô endpoint.
- Add section names for southern ascent, Hải Vân Quan summit, northern descent,
  and Lăng Cô.
- Make the dev `inspect()` hook flush streaming before screenshots/tests.
- Preserve controls, cameras, cruise control, recovery, pause, fullscreen,
  hideable HUD, and audio.

### 7. Vehicle simulation and camera refinement

- Incrementally refine `src/simulation.ts`: progressive throttle, engine
  braking, gravity-assisted downhill acceleration, rolling/aero drag,
  progressive braking, speed-sensitive steering, realistic turning radius,
  cornering limits, body roll/pitch, stable reverse/low-speed handling, and
  guardrail collision response.
- Preserve keyboard usability at tight hairpins.
- Validate chase/hood/driver camera clearance against terrain, cuts, trees, and
  vehicle; keep camera smoothing natural.
- Add measured tests for acceleration, stopping distance, turning radius, hill
  climbing, downhill coasting, cornering, cruise on gradients, and recovery.

### 8. Tests and verification

- Update `tests/simulation.test.ts` (currently asserts 3,000 m and a 500 s
  traversal) for the 19,842 m route, both directions, hairpin nearest-road
  correctness, guardrail/collision handling, recovery, and cruise on gradients.
- Update `tests/terrain.test.ts` for lazy streaming and representative/full-route
  clearance checks without weakening coverage.
- Update `tests/browser.spec.ts` (currently hardcodes `inspect(2997)`, 0–3000 m
  screenshots, and the old finish notice) for every kilometre and landmarks,
  three cameras, three presets, reverse traversal, no missing scenery, memory
  stability, and render statistics.
- Required commands after implementation:
  - `npm.cmd run typecheck`
  - `npm.cmd test`
  - `npm.cmd run build`
  - `npm.cmd run test:browser`
  - production preview smoke test (`tools/verify-preview.mjs`)
  - full-route traversal both directions
  - Windows `Start-Drive.cmd` verification
- Capture and inspect screenshots at every kilometre and landmarks, including
  the original 500 m scene, original 3 km lookout, southern ascent, forest,
  exposed rock, hairpins, summit/Hải Vân Quan, northern descent, Lăng Cô
  panorama, and final destination. Do not claim visual verification from file
  existence alone.

### 9. Documentation and cleanup

- Update `docs/ASSETS.md` with OSM ODbL attribution and SRTM/OpenTopoData
  provenance.
- Update `docs/RESEARCH.md` with the new coastline/lagoon findings,
  transformations, compromises, and uncertainty.
- Update `README.md` for the complete pass and launcher.
- Clean disposable untracked research files while preserving useful provenance
  and `vietnam-coastal-drive.zip`.
- Leave the local server running at `http://127.0.0.1:5173/` for Owner testing.

## Known defects / open items

- `src/route.ts` coast functions and `terrainHeight()` are not yet valid for the
  northern winding route; this is the blocking defect.
- Terrain and vegetation are still eagerly built for the full route.
- Water plane/texture, boats, distant land, and distant city remain
  southern-bay-specific.
- Road signs, stall, end rail, parking, and UI still assume the 3 km endpoint.
- `tests/simulation.test.ts`, `tests/terrain.test.ts`, and
  `tests/browser.spec.ts` still contain 3 km assumptions.
- No full-route browser traversal, screenshots, performance measurements, or
  production preview verification has been run since the route extension.
- No remote repository, merge, or Owner acceptance claim has been made.
