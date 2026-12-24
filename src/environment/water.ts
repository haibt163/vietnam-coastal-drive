import * as THREE from 'three';
import type { Route } from '../route';
import type { Quality } from '../quality';
import { seededRandom } from './terrain';
import { sunlight } from '../sky';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lagoonPolygon, oceanBoundary } from '../geography-data';
import { waterKindAt } from '../geography';

// The water depth/land mask covers the whole Hải Vân peninsula, both bays
// and the Lăng Cô lagoon. R = ocean, G = lagoon, B = signed shore distance
// (0.5 = shoreline, <0.5 water depth, >0.5 land height; ±128 m full scale).
export const WATER_MAP_SIZE = 1024;
const MAP_X0 = -12000, MAP_X1 = 12000, MAP_Z0 = -5000, MAP_Z1 = 19000;
const MAP_SPAN_X = MAP_X1 - MAP_X0, MAP_SPAN_Z = MAP_Z1 - MAP_Z0;
const INF = 1e9;

function buildWaterMapData() {
  const size = WATER_MAP_SIZE;
  const data = new Uint8Array(size * size * 4);
  if (typeof document === 'undefined') {
    // Headless fallback: direct classification on a 128 grid, nearest sampled
    // into the full texture. Browser builds use the crisp canvas raster.
    const coarse = 128;
    const kinds = new Uint8Array(coarse * coarse);
    for (let cy = 0; cy < coarse; cy++) {
      for (let cx = 0; cx < coarse; cx++) {
        const kind = waterKindAt(MAP_X0 + (cx + 0.5) / coarse * MAP_SPAN_X, MAP_Z0 + (cy + 0.5) / coarse * MAP_SPAN_Z);
        kinds[cy * coarse + cx] = kind === 'ocean' ? 1 : kind === 'lagoon' ? 2 : 0;
      }
    }
    // Coarse chamfer field: distance from land cells to water and water cells
    // to land, in coarse cells.
    const toLand = new Float32Array(coarse * coarse);
    const toWater = new Float32Array(coarse * coarse);
    for (let i = 0; i < coarse * coarse; i++) {
      toLand[i] = kinds[i] === 0 ? INF : 0;
      toWater[i] = kinds[i] === 0 ? INF : 0;
    }
    const diagonal = Math.SQRT2;
    const transform = (field: Float32Array) => {
      for (let y = 0; y < coarse; y++) {
        for (let x = 0; x < coarse; x++) {
          const i = y * coarse + x;
          let d = field[i];
          if (x > 0) d = Math.min(d, field[i - 1] + 1);
          if (y > 0) {
            d = Math.min(d, field[i - coarse] + 1);
            if (x > 0) d = Math.min(d, field[i - coarse - 1] + diagonal);
            if (x < coarse - 1) d = Math.min(d, field[i - coarse + 1] + diagonal);
          }
          field[i] = d;
        }
      }
      for (let y = coarse - 1; y >= 0; y--) {
        for (let x = coarse - 1; x >= 0; x--) {
          const i = y * coarse + x;
          let d = field[i];
          if (x < coarse - 1) d = Math.min(d, field[i + 1] + 1);
          if (y < coarse - 1) {
            d = Math.min(d, field[i + coarse] + 1);
            if (x < coarse - 1) d = Math.min(d, field[i + coarse + 1] + diagonal);
            if (x > 0) d = Math.min(d, field[i + coarse - 1] + diagonal);
          }
          field[i] = d;
        }
      }
    };
    transform(toLand);
    transform(toWater);
    const cellMetres = ((MAP_SPAN_X + MAP_SPAN_Z) * 0.5) / coarse;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cx = Math.min(coarse - 1, Math.floor((x / size) * coarse));
        const cy = Math.min(coarse - 1, Math.floor((y / size) * coarse));
        const index = cy * coarse + cx;
        const kind = kinds[index];
        const d = (kind === 0 ? toWater[index] : toLand[index]) * cellMetres;
        const signed = kind === 0 ? Math.min(128, d) : -Math.min(128, d);
        const pixel = (y * size + x) * 4;
        data[pixel] = kind === 1 ? 255 : 0;
        data[pixel + 1] = kind === 2 ? 255 : 0;
        data[pixel + 2] = Math.max(0, Math.min(255, Math.round((signed + 128) / 256 * 255)));
        data[pixel + 3] = 255;
      }
    }
    return data;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const paintPolygon = (flat: readonly number[], close: boolean, corners: [number, number][] = []) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    const toX = (x: number) => (x - MAP_X0) / MAP_SPAN_X * size;
    const toY = (z: number) => (z - MAP_Z0) / MAP_SPAN_Z * size;
    ctx.moveTo(toX(flat[0]), toY(flat[1]));
    for (let i = 2; i < flat.length; i += 2) ctx.lineTo(toX(flat[i]), toY(flat[i + 1]));
    for (const [x, z] of corners) ctx.lineTo(toX(x), toY(z));
    if (close) ctx.closePath();
    ctx.fill();
    return ctx.getImageData(0, 0, size, size).data;
  };
  const oceanMask = paintPolygon(oceanBoundary, true, [[30000, 26500], [30000, -5000]]);
  const lagoonMask = paintPolygon(lagoonPolygon, true);
  const water = new Uint8Array(size * size);
  const ocean = new Uint8Array(size * size);
  const lagoon = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const o = oceanMask[i * 4] > 127;
    const l = lagoonMask[i * 4] > 127;
    ocean[i] = o && !l ? 1 : 0;
    lagoon[i] = l ? 1 : 0;
    water[i] = o || l ? 1 : 0;
  }
  // Two-pass chamfer distance transforms give metres to the opposite class.
  const toLand = new Float32Array(size * size);
  const toWater = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    toLand[i] = water[i] ? INF : 0;
    toWater[i] = water[i] ? 0 : INF;
  }
  const diagonal = Math.SQRT2;
  const transform = (field: Float32Array) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        let d = field[i];
        if (x > 0) d = Math.min(d, field[i - 1] + 1);
        if (y > 0) {
          d = Math.min(d, field[i - size] + 1);
          if (x > 0) d = Math.min(d, field[i - size - 1] + diagonal);
          if (x < size - 1) d = Math.min(d, field[i - size + 1] + diagonal);
        }
        field[i] = d;
      }
    }
    for (let y = size - 1; y >= 0; y--) {
      for (let x = size - 1; x >= 0; x--) {
        const i = y * size + x;
        let d = field[i];
        if (x < size - 1) d = Math.min(d, field[i + 1] + 1);
        if (y < size - 1) {
          d = Math.min(d, field[i + size] + 1);
          if (x < size - 1) d = Math.min(d, field[i + size + 1] + diagonal);
          if (x > 0) d = Math.min(d, field[i + size - 1] + diagonal);
        }
        field[i] = d;
      }
    }
  };
  transform(toLand);
  transform(toWater);
  const cellX = MAP_SPAN_X / size, cellZ = MAP_SPAN_Z / size;
  const cellMetres = (cellX + cellZ) * 0.5;
  for (let i = 0; i < size * size; i++) {
    const depth = Math.max(0, (water[i] ? toLand[i] : toWater[i]) - 0.5) * cellMetres;
    const signed = water[i] ? -Math.min(128, depth) : Math.min(128, depth);
    const byte = Math.max(0, Math.min(255, Math.round((signed + 128) / 256 * 255)));
    data[i * 4] = ocean[i] * 255;
    data[i * 4 + 1] = lagoon[i] * 255;
    data[i * 4 + 2] = byte;
    data[i * 4 + 3] = 255;
  }
  return data;
}

