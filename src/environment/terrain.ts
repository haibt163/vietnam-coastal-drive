import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Route } from '../route';
import type { Quality } from '../quality';
import { southernAuthoredCoastX } from '../geography';
import { createTerrainMaterials } from './terrain-material';

export interface TerrainTile {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  resolution?: number;
  x: number;
  z: number;
}

const TILE = 128;

// Match the actual rendered triangles on the fine road corridor. The analytic
// profile alone can leave grass suspended between samples on a steep cut.
export function plantingSurface(tiles: TerrainTile[]) {
  const grid = new Map<string, TerrainTile>();
  for (const tile of tiles) {
    if (tile.resolution) grid.set(tile.mesh.position.x + ',' + tile.mesh.position.z, tile);
  }
  function tileAt(x: number, z: number) {
    return grid.get(Math.floor(x / TILE) * TILE + ',' + Math.floor(z / TILE) * TILE);
  }
  function height(x: number, z: number, fallback: number) {
    const tile = tileAt(x, z);
    if (!tile?.resolution) return fallback;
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
  return { height, shade };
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
  // Even LOW retains the road-critical 2 m mesh. A 4 m cell can bridge
  // a steep cut slope and visibly intersect the asphalt near a bend.
  if (distance < 106) return 64;
  if (distance < 139) return quality === 'low' ? 32 : 64;
  if (distance < 330) return 16;
  if (distance < 900) return 8;
  return 4;
}

interface GridTile {
  x: number;
  z: number;
  resolution: number;
}

export function createTerrain(group: THREE.Group, route: Route, quality: Quality, canopyMap = canopyTexture()) {
  const tiles: TerrainTile[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let d = 0; d <= route.length; d += 20) {
    const p = route.sample(d);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const { material, outcropMaterial } = createTerrainMaterials(quality, canopyMap);
  const grid = new Map<string, GridTile>();
  const coarse = new Map<string, { x: number; z: number; geometries: THREE.BufferGeometry[] }>();
  const startX = Math.floor((minX - 1800) / TILE) * TILE;
  const endX = Math.ceil((maxX + 750) / TILE) * TILE;
  const startZ = Math.floor((minZ - 2600) / TILE) * TILE;
  const endZ = Math.ceil((maxZ + 1900) / TILE) * TILE;
  const key = (x: number, z: number) => x + ',' + z;

  for (let z = startZ; z < endZ; z += TILE) {
    for (let x = startX; x < endX; x += TILE) {
      // Include every tile that contains land or the road causeway corridor.
      // A tile fully inside ocean or lagoon away from the road is skipped.
      const samples: [number, number][] = [
        [x + TILE / 2, z + TILE / 2], [x + 2, z + 2],
        [x + TILE - 2, z + 2], [x + 2, z + TILE - 2], [x + TILE - 2, z + TILE - 2],
      ];
      const hasLand = samples.some(([sx, sz]) => route.isLand(sx, sz));
      const nearest = route.nearest(x + TILE / 2, z + TILE / 2);
      const distance = Math.hypot(x + TILE / 2 - nearest.point.x, z + TILE / 2 - nearest.point.z);
      if (!hasLand && distance > TILE * 1.1) continue;
      grid.set(key(x, z), { x, z, resolution: tileResolution(distance, quality) });
    }
  }

  function edgeHeight(x: number, z: number, tile: GridTile, i: number, j: number) {
    let resolution = tile.resolution;
    let alongX = false;
    if (i === 0 || i === tile.resolution) {
      const neighbor = grid.get(key(tile.x + (i === 0 ? -TILE : TILE), tile.z));
      resolution = Math.min(resolution, neighbor?.resolution ?? resolution);
    } else if (j === 0 || j === tile.resolution) {
      const neighbor = grid.get(key(tile.x, tile.z + (j === 0 ? -TILE : TILE)));
      resolution = Math.min(resolution, neighbor?.resolution ?? resolution);
      alongX = true;
    }
    if (resolution === tile.resolution) return route.terrainHeight(x, z);
    const step = TILE / resolution;
    const value = alongX ? x : z;
    const a = Math.floor(value / step) * step;
    const b = a + step;
    const start = alongX ? route.terrainHeight(a, z) : route.terrainHeight(x, a);
    const end = alongX ? route.terrainHeight(b, z) : route.terrainHeight(x, b);
    return THREE.MathUtils.lerp(start, end, (value - a) / step);
  }

  for (const tile of grid.values()) {
    const n = tile.resolution;
    const step = TILE / n;
    const positions = new Float32Array((n + 1) ** 2 * 3);
    const colors = new Float32Array(positions.length);
    const uvs = new Float32Array((n + 1) ** 2 * 2);
    const weights = new Float32Array((n + 1) ** 2 * 4);
    let highest = -Infinity;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = tile.x + step * i;
        const z = tile.z + step * j;
        const index = j * (n + 1) + i;
        const y = Math.max(-12, edgeHeight(x, z, tile, i, j));
        highest = Math.max(highest, y);
        positions.set([step * i, y, step * j], index * 3);
        uvs.set([x, z], index * 2);
      }
    }
    if (highest < -0.1) continue;
    const indices: number[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        const b = a + 1;
        const c = a + n + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const index = j * (n + 1) + i;
        const x = tile.x + i * step;
        const z = tile.z + j * step;
        const y = positions[index * 3 + 1];
        const ny = Math.max(0.06, normals.getY(index));
        const slope = Math.sqrt(Math.max(0, 1 - ny * ny)) / ny;
        const mottling = noise(x / 26, z / 31) * 0.66 + noise(x / 7 + 18, z / 8) * 0.34;
        const organic = noise(x / 14 + 8, z / 19) * 0.64 + noise(x / 4, z / 4) * 0.36;
        const shoreDist = route.shoreDistance(x, z);
        const shore = 1 - THREE.MathUtils.smoothstep(y, 2, 9.5);
        let soil = THREE.MathUtils.smoothstep(organic, 0.28, 0.78) * 0.30;
        let litter = 0.58 + organic * 0.32;
        let canopy = (1 - shore) * 0.95;
        let exposed = terrainRockExposure(x, z, slope);
        if (n >= 16) {
          const near = route.nearest(x, z);
          const distance = Math.hypot(x - near.point.x, z - near.point.z);
          const uphill = near.offset < 0;
          const edge = uphill ? 4 : route.rightEdge(near.distance);
          const verge = 1 - THREE.MathUtils.smoothstep(distance, edge + 2.0, edge + 12.0);
          soil = Math.max(soil, verge * (0.76 + mottling * 0.24));
          litter *= 1 - verge * 0.95;
          exposed = terrainRockExposure(x, z, slope, distance, near.offset);
          const openVista = near.distance < 510 || (near.distance > 1200 && near.distance < 2070) || near.distance > 2560;
          canopy *= THREE.MathUtils.smoothstep(distance, 30, 155) * (uphill || !openVista ? 1 : 0.78);
          // Understorey on the inland side uses dead leaves, soil and darker
          // green patches rather than a uniformly grassy slope.
          if (uphill) {
            soil = Math.max(soil, THREE.MathUtils.smoothstep(organic, 0.30, 0.72) * 0.41 * (1 - verge));
          }
          // A patchy transition gives steep moist cuts dark green colonies
          // of moss above the exposed rock and eroded dirt.
          exposed *= 0.72 + organic * 0.28;
        }
        soil = Math.max(soil, shore);
        litter *= 1 - shore;
        canopy *= 1 - Math.max(exposed * 0.36, shore);
        exposed = Math.max(exposed, shore * THREE.MathUtils.smoothstep(slope, 0.42, 1.40) * 0.64);
        // Macro albedo and shallow occlusion remain baked into vertices on
        // the Low preset, independent of dynamic shadow maps.
        const shade = 0.72 + 0.46 * mottling;
        const damp = 1 - 0.17 * (1 - THREE.MathUtils.smoothstep(shoreDist, 0, 3.5));
        colors.set([shade * damp, (shade + 0.025 * (1 - soil)) * damp, shade * 0.97 * damp], index * 3);
        weights.set([exposed, soil, litter, canopy], index * 4);
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('surfaceWeights', new THREE.BufferAttribute(weights, 4));
    geometry.computeBoundingSphere();
    if (n < 32) {
      const size = TILE * 4;
      const bx = Math.floor(tile.x / size) * size;
      const bz = Math.floor(tile.z / size) * size;
      const id = key(bx, bz);
      let bin = coarse.get(id);
      if (!bin) {
        bin = { x: bx, z: bz, geometries: [] };
        coarse.set(id, bin);
      }
      geometry.translate(tile.x - bx, 0, tile.z - bz);
      bin.geometries.push(geometry);
      continue;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(tile.x, 0, tile.z);
    mesh.receiveShadow = true;
    group.add(mesh);
    tiles.push({ mesh, resolution: n, x: tile.x + TILE / 2, z: tile.z + TILE / 2 });
  }
  for (const bin of coarse.values()) {
    const geometry = mergeGeometries(bin.geometries, false);
    for (const source of bin.geometries) source.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(bin.x, 0, bin.z);
    mesh.receiveShadow = true;
    group.add(mesh);
    tiles.push({ mesh, x: bin.x + TILE * 2, z: bin.z + TILE * 2 });
  }
  createRockOutcrops(group, route, outcropMaterial, plantingSurface(tiles));
  return tiles;
}

function createRockOutcrops(group: THREE.Group, route: Route, material: THREE.MeshStandardMaterial,
  ground: ReturnType<typeof plantingSurface>) {
  // Rounded, jointed outcrops are individually scaled and partially sunk into
  // the ground, so their base follows the cut even on steep terrain.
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
  const random = seededRandom(91877);
  const transform = new THREE.Object3D();
  for (let start = 0; start < route.length; start += 192) {
    const matrices: THREE.Matrix4[] = [];
    const tint = new THREE.Color('#ffffff');
    for (let s = start + 4; s < Math.min(start + 192, route.length - 12); s += 3.8 + random() * 4) {
      for (let piece = 0; piece < 2; piece++) {
        const p = route.at(s + random() * 3, -10.5 - random() * 9);
        const nearest = route.nearest(p.x, p.z);
        const distance = Math.hypot(p.x - nearest.point.x, p.z - nearest.point.z);
        const gx = (route.terrainHeight(p.x + 1.5, p.z) - route.terrainHeight(p.x - 1.5, p.z)) / 3;
        const gz = (route.terrainHeight(p.x, p.z + 1.5) - route.terrainHeight(p.x, p.z - 1.5)) / 3;
        const exposure = terrainRockExposure(p.x, p.z, Math.hypot(gx, gz), distance, nearest.offset);
        if (nearest.offset >= 0 || exposure < 0.38 || random() > exposure * 0.92) continue;
        const width = 0.8 + random() * 1.65;
        if (distance < 7.5 + width * 1.5) continue;
        const height = width * (0.35 + random() * 0.46);
        const y = ground.height(p.x, p.z, route.terrainHeight(p.x, p.z));
        if (y < 2 || !route.isLand(p.x, p.z)) continue;
        // Keep the long axis along the cut. Local +Z descends towards the road.
        const dip = Math.min(0.94, Math.atan(Math.hypot(gx, gz))) * (0.58 + random() * 0.28);
        transform.position.set(p.x, y - height * 0.58, p.z);
        transform.rotation.set(dip, nearest.point.heading + Math.PI / 2 + random() * 0.36 - 0.18,
          random() * 0.34 - 0.17, 'YXZ');
        transform.scale.set(width * 1.48, height, width * (0.38 + random() * 0.24));
        transform.updateMatrix();
        matrices.push(transform.matrix.clone());
      }
    }
    if (!matrices.length) continue;
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'Weathered cliff outcrops';
    matrices.forEach((matrix, index) => {
      mesh.setMatrixAt(index, matrix);
      const variation = 0.91 + random() * 0.15;
      tint.setRGB(variation, variation * (0.97 + random() * 0.05), variation);
      mesh.setColorAt(index, tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (!group.children.some(child => child.name === 'Weathered cliff outcrops')) {
    geometry.dispose();
    material.dispose();
  }
}

// Broad distant landforms give the bay a layered, naturally uneven horizon.
function headland(cx: number, cz: number, rx: number, rz: number, height: number, seed: number, canopy: THREE.Texture) {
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
      const y = envelope ** 1.25 * height * detail - 10;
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
