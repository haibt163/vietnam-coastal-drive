import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Route } from '../route';
import type { Quality } from '../quality';

export interface TerrainTile {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  x: number;
  z: number;
}

const TILE = 128;
const grass = new THREE.Color('#58784a');
const deepGreen = new THREE.Color('#2b5234');
const dryGrass = new THREE.Color('#77834a');
const rock = new THREE.Color('#82796c');
const gravel = new THREE.Color('#a0957b');
const sand = new THREE.Color('#c1b18e');
const dampSand = new THREE.Color('#8e9a82');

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

function terrainTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const random = seededRandom(314);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const index = (z * size + x) * 4;
      const broad = noise(x / 13, z / 13) * 0.67 + noise(x / 3, z / 3) * 0.33;
      const fine = random();
      const luminance = 132 + 98 * broad + 25 * fine;
      data[index] = luminance;
      data[index + 1] = luminance;
      data[index + 2] = luminance;
      data[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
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

export function createTerrain(group: THREE.Group, route: Route, quality: Quality) {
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
  const material = new THREE.MeshStandardMaterial({
    map: terrainTexture(),
    vertexColors: true,
    roughness: 1,
    metalness: 0,
  });
  const grid = new Map<string, GridTile>();
  const coarse = new Map<string, { x: number; z: number; geometries: THREE.BufferGeometry[] }>();
  const startX = Math.floor((minX - 1800) / TILE) * TILE;
  const endX = Math.ceil((maxX + 750) / TILE) * TILE;
  const startZ = Math.floor((minZ - 2600) / TILE) * TILE;
  const endZ = Math.ceil((maxZ + 1900) / TILE) * TILE;
  const key = (x: number, z: number) => x + ',' + z;

  for (let z = startZ; z < endZ; z += TILE) {
    for (let x = startX; x < endX; x += TILE) {
      const coast = Math.max(route.coastX(z), route.coastX(z + TILE / 2), route.coastX(z + TILE));
      if (x > coast + 130) continue;
      const nearest = route.nearest(x + TILE / 2, z + TILE / 2);
      const distance = Math.hypot(x + TILE / 2 - nearest.point.x, z + TILE / 2 - nearest.point.z);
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

  const color = new THREE.Color();
  for (const tile of grid.values()) {
    const n = tile.resolution;
    const step = TILE / n;
    const positions = new Float32Array((n + 1) ** 2 * 3);
    const colors = new Float32Array(positions.length);
    const uvs = new Float32Array((n + 1) ** 2 * 2);
    let highest = -Infinity;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = tile.x + step * i;
        const z = tile.z + step * j;
        const index = j * (n + 1) + i;
        const y = Math.max(-12, edgeHeight(x, z, tile, i, j));
        highest = Math.max(highest, y);
        positions.set([step * i, y, step * j], index * 3);
        uvs.set([x / 7, z / 7], index * 2);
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
        const slope = 1 - Math.max(0, normals.getY(index));
        const mottling = noise(x / 35, z / 35) * 0.62 + noise(x / 9 + 18, z / 9) * 0.38;
        const texture = noise(x / 5 + 14, z / 5);
        const outcrop = noise(x / 16 + 2, z / 16) * 0.7 + texture * 0.3;
        color.copy(deepGreen).lerp(grass, mottling);
        color.lerp(dryGrass, Math.max(0, texture - 0.38) * 0.48);
        color.lerp(deepGreen, noise(x / 11 + 8, z / 11) * 0.26);
        const exposed = THREE.MathUtils.smoothstep(slope, 0.19, 0.65) * THREE.MathUtils.smoothstep(outcrop, 0.43, 0.80);
        color.lerp(rock, exposed * 0.9);
        if (y < 5.5) {
          color.lerp(sand, 1 - THREE.MathUtils.smoothstep(y, 1.5, 5.5));
          color.lerp(dampSand, 1 - THREE.MathUtils.smoothstep(y, -0.3, 1.5));
        }
        if (n >= 32) {
          const near = route.nearest(x, z);
          const distance = Math.hypot(x - near.point.x, z - near.point.z);
          const edge = near.offset > 0 ? route.rightEdge(near.distance) : 4;
          color.lerp(gravel, (1 - THREE.MathUtils.smoothstep(distance, edge + 1.4, edge + 4.7)) * 0.9);
          if (near.offset < 0) {
            const cut = (1 - THREE.MathUtils.smoothstep(distance, 12, 25)) * THREE.MathUtils.smoothstep(slope, 0.23, 0.6);
            color.lerp(rock, cut * THREE.MathUtils.smoothstep(outcrop, 0.36, 0.76));
          }
        }
        color.multiplyScalar(0.88 + texture * 0.18);
        colors.set([color.r, color.g, color.b], index * 3);
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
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
    tiles.push({ mesh, x: tile.x + TILE / 2, z: tile.z + TILE / 2 });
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
  return tiles;
}

// Broad distant landforms give the bay a layered, naturally uneven horizon.
function headland(cx: number, cz: number, rx: number, rz: number, height: number, seed: number) {
  const steps = 48;
  const vertices: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  const shore = new THREE.Color('#959b82');
  const forest = new THREE.Color('#355f50');
  const ridges = new THREE.Color('#66816c');
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps * 2 - 1);
      const v = (j / steps * 2 - 1);
      const x = u * rx;
      const z = v * rz;
      const radius = Math.max(0, Math.hypot(u, v) + (noise(u * 5 + seed, v * 5) - 0.5) * 0.21);
      const shape = Math.max(0, 1 - radius ** 1.65);
      const detail = noise(u * 6 + seed, v * 6 + 9) * 0.45 + noise(u * 13, v * 14) * 0.13 + 0.63;
      const y = shape ** 1.15 * height * detail - 9;
      vertices.push(x, y, z);
      color.copy(forest).lerp(ridges, noise(u * 8 + seed, v * 8));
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
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  mesh.position.set(cx, 0, cz);
  return mesh;
}

export function createDistantLand(group: THREE.Group) {
  group.add(headland(3200, -2400, 1900, 1250, 420, 12));
  group.add(headland(1750, 5200, 1500, 1000, 460, 71));
  group.add(headland(-2850, 1100, 2200, 3200, 780, 34));
  group.add(headland(-1600, 5600, 2200, 2700, 730, 58));
  group.add(headland(-3400, -2400, 2200, 2800, 640, 18));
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
    const x = route.coastX(z) - 28 - random() * 155;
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
