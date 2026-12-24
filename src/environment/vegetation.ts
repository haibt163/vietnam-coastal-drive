import * as THREE from 'three';
import { isOpenVista, openVistaStrength } from '../route';
import type { Route } from '../route';
import type { Quality } from '../quality';
import { noise, seededRandom, terrainRockExposure, type PlantingSurface } from './terrain';
import { coastalMist, sunlight } from '../sky';
import { atlasTile, foliageAtlas, mapAtlasUV } from './foliage-texture';

class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];

  add(geometry: THREE.BufferGeometry, position: THREE.Vector3, scale: THREE.Vector3, rotation: THREE.Quaternion, tile: number, shade: number, foliage = false) {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry;
    const matrix = new THREE.Matrix4().compose(position, rotation, scale);
    shape.applyMatrix4(matrix);
    const points = shape.getAttribute('position');
    const normals = shape.getAttribute('normal');
    const uvs = shape.getAttribute('uv');
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i);
      const y = points.getY(i);
      const z = points.getZ(i);
      this.positions.push(x, y, z);
      // Leaf clouds should light like rounded branches of vegetation, even
      // when represented by crossed cards. Lift the card normal toward the sky.
      const normal = new THREE.Vector3(normals.getX(i), normals.getY(i), normals.getZ(i));
      if (foliage) {
        if (normal.y < 0) normal.negate();
        normal.multiplyScalar(.42).add(new THREE.Vector3(0, .82, 0)).normalize();
      }
      this.normals.push(normal.x, normal.y, normal.z);
      const uv = mapAtlasUV(uvs?.getX(i) ?? 0.5, uvs?.getY(i) ?? 0.5, tile);
      this.uvs.push(uv[0], uv[1]);
      const variation = 0.90 + noise(x * 2 + 7, z * 2 + y * 1.4) * 0.17;
      const gradient = foliage ? .45 + .92 * (uvs?.getY(i) ?? .5) : 1;
      const light = shade * variation * gradient;
      this.colors.push(light, light, light);
    }
    shape.dispose();
    if (shape !== geometry) geometry.dispose();
  }

  branch(from: THREE.Vector3, to: THREE.Vector3, startRadius: number, endRadius: number, shade = 0.85, sides = 5) {
    const direction = to.clone().sub(from);
    const center = from.clone().add(to).multiplyScalar(0.5);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    this.add(new THREE.CylinderGeometry(endRadius, startRadius, direction.length(), sides, 1, true), center, new THREE.Vector3(1, 1, 1), rotation, atlasTile.bark, shade);
  }

  card(center: THREE.Vector3, width: number, height: number, yaw: number, pitch: number, roll: number, tile: number, shade: number) {
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    // Bow the larger branch cards slightly out of their planes. The textured
    // overlapping leaf sprays look less like flat shelves from below.
    const broad = width > 3 && tile >= atlasTile.broad && tile <= atlasTile.compound;
    const geometry = new THREE.PlaneGeometry(width, height, broad ? 2 : 1, 1);
    if (broad) {
      const p = geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        p.setZ(i, Math.cos(p.getX(i) * Math.PI / width) * width * .15);
      }
      geometry.computeVertexNormals();
    }
    this.add(geometry, center, new THREE.Vector3(1, 1, 1), rotation, tile, shade, true);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

type Species = 'broad' | 'tall' | 'shrub' | 'palm' | 'banana' | 'fern' | 'grass';
const speciesList: Species[] = ['broad', 'tall', 'shrub', 'palm', 'banana', 'fern', 'grass'];
interface Plant {
  kind: Species;
  x: number;
  y: number;
  z: number;
  scale: number;
  stretch: number;
  rotation: number;
  tint: number;
}

const dimensions = {
  broad: { height: 9.8, spread: 4.7 },
  tall: { height: 12.2, spread: 3.65 },
  shrub: { height: 2.5, spread: 1.75 },
};

