# Milestone 02 road materials and roadside infrastructure

## Art direction and engineering references

- The [Vietnam National Authority of Tourism's Hải Vân Pass photographs](https://vietnamtourism.vn/index.php/tourism/items/692/5), including [this mountainside view](https://vietnamtourism.vn/imguploads/tourist/15Deohaivan02.jpg), show a sunlit ribbon of pavement between dark forest slopes, with grey retaining walls and a seaward safety rail.
- The [Znews photo report on the pass's sharp curves](https://znews.vn/nhung-khuc-cua-tu-than-tren-deo-hai-van-post908810.html) includes [this close roadside photograph](https://photo.znews.vn/w660/Uploaded/lce_mjccc/2019_01_14/deo_zing_11.jpg). It provides visual guidance for pale galvanised steel, dirt washed onto asphalt, narrow drainage and the contrast between weathered infrastructure and dense vegetation.
- The [Strada reference](https://github.com/Leonxlnx/Strada) uses richly varied road surfaces, detailed guardrails and strong soft-edged tree shadows in its renders. The original Hải Vân roadway adopts dry weathered aggregate, road-specific macro variation and inexpensive fixed shade. It retains its own alignment, markings and infrastructure.

The reference photographs and Strada imagery were viewed for art direction. They are excluded from the distributed application.

## VERIFIED asset provenance

The individually listed Poly Haven assets specify CC0 on their asset pages. The [Poly Haven asset licence](https://polyhaven.com/en/license) permits redistribution and use. Each selected source map was retrieved as its 1K JPEG and matched against the MD5 returned by the individual asset's public files endpoint. Local WebP derivatives are bundled in `public/road/`. All runtime texture URLs are local. No source normal map or diffuse map is embedded from a reference photograph.

| Local file | Original asset and creator | Licence | Original map (download URL) | Local modifications |
| --- | --- | --- | --- | --- |
| `asphalt.webp` | [Asphalt 03](https://polyhaven.com/a/asphalt_03), Charlotte Baglioni (photography), Dario Barresi (processing) | CC0 | [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_03/asphalt_03_diff_1k.jpg) | 1,024², desaturated and brightened (FFmpeg saturation 0.12, gamma 1.25, brightness 0.012), WebP quality 88. |
| `asphalt-normal.webp` | Asphalt 03, same creators | CC0 | [1K GL normal](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_03/asphalt_03_nor_gl_1k.jpg) | Lanczos downsample 512², WebP quality 92. |
| `asphalt-wear.webp` | [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01), Rob Tuytel | CC0 | [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_asphalt_01/aerial_asphalt_01_diff_1k.jpg) | 1,024², saturation 0.15, WebP quality 85. Used as a large-scale brightness variation layer over fine aggregate. |
| `gravel.webp` | [Gravel Ground 01](https://polyhaven.com/a/gravel_ground_01), Rob Tuytel | CC0 | [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gravel_ground_01/gravel_ground_01_diff_1k.jpg) | Lanczos downsample 768², saturation 0.78, WebP quality 84. |
| `concrete.webp` | [Dirty Concrete](https://polyhaven.com/a/dirty_concrete), Rob Tuytel | CC0 | [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dirty_concrete/dirty_concrete_diff_1k.jpg) | Lanczos downsample 768², WebP quality 85. |
| `masonry.webp` | [Stone Wall](https://polyhaven.com/a/stone_wall), Charlotte Baglioni (photography), Dario Barresi (processing) | CC0 | [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stone_wall/stone_wall_diff_1k.jpg) | 1,024², saturation 0.52, brightness -0.012, WebP quality 85. |
| `masonry-normal.webp` | Stone Wall, same creators | CC0 | [1K GL normal](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stone_wall/stone_wall_nor_gl_1k.jpg) | Lanczos downsample 512², WebP quality 92. |

All seven source checksums were verified before deriving the local files. Total local asset size for these files is 1,430,340 bytes (1.36 MiB). Three.js loads the color maps as sRGB and the normal maps as linear data. Three.js mipmaps and limited anisotropic filtering maintain stable detail along the road.

The foliage transmittance, worn paint, and galvanised steel textures in `src/road-materials.ts` are original algorithmic maps. Warning signs, retaining wall geometry, concrete markers, the gravel apron and all mesh shapes are original project work. The existing sign and marking conventions remain inspired by Vietnam's QCVN 41:2024/BGTVT, as documented in [RESEARCH.md](RESEARCH.md).

## Implementation

- Fine 2 m asphalt aggregate and a separate spatially mapped macro wear layer give the road surface texture at foreground scale and variation over longer distances. The shader blends loose soil and gravel into the asphalt edges. Subtle wheel-path variation, discrete newer bitumen repairs and textured paint create wear without obstructing traffic guidance.
- Static foliage transmittance uses a single tiled grayscale texture and per-vertex longitudinal crown coverage on the road and shoulder. It attenuates the direct and ambient contribution of the standard material, including the paint and drainage. It remains available at Low quality and reduces direct attenuation when the shadow map is enabled. Dense forest sectors receive stronger dapple than exposed coastal sectors.
- A textured V-shaped concrete drain has silty recesses. Retaining wall material uses a stone color and normal map, with darker damp bases, caps and small drainage openings. The galvanised W-beam has a folded profile, instanced posts, mounting brackets and hex-head fasteners.
- Pavement, shoulders, guardrails, markings and patch geometries are merged by material within existing 125 m sections. They remain individually frustum-cullable. Support objects retain GPU instancing.
- The route keeps its original 3,000 m planar alignment, grade, lateral road boundaries and stopping-area geometry. A short non-drivable gravel apron beyond the start tangent visually grounds the exact start checkpoint.

## Known approximations

The fixed foliage shadow pattern reproduces general canopy coverage rather than ray-traced individual tree silhouettes. It is reduced when real-time shadows are enabled. The repaired asphalt and stone texture distribution is artistic. There is no georeferenced road damage survey. The road materials provide physically based roughness and normal response, but do not simulate wet pavement or weather.
