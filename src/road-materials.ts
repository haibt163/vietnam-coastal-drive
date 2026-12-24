import * as THREE from 'three'
import { clamp, openVistaStrength, smoothstep } from './route'

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x + seed, 374761393) + Math.imul(y - seed, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

// Tileable value noise for the baked foliage transmittance and fine wear.
function noise(x: number, y: number, period: number, seed = 0) {
  const i = Math.floor(x), j = Math.floor(y)
  const wrap = (v: number) => (v % period + period) % period
  const tx = smoothstep(0, 1, x - i), ty = smoothstep(0, 1, y - j)
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(hash(wrap(i), wrap(j), seed), hash(wrap(i + 1), wrap(j), seed), tx),
    THREE.MathUtils.lerp(hash(wrap(i), wrap(j + 1), seed), hash(wrap(i + 1), wrap(j + 1), seed), tx), ty)
}

export function roadShade(s: number, offset: number) {
  // Crown shadows fall into the road from the uphill shoulder. Forested
  // sections have wider shade, with breaks for exposed coastal viewpoints.
  const legacyWoodland = 0.50 + 0.50 * Math.max(
    smoothstep(300, 700, s) * (1 - smoothstep(1100, 1400, s)),
    smoothstep(1850, 2160, s) * (1 - smoothstep(2510, 2800, s)))
  const extensionWoodland = 0.68 + 0.27 * noise(s / 210, 0, 1024, 37)
    - 0.49 * openVistaStrength(s)
  const woodland = THREE.MathUtils.lerp(legacyWoodland, extensionWoodland, smoothstep(3000, 3400, s))
  const width = -5.4 + woodland * (4.6 + noise(s / 21, 0, 1024, 41) * 7.4)
    + (noise(s / 6, 0, 1024, 15) - 0.5) * 2.6
  const crown = (1 - smoothstep(width - 0.9, width + 0.7, offset))
    * (0.56 + 0.44 * noise(s / 13, 0, 1024, 93))
  return clamp(crown * woodland, 0, 1)
}