function broadleaf(kind: keyof typeof dimensions) {
  const builder = new MeshBuilder();
  const random = seededRandom(kind === 'broad' ? 184 : kind === 'tall' ? 291 : 421);
  const { height, spread } = dimensions[kind];
  // Short, interlocking shoots hide the bare ground under taller trees.
  if (kind === 'shrub') {
    for (let i = 0; i < 6; ++i) {
      const angle = i * 2.4;
      const x = Math.cos(angle) * .53, z = Math.sin(angle) * .53;
      builder.card(new THREE.Vector3(x, .88 + .18 * i, z), 2.7, 2.3,
        angle, .14 + random() * .6, random() - .5,
        i % 3 ? atlasTile.compound : atlasTile.broad, .47 + .11 * i);
    }
    return builder.build();
  }
  const radius = height * 0.027;
  const root = new THREE.Vector3(0, -0.55, 0);
  const joint1 = new THREE.Vector3(0.12, height * 0.30, 0.10);
  const joint2 = new THREE.Vector3(-0.21, height * 0.57, 0.23);
  const joint3 = new THREE.Vector3(0.08, height * 0.83, -0.18);
  builder.branch(root, joint1, radius * 1.28, radius * 0.78, 0.84, 7);
  builder.branch(joint1, joint2, radius * 0.83, radius * 0.52);
  builder.branch(joint2, joint3, radius * 0.53, radius * 0.14);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.39996 + random();
    const end = new THREE.Vector3(Math.cos(a) * radius * 5, -0.48, Math.sin(a) * radius * 5);
    builder.branch(new THREE.Vector3(0, 0.65, 0), end, radius * 0.54, radius * 0.14, 0.65, 5);
  }

  const palette = kind === 'tall'
    ? [atlasTile.fine, atlasTile.broad, atlasTile.broad2]
    : [atlasTile.broad, atlasTile.broad2, atlasTile.compound, atlasTile.broad2];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963 + (random() - 0.5) * 0.65;
    const t = i / count;
    const reach = spread * (0.53 + random() * 0.24) * (1.06 - t * 0.32);
    const y = height * (0.42 + t * 0.38 + random() * 0.08);
    const tip = new THREE.Vector3(Math.cos(a) * reach, y, Math.sin(a) * reach);
    const fork = new THREE.Vector3(Math.cos(a) * reach * 0.53, y - height * 0.18, Math.sin(a) * reach * 0.55);
    const start = joint1.clone().lerp(joint2, Math.min(1, 0.12 + t));
    builder.branch(start, fork, radius * 0.29, radius * 0.13, 0.76, 5);
    builder.branch(fork, tip, radius * 0.14, radius * 0.036, 0.82, 4);

    const width = spread * (1.08 + random() * 0.38);
    const cardHeight = width * (kind === 'tall' ? 0.83 : 0.73);
    const shade = 0.54 + t * 0.49 + random() * 0.12;
    const cluster = tip.clone().add(new THREE.Vector3(0, cardHeight * 0.12, 0));
    // Unequal oblique cards are interleaved in three dimensions. Independent
    // crowns, side branches and gaps avoid both opaque balls and flat tree slabs.
    builder.card(cluster, width, cardHeight, a, random() * 0.70 - 0.35, (random() - 0.5) * 0.36, palette[i % palette.length], shade);
    builder.card(cluster.clone().add(new THREE.Vector3(0, 0.16, 0)), width * 0.94, cardHeight * 0.86, a + 1.41, 0.16 + random() * 0.74, 0.1, palette[(i + 1) % palette.length], shade * 0.94);
    if (i % 2 === 0) {
      builder.card(cluster.clone().add(new THREE.Vector3(-Math.sin(a) * width * .19, cardHeight * .18, Math.cos(a) * width * .19)),
        width * .82, cardHeight * .8, a + .61, 1.03 + random() * .39, 0.18, palette[(i + 2) % palette.length], shade * 1.08);
    }
  }
  for (let i = 0; i < 3; i++) {
    builder.card(joint3.clone().add(new THREE.Vector3(Math.cos(i * 2.1) * spread * .19, height * .032, Math.sin(i * 2.1) * spread * .23)),
      spread * 1.09, spread * .86, i * 2.1, (i === 2 ? 1.08 : 0.25), 0.22, palette[i % palette.length], 1.05);
  }
  return builder.build();
}

function treeImpostor() {
  // All three distant species share a plane. Their width, height and atlas
  // cell are per-instance so a block submits one distant canopy draw.
  const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.48 / 1.08, 0);
  const uv = geometry.getAttribute('uv');
  const colors = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i);
    const shade = 0.76 * (0.45 + 0.92 * v);
    colors.fill(shade, 3 * i, 3 * i + 3);
    const [uAtlas, vAtlas] = mapAtlasUV(uv.getX(i), v, atlasTile.broadFar);
    uv.setXY(i, uAtlas, vAtlas);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function frond(builder: MeshBuilder, base: THREE.Vector3, angle: number, length: number, width: number, rise: number, droop: number, tile: number, shade: number) {
  const points: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const forward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const sideways = new THREE.Vector3(-forward.z, 0, forward.x);
  // A slightly folded, curved leaf surface keeps fern and banana silhouettes
  // readable from above the bank as well as from the road.
  const segments = tile === atlasTile.fern ? 2 : 5;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const center = base.clone().addScaledVector(forward, t * length);
    center.y += Math.sin(t * Math.PI * .82) * rise - t * t * droop;
    for (let j = 0; j < 3; j++) {
      const p = center.clone().addScaledVector(sideways, (j - 1) * width * .5);
      if (j !== 1) p.y -= width * .1;
      points.push(p.x, p.y, p.z);
      uvs.push(j / 2, t);
    }
    if (i === segments) continue;
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j;
      indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  builder.add(geometry, new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Quaternion(), tile, shade, true);
}

function palmGeometry() {
  const builder = new MeshBuilder();
  const random = seededRandom(52);
  let previous = new THREE.Vector3(0, -0.4, 0);
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const next = new THREE.Vector3(t * t * 1.10, t * 8.2, t * 0.30);
    builder.branch(previous, next, .29 - t * .1, .27 - t * .1, .95 - t * .1, 7);
    previous = next;
  }
  for (let i = 0; i < 12; i++) {
    const upper = i > 8;
    frond(builder, previous, i * 2.39996, 2.6 + random() * 1.1, 1.1 + random() * .35,
      upper ? 1.65 : .76, upper ? .3 : 1.68, atlasTile.frond, .88 + random() * .2);
  }
  return builder.build();
}

