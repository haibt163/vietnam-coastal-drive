import * as THREE from 'three';
import { isOpenVista } from '../route';
import type { Route } from '../route';
import type { Quality } from '../quality';
import { shoreDistance, southernAuthoredCoastX, waterKindAt } from '../geography';
import { createTerrainMaterials } from './terrain-material';

export interface TerrainTile {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  resolution?: number;
  x: number;
  z: number;
}

export interface PlantingSurface {
  height(x: number, z: number, fallback: number | (() => number)): number;
  hasTile(x: number, z: number): boolean;
  shade(x: number, z: number, radius: number, strength: number): void;
  sync(): void;
}

const TILE = 128;

// Match the actual rendered triangles on the fine road corridor. The analytic
// profile alone can leave grass suspended between samples on a steep cut.
export function plantingSurface(tiles: TerrainTile[]): PlantingSurface {
  const grid = new Map<string, TerrainTile>();
  function sync() {
    grid.clear();
    for (const tile of tiles) {
      if (tile.resolution) grid.set(tile.mesh.position.x + ',' + tile.mesh.position.z, tile);
    }
  }
  sync();
  function tileAt(x: number, z: number) {
    return grid.get(Math.floor(x / TILE) * TILE + ',' + Math.floor(z / TILE) * TILE);
  }
  function height(x: number, z: number, fallback: number | (() => number)) {
    const tile = tileAt(x, z);
    if (!tile?.resolution) return typeof fallback === 'function' ? fallback() : fallback;
    const { mesh, resolution: n } = tile;
    const u = (x - mesh.position.x) * n / TILE, v = (z - mesh.position.z) * n / TILE;
    const i = Math.floor(u), j = Math.floor(v), a = j * (n + 1) + i;
    const dx = u - i, dz = v - j;
    const p = mesh.geometry.attributes.position;
    return dx + dz <= 1
      ? p.getY(a) * (1 - dx - dz) + p.getY(a + 1) * dx + p.getY(a + n + 1) * dz
      : p.getY(a + n + 2) * (dx + dz - 1) + p.getY(a + 1) * (1 - dz) + p.getY(a + n + 1) * (1 - dx);
  }
  // Accumulate soft root and canopy occlusion in the vertex colours once.
  // Touch both copies of a boundary vertex so shadows cross tile edges.
  function shade(x: number, z: number, radius: number, strength: number) {
    for (let tz = Math.floor((z - radius) / TILE) * TILE; tz <= z + radius; tz += TILE) {
      for (let tx = Math.floor((x - radius) / TILE) * TILE; tx <= x + radius; tx += TILE) {
        const tile = tileAt(tx, tz);
        if (!tile?.resolution) continue;
        const n = tile.resolution, step = TILE / n;
        const colors = tile.mesh.geometry.attributes.color;
        const x0 = Math.max(0, Math.ceil((x - tx - radius) / step));
        const z0 = Math.max(0, Math.ceil((z - tz - radius) / step));
        for (let j = z0; j <= n && j * step <= z - tz + radius; j++) {
          for (let i = x0; i <= n && i * step <= x - tx + radius; i++) {
            const d2 = (tx + step * i - x) ** 2 + (tz + step * j - z) ** 2;
            if (d2 >= radius * radius) continue;
            const k = (n + 1) * j + i;
            const factor = 1 - strength * (1 - d2 / (radius * radius)) ** 2;
            colors.setXYZ(k, colors.getX(k) * factor, colors.getY(k) * factor, colors.getZ(k) * factor);
          }
        }
      }
    }
  }
  function hasTile(x: number, z: number) {
    return Boolean(tileAt(x, z)?.resolution);
  }
  return { height, hasTile, shade, sync };
}

function hash(x: number, z: number) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function noise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  let fx = x - ix;
  let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  const a = THREE.MathUtils.lerp(hash(ix, iz), hash(ix + 1, iz), fx);
  const b = THREE.MathUtils.lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), fx);
  return THREE.MathUtils.lerp(a, b, fz);
}

export function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shared with plant placement so a sparsely vegetated cliff remains visibly
// rocky and the surrounding forest can close around it.
export function terrainRockExposure(x: number, z: number, slope: number, roadDistance = Infinity, offset = 0) {
  const outcrop = noise(x / 15 + 12, z / 23) * 0.55 + noise(x / 5.2, z / 7.3 + 17) * 0.45;
  const weathering = THREE.MathUtils.smoothstep(outcrop, 0.19, 0.74);
  const exposed = THREE.MathUtils.smoothstep(slope, 0.78, 1.82) * weathering;
  const roadCut = offset < 0
    ? THREE.MathUtils.smoothstep(roadDistance, 7.8, 11) * (1 - THREE.MathUtils.smoothstep(roadDistance, 18, 37))
      * THREE.MathUtils.smoothstep(slope, 0.59, 1.45)
      * (0.48 + weathering * 0.52)
    : 0;
  return Math.min(1, Math.max(exposed, roadCut));
}

/**
 * A tile of overlapping, individually shaded broadleaf crown silhouettes.
 * The terrain material fades to this field with distance where drawing each
 * underlying tree would be impractical. All coordinates wrap at the edges.
 */