function proceduralTexture(size: number, colorSpace: string,
  pixel: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data.set(pixel(x, y), (y * size + x) * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.colorSpace = colorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 2
  texture.needsUpdate = true
  return texture
}

function dappleTexture() {
  return proceduralTexture(256, THREE.NoColorSpace, (x, y) => {
    const clumps = noise(x / 32, y / 32, 8, 33) * 0.33
      + noise(x / 10.666667, y / 10.666667, 24, 78) * 0.38
      + noise(x / 3.2, y / 3.2, 80, 127) * 0.21
      + noise(x / 1.6, y / 1.6, 160, 8) * 0.08
    const shade = Math.round((0.08 + 0.92 * smoothstep(0.39, 0.58, clumps)) * 255)
    // Pack narrow, broken fractures into the spare green channel. The
    // large-scale wear map masks the repetitions on the road surface.
    const fracture = Math.abs(noise(x / 64, y / 32, 4, 17) + .13 * noise(x / 4, y / 4, 64, 63) - .56)
    const seam = (1 - smoothstep(.003, .017, fracture)) * smoothstep(.55, .76, noise(x / 32, y / 32, 8, 7))
    return [shade, Math.round(seam * 255), 0, 255]
  })
}

function wornPaint() {
  const texture = proceduralTexture(128, THREE.SRGBColorSpace, (x, y) => {
    const speckle = hash(x, y, 204)
    const wear = noise(x / 5.333333, y / 5.333333, 24, 18)
    const brightness = 190 + 58 * speckle + 8 * wear
    // Smaller dark aggregate specks, and occasional larger chips through
    // to the road. Mip filtering keeps the paint readable at a distance.
    const chip = wear < 0.17 && speckle < 0.52
    const tone = speckle < 0.065 ? 116 : Math.round(brightness)
    return [tone, tone, tone, chip ? 0 : 255]
  })
  texture.repeat.setScalar(3.5 / 0.72)
  return texture
}

function galvanizedMetal() {
  const texture = proceduralTexture(128, THREE.SRGBColorSpace, (x, y) => {
    const grain = hash(x, y, 74)
    const zinc = noise(x / 8, y / 8, 16, 2)
    const streaks = noise(x / 16, y / 2, 64, 51)
    const tone = Math.round(166 + 23 * zinc + 17 * grain + 15 * streaks)
    return [tone, tone + 2, tone + 2, 255]
  })
  texture.repeat.setScalar(3.5 / 0.72)
  return texture
}

function photoTexture(name: string, width: number, colorSpace: string = THREE.SRGBColorSpace) {
  const texture = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}road/${name}.webp`)
  texture.colorSpace = colorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.setScalar(3.5 / width)
  texture.anisotropy = 4
  return texture
}

interface AsphaltDetails {
  wear: THREE.Texture
  gravel: THREE.Texture
}

function roadsideLighting(material: THREE.MeshStandardMaterial, dapple: THREE.Texture, details?: AsphaltDetails,
  paint = false, edgePaint?: THREE.Texture) {
  material.onBeforeCompile = shader => {
    shader.uniforms.roadDapple = { value: dapple }
    if (details) {
      shader.uniforms.roadWear = { value: details.wear }
      shader.uniforms.roadGravel = { value: details.gravel }
    }
    if (edgePaint) shader.uniforms.roadEdgePaint = { value: edgePaint }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float roadShade;
      attribute float roadEdge;
      varying float vRoadShade;
      varying float vRoadEdge;
      varying vec2 vRoadWorld;
      varying vec2 vRoadMetric;
    `).replace('#include <begin_vertex>', `#include <begin_vertex>
      vRoadShade = roadShade;
      vRoadEdge = roadEdge;
      vRoadWorld = position.xz;
      vRoadMetric = uv * 3.5;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D roadDapple;
      varying float vRoadShade;
      varying float vRoadEdge;
      varying vec2 vRoadWorld;
      varying vec2 vRoadMetric;
      ${details ? 'uniform sampler2D roadWear; uniform sampler2D roadGravel;' : ''}
      ${edgePaint ? 'uniform sampler2D roadEdgePaint;' : ''}
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 pattern = texture2D(roadDapple, vRoadWorld * vec2(0.074, 0.103)).rg;
      float foliagePattern = pattern.r;
      ${details || paint ? `
        float offset = vRoadMetric.x;
        float edgeDistance = min(min(offset + 4.0, vRoadEdge - offset), vRoadMetric.y + 0.1);
        float dustPlume = smoothstep(0.41, 0.86, foliagePattern);
        float fringeWidth = 0.19 + 0.68 * dustPlume
          + 0.14 * sin(vRoadMetric.y * 1.87 + sin(vRoadMetric.y * 0.27));
        float dirt = (1.0 - smoothstep(-0.08, max(0.05, fringeWidth), edgeDistance))
          * (0.66 + 0.29 * dustPlume);
      ` : ''}
      ${details ? `
        vec3 wear = texture2D(roadWear, vRoadWorld / 22.0).rgb;
        float weathering = dot(wear, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb *= clamp(0.56 + 2.25 * weathering, 0.58, 1.45);
        diffuseColor.rgb *= 1. - .56 * pattern.g * (1. - smoothstep(.13, .25, weathering));
        if (dirt > 0.002) {
          vec3 shoulderGravel = texture2D(roadGravel, vRoadWorld / 3.0).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, shoulderGravel * 0.63, dirt);
        }
      ` : ''}
      ${paint ? 'diffuseColor.rgb *= 1.0 - dirt * 0.25;' : ''}
      ${edgePaint ? `
        // The edge lines share the pavement triangles on the extension.
        // An independently tessellated strip can cut into a tight hairpin.
        float wander = 0.006 * sin(vRoadMetric.y * 2.5) + 0.009 * sin(vRoadMetric.y * 0.79);
        float lineDistance = abs(abs(vRoadMetric.x) - 3.765);
        float edgeFilter = clamp(fwidth(vRoadMetric.x) * 0.6, 0.004, 0.065);
        float coverage = 1.0 - smoothstep(0.065 - wander - edgeFilter,
          0.065 - wander + edgeFilter, lineDistance);
        vec2 paintUv = vRoadMetric / 0.72;
        vec2 paintDx = dFdx(paintUv), paintDy = dFdy(paintUv);
        if (vRoadMetric.y >= 3000.0 && coverage > 0.001) {
          vec4 pigment = textureGrad(roadEdgePaint, paintUv, paintDx, paintDy);
          diffuseColor.rgb = mix(diffuseColor.rgb, pigment.rgb * vec3(0.76, 0.74, 0.69), coverage * pigment.a);
        }
      ` : ''}
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float strength = clamp(vRoadShade * 1.18, 0.0, 1.0);
      float directOcclusion = strength * (0.15 + 0.85 * foliagePattern);
      // Dynamic shadows already provide the strongest occlusion on High.
      #ifdef USE_SHADOWMAP
        directOcclusion *= 0.68;
      #endif
      reflectedLight.directDiffuse *= 1.0 - 0.95 * directOcclusion;
      reflectedLight.directSpecular *= 1.0 - 0.95 * directOcclusion;
      reflectedLight.indirectDiffuse *= 1.0 - 0.25 * strength;
    `)
  }
  // Three caches shaders by function text, so distinguish the optional wear
  // samplers explicitly rather than letting an asphalt program shade paint.
  material.customProgramCacheKey = () => details ? 'road-asphalt-5' : edgePaint ? 'road-repair-5' : paint ? 'road-paint-4' : 'road-shade-4'
  return material
}

