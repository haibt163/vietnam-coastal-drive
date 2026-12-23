# Hải Vân Pass — research and design references

Research completed 23 December 2026 for Milestone 01.

## VERIFIED — geographical context

- The Đà Nẵng municipal tourism portal describes Hải Vân as a coastal crossing through the Bạch Mã range, part of the Trường Sơn mountains. The complete mountain road is approximately 20–21 km long, climbing to about 500 m above sea level. The southern outlook encompasses Đà Nẵng Bay, Sơn Trà peninsula and Tiên Sa port. The northern outlook includes Lăng Cô Bay. See [Đà Nẵng tourism — Hải Vân Pass](https://danangfantasticity.com/en/natural/hai-van-pass).
- Vietnam Tourism describes the route from Đà Nẵng via Nguyễn Tất Thành and the railway towards the pass. Its photographs and descriptions identify dense evergreen hillsides, exposed rock, small bays and coastal waters as the distinctive landscape. See [Vietnam Tourism — Motorbiking Hoi An to Hue over Hai Van Pass](https://vietnam.travel/things-to-do/motorbiking-hoi-an-hue-over-hai-van-pass/) and [Vietnam Tourism — Must-do Da Nang](https://vietnam.travel/things-to-do/must-do-da-nang-an-insider-list/).
- The historic Hải Vân Quan is at the real pass summit. Lăng Cô is farther along the northern descent. Neither is a required endpoint of this short southern-ascent prototype.

## Design interpretation — geographically inspired route

The first three kilometres of gameplay should evoke a northbound ascent from Đà Nẵng. The scenery generally places the mountain inland to the west and the coast to the east, with a varied view of the shoreline around projecting headlands. A distant, hazy city and Sơn Trà-like peninsula indicate the southern coast. The uphill terrain should have deep, layered vegetation with distinctive lowland tropical plants at the roadside. Exposed grey-brown rock, green gullies, blue-green shallows and distant ocean colour provide useful contrast. The real road meanders, so ocean visibility can change from one bend to another.

This milestone adopts an original engineered road alignment and sculpted landscape with a compressed progression of representative features. Approximate climb, curve radii, shoreline, mountain profiles, building positions and the final lookout are authored for visual composition and playability. The finish represents a fictional stopping place above the southern coast. Exact coordinates, the actual first 3 km of highway, real elevation and sightlines remain UNVERIFIED. This is an artistic travel experience, unsuitable for navigation.

| Distance | Intended experience |
| --- | --- |
| 0–500 m | Low coastal approach, lighter plant cover, open bay and distant city |
| 500–1,200 m | Forested bends, uphill cut faces, drainage and barriers |
| 1,200–2,000 m | Elevated sea views, exposed coastal faces and sweeping curve |
| 2,000–2,600 m | Tight technical bends, dappled forest light |
| 2,600–3,000 m | Open panorama, viewpoint and stopping space |

The above distances are design targets. The complete playable geometry and its measurements are recorded separately in the milestone verification report.

### Geographic data feasibility

OpenStreetMap offers useful route coordinates under ODbL, with attribution and applicable database obligations. Public NASA/USGS SRTM elevation products offer approximately 30 m samples globally. These sources could support a future georeferenced route, but this milestone uses a hand-shaped alignment to control curve geometry, camber, road clearance, shore transitions and roadside presentation. No OSM extract, tile, elevation raster or third-party photo is imported by this research. A future georeferenced version should preserve dataset provenance and measure its route against known control points. See [OpenStreetMap — copyright and license](https://www.openstreetmap.org/copyright) and [USGS — Shuttle Radar Topography Mission](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm).

## VERIFIED — road marking and roadside design references

Vietnam's national road-sign standard was issued under Circular 51/2024/TT-BGTVT, effective 1 January 2025. Use the following characteristics as references for the game environment. Placement and dimensions in the prototype are visual approximations.

| Element | Design cue and reference |
| --- | --- |
| Two-way centreline | Yellow dashed line on open sections, yellow solid line through blind bends. Standard Appendix G, markings 1.1 and 1.2, specifies a 15 cm width with gaps twice the painted length on ordinary dashed markings. |
| Edge paint | White edge marking where appropriate, with narrow shoulders. Appendix G, marking 3.1, gives a 15–20 cm width. |
| Curves/gradient warnings | Red-edged yellow triangular sign with black pictogram. Standard section 11.3 and Appendix C. |
| Guidance signage | Blue directional panels with white lettering, plus small supplemental plaques. Standard section 11.4. |
| Delineator posts | White roadside post with red reflective top. Section 53 provides post height guidance and a 10 cm red upper section. |
| Road protection | Steel guardrails on steep outer edges, concrete retaining/edge barriers where suitable, and a visible drainage channel at the mountain-side verge. |

Source: [Official Government Gazette — Circular 51/2024/TT-BGTVT and QCVN 41:2024/BGTVT, volumes 1359 + 1360 and 1361 + 1362](https://congbao.chinhphu.vn/van-ban/thong-tu-so-51-2024-tt-bgtvt-43387/53152.htm). Signs are drawn from general regulatory forms. The road is a game environment and its signage has no certified traffic-engineering status.

Original, modest local roadside details can include a corrugated-roof drink stall, small café stools, signage reading “NƯỚC MÍA”, “CÀ PHÊ” or “NƯỚC GIẢI KHÁT”, banana plants near activity, and distant fishing craft in coastal water. These are creative design choices, with no claim that a particular stall or boat exists at a specific road coordinate.

## VERIFIED — Strada engineering study

The reference project is [Leonxlnx/Strada](https://github.com/Leonxlnx/Strada), whose public README and architecture were reviewed. It is a substantially longer WebGL driving project with a distinct Italian setting. Its documentation identifies MIT licensing for its code and original assets. For the Hải Vân milestone, the following engineering concepts inform a simpler independent implementation.

| Reference subsystem | Observed method | Application to our shorter route |
| --- | --- | --- |
| [Route](https://github.com/Leonxlnx/Strada/blob/main/src/route.js) | Shared distance-sampled alignment, interpolated heading and altitude, bank and grade, seeded landscape variation derived from the road. | One consistent route model feeding pavement, collision, props, vehicle attitude and terrain. Stable route sample intervals make seam and length testing straightforward. |
| [World editing and streaming documentation](https://github.com/Leonxlnx/Strada#editing-the-world) | Separate route and renderer; distance-based landscape packets (80 m) and regenerable world data. | Bounded scene chunks and batched or instanced vegetation; a 3 km route can fit in a small static world with distance culling. |
| [Rendering orchestration](https://github.com/Leonxlnx/Strada/blob/main/src/renderer.js) | Shared world transforms, prioritized shadow and reflection updates, distance-filtered objects. | Single main Three.js pass, controlled shadow coverage, efficient far-field materials and economical view-dependent water shading. |
| [Graphics budget](https://github.com/Leonxlnx/Strada/blob/main/src/fidelity.js) | Presets constrain screen pixels, shadow work, geometry visibility and reflection refresh. | Three user-facing presets with explicit pixel-ratio, vegetation, draw-distance and shadow limits. Keep road markings and obstacles readable. |
| [Simulation and audio documentation](https://github.com/Leonxlnx/Strada#editing-the-world) | Driving state advanced independently of renderer; engine synthesis connected through an audio processing layer. | Deterministic fixed-step vehicle model, camera smoothing derived from vehicle state and inexpensive synthesized engine, tyre, wind and coastal sounds. |
| [Verification documentation](https://github.com/Leonxlnx/Strada#development) | Local build, dedicated route checks, browser checks and fixed-step film output. | Deterministic route and vehicle tests, automated real-simulation traversal and Playwright screenshot review. Report actual GPU or software renderer separately. |

## Reference provenance and scope

The sources above are research references. No external model, image, texture, map raster, soundtrack, route dataset or Strada-authored asset has been copied through this research task. The proposed procedural world and vehicle have their own identity and design. Runtime dependency and asset notices are maintained in the milestone's asset attribution documentation.

## Future work

- Owner decision: whether to pursue a specific georeferenced route and permit the applicable data-license obligations in the next milestone.
- If approved, evaluate an offline OSM extract and an officially sourced elevation dataset, establish geographic control points and compare rendered views with locally sourced reference photos.
