# Milestone 03 — Complete Hải Vân Pass

Progress record for resumable engineering work. Owner acceptance remains pending.

## Status

### VERIFIED
- Baseline: `feature/m03-full-hai-van-pass` from `5e2304d` plus `eaef075`.
- Route alignment extended from the accepted 3,000 m prototype to the complete
  QL.1 Đèo Hải Vân road (south → north) using OpenStreetMap way geometry
  (© OpenStreetMap contributors, ODbL 1.0) and OpenTopoData SRTM 30 m samples.
- Final alignment: **19,842 m**, 9,922 samples at 2 m spacing.
- Maximum grade: 8.66% on the accepted legacy prefix, 8.00% on the extension.
- Summit: **475 m at 10,002 m** (Hải Vân Quan area), northern terminus 9 m.
- Minimum curve radius: 9.0 m at ~9,196–9,220 m (first mountain hairpin).
- Maximum 2 m heading change: 12.8°; minimum self-separation: 21.6 m.
- Accepted 3 km prefix control points unchanged. Lookout widening at
  2,835–3,210 m retained and smoothly tapered back to 4.0 m.
- `terrainHeight` / coast functions generalised for route winding; legacy road
  clearance preserved (max gap 0.29 m at shoulder).

### So far in working tree (uncommitted)
- `src/route.ts` profile, extension polyline and terrain/coast generalisation.
- (next) streaming terrain, vegetation, water, signage, UI and tests.

## Data sources
- OpenStreetMap Overpass extract QL.1 Đèo Hải Vân: `research-osm-chain.json`,
  19,312.6 m, 893 south-to-north points.
- OpenTopoData SRTM 30 m elevation: `research-srtm-samples.json` and
  `research-srtm-samples-response.json` (south→north, d=1,500–19,000 m).
- OSM landmarks: `research-landmarks.json`; North–South Railway:
  `research-rail.json`.
- Hải Vân Quan OSM way 466418347 centre: 16.1877471, 108.1312899 → OSM
  d≈8,773 m → route station ≈10,092 m (summit plateau).

## Geographical compromises
- Original 3 km fictional prefix preserved per Owner instruction; extension
  joins it with tangent-continuous transition and documented re-alignment.
- Route distance is derived from the final smoothed polyline (scale ≈1.006 over
  OSM arc), not an artificial stretch.
- SRTM 30 m samples (horizontal resolution ~30 m, vertical uncertainty several
  metres under forest) are resampled and lightly smoothed; coastal terminus
  clamped to a 9 m datum. Not a surveyed road profile.
- Building/landmark positions are approximate OSM centre points.

## Remaining stages
- Stage A/B/C: route model complete; conditional commit pending.
- Stage D: lazy terrain/vegetation chunks, water/land generalisation, road
  signage and identity for summit/Lăng Cô, vehicle simulation calibration.
- Stage E: full-route tests both directions, screenshots every km + landmarks,
  performance benchmarks, Start-Drive.cmd and docs.

## Known defects / open items
- `createTerrain` currently builds ~3,300 tiles up front for the full bbox —
  must become route-aware chunk streaming before browser use.
- `createVegetation` builds all plants up front — must become chunked.
- `road-materials.ts` roadEdge formula still matches old taper (now shared
  `rightEdgeWidth`); update to import it.
- `road.ts` signs/stall/end rail/parking hardcoded to legacy 3 km end; add
  Hải Vân Quan / Lăng Cô identity and keep the original lookout as an
  intermediate stopping area.
- `water.ts` coast texture range z = −3,200..6,000; extend to northern lagoon.
- `ui.ts` / `main.ts` still show 3 km labels and "reached the lookout".