function bananaGeometry() {
  const builder = new MeshBuilder();
  const random = seededRandom(561);
  const top = new THREE.Vector3(0.06, 1.85, 0);
  builder.branch(new THREE.Vector3(0, -.35, 0), top, .17, .09, .75, 7);
  for (let i = 0; i < 7; i++) {
    const origin = top.clone().add(new THREE.Vector3(0, random() * .42 - .38, 0));
    frond(builder, origin, i * 2.39996, 1.85 + random() * .7, .64 + random() * .33, .7 + random() * .61,
      .35 + random() * .48, atlasTile.banana, .86 + random() * .28);
  }
  return builder.build();
}

function fernGeometry() {
  const builder = new MeshBuilder();
  const random = seededRandom(442);
  for (let i = 0; i < 6; i++) {
    frond(builder, new THREE.Vector3(0, .02, 0), i * 2.39996, .9 + random() * .47, .28 + random() * .14,
      .51 + random() * .25, .17, atlasTile.fern, .9 + random() * .3);
  }
  return builder.build();
}

function grassGeometry() {
  const builder = new MeshBuilder();
  for (let i = 0; i < 3; i++) {
    builder.card(new THREE.Vector3(0, .37, 0), 1.02, .83, i * Math.PI / 3, .12, 0,
      i % 2 ? atlasTile.grass2 : atlasTile.grass, .97);
  }
  return builder.build();
}

type PlantList = Record<Species, Plant[]>;
const BLOCK = 128;
const emptyPlants = (): PlantList => ({ broad: [], tall: [], shrub: [], palm: [], banana: [], fern: [], grass: [] });

interface BlockInfo {
  key: string;
  bx: number;
  bz: number;
  x0: number;
  z0: number;
  cx: number;
  cz: number;
  dist: number;
  spacing: number;
}

interface BlockRecord {
  key: string;
  cx: number;
  cz: number;
  batches: VegetationBatch[];
}

export interface VegetationStats {
  blocks: number;
  pending: number;
  batches: number;
  queued: boolean;
}

export interface VegetationSystem {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  update(position: THREE.Vector3, budgetMs?: number, streamCenter?: THREE.Vector3): void;
  flush(position?: THREE.Vector3): void;
  dispose(): void;
  stats(): VegetationStats;
}

interface VegetationBatch {
  mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  plants: Plant[];
  matrices: Float32Array;
  colors: Float32Array;
  drawnIndices: Uint16Array;
  atlasColumns?: Float32Array;
  x: number;
  z: number;
  radius: number;
  nearOnly: boolean;
  farOnly: boolean;
  shadow: boolean;
}

