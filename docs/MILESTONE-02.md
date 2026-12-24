# Milestone 02 | Hải Vân environmental rendering

24 December 2026 • `C:\Projects\vietnam-coastal-drive` • `feature/m02-hai-van-realism` • base `96687c0`

[Start driving](http://127.0.0.1:5173/) · [Interactive comparisons](http://127.0.0.1:5173/screenshots/m02/index.html) · [500 m drive](../screenshots/m02/after/low.webm) · [Switchback](../screenshots/m02/extended/low.webm) · [Asset register](ASSETS.md) · [Historical assessment](MILESTONE-01.md)

## Owner review

The 3,000 m alignment, driving model and controls are unchanged. Low now draws detailed broadleaf branches and textured foliage beside the car. A denser forest covers the slopes behind the cuts. Weathered pavement, patched edges, drainage, guardrail supports, cloud light, shaded verges and a layered bay replace the flat surfaces of the first build. The result remains visibly computer-generated. The Owner retains acceptance and merge authority.

| 500 m, Chase, Low | 1280 × 720 |
| --- | --- |
| [![Before](../screenshots/m02/before/low-500-chase.jpg)](../screenshots/m02/before/low-500-chase.jpg) | [![After](../screenshots/m02/after/low-500-chase.jpg)](../screenshots/m02/after/low-500-chase.jpg) |
| Milestone 01 | Milestone 02 |

## Reference study and decisions

I inspected the [rendered Strada scene](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/media/Strada.png) and the original repository at revision `49c6e860`. Interlocking forest silhouettes, soft shade at the road edge and believable scale made the largest visible difference. The benchmark's wet surface lighting was a reference for material response. This route uses dry tropical daylight. All geometry, source code, vehicle, camera, signage and UI in this build remain specific to Vietnam Coastal Drive.

| Topic | Reference observations | Implementation here |
| --- | --- | --- |
| Forest and detail levels | [Nature](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/nature.js), [detail levels](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/nature-lod.js) and [visible instance selection](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/grove-view.js) separate foliage streams and preserve silhouettes as branches are simplified. | Curved alpha-tested leaf sprays, forked trunks, palms, bananas, shrubs, ferns and grass use a single atlas. Visible groups share geometry and compact instance buffers. Axial tree impostors overlap detailed geometry through a 26 m dithered blend. [Foliage details](M02-FOLIAGE.md) |
| Land and road | [Landscape](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/landscape.js), [soil](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/soil.js), [rock](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/pietra.js) and [road bands](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/road-bands.js) distribute terrain work in 80 m packets, calculate contact shading and combine adjacent surfaces. | A fixed 3 km scene uses a 2 m road corridor grid, stitched coarser terrain, warped gullies and embedded ledges. Stained masonry, cracks, stone, aggregate, paint and gravel use different scales. Road meshes are merged by material in 125 m sections. [Terrain](M02-TERRAIN.md) · [Road](M02-ROAD.md) |
| Sun, air and reflections | [Light](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/light.js), [air](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/air.js) and [renderer](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/renderer.js) cache shadow work and stagger reflections. Screen-space shading adds contact and canopy depth. | Hemisphere and directional light, panoramic sky, short-range humidity and distance fog. Baked root and canopy shading, dappled road texture, a chassis contact shadow and a prefiltered static vehicle environment avoid extra full-screen passes. High adds a 96 m shadow region refreshed after 6 m or 0.18 radians of travel or turn, with a 150 ms interval during ordinary movement. |
| Sea and far relief | [Wave data](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/onda.js) represents several scales of surface slopes. The render uses a separate, softened horizon. | Two moving scales of an original mipmapped wind texture, warped swell, shelf colour, shoreline foam, grazing sky reflections, sun glints and small fishing vessels. Seven irregular landforms and a low distant skyline frame the water. |
| Budget | [Fidelity profiles](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/fidelity.js) independently budget pixels, shadows and foliage. Low uses a 1.63 MP ceiling, 1280 px sun shadows, 568 m of forest, 43 m of crown detail and 13.2 m of finer forks. | Keep the same detailed near foliage on every preset. Change the range, shadow work and pixel budget independently. Limit resolution and remove dynamic maps on Low and Medium to fit the measured Intel GPU budget. |

[Ascent photographs](https://offbeatexplorers.com/hai-van-pass-vietnam-bike-drive-da-nang-hue/) show forested spurs meeting pale shorelines, grey walls, narrow fringes of greenery and the road opening onto blue water. I also inspected public storyboard frames from a [Đà Nẵng to Huế ride](https://www.youtube.com/watch?v=L9ctsmRfPiU) and a [pass ride](https://www.youtube.com/watch?v=DKkn7C1xLXg). The host required sign-in for full playback, so the moving references were limited to sequences of stills. The visual references informed the alternating closed and open stretches and cooler distant ridges. See the linked terrain, foliage and road notes for the additional photographs. The route remains an authored approximation.

| Preset | Pixel ratio / height caps | Detailed trees blend into impostors | Understory / tree cutoff | Shadows |
| --- | --- | --- | --- | --- |
| Low | 1× / 720 px | 38–64 m | 98 / 690 m | Baked and contact |
| Medium | 1× / 900 px | 65–91 m | 135 / 850 m | Baked and contact |
| High | 1.5× / 1440 px | 95–121 m | 190 / 1060 m | Baked, contact and selective 1536 px map |

## Visual inspection

- VERIFIED — 63 required comparisons cover 0, 500, 1,000, 1,500, 2,000, 2,500 and 3,000 m in chase, hood and driver views at all three presets. Three additional comparisons face south at 280 m. Chrome decoded all 132 frames at 1280 × 720. Logged positions and quaternions agree within 1e-9, with equal FOV, yaw, offset, station, preset and hidden HUD. The camera and car were frozen. Water animation can differ by capture time.
- At 500 m the exposed solid crowns are gone. The retaining wall meets a silted drain and the tarmac shows mottling, patches and shade. The [1,500 m driver view](../screenshots/m02/after/low-1500-driver.jpg) shows a vegetated cut with readable lanes. At [2,000 m](../screenshots/m02/after/low-2000-chase.jpg) and [280 m southbound](../screenshots/m02/after/low-280-chase.jpg), shallow coastal colour and separated headlands remain visible. Forest occupies more of the former sea view at 500 and 2,500 m.
- Exact 0 and 3,000 m captures override vehicle setbacks in the QA browser only. At 3,000 m the car intersects the end rail in both versions. Compare the [normal start](../screenshots/m02/after/low-12-chase.jpg) and [2,997 m lookout](../screenshots/m02/after/low-2997-chase.jpg). Extra Low checks cover 585, 1,100, 2,420, 2,477 and 2,850 m.
- Multiple passes removed opaque crown shells, reduced mid-distance holes, added vertex shade, anchored plants to terrain triangles, tilted and desaturated ledges, broke up regular water patterns and closed the rail corner. I inspected the capture grids, full-size samples and extracted frames from two silent VP8 videos covering 420–633 m and the switchback from 2,300–2,539 m. The tight turn reveals a steep grey cut, with dense shade giving way to an open uphill stretch. No major road penetration, open terrain seam, floating tree base or abrupt whole-forest change stood out in the inspected views. Small leaf transitions and fine shimmer can still be seen. Both clips were encoded during play, so their frame rates are excluded from the benchmarks.

## Performance and tradeoffs

Matched northbound drives started from rest at 420 m, using the same 35 s wall-clock test, 1280 × 720 Chrome viewport at 1×, chase view, warm scene, hidden HUD, WebGL acceleration and pilot inputs. Each run used **Intel HD Graphics 4000**. The slower baseline presets covered slightly less distance because the simulation caps catch-up time after long frames. No benchmark run includes movie encoding. Measurements describe this laptop in headless Chrome and can vary with other tabs, power state and thermal load.

| Build and trace | Average FPS | 1% low FPS | Mean frame ms | p99 ms | Calls/frame | Triangles/frame | Minimum rolling 1 s / 5 s FPS | Finish m |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [01 Low](../screenshots/m02/before/low-bench.json) | 53.26 | 14.03 | 18.78 | 50.2 | 506 | 713,117 | 29 / 37.0 | 893.36 |
| [02 Low](../screenshots/m02/after/low-bench.json) | 51.86 | 16.94 | 19.28 | 50.2 | 292 | 613,404 | 39 / 43.2 | 893.12 |
| [01 Medium](../screenshots/m02/before/medium-bench.json) | 18.86 | 4.60 | 53.03 | 200.6 | 535 | 1,559,033 | 11 / 12.8 | 875.31 |
| [02 Medium](../screenshots/m02/after/medium-bench.json) | 46.14 | 13.55 | 21.67 | 66.8 | 340 | 765,118 | 36 / 39.2 | 893.36 |
| [01 High](../screenshots/m02/before/high-bench.json) | 11.05 | 2.95 | 90.49 | 301.1 | 576 | 2,608,845 | 7 / 7.6 | 855.79 |
| [02 High](../screenshots/m02/after/high-bench.json) | 29.71 | 7.93 | 33.65 | 100.3 | 419 | 905,902 | 23 / 24.8 | 891.73 |
| [02 Low full northbound](../screenshots/m02/extended/low-traverse.json) | 55.06 | 24.19 | 18.16 | 33.5 | 285 | 478,076 | 44 / 46.4 | 2,995.11 |

Each trace stores the starting and ending state, summary and per-frame arrays of animation interval in ms, renderer calls, renderer triangles and station in metres. FPS is frames divided by elapsed time. The 1% low is 1,000 divided by the mean duration of the slowest 1% of frames, rounded up in count. The p99 column gives the slow-end percentile interval. Rolling figures count frames in each complete trailing window ending at a frame arrival. The graphics counters describe Three.js render statistics. No hardware GPU timing query was used. A good average can coexist with perceptible hitches.

**VERIFIED** — The separate full Low run started at 3 m and ended at 2,995.11 m without a collision. It used 11,756 frames over 213.52 s. The slowest rolling second ended at 315 m. All 11,706 complete one-second windows exceeded 30 FPS and the longest single frame took 83.7 ms. Averages for consecutive 500 m sections were 52.38, 55.07, 52.22, 58.14, 53.17 and 59.74 FPS. The matched 35 s run remains the appropriate before/after comparison.

### Why Medium was so slow

[Controlled Milestone 01 profiling](../screenshots/m02/before/profile.json) held the car at 1,500 m and used a 2.4 s warm-up and six-second measurement per condition. All measurements used Intel HD Graphics 4000. Baseline Low reached 58.63 FPS with 734,454 triangles. Medium reached 13.38 FPS with 2,214,923 triangles.

| Variation from Medium | FPS | Interpretation |
| --- | ---: | --- |
| Disable shadows | 13.09 | Little difference with a fixed view and cached shadows |
| Disable foliage alpha testing | 19.88 | Overlapping alpha-tested foliage was expensive |
| Force far geometry | 16.28 | Reducing nearby geometry alone recovered only part of the gap |
| Substitute the Low forest | 39.81 | The largest measured change was reducing vegetation workload |
| Substitute the Low terrain | 13.49 | Terrain resolution explained little of this gap |

These diagnostics deliberately degraded the image to isolate costs. The production changes keep textured near geometry and instead reduce hidden crown surfaces, submission counts, distant geometry and repeated overdraw. In an [intermediate 20 s test](../screenshots/m02/intermediate/check3-low-bench.json), Low **FAILED** the 30 FPS objective at 23.11 FPS and 1,651,441 triangles. [After removing solid crown shells](../screenshots/m02/intermediate/pass4-low-bench.json), it reached 48.65 FPS and 651,419 triangles over the same test. The [85 s bend test](../screenshots/m02/extended/low-bench.json) from 1,420 to 2,559 m then measured 54.37 FPS, 16.53 FPS 1% low and a minimum rolling second of 38 FPS. This preceded the final water and railing revision. The final table supersedes the earlier traces.

## Verification record

The build under test is `916334b`. Its parent is Milestone 01 at `96687c0`. Tests ran in `C:\Projects\vietnam-coastal-drive` on Windows 10 Home, Dell XPS L521X, Core i7-3632QM, approximately 12 GB installed RAM. WebGL reported Intel HD Graphics 4000 via ANGLE D3D11 on all measured runs. Chrome was launched with hardware WebGL requested. The application requests the high-performance GPU. No system or driver settings changed.

| Status | Command or check | Result |
| --- | --- | --- |
| VERIFIED | `npm.cmd run typecheck` and `npm.cmd run build` | TypeScript clean. Vite built 23 modules. 4,992,165 bytes across 18 production files. Main JS 600.61 kB, 163.46 kB gzip, with Vite's 500 kB chunk-size warning. No lint script is configured. |
| VERIFIED | `npm.cmd test` | 11/11. Continuous steering and pedal inputs drove 2,992.11 m northbound and 2,992.22 m southbound with zero collisions and peak lateral offsets of 2.08 and 2.05 m. Endpoint setbacks are included in test design. Brakes, reverse, cruise, barriers, recovery, handbrake and finite meshes passed. |
| VERIFIED | Direct `node.exe --import tsx --input-type=module` comparison with the archived base | All 1,501 route samples and 12,004 pavement coordinates agreed exactly. Chainage remains 3,000 m. Including height, the sampled path measures 3,004.57 m in both versions. |
| VERIFIED | Terrain tests inside `npm.cmd test` | 10,818 raycasts against the road corridor across all presets. Clearance 0.183–0.364 m. Another 3,606 bank checks found planting heights within 0.1 mm of the rendered triangles. All 120 Low ledges passed embedding and road clearance tests. |
| VERIFIED | `npm.cmd run test:browser` | 2/2 passed in 1.8 min, one Chrome worker. Start, steering, acceleration, brake/reverse, cruise, collision and recovery, cameras while moving, pause, HUD, fullscreen, audio context, mute, settings, preset switching and finish notice. See [browser samples](../screenshots/m02/extended/browser-statistics.json), [moving hood](../screenshots/m02/extended/hood-moving.png) and [moving driver](../screenshots/m02/extended/driver-moving.png). Generated tests write to `test-results/drive` to protect historical evidence. |
| VERIFIED | `node.exe tools/verify-preview.mjs` | Production preview on port 4173, Chrome 159.0.8154.113. All 15 local image files matched their sources byte for byte in the build and loaded, no console errors or development hook. The existing audio mixer's sampled RMS was 0.08160 while accelerating, below 0.00001 when muted and 0.00610 on resuming. Physical speaker output was outside this test. |
| VERIFIED | `node.exe tools/verify-comparisons.mjs` | All 66 pose pairs and image dimensions passed through the actual gallery controls. |
| VERIFIED | `ffprobe.exe` and `ffmpeg.exe` | 470 and 544 decoded VP8 frames at 1280 × 720, lasting 16.88 and 21.84 seconds. Inspected one-frame-per-second contact sheets and corresponding full-size gameplay captures. |
| VERIFIED | `git.exe diff --exit-code 96687c0 -- src/audio.ts src/simulation.ts src/ui.ts src/style.css Start-Drive.cmd docs/MILESTONE-01.md docs/RESEARCH.md` | No changes to these files. All 19 historical screenshot and measurement files also matched the base. The implementation and evidence commits are confined to the feature branch. |
| VERIFIED | `& .\Start-Drive.cmd` | Existing-server path returned exit 0. Drive, viewer and both recordings responded with HTTP 200. Fresh dependency installation was unnecessary and remains untested in this run. |
| VERIFIED | Temporary Playwright fault check, `node.exe .vite/missing-texture-check.mjs` | Aborting the atlas request displayed its path and cleared the spinner. Restoring access and selecting Try again reached the driving HUD. |
| UNVERIFIED | NVIDIA GeForce GT 640M | Windows enumerates this adapter. Chrome selected Intel in every run. No NVIDIA performance claim. |
| UNVERIFIED | Real-world survey accuracy, physical speaker output and a prolonged manual Owner drive | These are outside the recorded browser and simulation measurements. |

## Reproducing the measurements

The baseline used a separate `git.exe archive 96687c0 src index.html package.json tsconfig.json --output=.vite/m01.tar` extracted with `tar.exe -xf .vite/m01.tar -C .vite/m01` and served using `node.exe node_modules/vite/bin/vite.js .vite/m01 --host 127.0.0.1 --port 5174 --strictPort`. The main worktree runs `npm.cmd run dev -- --port 5173 --strictPort`. Use new output paths for rechecks. The original baseline profiler writes to the baseline path, so use a disposable checkout to preserve the recorded results.

| Recorded command | Purpose |
| --- | --- |
| `node.exe tools/drive-qa.mjs screenshots/m02/before 5174 capture` | Baseline pose logs and 66 images |
| `node.exe tools/drive-qa.mjs screenshots/m02/before 5174 bench 35` | Moving baseline |
| `node.exe tools/profile-m01.mjs` | One-variable baseline diagnostics |
| `node.exe tools/drive-qa.mjs screenshots/m02/after 5173 capture` | Same 66 after views |
| `node.exe tools/drive-qa.mjs screenshots/m02/after 5173 extra 0 low` | Seven additional Low views |
| `node.exe tools/drive-qa.mjs screenshots/m02/after 5173 video 17 low` | Silent moving review clip |
| `$env:START = '2300'` followed by `node.exe tools/drive-qa.mjs screenshots/m02/extended 5173 video 22 low` | Switchback clip, separate shell |
| `node.exe tools/drive-qa.mjs screenshots/m02/after 5173 bench 35` | Final moving comparisons |
| `$env:START='1420'` followed by `node.exe tools/drive-qa.mjs screenshots/m02/extended 5173 bench 85 low` | Earlier bend stress test before the final water and rail changes, in a separate shell |
| `node.exe tools/drive-qa.mjs screenshots/m02/extended 5173 traverse 280 low` | Final continuous northbound Low test with a 280 s timeout |
| `node.exe tools/drive-stats.mjs screenshots/m02/extended/low-traverse.json` | Recompute rolling performance from recorded frame arrivals |

The capture tool uses browser-local interception of the compiled Vite module to expose test-only state and supply steering and pedals. The production application contains no autoplay or route teleport feature. The ordinary browser suite uses the unmodified development page.

## Remaining work

### Must fix or verify now

- **VERIFIED** — The foreground crown defect at 500 m is resolved in the captured Low view. Low and Medium both sustained over 30 FPS in all full rolling seconds of the matched 35 s run. Frame spacing remains uneven. Even Low had an 83.6 ms frame near the start of this test.
- **FAILED** — High could not maintain 30 FPS on the Intel adapter. Its worst frame in the matched run lasted 184 ms. Use Low for the initial drive and Medium for a longer detailed foliage range. High is intended for comparing local shadows and distant detail.
- **Visual limitations** — Textured leaf cards can reveal flat edges, screen-door transitions or repeated tree shapes. The mountain at 1,500 m still has repetitive areas. Some exposed rock ledges, especially at 585 and 2,420 m, look too isolated. The far canopy is a texture. The sea retains faintly regular wave bands, the foam approximates a shoreline and the distant skyline is simplified. Low and Medium use fixed canopy shade. High updates shadows intermittently. Vehicle reflections use a static panorama. This is an improved real-time approximation and falls short of photorealism.
- **UNVERIFIED** — NVIDIA performance and long manual sessions. The installed adapter was never selected by WebGL. No global Windows or NVIDIA settings were changed.

### Owner decision required

The Owner decides visual acceptance, including how the 500 m view, coastal visibility and frame pacing feel while driving. Route length stays at 3,000 m until explicit acceptance. Merge requires separate Owner approval. There is no configured Git remote, so no push or pull request was possible.

### Future work

Prioritize smoother leaf transitions, less repeated distant foliage, better-integrated rock strata and more varied shelf reflections if further visual refinement is requested. A later profiling pass could investigate the remaining long frames and synchronous preset rebuilds. No additional distance or modes are included.
