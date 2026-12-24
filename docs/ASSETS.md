# Asset provenance and attribution

## Milestone 03 geography data

- **OpenStreetMap coastline and water extract** — `research-coast-water.json`, queried 2026-12-24 through the `maps.mail.ru` Overpass mirror. Source data © OpenStreetMap contributors, licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Ways used at runtime: QL.1 alignment provenance and coastline ways `479491774`, `1185556453`, `139984141`; Đầm Lập An lagoon way `139993850`; Hòn Sơn Chà island way `118908747`. Transformation: OSM lon/lat → game logical metres by the affine fit recorded in `tools/build-geography.mjs` (fit to `research-extension-final.json`, mean control residual 0.038 m); polylines simplified with Ramer–Douglas–Peucker (3.5 m coast, 5 m lagoon, 16 m island) and rounded to 0.01 m. Compromises: the accepted M02 authored southern bay coast is kept until z = 2,950 m and joined to the OSM coast near z = 3.74 km; the final road corridor through the mapped lagoon edge is kept as a dry causeway. Not surveyed accuracy. The rendered polygons are checked in as `src/geography-data.ts`; `src/environment/water.ts` derives its 1024² runtime water/depth texture from these polygons (no raster water texture is bundled); the ODbL database extract is preserved in `research-coast-water.json` and attributed in UI/docs.
- **SRTM 30 m elevation samples** — `research-srtm-samples.json` / `research-srtm-samples-response.json`, retrieved through OpenTopoData; NASA/USGS SRTM data are public domain. Used only for the route's resampled ascending/descending profile, not as a raster asset. Sampling/smoothing caveats are documented in `docs/RESEARCH.md`.
- **OpenStreetMap landmarks and railway** — `research-landmarks.json`, `research-rail.json` (ODbL 1.0, © OpenStreetMap contributors), used as reference positions for Hải Vân Quan and Lăng Cô identity.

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

Strada and real-world geography references are documented in [RESEARCH.md](RESEARCH.md). They inform engineering and art direction. No Strada-authored code or assets are used. Milestone 01/02 did not import OSM geometry; Milestone 03 imports only the OSM-derived 2D polygons and sampled elevation profile described in its register above (no map raster tiles are bundled).