export function createWaterMapTexture() {
  const texture = new THREE.DataTexture(buildWaterMapData(), WATER_MAP_SIZE, WATER_MAP_SIZE, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

// Periodic directional waves baked into a mipmapped slope field. The two
// moving sample scales decorrelate crests without per-fragment wave loops.
function windTexture() {
  const size = 256;
  const random = seededRandom(156);
  const data = new Uint8Array(size * size * 4);
  const field = new Float32Array(size * size * 3);
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin(i * Math.PI * 2 / size));
  for (let i = 0; i < 42; ++i) {
    const phase = Math.floor(random() * size);
    const x = 2 + Math.floor(random() ** 2 * 35);
    const z = Math.round((random() - 0.5) * x * 1.5);
    for (let j = 0; j < size * size; ++j) {
      const index = ((j & 255) * x + (j >> 8) * z + phase) & 255;
      field[3 * j] += sine[index];
      field[3 * j + 1] += sine[index] * z / x;
      field[3 * j + 2] += sine[(index + 64) & 255] * 6 / x;
    }
  }
  for (let j = 0; j < size * size; ++j) {
    for (let c = 0; c < 3; ++c) {
      data[4 * j + c] = THREE.MathUtils.clamp(128 + field[3 * j + c] * 12, 0, 255);
    }
    data[4 * j + 3] = 255;
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createWater(group: THREE.Group, route: Route, quality: Quality) {
  void route;
  const waterMap = createWaterMapTexture();
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uDetail: { value: quality === 'low' ? 0.55 : quality === 'medium' ? 0.85 : 1.0 },
      uWaterMap: { value: null },
      uWaterBounds: { value: new THREE.Vector4(MAP_X0, MAP_Z0, 1 / MAP_SPAN_X, 1 / MAP_SPAN_Z) },
    },
  ]);
  uniforms.uWaterMap.value = waterMap;
  uniforms.uWaves = { value: windTexture() };
  uniforms.uSun = { value: sunlight };
  const material = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vLocal = position;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDetail;
      uniform sampler2D uWaterMap;
      uniform vec4 uWaterBounds;
      uniform sampler2D uWaves;
      uniform vec3 uSun;
      varying vec3 vLocal;
      varying vec3 vWorld;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vLocal.xz;
        vec2 mapUV = (p - uWaterBounds.xy) * uWaterBounds.zw;
        vec4 field = texture2D(uWaterMap, clamp(mapUV, 0.0, 1.0));
        // The land mask is authoritative: discard any fragment the 2D map
        // marks as land, independent of mesh height or streaming state.
        if (field.r + field.g < 0.45) discard;
        float ocean = field.r / (field.r + field.g);
        float signedShore = (field.b - 0.5) * 256.0;
        float waterDepth = max(0.0, -signedShore);
        vec3 eye = cameraPosition - vWorld;
        float distanceToEye = length(eye);
        vec3 viewDir = eye / max(distanceToEye, 0.01);
        // Bend crests around broad patches of wind. A straight, uniformly
        // repeated slope field turns into parallel lines across the bay.
        vec3 shelf = texture2D(uWaves, p / 1450.0).rgb;
        vec2 flow = p + 7.0 * (shelf.rg - 0.5) + 4.5 * sin(p.yx * .061);
        vec3 swell = texture2D(uWaves, flow / 95.0 + uTime * vec2(0.013, 0.003)).rgb - 0.5;
        vec3 chop = texture2D(uWaves, vec2(p.x + 0.37 * p.y, p.y - 0.37 * p.x) / 23.0 +
          uTime * vec2(0.04, -0.014)).rgb - 0.5;
        float wind = 0.56 + 0.69 * shelf.g;
        float waveAmp = mix(0.075, 0.23, ocean) * (0.75 + 0.35 * uDetail);
        vec2 slope = (swell.xy * 0.14 + chop.xy * 0.13 * uDetail) * wind * waveAmp / 0.14;
        vec3 normal = normalize(vec3(0.0, 1.0, 0.0) - vec3(slope.x, 0.0, slope.y));
        float sandbars = shelf.b;
        float depthMix = smoothstep(0.0, mix(108.0, 58.0, ocean),
          waterDepth + 34.0 * (sandbars - 0.5) + 8.0 * swell.x);
        vec3 shallow = mix(vec3(0.124, 0.286, 0.187), vec3(0.035, 0.255, 0.235), ocean);
        vec3 deep = mix(vec3(0.045, 0.156, 0.119), vec3(0.008, 0.075, 0.142), ocean);
        vec3 base = mix(shallow, deep, depthMix);
        base *= 0.85 + 0.25 * sandbars + 0.11 * swell.z + 0.12 * chop.z;
        // Grazing angles reflect pale sky, steeper ones reveal the shelf.
        float grazing = 1.0 - max(0., dot(normal, viewDir));
        float fresnel = 0.035 + 0.49 * pow(grazing, 4.);
        vec3 sky = mix(vec3(0.10, 0.25, 0.47), vec3(0.39, 0.51, 0.59), grazing);
        vec3 color = mix(base, sky, fresnel);
        float specular = max(dot(normal, normalize(viewDir + uSun)), 0.);
        color += vec3(1., 0.87, 0.63) * (0.12 * pow(specular, 18.) + 3.5 * pow(specular, 420.));
        // Two shoreline foam bands: a bright broken breaker right at the
        // shore and a fainter wind-driven line just outside it.
        float breaker = waterDepth - (2.2 + 4.6 * sandbars + 2.1 * swell.z + 1.5 * chop.z);
        float foam = (1.0 - smoothstep(0.0, 2.6 + fwidth(breaker), abs(breaker)))
          * clamp(0.42 + 0.40 * chop.z + 0.28 * swell.x, 0.0, 1.0);
        float breaker2 = waterDepth - (8.5 + 3.0 * shelf.g + 2.2 * swell.x);
        foam += 0.46 * (1.0 - smoothstep(0.0, 2.2 + fwidth(breaker2), abs(breaker2)))
          * smoothstep(0.16, 0.72, chop.z);
        foam *= mix(0.13, 1.0, ocean) * smoothstep(0.0, 3.5, waterDepth + 1.4);
        color = mix(color, vec3(0.62, 0.73, 0.69), clamp(foam, 0.0, 0.9));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  const geometry = new THREE.PlaneGeometry(32000, 30000);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(-1000, -0.035, 8000);
  const water = new THREE.Mesh(geometry, material);
  water.name = 'Coastal water and Lăng Cô lagoon';
  water.renderOrder = 90;
  water.frustumCulled = false;
  group.add(water);
  return material;
}

