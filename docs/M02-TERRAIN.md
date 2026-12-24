# Milestone 02 terrain and geology

## Asset register

All five texture files are bundled under `public/terrain/` and used without runtime network requests. The individual asset pages and Poly Haven's [CC0 licence statement](https://polyhaven.com/license) establish redistribution permission. The source downloads came from the 1K JPEG entries of Poly Haven's public asset API. Photos used for environmental reference are excluded from runtime assets.

| Local file | Source and author | Licence | Modification | Bytes |
| --- | --- | --- | --- | ---: |
| `grass.webp` | [Grass Ground](https://polyhaven.com/a/grass_ground), Charlotte Baglioni ([API metadata](https://api.polyhaven.com/info/grass_ground)) | CC0 | 1024×1024 WebP diffuse from source JPEG, greener humid-forest tint in shader | 254,906 |
| `gravel.webp` | [Rocks Ground 08](https://polyhaven.com/a/rocks_ground_08), Rob Tuytel ([API metadata](https://api.polyhaven.com/info/rocks_ground_08)) | CC0 | 1024×1024 WebP diffuse from source JPEG, gravel and roadside soil blending | 486,808 |
| `litter.webp` | [Forest Leaves 04](https://polyhaven.com/a/forest_leaves_04), Rob Tuytel ([API metadata](https://api.polyhaven.com/info/forest_leaves_04)) | CC0 | 1024×1024 WebP diffuse from source JPEG, mixed forest litter | 426,162 |
| `rock.webp` | [Rock Face 03](https://polyhaven.com/a/rock_face_03), photography Dario Barresi, processing Rico Cilliers ([API metadata](https://api.polyhaven.com/info/rock_face_03)) | CC0 | 1024×1024 WebP diffuse from source JPEG, reduced saturation in shader for weathered grey-brown stone | 291,598 |
| `rock-normal.webp` | Rock Face 03, same authors and licence | CC0 | OpenGL normal map, downsampled to 512×512 WebP | 111,988 |

Total bundled terrain material size is 1,571,462 bytes. Diffuse textures were converted with FFmpeg's `libwebp` photo preset at `-q:v 84`. The normal map uses `-q:v 90`. The generated distant canopy map and terrain/outcrop geometry are original project assets.

## Reference findings

- The actual rendered Strada benchmark shows deep forest cover, overlapping roadside vegetation and grounded, varied geology. Source inspection at [commit 49c6e860](https://github.com/Leonxlnx/Strada/tree/49c6e860c5370dbeac152e8b1a59f57cb88c219a) found [near-field sculpted cliff replacement](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/falesia.js), [instanced exposed rock beds](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/pietra.js) and [bounded landscape generation](https://github.com/Leonxlnx/Strada/blob/49c6e860c5370dbeac152e8b1a59f57cb88c219a/src/landscape.js). Those techniques informed a simpler design for the 3 km local prototype. No reference project code or artwork is included.
- A coastal road photograph with exposed boulders shows that the slopes alternate dense green canopy, interrupted rocky ground, drainage and grass. [Wikimedia Commons, Hải Vân Pass 17](https://commons.wikimedia.org/wiki/File:Hai_Van_Pass_17.jpg) and [Hải Vân Pass trip photograph](https://www.getyourguide.com/hue-vietnam-l833/hue-trip-to-hai-van-pass-citadel-tomb-from-dananghoian-t547650/) were inspected visually. The historical protected-area [Nam Hải Vân description](https://thiennhienviet.org.vn/sourcebook/pdf/1%20South%20Central%20Coast/Nam%20Hai%20Van.pdf) identifies lowland and lower montane evergreen forest, supporting an evergreen palette.

## Implementation

- Maintain the deterministic 3 km route points and road profile. Add interlocking hillside spurs, warped gullies, erosion and irregular road cut toes beyond the graded corridor. Lower the terrain after the final lookout rail to expose the sea view.
- Blend grass, gravel, leaf litter and rock based on slope, proximity to the verge, elevation and seeded world-space variation. A projected rock texture avoids extreme stretching on steep cut faces. Texture-derived normal perturbation supplies near microrelief on all presets. Small instanced rock ledges are partially embedded and use the real Rock Face 03 normal map.
- Retain the adaptive terrain mesh and stitched neighbouring tile edge sampling. Generated distant canopy shading extends the forest into terrain beyond detailed tree geometry. Distant headlands use irregular overlapping spurs, lower saddles and gullies.
- Use the same surface materials on Low. The terrain splatting shader samples five diffuse maps per visible terrain fragment, plus optional built-in shadow sampling from the renderer. The far-field canopy is a generated 512×512 texture with repeat wrapping and mipmaps. Coarse distant meshes are batched.

## Visual review history and limitations

The integrated initial visual review of the 500, 1,000, 1,500 and 2,000 m views showed a substantial improvement in surface material definition, with remaining overly uniform grey cuts, conspicuous protruding rock forms and sparse-looking distant hills. The subsequent pass fragmented the cuts, varied exposed stone and groundcover, increased the distant canopy scale and coverage, and replaced large boulders with smaller, more deeply embedded, colour-matched rock ledges. The final view beyond the turnout rail also received a descending landform. Final review of the [500 m cut](../screenshots/m02/after/low-500-chase.jpg) and [585 m bend](../screenshots/m02/after/low-585-chase.jpg) led to one more adjustment. Ledges now follow the slope, use the rendered triangle height and show less brown tint. Some isolated rocks still appear shelf-like. The [lookout](../screenshots/m02/after/low-2997-chase.jpg) now opens onto the bay.

The heightfield remains an authored approximation rather than a georeferenced survey. The far canopy is a shaded texture, and the exposed rock geometry still uses a small number of shared shapes. Terrain-specific original and modified assets therefore support greater visual fidelity while some procedural characteristics remain. The Owner retains the visual acceptance decision.
