# Milestone 01 — playable prototype assessment

- **Date** 23 December 2026
- **Branch** `feature/hai-van-prototype`
- **Status** Local playable prototype, pending Owner acceptance

## Implementation

The original browser experience includes a 3 km northbound mountain-road alignment, cambered two-lane asphalt, yellow and white markings, steel guardrails, concrete drainage, retaining walls, red-and-white delineators, Vietnamese signs and a widened final lookout with a refreshment stall. The terrain includes tropical broadleaf forest, palms, banana plants, shrubs, exposed rocks, coastal water, distant mountains, fishing boats and a small abstract skyline.

The fixed-step vehicle model shares the same distance-sampled route as the road and terrain. It implements acceleration, reverse, progressive braking, steering return, speed-sensitive steering, grip constraints, longitudinal grade, chassis pitch and roll, handbrake, collision constraints, recovery and cruise control. The original car includes animated wheels, brake lights and a driver interior with a dynamic instrument display. Chase, hood and driver cameras are available.

Web Audio synthesizes engine, road, wind, ocean and bird sounds locally after user interaction. The interface includes a live scenic title screen, graphics and audio settings, keyboard controls, pause, fullscreen, hideable HUD, route progress and an optional rendering statistics display.

The scene uses adaptive terrain meshes, grid-accelerated nearest-route queries, frustum culling, instanced vegetation and infrastructure, distance-based foliage detail, shared materials and disposable quality-specific environment resources. Low quality avoids real-time shadows and alpha-heavy vegetation. Medium and high use increasingly detailed vegetation and shadow maps.

## Acceptance evidence

| Requirement | Status | Evidence |
| --- | --- | --- |
| Dependencies install successfully | VERIFIED | Locked `npm.cmd ci` completed, 30 packages installed. |
| Dev server starts | VERIFIED | Vite listening at http://127.0.0.1:5173/. |
| Build and type checking | VERIFIED | `npm.cmd run typecheck` and `npm.cmd run build` passed. |
| Browser loads without application errors | VERIFIED | Playwright asserts no page or console errors. |
| Continuous approximately 3 km road | VERIFIED | 3,000 m planar alignment, 3,004.57 m measured 3D polyline length, maximum grade 8.66%, minimum curvature radius 19.64 m. |
| Acceleration, braking, reverse, steering and handbrake | VERIFIED | Unit simulation tests and browser keyboard interactions. |
| Camera switching | VERIFIED | Three modes, static and moving captures. Moving mount error below 0.01 m for hood and driver. |
| Recovery and cruise control | VERIFIED | Unit and browser tests. |
| Entire route driveable in either direction | VERIFIED | Actual simulation stepped at 60 Hz with continuous pedal and steering guidance for both end-to-end drives. |
| Barrier collisions | VERIFIED | Collision count and lateral envelope checked in simulation and browser. |
| Audio after interaction | VERIFIED | AudioContext is running after Start. Independent Chromium SwiftShader test measured synthesized output RMS 0.03315 and muted output RMS 0. |
| Low, medium and high presets | VERIFIED | Browser switched through all three presets and captured each. |
| Hide HUD, pause, resume and fullscreen | VERIFIED | Browser keyboard and UI tests, including entering and exiting fullscreen. |
| Start and finish usable | VERIFIED | Simulation drives both endpoint approaches, browser start and lookout notification confirmed. |
| Representative screenshots | VERIFIED | All seven route checkpoints plus opening, reverse-direction coastal view, turnout and camera captures visually inspected. |
| Terrain and camera clipping | VERIFIED | 10,818 mesh raycasts across three quality presets, no missing or intersecting ground. No major clipping observed in captured views and moving camera checks. Exhaustive obstacle clearance under every possible steering input remains UNVERIFIED. |

## Deterministic driving and terrain results

The end-to-end tests supplied steering, accelerator and brake input to the actual simulation every 1/60 second. The tests initialized at 3 m and 2,997 m to leave room for the car body at the road endpoints. The vehicle drove forwards in its correct lane in both directions. No checkpoint jumps were used during traversal.

| Direction | Travelled distance along route | Simulated time | Maximum absolute lateral offset | Collisions |
| --- | --- | --- | --- | --- |
| Northbound | 2,992.11 m | 213.53 s | 2.08 m | 0 |
| Southbound | 2,992.22 m | 207.65 s | 2.05 m | 0 |

For each preset, the mesh test cast downward rays at six lateral offsets every 5 m, including the widened stopping area. All 3,606 samples per preset had 0.183–0.351 m of clearance below the road surface. Distant terrain vertices and bounding spheres were also checked for finite values. The pavement and shoulder faces cover the graded ground.

## Visual review history

- The first visual pass exposed artificial coastal berms, sparse repetitive trees, road and ocean texture aliasing, a plain car rear and non-finite distant terrain vertices. The initial browser visual test failed because of non-finite geometry and missing favicon requests.
- Terrain cross sections were redesigned to slope continuously towards the sea, the final bend was tightened and the lookout turned towards the coast. Tree foliage, density, terrain color, ocean shading and car exterior/interior were reworked. The NaN vertices and favicon were corrected.
- Independent integration review identified mirrored sign text, movement-induced interior camera lag, mute during pause and roadside-object placement inside the collision envelope. The corrections counter-reflect sign textures, attach hood and driver views to the moving car, maintain pause mute and move obstructions outside the vehicle envelope.
- The second pass found drainage geometry intersecting the verge and a large Low preset performance regression from foliage alpha rendering. The verge was widened, drainage faces corrected, a lower-cost opaque foliage LOD introduced and shadow updates limited. Shoulder edges and roadside bases were grounded.
- Corrected screenshots show consistent road alignment, coastal views, readable road infrastructure, varied forest and a stable interior camera. The artwork is still stylized procedural 3D, particularly on Low. Medium and High add substantially more foliage detail.