export interface Boat {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

function hullGeometry() {
  const deck = [
    [-1.15, -4.0], [1.15, -4.0], [1.48, -2.5], [1.42, 1.6], [0.82, 3.6], [0, 4.9],
    [-0.82, 3.6], [-1.42, 1.6], [-1.48, -2.5],
  ];
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const [x, z] of deck) vertices.push(x, 0.76, z);
  for (const [x, z] of deck) vertices.push(x * 0.65, -0.60, z * 0.92);
  const n = deck.length;
  vertices.push(0, 0.76, 0, 0, -0.60, 0);
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    indices.push(i, next, i + n, next, next + n, i + n);
    indices.push(i, n * 2, next, i + n, next + n, n * 2 + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createBoats(group: THREE.Group, route: Route, quality: Quality) {
  void route;
  const boats: Boat[] = [];
  const random = seededRandom(68);
  const hull = hullGeometry();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const pole = new THREE.CylinderGeometry(0.065, 0.08, 1, 5);
  const blue = new THREE.MeshStandardMaterial({ color: '#1b6a86', roughness: 0.87, side: THREE.DoubleSide });
  const turquoise = new THREE.MeshStandardMaterial({ color: '#377c74', roughness: 0.87, side: THREE.DoubleSide });
  const wood = new THREE.MeshStandardMaterial({ color: '#bba77a', roughness: 0.92 });
  const white = new THREE.MeshStandardMaterial({ color: '#d9d9bd', roughness: 0.82 });
  const dark = new THREE.MeshStandardMaterial({ color: '#23464e', roughness: 0.54 });
  const trim = new THREE.MeshStandardMaterial({ color: '#bd6937', roughness: 0.84 });
  const boatMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.8, side: THREE.DoubleSide,
  });
  // Verified water positions: southern Đà Nẵng Bay, northern Lăng Cô Bay
  // and fishing craft inside Đầm Lập An lagoon.
  const positions: [number, number][] = [
    [350, 260], [480, 600], [720, 1050], [1100, 1600],
    [-2400, 13100], [-4600, 11870], [-1700, 14200], [-500, 14800],
    [520, 1900], [-6800, 13400], [-3200, 15100], [-4700, 12450], [1500, 2300],
  ];
  const counts: Record<Quality, number> = { low: 6, medium: 8, high: 13 };
  for (let i = 0; i < Math.min(counts[quality], positions.length); i++) {
    const boat = new THREE.Group();
    const body = new THREE.Mesh(hull, i % 2 ? turquoise : blue);
    boat.add(body);
    const addBox = (material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const mesh = new THREE.Mesh(box, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      boat.add(mesh);
    };
    addBox(wood, 0, 0.80, -0.60, 2.13, 0.12, 5.9);
    addBox(white, 0, 1.35, -1.55, 1.95, 1.1, 1.8);
    addBox(dark, 0, 1.55, -0.63, 1.62, 0.48, 0.06);
    addBox(dark, -0.99, 1.56, -1.52, 0.05, 0.46, 1.16);
    addBox(dark, 0.99, 1.56, -1.52, 0.05, 0.46, 1.16);
    addBox(trim, 0, 1.99, -1.55, 2.27, 0.17, 2.1);
    const mast = new THREE.Mesh(pole, white);
    mast.position.set(0, 2.25, 0.93);
    mast.scale.y = 3.0;
    boat.add(mast);
    addBox(trim, 0.27, 3.33, 0.93, 0.48, 0.28, 0.035);
    // Keep one independently rocking draw per fishing boat.
    const parts = (boat.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]).map(part => {
      part.updateMatrix();
      const g = part.geometry.clone().applyMatrix4(part.matrix);
      g.deleteAttribute('uv');
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let j = 0; j < colors.length; j += 3) part.material.color.toArray(colors, j);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return g;
    });
    boat.clear();
    boat.add(new THREE.Mesh(mergeGeometries(parts), boatMaterial));
    const [x, z] = positions[i];
    boat.position.set(x, 0.03, z);
    boat.rotation.y = random() * Math.PI * 2;
    boat.scale.setScalar(1.08 + random() * 0.61);
    group.add(boat);
    boats.push({ group: boat, baseY: 0.03, phase: random() * 6.28 });
  }
  return boats;
}