export function createRoadMaterials() {
  const dapple = dappleTexture()
  const asphaltMap = photoTexture('asphalt', 2)
  const asphaltNormal = photoTexture('asphalt-normal', 2, THREE.NoColorSpace)
  const concreteMap = photoTexture('concrete', 3)
  const gravel = photoTexture('gravel', 3)
  const wear = photoTexture('asphalt-wear', 30)
  const paintMap = wornPaint()
  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltMap, normalMap: asphaltNormal, normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.92, color: 0xf5f5f5, vertexColors: true,
  })
  const repair = asphalt.clone()
  repair.color.set(0xcdd1d2)
  repair.polygonOffset = true
  repair.polygonOffsetFactor = -1
  repair.polygonOffsetUnits = -1
  const shoulder = new THREE.MeshStandardMaterial({
    map: gravel, color: 0xc7bfae, roughness: 1, side: THREE.DoubleSide, vertexColors: true,
  })
  const concrete = new THREE.MeshStandardMaterial({
    map: concreteMap, color: 0xdadbd4, roughness: 0.96, side: THREE.DoubleSide,
  })
  const drainDark = new THREE.MeshStandardMaterial({
    map: concreteMap, color: 0x787b6c, roughness: 1, side: THREE.DoubleSide,
  })
  const concreteSurface = concrete.clone()
  concreteSurface.vertexColors = true
  const masonry = new THREE.MeshStandardMaterial({
    map: photoTexture('masonry', 2), normalMap: photoTexture('masonry-normal', 2, THREE.NoColorSpace),
    normalScale: new THREE.Vector2(0.77, 0.77), roughness: 1,
    side: THREE.DoubleSide, vertexColors: true,
  })
  const metal = new THREE.MeshStandardMaterial({
    map: galvanizedMetal(), color: 0xb4bbbd, roughness: 0.67, metalness: 0.30, side: THREE.DoubleSide,
    emissive: 0x90979c, emissiveIntensity: 0.05,
  })
  const rail = metal.clone()
  rail.vertexColors = true
  const white = new THREE.MeshStandardMaterial({ map: concreteMap, color: 0xe9e8de, roughness: 0.93 })
  const whitePaint = new THREE.MeshStandardMaterial({
    map: paintMap, color: 0xe7e5dd, roughness: 0.96, alphaTest: 0.43,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexColors: true,
  })
  const yellowPaint = whitePaint.clone()
  yellowPaint.color.set(0xecc34c)
  const red = new THREE.MeshStandardMaterial({ map: paintMap, color: 0xb73c2d, roughness: 0.85 })
  roadsideLighting(asphalt, dapple, { wear, gravel }, false, paintMap)
  roadsideLighting(repair, dapple, undefined, false, paintMap)
  for (const material of [shoulder, concreteSurface, drainDark]) roadsideLighting(material, dapple)
  for (const material of [whitePaint, yellowPaint]) roadsideLighting(material, dapple, undefined, true)
  return { asphalt, repair, shoulder, concrete, concreteSurface, drainDark, masonry, metal, rail, white, whitePaint, yellowPaint, red }
}
