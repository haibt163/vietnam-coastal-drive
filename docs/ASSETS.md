# Asset provenance and attribution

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

Strada and real-world geography references are documented in [RESEARCH.md](RESEARCH.md). They inform engineering and art direction. No Strada-authored code or assets, OSM data or elevation rasters are imported.
