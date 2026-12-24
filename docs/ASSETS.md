# Asset provenance and attribution

## Milestone 03 geography data

- **OpenStreetMap coastline and water extract** — queried 2026-12-24 through the `maps.mail.ru` Overpass mirror. © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The redistributable source in [data/hai-van-coast-source.json](../data/hai-van-coast-source.json) includes coastline ways `479491774`, `1185556453`, `139984141`, Đầm Lập An lagoon way `139993850`, Hòn Sơn Chà island way `118908747`, and 198 QL.1 fit controls. `node.exe tools/build-geography.mjs` applies the affine transform to game coordinates (0.038 m mean residual against the fitted controls), simplifies the coastline, lagoon and island at 3.5 m, 5 m and 16 m respectively, and rounds the result to 0.01 m. The route and coastline retain the authored southern approach, splice to the fitted coast near game z = 3.74 km, and preserve the northern road corridor above the lagoon edge. The fit residual measures agreement with the control table. The map remains an approximation of the coast. Runtime water and signed shoreline distance are derived into a 1024² texture from [src/geography-data.ts](../src/geography-data.ts). [OpenStreetMap copyright](https://www.openstreetmap.org/copyright).
- **SRTM 30 m elevation samples** — `research-srtm-samples.json` / `research-srtm-samples-response.json`, retrieved through OpenTopoData; NASA/USGS SRTM data are public domain. Used only for the route's resampled ascending/descending profile, not as a raster asset. Sampling/smoothing caveats are documented in `docs/RESEARCH.md`.
- **OpenStreetMap landmarks and railway** — landmark way [466418347](https://www.openstreetmap.org/way/466418347) places Hải Vân Quan at game station 9,802 m, on sea-facing land approximately 51 m from the road. Viewpoint node [4943668921](https://www.openstreetmap.org/node/4943668921) corresponds to station 18,170 m. Six points from [railway way 52664483](https://www.openstreetmap.org/way/52664483) are transformed to game metres, rounded to 0.1 m, and interpolated for a short coastal track segment. Runtime track heights follow modeled terrain. Village facades evoke the Lăng Cô coast, whose mapped road, bridge and town extend beyond the modeled turnaround. They are authored scenery with local placement guided by dry land around the inlet. The café and parking layout are authored. © OpenStreetMap contributors, ODbL 1.0.

### Elevation and art direction

- The 19.842 km game route combines the accepted 3 km authored ascent with the smoothed, real-data QL.1 extension. The pre-smoothing OSM research chain between its own endpoints measured 19.313 km. The municipal tourism portal rounds the real crossing to 20–21 km. Both the hybrid alignment and the SRTM-derived profile account for differences in distance and views. [Đà Nẵng tourism — Hải Vân Pass](https://danangfantasticity.com/en/places-to-go/hai-van-pass).
- This pass retains the grade-capped road maximum of 475 m at station 10,002 m. A follow-up OpenTopoData query of 71 inverse-fit route positions, at 10 m intervals from station 9,600 to 10,300 m, returned a maximum of 484 m at 9,870–9,880 m. The mapped gate centre samples at 489 m. The Vietnamese Government News portal reports the heritage site at 490 m, and Đà Nẵng tourism places the pass around 500 m. SRTM samples terrain at roughly 30 m horizontal resolution. On the steep ridge the sampled elevation varies markedly between the road and nearby ground. The retained value is the smoothed driving profile, with a crest farther north than in the dense elevation sample. [OpenTopoData SRTM](https://www.opentopodata.org/datasets/srtm/) · [Government News — Hải Vân Quan](https://baochinhphu.vn/di-tich-quoc-gia-hai-van-quan-hoi-sinh-tro-thanh-diem-du-lich-hap-dan-102241221110330052.htm).
- The original procedural gate uses contemporary reference cues including a low fired-brick arch, stone retaining terraces, plaque, stairs, and a small tiled outbuilding. Its terrace sits a few metres uphill of the fitted OSM point so its footing meets the modeled spur. [Chainwit, *Fortress on top of the Hai Van Pass — Hải Vân Quan*, CC BY 4.0](https://commons.wikimedia.org/wiki/File:Fortress_on_top_of_the_Hai_Van_Pass_-_H%E1%BA%A3i_V%C3%A2n_Quan_(2024)_-_img_02.jpg) · [Vietnam National Authority of Tourism — restoration account](https://vietnamtourism.gov.vn/en/post/20603).
- Real references for coastal vegetation, railway and settlement shape informed original procedural meshes and locally rendered materials. Reference photographs are used for research, without including photographs in the runtime bundle. [Emilio Labrador, *Train passing Lang Co*, CC BY 2.0](https://commons.wikimedia.org/wiki/File:Train_passing_Lang_Co.jpg) · [Vietnam Tourism — motorbiking over the pass](https://vietnam.travel/things-to-do/motorbiking-hoi-an-hue-over-hai-van-pass/) · [Huế tourism — Lập An Lagoon](https://khamphahue.com.vn/en-us/Discover-Hue/Detail/tid/Lap-An-Lagoon.html/pid/16829/cid/486).

## Milestone 02 register

The 15 locally packaged derivatives total 4,384,234 bytes (4.18 MiB). All external source maps come from individually identified [Poly Haven CC0 assets](https://polyhaven.com/license). The game loads them from the same local server. The sizes below describe compressed files on disk, excluding GPU mipmaps, generated textures, code, and review evidence.

| Local directory | Files | Bytes | Sources, creators, licences and changes |
| --- | ---: | ---: | --- |
| `public/foliage` | 1 | 1,112,010 | [Five photographic sources, original blade art and atlas generator](M02-FOLIAGE.md) |
| `public/road` | 7 | 1,430,340 | [Aggregate, wear, gravel, concrete, stone and normals](M02-ROAD.md) |
| `public/terrain` | 5 | 1,571,462 | [Soil, gravel, leaf litter, cliff rock and normal map](M02-TERRAIN.md) |
| `public/sky` | 2 | 270,422 | Sky and reflection images listed below |

| Local file | Source, author and licence | Derivation |
| --- | --- | --- |
| `sky/kloofendal.jpg` | [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), Greg Zaal, sky edits by Jarod Guest. CC0 1.0. [File metadata](https://api.polyhaven.com/files/kloofendal_48d_partly_cloudy_puresky) | Tone-mapped JPEG, Lanczos resize to 3072 × 1536, crop to upper 3072 × 768 hemisphere, FFmpeg JPEG quality 3, 186,550 bytes. Oriented and blended with coastal haze in the sky shader. |
| `sky/rainforest.jpg` | [Rainforest Trail](https://polyhaven.com/a/rainforest_trail), photography by Dimitrios Savva, processing by Jarod Guest. CC0 1.0. [File metadata](https://api.polyhaven.com/files/rainforest_trail) | Tone-mapped JPEG, Lanczos resize to 512 × 256, FFmpeg JPEG quality 3, 83,872 bytes. Filtered as a static environment reflection on the car. |

Both downloaded panoramas matched their API source checksums before processing. The sky and reflection maps supply daylight references, with no claim of geographic correspondence to the pass. All terrain geometry, road layout, vehicle, UI, signage, water, distant canopy shading, shadow masks, and plant shapes are project work. The screenshots and clip are local gameplay captures. External reference photos, videos and Strada artwork remain outside the bundle.

## Milestone 01 historical register

All scenery, vehicle geometry, textures, signs, water, sky, audio and interface artwork used at runtime are original procedural assets generated from source code in this repository. No external map requests, downloaded photographs, commercial music, vehicle trademarks or Strada artwork are used.

| Asset or component | Provenance |
| --- | --- |
| Road and terrain | Original authored route, procedural surface and height profiles |
| Trees, palms, banana plants and rocks | Original procedural meshes, instancing, color and texture generation |
| Water, distant hills, boats and skyline | Original procedural geometry and shader |
| Vehicle | Original unbranded touring car, procedural geometry and textures |
| Warning signs and markings | Original artwork inspired by general forms in Vietnam's QCVN 41:2024/BGTVT. See [research](RESEARCH.md). |
| Audio | Original synthesized oscillator and noise layers, created on the device using Web Audio |
| Typography | Installed system fonts Georgia and Segoe UI, with browser fallbacks. No font files redistributed. |

## Runtime and developer dependencies

- [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE) — MIT, runtime graphics library.
- [Vite](https://github.com/vitejs/vite/blob/main/LICENSE) — MIT, local development and bundling.
- [TypeScript](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) — Apache-2.0, type checking.
- [Playwright](https://github.com/microsoft/playwright/blob/main/LICENSE) — Apache-2.0, browser verification.
- [tsx](https://github.com/privatenumber/tsx/blob/master/LICENSE) — MIT, TypeScript test execution.

The dependency lockfile records exact resolved versions and transitive dependencies. Third-party package license notices remain distributed with their packages.

Strada and real-world geography references are documented in [RESEARCH.md](RESEARCH.md). They inform engineering and art direction. No Strada-authored code or assets are used. Milestone 03 uses the OSM-derived road, coastline, water, landmark and railway geometry and the elevation sources documented above. The map geometry is rendered locally.