## Screenshots

The route series was captured at Medium quality using development-only inspection placement at the requested distance, with the first and last placements a few metres inside the route to leave the car on pavement. Placement is used only for visual evidence. The actual traversal tests above use vehicle inputs continuously.

| Checkpoint | Evidence |
| --- | --- |
| Opening | [00-opening.png](../screenshots/00-opening.png) |
| Approx. 0 m | [route-0000m.png](../screenshots/route-0000m.png) |
| 500 m | [route-0500m.png](../screenshots/route-0500m.png) |
| 1,000 m | [route-1000m.png](../screenshots/route-1000m.png) |
| 1,500 m | [route-1500m.png](../screenshots/route-1500m.png) |
| 2,000 m | [route-2000m.png](../screenshots/route-2000m.png) |
| 2,500 m | [route-2500m.png](../screenshots/route-2500m.png) |
| Approx. 3,000 m | [route-3000m.png](../screenshots/route-3000m.png) |

Additional evidence includes the [lookout approach](../screenshots/lookout-approach.png), [southbound bay view](../screenshots/southbound-bay.png), [moving hood](../screenshots/hood-moving.png), [moving driver](../screenshots/driver-moving.png) and [moving Low chase view](../screenshots/low-moving.png).

## Performance and testing environment

The machine reported Dell XPS L521X, Windows 10 Home (19045), Intel Core i7-3632QM (4 cores, 8 threads), approximately 12 GB RAM, Intel HD Graphics 4000 and NVIDIA GeForce GT 640M. Playwright used installed Chrome 159.0.8154.113, headless at 1,280 × 720, WebGL 2. The actual browser-reported renderer was ANGLE (Intel HD Graphics 4000, Direct3D 11). This identifies hardware-accelerated integrated graphics. The NVIDIA GPU has no measured result.

The recorded FPS is the application render-loop frame rate, sampled once per second after settling. The three stationary samples use the same representative 1,500 m view. Moving Low samples use the actual vehicle controls from 1,000 m. The full-route real-time frame rate is unverified.

| Preset and scenario | Measured FPS range | Render calls | Triangles |
| --- | --- | --- | --- |
| Low, stationary | 59.79–59.80 | 424 | 734,454 |
| Low, moving | 59.79–59.80 | 517–540 | 697,415–729,439 |
| Medium, stationary | 14.47–14.71 | 489 | 2,214,923 |
| High, stationary | 9.97–10.28 | 532 | 3,214,398 |

**VERIFIED** — Low exceeded the 30 FPS goal in these short 720p hardware-accelerated samples, including a moving segment reaching approximately 39 km/h. Medium and High rendered at considerably lower frame rates on the selected Intel GPU, so Low remains the default.

See [raw render statistics](../screenshots/render-statistics.json) and comparison screenshots [Low](../screenshots/quality-low.png), [Medium](../screenshots/quality-medium.png) and [High](../screenshots/quality-high.png).

## Commands and results

- `npm.cmd install three@0.180.0` and development dependency installs completed.
- `npm.cmd ci` passed after the first complete browser test, verifying the dependency lockfile. npm reported a blocked esbuild postinstall script, but the platform binary was available and the subsequent build passed.
- `npm.cmd run typecheck` passed.
- `npm.cmd test` passed 11/11 simulation and mesh tests.
- `npm.cmd run build` passed. Vite reported its standard warning for a JavaScript chunk slightly above 500 kB, approximately 574 kB minified and 154 kB gzip.
- `npm.cmd run test:browser` passed 2/2 functional and visual tests (final run approximately 83 seconds). The tests capture screenshot files and renderer statistics.
- `npm.cmd run preview -- --port 4173 --strictPort` served the production build. A separate Playwright Chrome smoke test clicked Start, accelerated to 6 km/h, confirmed zero console or page errors and confirmed that the development-only inspection API was absent.
- `npm.cmd run dev -- --port 5173 --strictPort` started successfully.

## Remaining work

### Must fix / verify now

No blocking functional defect is known in the verified local prototype. The Owner should still judge the experiential quality using the running drive.

### OWNER DECISION

- Accept the geographically inspired fictional alignment for this milestone or select a future georeferenced route that uses appropriately licensed source data.
- Approve the prototype's stylized art direction and hardware-quality trade-off before pursuing a more realistic tourism presentation.

### Future work / UNVERIFIED

- Run longer moving benchmarks on the NVIDIA GT 640M and in the Owner's ordinary interactive Chrome or Edge session. The short headless samples only establish behavior on the browser-selected Intel GPU.
- Further refine realistic vegetation silhouettes, varied exposed rock strata, distant city visibility, wave irregularity and detailed local architecture. The city is an abstract distant set piece and actual landmark visibility is unverified.
- Add more route-specific visual landmarks, local reference-based scenery and improved wide-view composition while preserving Low quality performance.
- Evaluate an offline georeferenced route and elevation dataset if the Owner approves. The prototype does not use actual road coordinates or certified road geometry.
- The collision boundaries and vehicle physics are lightweight approximations. Camera clearance is tested at representative stops and moving segments. Exhaustive contact and camera tests under arbitrary driving inputs remain future work.

Recommended next milestone is visual fidelity and hardware profiling of the same 3 km road, using feedback from the Owner's playthrough before extending route length.

## Governance

This repository was initialized locally on the requested feature branch. All implementation and evidence are local, with no remote or production deployment. No existing project files were present to preserve. The research, assets and technology provenance are documented in [RESEARCH.md](RESEARCH.md) and [ASSETS.md](ASSETS.md).