function lodMaterial(atlas: THREE.Texture, kind: 'near' | 'far' | 'understory', nearDistance: number, maxDistance: number) {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, map: atlas,
    alphaTest: kind === 'far' ? 0.28 : 0.38,
    side: THREE.DoubleSide,
  });
  // Fixed screen-space dither fades the simplified crown into the detailed
  // crown using a complementary threshold, with no transparent sort pass.
  const nearTest = kind === 'near' ? 'nearWeight' : kind === 'far' ? '1.0 - nearWeight' : '1.0';
  const fragmentTest = kind === 'far' ? 'noiseValue <= nearWeight || noiseValue > farWeight' :
    kind === 'near' ? 'noiseValue > nearWeight' : 'noiseValue > farWeight';
  material.onBeforeCompile = shader => {
    shader.uniforms.foliageLodRange = { value: new THREE.Vector2(nearDistance - 13, nearDistance + 13) };
    shader.uniforms.foliageFadeRange = { value: new THREE.Vector2(maxDistance - 44, maxDistance) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <fog_vertex>', coastalMist)
      .replace('#include <common>', `#include <common>
        ${kind === 'far' ? 'attribute float foliageAtlasColumn;' : ''}
        uniform vec2 foliageLodRange;
        uniform vec2 foliageFadeRange;
        varying float nearWeight;
        varying float farWeight;`)
      .replace('#include <project_vertex>', `
        vec3 plantPosition = (modelMatrix * instanceMatrix[3]).xyz;
        ${kind === 'far' ? `
          vMapUv.x += foliageAtlasColumn * .25;
          vec2 toEye = normalize(cameraPosition.xz - plantPosition.xz + vec2(.0001));
          vec3 right = vec3(toEye.y, 0.0, -toEye.x);
          vec3 worldVertex = plantPosition + right * position.x * length(instanceMatrix[0].xyz)
            + vec3(0.0, 1.0, 0.0) * position.y * length(instanceMatrix[1].xyz);
          vec4 mvPosition = viewMatrix * vec4(worldVertex, 1.0);
          gl_Position = projectionMatrix * mvPosition;
        ` : '#include <project_vertex>'}
        float plantDistance = length(plantPosition.xz - cameraPosition.xz);
        nearWeight = 1.0 - smoothstep(foliageLodRange.x, foliageLodRange.y, plantDistance);
        farWeight = 1.0 - smoothstep(foliageFadeRange.x, foliageFadeRange.y, plantDistance);
        if (${nearTest} < 0.001 || farWeight < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float nearWeight;
        varying float farWeight;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        ${kind === 'far' ? 'normal = normalize(mat3(viewMatrix) * vec3(.20, .96, .18));' : 'normal *= faceDirection;'}`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        if (nearWeight > 0.001 && nearWeight < .999 || farWeight < .999) {
          uvec2 pixel = uvec2(gl_FragCoord.xy);
          uint hashValue = pixel.x * 1597334677u ^ pixel.y * 3812015801u;
          hashValue ^= hashValue >> 16u;
          hashValue *= 2246822519u;
          hashValue ^= hashValue >> 16u;
          float noiseValue = float(hashValue & 65535u) / 65535.0;
          if (${fragmentTest}) discard;
        }`);
  };
  material.customProgramCacheKey = () => 'foliage-lod-' + kind;
  return material;
}

export function createVegetation(group: THREE.Group, route: Route, quality: Quality, ground: PlantingSurface): VegetationSystem {
  const near: Record<Species, THREE.BufferGeometry> = {
    broad: broadleaf('broad'), tall: broadleaf('tall'), shrub: broadleaf('shrub'),
    palm: palmGeometry(), banana: bananaGeometry(), fern: fernGeometry(), grass: grassGeometry(),
  };
  const far = treeImpostor();
  const atlas = foliageAtlas();
  const nearDistance = quality === 'low' ? 51 : quality === 'medium' ? 78 : 108;
  const maxDistance = quality === 'low' ? 690 : quality === 'medium' ? 850 : 1060;
  const groundDistance = quality === 'low' ? 98 : quality === 'medium' ? 135 : 190;
  const nearMaterial = lodMaterial(atlas, 'near', nearDistance, maxDistance);
  const farMaterial = lodMaterial(atlas, 'far', nearDistance, maxDistance);
  const understoryMaterial = lodMaterial(atlas, 'understory', nearDistance, groundDistance);
  const forestRadius = quality === 'low' ? 560 : quality === 'medium' ? 700 : 910;
  const streamRadius = maxDistance + 96;
  const retainRadius = maxDistance + 280;

  const stations: { d: number; index: number }[] = [];
  for (let d = 5; d < route.length - 5; d += 1.55) stations.push({ d, index: stations.length });
  const stationBlocks = new Map<string, number[]>();
  for (const station of stations) {
    const p = route.at(station.d, 0);
    const bx0 = Math.floor((p.x - 28) / BLOCK), bx1 = Math.floor((p.x + 28) / BLOCK);
    const bz0 = Math.floor((p.z - 28) / BLOCK), bz1 = Math.floor((p.z + 28) / BLOCK);
    for (let bz = bz0; bz <= bz1; bz++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        const key = bx + ',' + bz;
        const list = stationBlocks.get(key);
        if (list) list.push(station.index);
        else stationBlocks.set(key, [station.index]);
      }
    }
  }

  const blockCache = new Map<string, BlockInfo | null>();
  function blockBase(bx: number, bz: number): BlockInfo | null {
    const key = bx + ',' + bz;
    const cached = blockCache.get(key);
    if (cached !== undefined) return cached;
    const x0 = bx * BLOCK, z0 = bz * BLOCK, cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2;
    const nearest = route.nearest(cx, cz);
    const dist = Math.hypot(cx - nearest.point.x, cz - nearest.point.z);
    if (dist > forestRadius + BLOCK) {
      blockCache.set(key, null);
      return null;
    }
    const hasLand = route.isLand(cx, cz) || route.isLand(x0, z0) || route.isLand(x0 + BLOCK, z0)
      || route.isLand(x0, z0 + BLOCK) || route.isLand(x0 + BLOCK, z0 + BLOCK);
    if (!hasLand && dist > 170) {
      blockCache.set(key, null);
      return null;
    }
    const info: BlockInfo = {
      key, bx, bz, x0, z0, cx, cz, dist,
      spacing: dist < 130 ? 6.4 : dist < 300 ? 7.8 : 10.6,
    };
    blockCache.set(key, info);
    return info;
  }

  const activeBlocks = new Map<string, BlockRecord>();
  const pending = new Map<string, { info: BlockInfo; dist: number }>();
  let activeJob: { info: BlockInfo; generator: Generator<void, BlockRecord, void> } | null = null;
  const center = new THREE.Vector3(0, 0, 0);
  let centerValid = false;
  let pendingCenterX = Infinity, pendingCenterZ = Infinity, pendingDirty = true;
  let lastCullX = Infinity, lastCullZ = Infinity;
  let cullQueue: Iterator<BlockRecord> | null = null;

  const batchDummy = new THREE.Object3D();
  const batchColor = new THREE.Color();

  function plantY(x: number, z: number) {
    return ground.hasTile(x, z) ? ground.height(x, z, 0) : route.terrainHeight(x, z);
  }

  function makeBatch(info: BlockInfo, record: BlockRecord, kind: Species | 'canopy', plants: Plant[],
    geometry: THREE.BufferGeometry, material: THREE.MeshLambertMaterial, nearOnly: boolean, farOnly: boolean) {
    const atlasColumns = farOnly ? new Float32Array(plants.length) : undefined;
    if (atlasColumns) {
      geometry = geometry.clone();
      geometry.setAttribute('foliageAtlasColumn',
        new THREE.InstancedBufferAttribute(atlasColumns, 1).setUsage(THREE.DynamicDrawUsage));
    }
    const mesh = new THREE.InstancedMesh(geometry, material, plants.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < plants.length; i++) {
      const plant = plants[i];
      batchDummy.position.set(plant.x - info.cx, plant.y, plant.z - info.cz);
      batchDummy.scale.set(plant.scale, plant.scale * plant.stretch, plant.scale * (.91 + plant.tint * .19));
      if (atlasColumns) {
        const { height, spread } = dimensions[plant.kind as keyof typeof dimensions];
        batchDummy.scale.x *= spread * 2.22;
        batchDummy.scale.y *= height * 1.08;
        atlasColumns[i] = plant.kind === 'broad' ? 0 : plant.kind === 'tall' ? 1 : 2;
      }
      batchDummy.rotation.set(0, plant.rotation, 0);
      batchDummy.updateMatrix();
      mesh.setMatrixAt(i, batchDummy.matrix);
      const sun = .63 + plant.tint * .39 + .22 * noise(plant.x / 26, plant.z / 21);
      batchColor.setRGB(sun * (.59 + .21 * plant.tint), sun * .96, sun * (1.10 - .18 * plant.tint));
      mesh.setColorAt(i, batchColor);
    }
    mesh.position.set(info.cx, 0, info.cz);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.name = kind + (nearOnly ? '-detail' : farOnly ? '-impostors' : '');
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.receiveShadow = quality === 'high' && !farOnly;
    mesh.castShadow = false;
    group.add(mesh);
    record.batches.push({
      mesh, plants,
      matrices: (mesh.instanceMatrix.array as Float32Array).slice(),
      colors: (mesh.instanceColor!.array as Float32Array).slice(),
      drawnIndices: Uint16Array.from(plants, (_, index) => index),
      atlasColumns: atlasColumns?.slice(),
      x: info.cx, z: info.cz, radius: BLOCK * Math.SQRT1_2 + 25,
      nearOnly, farOnly, shadow: kind === 'broad' || kind === 'tall' || kind === 'palm',
    });
  }

  function makeBlockRecord(info: BlockInfo, plantsBySpecies: PlantList): BlockRecord {
    const record: BlockRecord = { key: info.key, cx: info.cx, cz: info.cz, batches: [] };
    for (const kind of speciesList) {
      const plants = plantsBySpecies[kind];
      if (!plants.length) continue;
      if (kind === 'broad' || kind === 'tall' || kind === 'shrub') {
        makeBatch(info, record, kind, plants, near[kind], nearMaterial, true, false);
      } else {
        makeBatch(info, record, kind, plants, near[kind], understoryMaterial, false, false);
      }
    }
    const canopy = plantsBySpecies.broad.concat(plantsBySpecies.tall, plantsBySpecies.shrub);
    if (canopy.length) makeBatch(info, record, 'canopy', canopy, far, farMaterial, false, true);
    return record;
  }

  function* buildBlock(info: BlockInfo): Generator<void, BlockRecord, void> {
    const plantsBySpecies = emptyPlants();
    const addPlant = (kind: Species, x: number, y: number, z: number, scale: number, variation: () => number) => {
      if (Math.floor(x / BLOCK) * BLOCK !== info.x0 || Math.floor(z / BLOCK) * BLOCK !== info.z0) return;
      const tree = kind === 'broad' || kind === 'tall' || kind === 'palm';
      // Leave the Hải Vân Quan terrace visible within its actual cut.
      if ((tree || kind === 'shrub' || kind === 'banana') && x >= 17 && x <= 49 && z >= 7081 && z <= 7110) return;
      const sink = tree ? .23 : kind === 'grass' || kind === 'fern' ? .035 : .12;
      y = ground.height(x, z, y + sink) - sink;
      if (tree || kind === 'shrub' || kind === 'banana') {
        ground.shade(x, z, (tree ? 4 : 2.5) * scale, tree ? .53 : .36);
        if (tree) {
          const projection = 6.5 * scale / sunlight.y;
          ground.shade(x + sunlight.x * projection, z - sunlight.z * projection, 6 * scale, .35);
        }
      }
      plantsBySpecies[kind].push({
        kind, x, y, z, scale, stretch: .85 + variation() * .31,
        rotation: variation() * 6.283185, tint: variation(),
      });
    };

    // Roadside understory, generated per station from a fixed per-station
    // seed; every plant belongs to exactly one 128 m block.
    const stationList = stationBlocks.get(info.key) ?? [];
    for (let si = 0; si < stationList.length; si++) {
      const station = stations[stationList[si]];
      for (const side of [-1, 1] as const) {
        const sideBit = side > 0 ? 1 : 0;
        const sideRng = seededRandom(Math.imul(station.index + 1, 2654435761)
          ^ Math.imul(sideBit + 1, 2246822519) ^ 1129);
        const s = station.d + sideRng() * 1.75;
        const edge = side > 0 ? route.rightEdge(s) : 4;
        const roadNoise = noise(station.d / 16, side + 4) * .63 + noise(station.d / 5, side + 13) * .37;
        const entries = roadNoise > .48 ? 7 : 4;
        for (let i = 0; i < entries; i++) {
          const er = seededRandom(Math.imul(station.index * 14 + sideBit * 7 + i + 1, 668265263) ^ 1129);
          const spread = i < 3 ? 2.8 + er() * 1.45 : 4.2 + er() * 9.5;
          const p = route.at(s + er() * 1.55, side * (edge + spread));
          if (Math.floor(p.x / BLOCK) * BLOCK !== info.x0 || Math.floor(p.z / BLOCK) * BLOCK !== info.z0) continue;
          const location = route.nearest(p.x, p.z);
          const baseEdge = location.offset > 0 ? route.rightEdge(location.distance) : 4;
          const roadDistance = Math.hypot(p.x - location.point.x, p.z - location.point.z);
          if (roadDistance < baseEdge + 2.75 || !route.isLand(p.x, p.z)) continue;
          const tileReady = ground.hasTile(p.x, p.z);
          const y = tileReady ? ground.height(p.x, p.z, 0) : route.terrainHeight(p.x, p.z);
          if (y < 1.5) continue;
          let slope: number;
          if (tileReady) {
            slope = Math.hypot(
              ground.height(p.x + 1, p.z, y) - ground.height(p.x - 1, p.z, y),
              ground.height(p.x, p.z + 1, y) - ground.height(p.x, p.z - 1, y)) / 2;
          } else if (roadDistance < 50) {
            slope = Math.hypot(
              route.terrainHeight(p.x + 1, p.z) - route.terrainHeight(p.x - 1, p.z),
              route.terrainHeight(p.x, p.z + 1) - route.terrainHeight(p.x, p.z - 1)) / 2;
          } else {
            slope = 0.6;
          }
          const exposed = terrainRockExposure(p.x, p.z, slope, roadDistance, location.offset);
          if (er() < exposed * .48 || slope > 2.3) continue;
          const choice = er();
          let kind: Species = choice > .51 ? 'grass' : choice > .24 ? 'fern' : 'shrub';
          if (spread > 5.8 && roadNoise > .55 && choice < .12) kind = 'banana';
          if (spread < 3.8) kind = choice < .15 ? 'fern' : 'grass';
          const scale = kind === 'grass' ? .60 + er() * .83 : kind === 'fern' ? .62 + er() * .57
            : kind === 'banana' ? .52 + er() * .54 : .53 + er() * .52;
          const sink = kind === 'grass' || kind === 'fern' ? .045 + Math.min(slope, 1.5) * .06 : .12 + Math.min(slope, 1.5) * .12;
          addPlant(kind, p.x, y - sink, p.z, scale, er);
        }
        yield;
      }
    }

    // Forest, shrubs and palms inside this block, deterministic from the
    // block coordinate alone (independent of load order and preset).
    const scatter = seededRandom(Math.imul(info.bx, 73856093) ^ Math.imul(info.bz, 19349663) ^ 718);
    const count = Math.ceil(BLOCK / info.spacing);
    let processed = 0;
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        const x = info.x0 + (col + scatter()) * BLOCK / count;
        const z = info.z0 + (row + scatter()) * BLOCK / count;
        if (++processed % 12 === 0) yield;
        if (!route.isLand(x, z)) continue;
        const p = route.nearest(x, z);
        const dist = Math.hypot(x - p.point.x, z - p.point.z);
        const roadEdge = p.offset > 0 ? route.rightEdge(p.distance) : 4;
        if (dist < roadEdge + 8.0 || dist > forestRadius) continue;
        const tileReady = ground.hasTile(x, z);
        const y = tileReady ? ground.height(x, z, 0) : route.terrainHeight(x, z);
        if (y < 2) continue;
        let gx: number, gz: number;
        if (tileReady) {
          gx = (ground.height(x + 2.5, z, y) - ground.height(x - 2.5, z, y)) / 5;
          gz = (ground.height(x, z + 2.5, y) - ground.height(x, z - 2.5, y)) / 5;
        } else if (dist < 75) {
          gx = (route.terrainHeight(x + 2.5, z) - route.terrainHeight(x - 2.5, z)) / 5;
          gz = (route.terrainHeight(x, z + 2.5) - route.terrainHeight(x, z - 2.5)) / 5;
        } else {
          gx = 0.16 * Math.sin(x / 31 + z / 23);
          gz = 0.16 * Math.cos(z / 29 - x / 19);
        }
        const slope = Math.hypot(gx, gz);
        const exposure = terrainRockExposure(x, z, slope, dist, p.offset);
        if (dist < 35 ? exposure > .74 || slope > 2.0 : slope > 3.6) continue;
        const canopy = noise(x / 37 + 11, z / 37);
        const grove = noise(x / 94, z / 94 + 9);
        const seaSide = p.distance > 16800
          ? isCoastalViewSide(p.distance, p.offset)
          : x > p.point.x + 3;
        const vista = p.distance < 3360 ? Number(isOpenVista(p.distance)) : openVistaStrength(p.distance);
        const openVista = vista > .5;
        const summit = p.distance > 9650 && p.distance < 10550;
        const density = (1.04 - (seaSide ? .39 * vista : 0) - (summit ? .15 * vista : 0))
          * (.72 + canopy * .26 + grove * .18) * (1 - exposure * .70);
        if (scatter() > density) continue;
        const pick = scatter();
        let kind: Species = pick < .59 ? 'broad' : pick < .88 ? 'tall' : 'shrub';
        if (y < 37 && seaSide && pick > (p.distance > 18800 ? .88 : .93)) kind = 'palm';
        if (dist < 45 && pick > .89 && !seaSide) kind = 'banana';
        if (seaSide && openVista && dist < 38 && kind !== 'palm') kind = pick < .77 ? 'shrub' : 'banana';
        if (summit && openVista && dist < 45 && pick > .45) kind = 'shrub';
        if (dist < 42 && slope > 1.25 && exposure > .36) kind = 'shrub';
        let scale = .71 + scatter() * .64 + grove * .27;
        if (dist > 110) scale *= 1.19;
        if (dist > 250) scale *= 1.20;
        if (seaSide && openVista && dist < 45) scale *= .83;
        const sizeable = kind === 'broad' || kind === 'tall' || kind === 'palm';
        if (sizeable && dist < roadEdge + 6.5 + scale * 1.4) continue;
        const sink = .25 + Math.min(slope, 1.5) * .26
          + THREE.MathUtils.smoothstep(dist, 90, 330) * 2.65 + (dist > 400 ? 0.9 : 0);
        addPlant(kind, x, y - sink, z, scale, scatter);
        if (sizeable && dist < 120 && slope < 1.6) {
          for (let j = 0; j < 3; j++) {
            const a = scatter() * Math.PI * 2;
            const r = 1.6 + scatter() * 3.3;
            const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
            const closest = route.nearest(px, pz);
            const gap = Math.hypot(px - closest.point.x, pz - closest.point.z);
            if (gap < (closest.offset > 0 ? route.rightEdge(closest.distance) : 4) + 4.3
              || !route.isLand(px, pz)) continue;
            const childGround = plantY(px, pz);
            if (childGround < 2) continue;
            const under = scatter() < .53 ? 'shrub' : scatter() < .68 ? 'fern' : 'grass';
            addPlant(under, px, childGround - .14, pz, .63 + scatter() * .72, scatter);
          }
        }
      }
    }
    yield;
    return makeBlockRecord(info, plantsBySpecies);
  }

  const viewSideByStation = new Map<number, number>();
  function isCoastalViewSide(distance: number, offset: number) {
    const station = Math.round(distance / 32) * 32;
    let side = viewSideByStation.get(station);
    if (side === undefined) {
      const left = route.at(station, -75);
      const right = route.at(station, 75);
      side = route.shoreDistance(left.x, left.z) < route.shoreDistance(right.x, right.z) ? -1 : 1;
      viewSideByStation.set(station, side);
    }
    return offset * side > 3;
  }

  function cullRecord(record: BlockRecord, position: THREE.Vector3) {
    for (const batch of record.batches) {
        const distance = Math.hypot(position.x - batch.x, position.z - batch.z);
        const nearest = distance - batch.radius;
        const farthest = distance + batch.radius;
        batch.mesh.visible = batch.nearOnly
          ? nearest < nearDistance + 30
          : batch.farOnly
            ? nearest < maxDistance + 12 && farthest > nearDistance - 30
            : nearest < groundDistance + 12;
        batch.mesh.castShadow = quality === 'high' && batch.shadow && !batch.farOnly && nearest < 30;
        if (!batch.mesh.visible) continue;
        const limit = batch.nearOnly ? nearDistance + 13 + 21 : batch.farOnly ? maxDistance + 21 : groundDistance + 21;
        const minimum = batch.farOnly ? Math.max(0, nearDistance - 13 - 21) : 0;
        if (nearest >= minimum && farthest <= limit && batch.mesh.count === batch.plants.length) continue;
      const matrices = batch.mesh.instanceMatrix.array as Float32Array;
      const colors = batch.mesh.instanceColor!.array as Float32Array;
      const atlas = batch.atlasColumns
        ? batch.mesh.geometry.getAttribute('foliageAtlasColumn') as THREE.InstancedBufferAttribute
        : null;
      const limitSquared = limit * limit;
      const minimumSquared = minimum * minimum;
      let changed = false;
      let count = 0;
      for (let i = 0; i < batch.plants.length; i++) {
        const plant = batch.plants[i];
        const squared = (plant.x - position.x) ** 2 + (plant.z - position.z) ** 2;
        if (squared > limitSquared || squared < minimumSquared) continue;
        if (batch.drawnIndices[count] !== i) {
          batch.drawnIndices[count] = i;
          for (let j = 0; j < 16; ++j) matrices[count * 16 + j] = batch.matrices[i * 16 + j];
          for (let j = 0; j < 3; ++j) colors[count * 3 + j] = batch.colors[i * 3 + j];
          if (atlas) atlas.setX(count, batch.atlasColumns![i]);
          changed = true;
        }
        count++;
      }
      batch.mesh.count = count;
      batch.mesh.visible = count > 0;
      if (changed && count > 0) {
        const attributes = [batch.mesh.instanceMatrix, batch.mesh.instanceColor!];
        if (atlas) attributes.push(atlas);
        for (const attribute of attributes) {
          const length = count * attribute.itemSize;
          const range = attribute.updateRanges[0];
          if (range) range.count = Math.max(range.count, length);
          else attribute.addUpdateRange(0, length);
          attribute.needsUpdate = true;
        }
      }
    }
  }

  function cullBatches(position: THREE.Vector3) {
    for (const record of activeBlocks.values()) cullRecord(record, position);
  }

  function removeBlock(key: string) {
    const record = activeBlocks.get(key);
    if (!record) return;
    for (const batch of record.batches) {
      group.remove(batch.mesh);
      batch.mesh.dispose();
      if (batch.farOnly) batch.mesh.geometry.dispose();
    }
    activeBlocks.delete(key);
  }

  function gatherWanted() {
    if (!pendingDirty && Math.hypot(center.x - pendingCenterX, center.z - pendingCenterZ) < 8) return false;
    pendingDirty = false;
    pendingCenterX = center.x;
    pendingCenterZ = center.z;
    pending.clear();
    const bx0 = Math.floor((center.x - streamRadius) / BLOCK), bx1 = Math.floor((center.x + streamRadius) / BLOCK);
    const bz0 = Math.floor((center.z - streamRadius) / BLOCK), bz1 = Math.floor((center.z + streamRadius) / BLOCK);
    for (let bz = bz0; bz <= bz1; bz++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        const info = blockBase(bx, bz);
        if (!info || activeBlocks.has(info.key) || activeJob?.info.key === info.key) continue;
        const dist = Math.hypot(info.cx - center.x, info.cz - center.z);
        if (dist > streamRadius) continue;
        pending.set(info.key, { info, dist });
      }
    }
    return true;
  }

  function pickNearest() {
    let best: { info: BlockInfo; dist: number } | null = null;
    let bestKey = '';
    for (const [key, item] of pending) {
      if (!best || item.dist < best.dist) { best = item; bestKey = key; }
    }
    if (!best) return null;
    pending.delete(bestKey);
    return best.info;
  }

  function advanceJob(deadline: number, position: THREE.Vector3) {
    while (performance.now() < deadline) {
      if (!activeJob) {
        const info = pickNearest();
        if (!info) return false;
        activeJob = { info, generator: buildBlock(info) };
      }
      const step = activeJob.generator.next();
      if (step.done) {
        const record = step.value;
        const dist = Math.hypot(record.cx - center.x, record.cz - center.z);
        if (dist <= retainRadius && activeBlocks.has(record.key) === false) {
          activeBlocks.set(record.key, record);
          cullRecord(record, position);
        } else {
          for (const batch of record.batches) {
            group.remove(batch.mesh);
            batch.mesh.dispose();
            if (batch.farOnly) batch.mesh.geometry.dispose();
          }
        }
        activeJob = null;
        // Publishing a block may upload several instance buffers on the
        // next render. Keep those uploads separate from the CPU budget.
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
        const info = pickNearest();
        if (!info) break;
        activeJob = { info, generator: buildBlock(info) };
      }
      let step = activeJob.generator.next();
      while (!step.done) step = activeJob.generator.next();
      const record = step.value;
      activeBlocks.set(record.key, record);
      activeJob = null;
    }
  }

  function setCenter(position?: THREE.Vector3) {
    if (!position) return;
    const jump = centerValid ? Math.hypot(position.x - center.x, position.z - center.z) : Infinity;
    center.copy(position);
    centerValid = true;
    if (jump > 8) {
      pendingDirty = true;
      if (jump > 100) {
        activeJob = null;
        cullQueue = null;
        lastCullX = Infinity;
        pending.clear();
        for (const [key, record] of activeBlocks) {
          if (Math.hypot(record.cx - center.x, record.cz - center.z) > retainRadius) removeBlock(key);
        }
      }
    }
  }

  return {
    geometries: [...Object.values(near), far],
    materials: [nearMaterial, farMaterial, understoryMaterial],
    update(position, budgetMs = 4, streamCenter = position) {
      const start = performance.now();
      setCenter(streamCenter);
      if (gatherWanted()) {
        for (const [key, record] of activeBlocks) {
          if (Math.hypot(record.cx - center.x, record.cz - center.z) > retainRadius) removeBlock(key);
        }
      }
      if (!cullQueue && Math.hypot(position.x - lastCullX, position.z - lastCullZ) > 8) {
        cullQueue = activeBlocks.values();
        lastCullX = position.x;
        lastCullZ = position.z;
      }
      const cullDeadline = performance.now() + Math.min(0.7, budgetMs * 0.4);
      while (cullQueue && performance.now() < cullDeadline) {
        const next = cullQueue.next();
        if (next.done) cullQueue = null;
        else cullRecord(next.value, position);
      }
      if (activeJob || pending.size) advanceJob(start + Math.max(0.5, budgetMs), position);
    },
    flush(position) {
      setCenter(position);
      for (const key of [...activeBlocks.keys()]) {
        const record = activeBlocks.get(key)!;
        if (Math.hypot(record.cx - center.x, record.cz - center.z) > retainRadius) removeBlock(key);
      }
      completeAll();
      cullBatches(center);
      lastCullX = center.x;
      lastCullZ = center.z;
      cullQueue = null;
    },
    dispose() {
      activeJob = null;
      cullQueue = null;
      pending.clear();
      for (const key of [...activeBlocks.keys()]) removeBlock(key);
      for (const geometry of Object.values(near)) geometry.dispose();
      far.dispose();
      for (const material of [nearMaterial, farMaterial, understoryMaterial]) material.dispose();
      atlas.dispose();
    },
    stats() {
      let batchCount = 0;
      for (const record of activeBlocks.values()) batchCount += record.batches.length;
      return { blocks: activeBlocks.size, pending: pending.size, batches: batchCount, queued: activeJob !== null };
    },
  };
}