export function canopyTexture() {
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  const random = seededRandom(8172);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const index = (z * size + x) * 4;
      const grain = random() * 8;
      data[index] = 28 + grain;
      data[index + 1] = 49 + grain;
      data[index + 2] = 29 + grain;
      data[index + 3] = 255;
    }
  }
  for (let tree = 0; tree < 430; tree++) {
    const centerX = random() * size;
    const centerZ = random() * size;
    const radius = 6 + random() * 23;
    const cluster = 0.5 + 0.5 * Math.sin(centerX * Math.PI * 4 / size + Math.sin(centerZ * Math.PI * 2 / size))
      * Math.sin(centerZ * Math.PI * 6 / size);
    const tint = 0.63 * random() + 0.37 * cluster;
    const lobes = 6 + Math.round(random() * 7);
    for (let lobe = 0; lobe < lobes; lobe++) {
      const angle = random() * Math.PI * 2;
      const center = lobe === 0 ? 0 : radius * (0.13 + random() * 0.63);
      const cx = centerX + Math.cos(angle) * center;
      const cz = centerZ + Math.sin(angle) * center;
      const r = radius * (0.39 + random() * 0.40);
      const rz = r * (0.72 + 0.46 * random());
      for (let j = Math.floor(cz - rz); j <= Math.ceil(cz + rz); j++) {
        for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
          const u = (i - cx) / r;
          const v = (j - cz) / rz;
          const d2 = u * u + v * v;
          if (d2 >= 1) continue;
          const position = 4 * (((i + size) % size) + ((j + size) % size) * size);
          const alpha = Math.min(1, (1 - d2) * 3.5);
          const luminance = 0.72 + 0.31 * Math.sqrt(1 - d2) - u * 0.16 + v * 0.07;
          const speckle = 0.82 + random() * 0.36;
          const rColor = (43 + tint * 29) * luminance * speckle;
          const gColor = (81 + tint * 35) * luminance * speckle;
          const bColor = (37 + tint * 21) * luminance * speckle;
          data[position] = THREE.MathUtils.lerp(data[position], rColor, alpha);
          data[position + 1] = THREE.MathUtils.lerp(data[position + 1], gColor, alpha);
          data[position + 2] = THREE.MathUtils.lerp(data[position + 2], bColor, alpha);
        }
      }
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

function tileResolution(distance: number, quality: Quality) {
  // Retain the road-critical 2 m mesh only around the actual road corridor.
  // Farther hillside tiles can use a coarser grid; the far mesh fills the rest.
  if (distance < 106) return 64;
  if (distance < 139) return quality === 'low' ? 16 : 32;
  if (distance < 330) return quality === 'low' ? 8 : 16;
  if (distance < 900) return quality === 'low' ? 4 : 8;
  return 4;
}

export interface TerrainStats {
  detail: number;
  far: number;
  outcrops: number;
  pending: number;
  queued: boolean;
}

export interface TerrainSystem {
  tiles: TerrainTile[];
  surface: PlantingSurface;
  update(position: THREE.Vector3, budgetMs?: number, driverPosition?: THREE.Vector3): void;
  flush(position?: THREE.Vector3): void;
  dispose(): void;
  isAreaReady(x0: number, z0: number, x1: number, z1: number): boolean;
  stats(): TerrainStats;
}

interface TileInfo {
  key: string;
  tx: number;
  tz: number;
  x: number;
  z: number;
  res: number;
  nearRoad: boolean;
}

interface FarInfo {
  key: string;
  cx: number;
  cz: number;
  x: number;
  z: number;
}

interface PendingJob {
  kind: 'detail' | 'far' | 'outcrop';
  key: string;
  priority: number;
  dist: number;
  info?: TileInfo;
  far?: FarInfo;
  bin?: number;
}

type TerrainMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type OutcropMesh = THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

interface ActiveJob {
  pending: PendingJob;
  generator: Generator<void, TerrainMesh | null, void>;
}

const FAR_TILE = 1024;
const FAR_SEG = 16;
const FAR_STEP = FAR_TILE / FAR_SEG; // 64 m, aligned with outer detail edges
const FAR_DROP = 0.08;
const SKIRT_DROP = 8;

function writeSurfaceColors(route: Route, x: number, z: number, y: number, normalY: number,
  detailed: boolean, colors: Float32Array, weights: Float32Array, index: number) {
  const ny = Math.max(0.06, normalY);
  const slope = Math.sqrt(Math.max(0, 1 - ny * ny)) / ny;
  const mottling = noise(x / 26, z / 31) * 0.66 + noise(x / 7 + 18, z / 8) * 0.34;
  const organic = noise(x / 14 + 8, z / 19) * 0.64 + noise(x / 4, z / 4) * 0.36;
  const shoreDist = route.shoreDistance(x, z);
  const shore = 1 - THREE.MathUtils.smoothstep(y, 2, 9.5);
  let soil = THREE.MathUtils.smoothstep(organic, 0.28, 0.78) * 0.30;
  let litter = 0.58 + organic * 0.32;
  let canopy = (1 - shore) * 0.95;
  let exposed = terrainRockExposure(x, z, slope);
  if (detailed) {
    const near = route.nearest(x, z);
    const distance = Math.hypot(x - near.point.x, z - near.point.z);
    const uphill = near.offset < 0;
    const edge = uphill ? 4 : route.rightEdge(near.distance);
    const verge = 1 - THREE.MathUtils.smoothstep(distance, edge + 2.0, edge + 12.0);
    soil = Math.max(soil, verge * (0.76 + mottling * 0.24));
    litter *= 1 - verge * 0.95;
    exposed = terrainRockExposure(x, z, slope, distance, near.offset);
    const openVista = isOpenVista(near.distance);
    canopy *= THREE.MathUtils.smoothstep(distance, 30, 155) * (uphill || !openVista ? 1 : 0.78);
    if (uphill) {
      soil = Math.max(soil, THREE.MathUtils.smoothstep(organic, 0.30, 0.72) * 0.41 * (1 - verge));
    }
    exposed *= 0.72 + organic * 0.28;
  }
  soil = Math.max(soil, shore);
  litter *= 1 - shore;
  canopy *= 1 - Math.max(exposed * 0.36, shore);
  exposed = Math.max(exposed, shore * THREE.MathUtils.smoothstep(slope, 0.42, 1.40) * 0.64);
  const shade = 0.72 + 0.46 * mottling;
  const damp = 1 - 0.17 * (1 - THREE.MathUtils.smoothstep(shoreDist, 0, 3.5));
  colors[index * 3] = shade * damp;
  colors[index * 3 + 1] = (shade + 0.025 * (1 - soil)) * damp;
  colors[index * 3 + 2] = shade * 0.97 * damp;
  weights[index * 4] = exposed;
  weights[index * 4 + 1] = soil;
  weights[index * 4 + 2] = litter;
  weights[index * 4 + 3] = canopy;
}

function outcropGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const block = 1 / Math.max(Math.abs(x), Math.abs(y), Math.abs(z), 0.1);
    const distort = (0.76 + noise((x + z * 0.27) * 2.8 + 14, y * 3.2 + z) * 0.31)
      * THREE.MathUtils.lerp(1, block, 0.56);
    positions.setXYZ(i, x * distort + 0.12 * Math.sin(y * 6), y * distort, z * distort + y * 0.12);
    const light = 0.87 + 0.20 * THREE.MathUtils.smoothstep(y, -0.5, 0.7);
    const moss = THREE.MathUtils.smoothstep(y, 0.05, 0.92) * noise(x * 3, z * 3) * 0.35;
    colors.set([light - moss * 0.52, light + moss * 0.13, light - moss * 0.72], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createTerrain(group: THREE.Group, route: Route, quality: Quality, canopyMap = canopyTexture()): TerrainSystem {
  const { material, farMaterial, outcropMaterial } = createTerrainMaterials(quality, canopyMap);
  const detailRect = { value: new THREE.Vector4(1e9, 1e9, -1e9, -1e9) };
  const compileBase = farMaterial.onBeforeCompile;
  const compileFar: typeof material.onBeforeCompile = (shader, renderer) => {
    compileBase.call(farMaterial, shader, renderer);
    shader.uniforms.uDetailRect = detailRect;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uDetailRect;
        varying vec2 vTerrainLogical;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 terrainFarWorld = modelMatrix * vec4(transformed, 1.0);
        vTerrainLogical = vec2(-terrainFarWorld.x, terrainFarWorld.z);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uDetailRect;
        varying vec2 vTerrainLogical;`)
      .replace('void main() {', `void main() {
        if (vTerrainLogical.x > uDetailRect.x && vTerrainLogical.x < uDetailRect.z &&
            vTerrainLogical.y > uDetailRect.y && vTerrainLogical.y < uDetailRect.w) discard;`);
  };
  farMaterial.onBeforeCompile = compileFar;
  farMaterial.customProgramCacheKey = () => 'terrain-far-' + quality;
  const tiles: TerrainTile[] = [];
  const surface = plantingSurface(tiles);
  const detailMeshes = new Map<string, { info: TileInfo; mesh: THREE.Mesh }>();
  const farMeshes = new Map<string, THREE.Mesh>();
  const outcropMeshes = new Map<number, OutcropMesh | null>();
  const detailCache = new Map<string, TileInfo | null>();
  const farCache = new Map<string, FarInfo | null>();
  const edgeCache = new Map<string, number>();
  const detailHalfTiles = quality === 'high' ? 4 : 3;
  const detailExtent = (detailHalfTiles + 0.5) * TILE;
  const farRadius = quality === 'low' ? 3200 : quality === 'medium' ? 3600 : 4200;
  const retainFar = farRadius + 600;
  const detailX0 = -9000, detailX1 = 3500, detailZ0 = -3000, detailZ1 = 15500;
  const sharedOutcropGeometry = outcropGeometry();

  function detailBaseInfo(tx: number, tz: number): TileInfo | null {
    const key = tx + ',' + tz;
    const cached = detailCache.get(key);
    if (cached !== undefined) return cached;
    const x = tx * TILE, z = tz * TILE;
    if (x + TILE < detailX0 + 1 || x > detailX1 - 1 || z + TILE < detailZ0 + 1 || z > detailZ1 - 1) {
      detailCache.set(key, null);
      return null;
    }
    let anyLand = false;
    for (let j = 0; j < 3 && !anyLand; j++) {
      for (let i = 0; i < 3 && !anyLand; i++) {
        if (route.isLand(x + (i + 0.5) * TILE / 3, z + (j + 0.5) * TILE / 3)) anyLand = true;
      }
    }
    const cx = x + TILE / 2, cz = z + TILE / 2;
    const nearest = route.nearest(cx, cz);
    const distance = Math.hypot(cx - nearest.point.x, cz - nearest.point.z);
    if (!anyLand && distance > TILE * 1.1) {
      detailCache.set(key, null);
      return null;
    }
    const info: TileInfo = { key, tx, tz, x, z, res: tileResolution(distance, quality), nearRoad: distance < 170 };
    detailCache.set(key, info);
    return info;
  }

  function farBaseInfo(cx: number, cz: number): FarInfo | null {
    const key = cx + ',' + cz;
    const cached = farCache.get(key);
    if (cached !== undefined) return cached;
    const x = cx * FAR_TILE, z = cz * FAR_TILE;
    if (x + FAR_TILE < detailX0 - 256 || x > detailX1 + 256 || z + FAR_TILE < detailZ0 - 256 || z > detailZ1 + 256) {
      farCache.set(key, null);
      return null;
    }
    let anyLand = false;
    for (let j = 0; j < 5 && !anyLand; j++) {
      for (let i = 0; i < 5 && !anyLand; i++) {
        if (route.isLand(x + i * FAR_TILE / 4, z + j * FAR_TILE / 4)) anyLand = true;
      }
    }
    if (!anyLand) {
      const near = route.nearest(x + FAR_TILE / 2, z + FAR_TILE / 2);
      if (Math.hypot(x + FAR_TILE / 2 - near.point.x, z + FAR_TILE / 2 - near.point.z) > FAR_TILE * 0.85) {
        farCache.set(key, null);
        return null;
      }
    }
    const info: FarInfo = { key, cx, cz, x, z };
    farCache.set(key, info);
    return info;
  }

  function edgeResolution(info: TileInfo, side: number): number {
    const cacheKey = info.key + ':' + side;
    const cached = edgeCache.get(cacheKey);
    if (cached !== undefined) return cached;
    let mx: number, mz: number, ntx: number, ntz: number;
    if (side === 0) { mx = info.x; mz = info.z + TILE / 2; ntx = info.tx - 1; ntz = info.tz; }
    else if (side === 1) { mx = info.x + TILE; mz = info.z + TILE / 2; ntx = info.tx + 1; ntz = info.tz; }
    else if (side === 2) { mx = info.x + TILE / 2; mz = info.z; ntx = info.tx; ntz = info.tz - 1; }
    else { mx = info.x + TILE / 2; mz = info.z + TILE; ntx = info.tx; ntz = info.tz + 1; }
    const near = route.nearest(mx, mz);
    const nearRoad = Math.hypot(mx - near.point.x, mz - near.point.z) < 115;
    const neighbor = detailBaseInfo(ntx, ntz);
    // Non-road boundaries sit on the 64 m far-mesh grid; near-road boundaries
    // keep the shared high resolution so cuts cannot cross a seam.
    const res = nearRoad ? Math.max(2, Math.min(info.res, neighbor ? neighbor.res : 4)) : 2;
    edgeCache.set(cacheKey, res);
    return res;
  }

  function edgeHeight(info: TileInfo, side: number, x: number, z: number) {
    const res = edgeResolution(info, side);
    const step = TILE / res;
    if (side === 0 || side === 1) {
      const a = Math.floor(z / step) * step;
      const start = route.terrainHeight(x, a), end = route.terrainHeight(x, a + step);
      return THREE.MathUtils.lerp(start, end, (z - a) / step);
    }
    const a = Math.floor(x / step) * step;
    const start = route.terrainHeight(a, z), end = route.terrainHeight(a + step, z);
    return THREE.MathUtils.lerp(start, end, (x - a) / step);
  }

  function* buildDetailMesh(info: TileInfo): Generator<void, TerrainMesh, void> {
    const n = info.res;
    const stride = n + 1;
    const step = TILE / n;
    const gridVerts = stride * stride;
    const boundary: number[] = [];
    for (let i = 0; i < n; i++) boundary.push(i);
    for (let j = 0; j < n; j++) boundary.push(j * stride + n);
    for (let i = n; i > 0; i--) boundary.push(n * stride + i);
    for (let j = n; j > 0; j--) boundary.push(j * stride);
    const skirtCount = boundary.length;
    const totalVerts = gridVerts + skirtCount;
    const positions = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const colors = new Float32Array(totalVerts * 3);
    const weights = new Float32Array(totalVerts * 4);
    const indices: number[] = [];
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = info.x + step * i, z = info.z + step * j;
        let y: number;
        if (i === 0) y = edgeHeight(info, 0, x, z);
        else if (i === n) y = edgeHeight(info, 1, x, z);
        else if (j === 0) y = edgeHeight(info, 2, x, z);
        else if (j === n) y = edgeHeight(info, 3, x, z);
        else y = route.terrainHeight(x, z);
        y = Math.max(-12, y);
        const index = j * stride + i;
        positions[index * 3] = step * i;
        positions[index * 3 + 1] = y;
        positions[index * 3 + 2] = step * j;
        uvs[index * 2] = x;
        uvs[index * 2 + 1] = z;
      }
      if (n >= 32 || j % 4 === 0) yield;
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const surfaceIndexCount = indices.length;
    // Outer skirts hide any seam between high-resolution detail tiles and
    // the coarse far mesh while a frontier tile is loading.
    for (let k = 0; k < skirtCount; k++) {
      const src = boundary[k];
      const dst = gridVerts + k;
      positions[dst * 3] = positions[src * 3];
      positions[dst * 3 + 1] = positions[src * 3 + 1] - SKIRT_DROP;
      positions[dst * 3 + 2] = positions[src * 3 + 2];
      uvs[dst * 2] = uvs[src * 2];
      uvs[dst * 2 + 1] = uvs[src * 2 + 1];
    }
    for (let k = 0; k < skirtCount; k++) {
      const next = (k + 1) % skirtCount;
      const a = boundary[k], b = boundary[next];
      const da = gridVerts + k, db = gridVerts + next;
      indices.push(a, b, da, b, db, da);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const allIndices = new Uint16Array(indices);
    const shadeSurfaceSeparately = info.z >= 3200;
    const normalIndices = shadeSurfaceSeparately ? allIndices.subarray(0, surfaceIndexCount) : allIndices;
    geometry.setIndex(new THREE.BufferAttribute(normalIndices, 1));
    geometry.computeVertexNormals();
    if (shadeSurfaceSeparately) geometry.setIndex(new THREE.BufferAttribute(allIndices, 1));
    const normals = geometry.getAttribute('normal');
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const index = j * stride + i;
        const x = info.x + step * i, z = info.z + step * j;
        writeSurfaceColors(route, x, z, positions[index * 3 + 1], normals.getY(index), info.nearRoad,
          colors, weights, index);
      }
      if (info.nearRoad && (n >= 32 || j % 4 === 0)) yield;
    }
    for (let k = 0; k < skirtCount; k++) {
      const src = boundary[k], dst = gridVerts + k;
      if (shadeSurfaceSeparately) normals.setXYZ(dst, normals.getX(src), normals.getY(src), normals.getZ(src));
      colors[dst * 3] = colors[src * 3];
      colors[dst * 3 + 1] = colors[src * 3 + 1];
      colors[dst * 3 + 2] = colors[src * 3 + 2];
      weights[dst * 4] = weights[src * 4];
      weights[dst * 4 + 1] = weights[src * 4 + 1];
      weights[dst * 4 + 2] = weights[src * 4 + 2];
      weights[dst * 4 + 3] = weights[src * 4 + 3];
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('surfaceWeights', new THREE.BufferAttribute(weights, 4));
    geometry.computeBoundingSphere();
    const mesh: TerrainMesh = new THREE.Mesh(geometry, material);
    mesh.position.set(info.x, 0, info.z);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.name = 'Detailed terrain tile';
    return mesh;
  }

  function* buildFarMesh(info: FarInfo): Generator<void, TerrainMesh, void> {
    const stride = FAR_SEG + 1;
    const count = stride * stride;
    const positions = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const colors = new Float32Array(count * 3);
    const weights = new Float32Array(count * 4);
    const indices: number[] = [];
    for (let j = 0; j < stride; j++) {
      for (let i = 0; i < stride; i++) {
        const x = info.x + i * FAR_STEP, z = info.z + j * FAR_STEP;
        const y = Math.max(-14, route.terrainHeight(x, z)) - FAR_DROP;
        const index = j * stride + i;
        positions[index * 3] = FAR_STEP * i;
        positions[index * 3 + 1] = y;
        positions[index * 3 + 2] = FAR_STEP * j;
        uvs[index * 2] = x;
        uvs[index * 2 + 1] = z;
      }
      yield;
    }
    for (let j = 0; j < FAR_SEG; j++) {
      for (let i = 0; i < FAR_SEG; i++) {
        const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    const centerX = info.x + FAR_TILE / 2, centerZ = info.z + FAR_TILE / 2;
    const centerNearest = route.nearest(centerX, centerZ);
    const detailed = Math.hypot(centerX - centerNearest.point.x, centerZ - centerNearest.point.z) < 170;
    for (let j = 0; j < stride; j++) {
      for (let i = 0; i < stride; i++) {
        const index = j * stride + i;
        const x = info.x + i * FAR_STEP, z = info.z + j * FAR_STEP;
        writeSurfaceColors(route, x, z, positions[index * 3 + 1], normals.getY(index), detailed, colors, weights, index);
      }
      if (j % 2 === 0) yield;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('surfaceWeights', new THREE.BufferAttribute(weights, 4));
    geometry.computeBoundingSphere();
    const mesh: TerrainMesh = new THREE.Mesh(geometry, farMaterial as THREE.MeshStandardMaterial);
    mesh.position.set(info.x, 0, info.z);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.name = 'Far terrain chunk';
    return mesh;
  }

  const outcropBins = Math.ceil(route.length / 256);
  const outcropCenters: { x: number; z: number }[] = [];
  for (let bin = 0; bin < outcropBins; bin++) {
    const p = route.sample(Math.min(route.length, (bin + 0.5) * 256));
    outcropCenters.push({ x: p.x, z: p.z });
  }

  function* buildOutcropChunk(bin: number): Generator<void, OutcropMesh | null, void> {
    const start = bin * 256;
    const end = Math.min(route.length, start + 256);
    const random = seededRandom(Math.imul(bin + 1, 7919) ^ 91877);
    const matrices: THREE.Matrix4[] = [];
    const transform = new THREE.Object3D();
    let stations = 0;
    for (let s = start + 4; s < end - 4; s += 3.8 + random() * 4) {
      if (++stations % 8 === 0) yield;
      for (let piece = 0; piece < 2; piece++) {
        const p = route.at(s + random() * 3, -10.5 - random() * 9);
        const nearest = route.nearest(p.x, p.z);
        const distance = Math.hypot(p.x - nearest.point.x, p.z - nearest.point.z);
        if (nearest.offset >= 0 || distance < 7.5) continue;
        const y = surface.height(p.x, p.z, () => route.terrainHeight(p.x, p.z));
        if (y < 2 || !route.isLand(p.x, p.z)) continue;
        const gx = (surface.height(p.x + 1.5, p.z, y) - surface.height(p.x - 1.5, p.z, y)) / 3;
        const gz = (surface.height(p.x, p.z + 1.5, y) - surface.height(p.x, p.z - 1.5, y)) / 3;
        const slope = Math.hypot(gx, gz);
        const exposure = terrainRockExposure(p.x, p.z, slope, distance, nearest.offset);
        if (exposure < 0.38 || random() > exposure * 0.92) continue;
        const width = 0.8 + random() * 1.65;
        if (distance < 7.5 + width * 1.5) continue;
        const height = width * (0.35 + random() * 0.46);
        const dip = Math.min(0.94, Math.atan(slope)) * (0.58 + random() * 0.28);
        transform.position.set(p.x, y - height * 0.64, p.z);
        transform.rotation.set(dip, nearest.point.heading + Math.PI / 2 + random() * 0.36 - 0.18,
          random() * 0.34 - 0.17, 'YXZ');
        transform.scale.set(width * 1.48, height, width * (0.38 + random() * 0.24));
        transform.updateMatrix();
        matrices.push(transform.matrix.clone());
      }
    }
    if (!matrices.length) return null;
    const mesh = new THREE.InstancedMesh(sharedOutcropGeometry, outcropMaterial, matrices.length);
    mesh.name = 'Weathered cliff outcrops';
    const tint = new THREE.Color('#ffffff');
    matrices.forEach((matrix, index) => {
      mesh.setMatrixAt(index, matrix);
      const variation = 0.91 + random() * 0.15;
      tint.setRGB(variation, variation * (0.97 + random() * 0.05), variation);
      mesh.setColorAt(index, tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    return mesh;
  }

  interface TileRect { tx0: number; tz0: number; tx1: number; tz1: number }
  const center = new THREE.Vector3(0, 0, 0);
  const driver = new THREE.Vector3();
  let centerValid = false;
  let activeJob: ActiveJob | null = null;
  const pending = new Map<string, PendingJob>();
  let pendingCenterX = Infinity, pendingCenterZ = Infinity;
  let pendingDirty = true;
  let activeRect: TileRect | null = null;
  let targetRect: TileRect | null = null;

  function inRect(tx: number, tz: number, rect: TileRect) {
    return tx >= rect.tx0 && tx <= rect.tx1 && tz >= rect.tz0 && tz <= rect.tz1;
  }
  function sameRect(a: TileRect | null, b: TileRect | null) {
    return a !== null && b !== null && a.tx0 === b.tx0 && a.tz0 === b.tz0 && a.tx1 === b.tx1 && a.tz1 === b.tz1;
  }
  function currentTargetRect(): TileRect {
    const ctx = Math.floor(center.x / TILE), ctz = Math.floor(center.z / TILE);
    return {
      tx0: ctx - detailHalfTiles, tz0: ctz - detailHalfTiles,
      tx1: ctx + detailHalfTiles, tz1: ctz + detailHalfTiles,
    };
  }
  function applyActiveRect(rect: TileRect) {
    activeRect = rect;
    detailRect.value.set(rect.tx0 * TILE, rect.tz0 * TILE, (rect.tx1 + 1) * TILE, (rect.tz1 + 1) * TILE);
    for (const [key, entry] of detailMeshes) {
      if (!inRect(entry.info.tx, entry.info.tz, rect)) removeDetailMesh(key);
    }
  }
  function maybeSwitchRect() {
    if (!targetRect || sameRect(activeRect, targetRect)) return;
    for (let tz = targetRect.tz0; tz <= targetRect.tz1; tz++) {
      for (let tx = targetRect.tx0; tx <= targetRect.tx1; tx++) {
        const info = detailBaseInfo(tx, tz);
        if (info && !detailMeshes.has(info.key)) return;
      }
    }
    applyActiveRect(targetRect);
  }

  function addDetailMesh(info: TileInfo, mesh: TerrainMesh) {
    group.add(mesh);
    detailMeshes.set(info.key, { info, mesh });
    tiles.push({ mesh, resolution: info.res, x: info.x + TILE / 2, z: info.z + TILE / 2 });
    surface.sync();
  }

  function removeDetailMesh(key: string) {
    const entry = detailMeshes.get(key);
    if (!entry) return;
    group.remove(entry.mesh);
    entry.mesh.geometry.dispose();
    detailMeshes.delete(key);
    const index = tiles.findIndex(tile => tile.mesh === entry.mesh);
    if (index >= 0) tiles.splice(index, 1);
    surface.sync();
  }

  function removeFarMesh(key: string) {
    const mesh = farMeshes.get(key);
    if (!mesh) return;
    group.remove(mesh);
    mesh.geometry.dispose();
    farMeshes.delete(key);
  }

  function removeOutcrop(bin: number) {
    const mesh = outcropMeshes.get(bin);
    if (mesh) {
      group.remove(mesh);
      mesh.dispose();
    }
    outcropMeshes.delete(bin);
  }

  function prune(radiusFar: number) {
    for (const [key, mesh] of farMeshes) {
      const dist = Math.hypot(mesh.position.x + FAR_TILE / 2 - center.x, mesh.position.z + FAR_TILE / 2 - center.z);
      if (dist > radiusFar) removeFarMesh(key);
    }
    for (const bin of outcropMeshes.keys()) {
      const c = outcropCenters[bin];
      if (Math.hypot(c.x - center.x, c.z - center.z) > detailExtent + 210) removeOutcrop(bin);
    }
  }

  function gatherWanted() {
    if (!pendingDirty && Math.hypot(center.x - pendingCenterX, center.z - pendingCenterZ) < 8) return;
    pendingDirty = false;
    pendingCenterX = center.x;
    pendingCenterZ = center.z;
    pending.clear();
    prune(retainFar);
    const nextRect = currentTargetRect();
    if (!sameRect(targetRect, nextRect)) {
      const needed = ({ tx, tz }: TileInfo) => inRect(tx, tz, nextRect) || (activeRect !== null && inRect(tx, tz, activeRect));
      // Keep the displayed square until its replacement is ready. Discard
      // tiles from abandoned targets even when no new square has finished.
      for (const [key, entry] of detailMeshes) if (!needed(entry.info)) removeDetailMesh(key);
      if (activeJob?.pending.info && !needed(activeJob.pending.info)) activeJob = null;
    }
    targetRect = nextRect;
    for (let tz = nextRect.tz0; tz <= nextRect.tz1; tz++) {
      for (let tx = nextRect.tx0; tx <= nextRect.tx1; tx++) {
        const info = detailBaseInfo(tx, tz);
        if (!info || detailMeshes.has(info.key) || activeJob?.pending.info === info) continue;
        const cx = info.x + TILE / 2, cz = info.z + TILE / 2;
        const driverDistance = Math.hypot(cx - driver.x, cz - driver.z);
        const priority = driverDistance < TILE * 1.5 ? 0 : 2;
        const dist = priority === 0 ? driverDistance : Math.hypot(cx - center.x, cz - center.z);
        pending.set('d:' + info.key, { kind: 'detail', key: 'd:' + info.key, priority, dist, info });
      }
    }
    const fx0 = Math.floor((center.x - farRadius) / FAR_TILE), fx1 = Math.floor((center.x + farRadius) / FAR_TILE);
    const fz0 = Math.floor((center.z - farRadius) / FAR_TILE), fz1 = Math.floor((center.z + farRadius) / FAR_TILE);
    for (let cz = fz0; cz <= fz1; cz++) {
      for (let cx = fx0; cx <= fx1; cx++) {
        const far = farBaseInfo(cx, cz);
        if (!far || activeJob?.pending.far === far) continue;
        const dist = Math.hypot(far.x + FAR_TILE / 2 - center.x, far.z + FAR_TILE / 2 - center.z);
        if (dist > farRadius || farMeshes.has(far.key)) continue;
        const driverDistance = Math.hypot(far.x + FAR_TILE / 2 - driver.x, far.z + FAR_TILE / 2 - driver.z);
        // Coarse coverage must arrive before speculative detail, otherwise
        // rapid travel can exhaust the visible distant landscape.
        const priority = driverDistance < FAR_TILE * 2 ? 1 : 2;
        pending.set('f:' + far.key, { kind: 'far', key: 'f:' + far.key, priority, dist: dist + 180, far });
      }
    }
    for (let bin = 0; bin < outcropBins; bin++) {
      const c = outcropCenters[bin];
      const dist = Math.hypot(c.x - center.x, c.z - center.z);
      if (dist > detailExtent + 170 || outcropMeshes.has(bin) || activeJob?.pending.bin === bin) continue;
      pending.set('o:' + bin, { kind: 'outcrop', key: 'o:' + bin, priority: 2, dist: dist + 90, bin });
    }
  }

  function pickNearest(): PendingJob | null {
    let best: PendingJob | null = null;
    for (const job of pending.values()) {
      if (!best || job.priority < best.priority || (job.priority === best.priority && job.dist < best.dist)) best = job;
    }
    if (best) pending.delete(best.key);
    return best;
  }

  function startJob(job: PendingJob): ActiveJob {
    if (job.kind === 'detail') return { pending: job, generator: buildDetailMesh(job.info!) };
    if (job.kind === 'far') return { pending: job, generator: buildFarMesh(job.far!) };
    return { pending: job, generator: buildOutcropChunk(job.bin!) };
  }

  function finishJob(job: PendingJob, mesh: TerrainMesh | null) {
    if (job.kind === 'outcrop') {
      const outcrops = mesh as OutcropMesh | null;
      if (outcrops) group.add(outcrops);
      outcropMeshes.set(job.bin!, outcrops);
    } else if (mesh && job.kind === 'detail') {
      addDetailMesh(job.info!, mesh);
    } else if (mesh) {
      group.add(mesh);
      farMeshes.set(job.far!.key, mesh);
    }
  }

  function advanceJob(deadline: number) {
    while (performance.now() < deadline) {
      if (!activeJob) {
        const next = pickNearest();
        if (!next) return false;
        activeJob = startJob(next);
      }
      const { pending: job, generator } = activeJob;
      const step = generator.next();
      if (step.done) {
        finishJob(job, step.value);
        activeJob = null;
        return true;
      }
    }
    return true;
  }

  function completeAll() {
    pendingDirty = true;
    gatherWanted();
    while (true) {
      if (!activeJob) {
        const next = pickNearest();
        if (!next) break;
        activeJob = startJob(next);
      }
      const { pending: job, generator } = activeJob;
      let step = generator.next();
      while (!step.done) step = generator.next();
      finishJob(job, step.value);
      activeJob = null;
    }
    maybeSwitchRect();
  }

  function setCenter(position?: THREE.Vector3) {
    if (!position) return;
    const jump = centerValid ? Math.hypot(position.x - center.x, position.z - center.z) : Infinity;
    center.copy(position);
    centerValid = true;
    if (jump > 120) {
      activeJob = null;
      pending.clear();
      for (const key of detailMeshes.keys()) removeDetailMesh(key);
      activeRect = null;
      targetRect = null;
      detailRect.value.set(1e9, 1e9, -1e9, -1e9);
      pendingDirty = true;
    }
  }

  return {
    tiles,
    surface,
    update(position, budgetMs = 5, driverPosition = position) {
      const deadline = performance.now() + Math.max(0.5, budgetMs);
      driver.copy(driverPosition);
      setCenter(position);
      gatherWanted();
      // Finish at most to the frame budget; one generator row is the quantum.
      if (activeJob || pending.size) advanceJob(deadline);
      maybeSwitchRect();
    },
    flush(position) {
      if (position) driver.copy(position);
      setCenter(position);
      completeAll();
    },
    dispose() {
      activeJob = null;
      pending.clear();
      for (const key of [...detailMeshes.keys()]) removeDetailMesh(key);
      for (const key of [...farMeshes.keys()]) removeFarMesh(key);
      for (const bin of [...outcropMeshes.keys()]) removeOutcrop(bin);
      sharedOutcropGeometry.dispose();
      for (const texture of material.userData.terrainTextures ?? []) (texture as THREE.Texture).dispose();
      if (material.map) material.map.dispose();
      material.dispose();
      farMaterial.dispose();
      outcropMaterial.dispose();
      tiles.length = 0;
      surface.sync();
    },
    isAreaReady(x0, z0, x1, z1) {
      const tx0 = Math.floor(x0 / TILE), tx1 = Math.floor((x1 - 1e-6) / TILE);
      const tz0 = Math.floor(z0 / TILE), tz1 = Math.floor((z1 - 1e-6) / TILE);
      for (let tz = tz0; tz <= tz1; tz++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const info = detailBaseInfo(tx, tz);
          if (info && !detailMeshes.has(info.key)) return false;
        }
      }
      return true;
    },
    stats() {
      let outcrops = 0;
      for (const mesh of outcropMeshes.values()) outcrops += Number(mesh !== null);
      return {
        detail: detailMeshes.size, far: farMeshes.size, outcrops,
        pending: pending.size, queued: activeJob !== null,
      };
    },
  };
}

// Broad distant landforms give the bay a layered, naturally uneven horizon.
function headland(cx: number, cz: number, rx: number, rz: number, height: number, seed: number, canopy: THREE.Texture,
  followShore = false) {
  const steps = 64;
  const vertices: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const color = new THREE.Color();
  const shore = new THREE.Color().setRGB(1.24, 1.15, 0.93);
  const forest = new THREE.Color().setRGB(0.80, 0.91, 0.86);
  const ridges = new THREE.Color().setRGB(1.17, 1.10, 1.08);
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps * 2 - 1);
      const v = (j / steps * 2 - 1);
      const x = u * rx;
      const z = v * rz;
      const warpU = u + (noise(u * 3 + seed, v * 3) - 0.5) * 0.16;
      const warpV = v + (noise(u * 3 + 53, v * 3 + seed) - 0.5) * 0.21;
      const radius = Math.max(0, Math.hypot(warpU, warpV)
        + (noise(u * 9 + seed, v * 9) - 0.5) * 0.10);
      const envelope = Math.max(0, 1 - radius ** 1.95)
        * THREE.MathUtils.smoothstep(1 - Math.max(Math.abs(u), Math.abs(v)), 0, 0.12);
      // Intersect several elongated spurs beneath the coastal envelope.
      // The joined ridgeline has irregular peaks, lower saddles and gullies.
      const branch = 1 - Math.abs(Math.sin(warpU * 4.2 + warpV * 5.3
        + (noise(u * 4, v * 5 + seed) - 0.5) * 2.8));
      const rib = 1 - Math.abs(Math.sin(warpU * 10.3 - warpV * 8.1 + seed
        + noise(u * 7 + seed, v * 4) * 2));
      const detail = 0.38 + branch * 0.33 + rib * 0.11
        + noise(u * 5 + seed, v * 5 + 9) * 0.37;
      // The silhouettes beyond Lăng Cô use the same shoreline as the
      // playable ground. Keep the opposite lagoon bank low near water.
      const shoreline = !followShore ? 1 : waterKindAt(cx + x, cz + z) === 'land'
        ? THREE.MathUtils.smoothstep(shoreDistance(cx + x, cz + z), 50, 330) : 0;
      const y = envelope ** 1.25 * height * detail * shoreline - 10;
      vertices.push(x, y, z);
      uvs.push((cx + x) / 128, (cz + z) / 128);
      color.copy(forest).lerp(ridges, noise(u * 12 + seed, v * 12) * 0.78);
      color.lerp(shore, 1 - THREE.MathUtils.smoothstep(y, 0, 14));
      colors.push(color.r, color.g, color.b);
      if (i < steps && j < steps) {
        const a = j * (steps + 1) + i;
        indices.push(a, a + steps + 1, a + 1, a + 1, a + steps + 1, a + steps + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: canopy, vertexColors: true, roughness: 1 }));
  mesh.position.set(cx, 0, cz);
  return mesh;
}

export function createDistantLand(group: THREE.Group, canopy = canopyTexture()) {
  // The peninsula across the southern bay is lower and elongated, while
  // the further inland ranges rise into a deeper and cooler horizon.
  group.add(headland(3200, -2400, 1900, 1250, 420, 12, canopy));
  group.add(headland(1390, -1790, 1260, 665, 228, 185, canopy));
  group.add(headland(880, 3850, 1030, 720, 223, 122, canopy));
  group.add(headland(1750, 5200, 1500, 1000, 460, 71, canopy));
  group.add(headland(-2850, 1100, 2200, 3200, 780, 34, canopy));
  group.add(headland(-1600, 5600, 2200, 2700, 730, 58, canopy));
  group.add(headland(-3400, -2400, 2200, 2800, 640, 18, canopy));
  group.add(headland(-9950, 14450, 1600, 3100, 560, 14, canopy, true));
  group.add(headland(-9450, 16900, 2000, 1430, 445, 32, canopy, true));
}

export function createDistantCity(group: THREE.Group, route: Route) {
  const random = seededRandom(623);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, color: '#ffffff' });
  const city = new THREE.InstancedMesh(geometry, material, 112);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < city.count; i++) {
    const z = -1350 - random() * 1120;
    const x = southernAuthoredCoastX(z) - 28 - random() * 155;
    const tall = random() > 0.8;
    const h = tall ? 30 + random() * 64 : 8 + random() * 17;
    const w = 14 + random() * 21;
    const foot = w * 0.7;
    const baseY = Math.min(
      route.terrainHeight(x - foot, z - foot),
      route.terrainHeight(x - foot, z + foot),
      route.terrainHeight(x + foot, z - foot),
      route.terrainHeight(x + foot, z + foot),
    );
    dummy.position.set(x, baseY + h / 2, z);
    dummy.scale.set(w, h, w * (0.7 + random() * 0.55));
    dummy.rotation.set(0, random() * 0.35, 0);
    dummy.updateMatrix();
    city.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.51 + random() * 0.13, 0.08 + random() * 0.10, 0.54 + random() * 0.25);
    city.setColorAt(i, color);
  }
  city.instanceMatrix.needsUpdate = true;
  city.computeBoundingSphere();
  group.add(city);
}
