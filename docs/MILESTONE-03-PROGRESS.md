# Milestone 03 — Complete Hải Vân Pass

Progress record for resumable engineering work. Owner acceptance remains pending.
Last updated: 2026-12-24 (research/handoff checkpoint).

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