import * as THREE from 'three';
import type { Route } from '../route';
import type { Quality } from '../quality';
import { noise, seededRandom } from './terrain';
import { atlasTile, foliageAtlas, mapAtlasUV } from './foliage-texture';

export interface VegetationBatch {
  mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  x: number;
  z: number;
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  nearMaterial: THREE.MeshStandardMaterial;
  farMaterial: THREE.MeshStandardMaterial;
}

class MeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private readonly color = new THREE.Color();

  add(geometry: THREE.BufferGeometry, color: string, position: THREE.Vector3, scale: THREE.Vector3, rotation = new THREE.Quaternion(), variation = 0.1, tile: number = atlasTile.plain) {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry;
    const matrix = new THREE.Matrix4().compose(position, rotation, scale);
    shape.applyMatrix4(matrix);
    const points = shape.getAttribute('position');
    const normals = shape.getAttribute('normal');
    const uvs = shape.getAttribute('uv');
    const base = new THREE.Color(color);
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i);
      const y = points.getY(i);
      const z = points.getZ(i);
      this.positions.push(x, y, z);
      this.normals.push(normals.getX(i), normals.getY(i), normals.getZ(i));
      const uv = mapAtlasUV(uvs?.getX(i) ?? 0.5, uvs?.getY(i) ?? 0.5, tile);
      this.uvs.push(uv[0], uv[1]);
      const shade = 1 - variation / 2 + noise(x * 1.3 + 9, z * 1.3 + y * 0.9) * variation;
      this.color.copy(base).multiplyScalar(shade * (0.88 + 0.12 * Math.max(0, normals.getY(i))));
      this.colors.push(this.color.r, this.color.g, this.color.b);
    }
    shape.dispose();
    if (shape !== geometry) geometry.dispose();
  }

  branch(from: THREE.Vector3, to: THREE.Vector3, startRadius: number, endRadius: number, color: string, sides = 6) {
    const direction = to.clone().sub(from);
    const center = from.clone().add(to).multiplyScalar(0.5);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    this.add(new THREE.CylinderGeometry(endRadius, startRadius, direction.length(), sides, 1), color, center, new THREE.Vector3(1, 1, 1), rotation, 0.18, atlasTile.bark);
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

function crownLobe(builder: MeshBuilder, center: THREE.Vector3, scale: THREE.Vector3, color: string, detail: number, seed: number) {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const shape = 0.74 + noise(x * 3.8 + seed, z * 3.8 + y * 8) * 0.44;
    positions.setXYZ(i, x * shape, y * shape, z * shape);
  }
  builder.add(geometry, color, center, scale.clone().multiplyScalar(detail ? 0.67 : 0.95), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), seed), 0.25, atlasTile.canopy);
  if (!detail) return;
  const random = seededRandom(seed * 319 + 117);
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2.0 + seed * 0.38 + random() * 0.32;
    const tilt = i === 3 ? 1.18 : (random() - 0.5) * 0.82;
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, angle, random() * 0.5 - 0.25));
    const position = center.clone().add(new THREE.Vector3(
      Math.cos(angle) * scale.x * 0.19,
      (random() - 0.5) * scale.y * 0.32,
      Math.sin(angle) * scale.z * 0.19
    ));
    builder.add(new THREE.PlaneGeometry(2, 2), color, position, new THREE.Vector3(scale.x * 1.06, scale.y * 1.22, 1), rotation, 0.17, atlasTile.leaves);
  }
}

function broadleaf(variant: number, detail: number) {
  const builder = new MeshBuilder();
  const random = seededRandom(184 + variant * 17);
  const height = variant === 1 ? 10.6 : 8.6;
  const spread = variant === 1 ? 2.8 : 3.6;
  const shrub = variant === 2;
  const h = shrub ? 2.3 : height;
  const width = shrub ? 1.45 : spread;
  const trunkRadius = shrub ? 0.09 : 0.18 + random() * 0.13;
  const lean = new THREE.Vector3((random() - 0.5) * 0.9, h * 0.65, (random() - 0.5) * 0.9);
  const bark = variant === 1 ? '#958a72' : '#776a53';
  builder.branch(new THREE.Vector3(0, -0.28, 0), lean, trunkRadius, trunkRadius * 0.52, bark, detail ? 7 : 5);
  const palette = variant === 1 ? ['#436e41', '#597f4b', '#66894d', '#527b4c'] : ['#4d783e', '#60884b', '#416d3b', '#70944e'];
  const branches = shrub ? (detail ? 5 : 3) : (detail ? 8 : 6);
  for (let i = 0; i < branches; i++) {
    const angle = 2.399963 * i + random() * 0.45;
    const reach = width * (0.48 + random() * 0.47);
    const top = new THREE.Vector3(Math.cos(angle) * reach, h * (0.48 + random() * 0.35), Math.sin(angle) * reach);
    const joint = new THREE.Vector3(lean.x * 0.6, h * (0.27 + random() * 0.22), lean.z * 0.6);
    builder.branch(joint, top, trunkRadius * 0.45, trunkRadius * 0.12, bark, detail ? 5 : 4);
    crownLobe(builder, top, new THREE.Vector3(width * (0.60 + random() * 0.28), width * (0.48 + random() * 0.21), width * (0.60 + random() * 0.28)), palette[i % palette.length], detail, i + variant);
  }
  crownLobe(builder, new THREE.Vector3(lean.x, h * 0.91, lean.z), new THREE.Vector3(width * 0.76, width * 0.72, width * 0.85), palette[1], detail, variant + 8);
  if (detail) {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + variant;
      crownLobe(builder, new THREE.Vector3(Math.cos(a) * width * 0.54, h * (0.85 + i * 0.025), Math.sin(a) * width * 0.62), new THREE.Vector3(width * 0.50, width * 0.47, width * 0.53), palette[(i + 2) % palette.length], detail, i + 14);
    }
  }
  return builder.build();
}

function leaf(angle: number, length: number, width: number, base: THREE.Vector3, palm: boolean, segments: number) {
  const positions: number[] = [];
  const forwardX = Math.cos(angle);
  const forwardZ = Math.sin(angle);
  const point = (t: number, lateral: number, ridge = 0) => {
    const rise = Math.sin(Math.PI * t) * (palm ? 0.65 : 1.15) - t * t * (palm ? 1.2 : 0.35);
    return new THREE.Vector3(
      base.x + forwardX * length * t - forwardZ * lateral,
      base.y + rise + ridge,
      base.z + forwardZ * length * t + forwardX * lateral
    );
  };
  const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const next = (i + 1) / segments;
    const mid = (t + next) * 0.5;
    const w = width * Math.pow(Math.sin(mid * Math.PI), palm ? 0.65 : 0.7);
    const ribA = point(t, 0, 0.04);
    const ribB = point(next, 0, 0.04);
    for (const side of [-1, 1]) {
      const edgeA = point(t + (next - t) * (palm ? 0.65 : 0.14), side * w * (palm ? 0.87 : 0.9), -0.05);
      const edgeB = point(next, side * w, -0.1);
      triangle(ribA, edgeA, ribB);
      triangle(edgeA, edgeB, ribB);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function palmGeometry(detail: number) {
  const builder = new MeshBuilder();
  const random = seededRandom(52);
  const height = 8.8;
  const segments = detail ? 8 : 5;
  let previous = new THREE.Vector3(0, -0.2, 0);
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const next = new THREE.Vector3(t * t * 1.18, t * height, t * 0.48);
    builder.branch(previous, next, 0.27 - t * 0.075, 0.25 - t * 0.08, i % 2 ? '#9a8972' : '#87785f', 6);
    previous = next;
  }
  const palette = ['#476b30', '#5e8239', '#6c8a37', '#3f7138'];
  const count = detail ? 13 : 9;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996;
    const origin = previous.clone().add(new THREE.Vector3(0, random() * 0.35 - 0.15, 0));
    const shape = leaf(angle, 2.85 + random() * 1.25, 0.64 + random() * 0.18, origin, true, detail ? 10 : 6);
    builder.add(shape, palette[i % palette.length], new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Quaternion(), 0.16);
  }
  return builder.build();
}

function bananaGeometry(detail: number) {
  const builder = new MeshBuilder();
  const random = seededRandom(561);
  const top = new THREE.Vector3(0, 2.05, 0);
  builder.branch(new THREE.Vector3(0, -0.1, 0), top, 0.19, 0.09, '#7a8961');
  const palette = ['#547e35', '#698e3e', '#719241', '#46793a'];
  for (let i = 0; i < (detail ? 7 : 5); i++) {
    const origin = top.clone().add(new THREE.Vector3(0, random() * 0.45 - 0.55, 0));
    const shape = leaf(i * 2.39996, 1.6 + random() * 1.1, 0.42 + random() * 0.18, origin, false, detail ? 7 : 4);
    builder.add(shape, palette[i % palette.length], new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Quaternion(), 0.12);
  }
  return builder.build();
}

function rockGeometry(detail: number) {
  const builder = new MeshBuilder();
  const geometry = new THREE.DodecahedronGeometry(1, detail);
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const r = 0.8 + noise(x * 4, z * 4 + y * 3) * 0.45;
    p.setXYZ(i, x * r, y * r, z * r);
  }
  geometry.computeVertexNormals();
  builder.add(geometry, '#817d6f', new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(1, 0.7, 0.85), new THREE.Quaternion(), 0.3);
  return builder.build();
}

function grassGeometry() {
  const builder = new MeshBuilder();
  const random = seededRandom(51);
  const points: number[] = [];
  for (let i = 0; i < 15; i++) {
    const angle = random() * Math.PI * 2;
    const height = 0.20 + random() * 0.55;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    const width = 0.025 + random() * 0.035;
    const a = [x * 0.12 - z * width, 0, z * 0.12 + x * width];
    const b = [x * 0.12 + z * width, 0, z * 0.12 - x * width];
    const c = [x * 0.21 - z * width, height * 0.61, z * 0.21 + x * width];
    const d = [x * 0.21 + z * width, height * 0.61, z * 0.21 - x * width];
    const e = [x * 0.50, height, z * 0.50];
    points.push(...a, ...b, ...c, ...b, ...d, ...c, ...c, ...d, ...e);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  builder.add(geometry, '#819654', new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Quaternion(), 0.3);
  return builder.build();
}

type Species = 'broad' | 'tall' | 'shrub' | 'palm' | 'banana' | 'rock' | 'grass';
interface Plant {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  tint: number;
}
type PlantList = Record<Species, Plant[]>;
const BLOCK = 192;
const emptyPlants = (): PlantList => ({ broad: [], tall: [], shrub: [], palm: [], banana: [], rock: [], grass: [] });

function roadsidePlants(route: Route, quality: Quality) {
  const bins = new Map<string, PlantList>();
  const random = seededRandom(1129);
  const spacing = quality === 'low' ? 4.2 : quality === 'medium' ? 2.75 : 2.05;
  for (let d = 8; d < route.length - 6; d += spacing) {
    for (const side of [-1, 1]) {
      const edge = side === 1 ? route.rightEdge(d) : 4;
      const offset = side * (edge + 3.6 + random() * 14);
      const p = route.at(d + random() * spacing * 0.65, offset);
      const closest = route.nearest(p.x, p.z);
      const actualEdge = closest.offset > 0 ? route.rightEdge(closest.distance) : 4;
      if (Math.hypot(p.x - closest.point.x, p.z - closest.point.z) < actualEdge + 3.2) continue;
      const y = route.terrainHeight(p.x, p.z);
      if (y < 1.8) continue;
      const bx = Math.floor(p.x / BLOCK) * BLOCK;
      const bz = Math.floor(p.z / BLOCK) * BLOCK;
      const key = bx + ',' + bz;
      let bin = bins.get(key);
      if (!bin) {
        bin = emptyPlants();
        bins.set(key, bin);
      }
      const pick = random();
      const shrubChance = side === -1 ? 0.42 : 0.25;
      const kind: Species = pick < shrubChance ? 'shrub' : pick < shrubChance + 0.07 ? 'banana' : 'grass';
      const scale = kind === 'shrub' ? 0.34 + random() * 0.52 : kind === 'banana' ? 0.42 + random() * 0.48 : 0.85 + random() * 1.1;
      bin[kind].push({ x: p.x, y: y - 0.14, z: p.z, scale, rotation: random() * 6.28, tint: random() });
    }
  }
  return bins;
}

export function createVegetation(group: THREE.Group, route: Route, quality: Quality) {
  const batches: VegetationBatch[] = [];
  const far: Record<Species, THREE.BufferGeometry> = {
    broad: broadleaf(0, 0),
    tall: broadleaf(1, 0),
    shrub: broadleaf(2, 0),
    palm: palmGeometry(0),
    banana: bananaGeometry(0),
    rock: rockGeometry(0),
    grass: grassGeometry(),
  };
  const near: Record<Species, THREE.BufferGeometry> = quality === 'low' ? far : {
    broad: broadleaf(0, 1),
    tall: broadleaf(1, 1),
    shrub: broadleaf(2, 1),
    palm: palmGeometry(1),
    banana: bananaGeometry(1),
    rock: rockGeometry(1),
    grass: far.grass,
  };
  const atlas = foliageAtlas();
  const solid = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: atlas,
    roughness: 0.94,
  });
  const doubleSided = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: atlas,
    side: THREE.DoubleSide,
    roughness: 0.94,
  });
  const cutout = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: atlas,
    alphaTest: 0.43,
    side: THREE.DoubleSide,
    roughness: 0.94,
  });
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const forestRadius = quality === 'low' ? 215 : quality === 'medium' ? 370 : 470;
  for (let d = 0; d <= route.length; d += 20) {
    const p = route.sample(d);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const startX = Math.floor((minX - forestRadius) / BLOCK) * BLOCK;
  const startZ = Math.floor((minZ - forestRadius) / BLOCK) * BLOCK;
  const endX = maxX + forestRadius;
  const endZ = maxZ + forestRadius;
  const spacing = quality === 'low' ? 12.3 : quality === 'medium' ? 9.9 : 9.0;
  const roadside = roadsidePlants(route, quality);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let seed = 718;
  for (let z0 = startZ; z0 < endZ; z0 += BLOCK) {
    for (let x0 = startX; x0 < endX; x0 += BLOCK) {
      const centerX = x0 + BLOCK / 2;
      const centerZ = z0 + BLOCK / 2;
      const nearest = route.nearest(centerX, centerZ);
      if (Math.hypot(centerX - nearest.point.x, centerZ - nearest.point.z) > forestRadius + 140) continue;
      if (x0 > Math.max(route.coastX(z0), route.coastX(z0 + BLOCK)) + 20) continue;
      const random = seededRandom(seed++);
      const species = roadside.get(x0 + ',' + z0) ?? emptyPlants();
      const centerDistance = Math.hypot(centerX - nearest.point.x, centerZ - nearest.point.z);
      const localSpacing = centerDistance < 210 ? spacing * 0.92 : spacing * 1.08;
      const count = Math.ceil(BLOCK / localSpacing);
      for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
          const x = x0 + (col + 0.08 + random() * 0.84) * BLOCK / count;
          const z = z0 + (row + 0.08 + random() * 0.84) * BLOCK / count;
          const p = route.nearest(x, z);
          const dist = Math.hypot(x - p.point.x, z - p.point.z);
          const roadEdge = p.offset > 0 ? route.rightEdge(p.distance) : 4;
          if (dist < roadEdge + 5 || dist > forestRadius) continue;
          const y = route.terrainHeight(x, z);
          if (y < 2.8 || x > route.coastX(z) - 3) continue;
          const openVista = p.distance < 510 || (p.distance > 1200 && p.distance < 2070) || p.distance > 2560;
          const seaSide = x > p.point.x + 3;
          const hillside = noise(x / 50 + 11, z / 50);
          const density = seaSide
            ? (openVista ? 0.37 : 0.59) * THREE.MathUtils.smoothstep(dist, 11, 50)
            : 0.83 + hillside * 0.16;
          const gx = (route.terrainHeight(x + 3, z) - route.terrainHeight(x - 3, z)) / 6;
          const gz = (route.terrainHeight(x, z + 3) - route.terrainHeight(x, z - 3)) / 6;
          const slope = Math.hypot(gx, gz);
          if (slope > 0.92 && hillside < 0.48 && random() < 0.13) {
            const scale = 1 + random() * 1.9;
            species.rock.push({ x, y: y - scale * 0.43, z, scale, rotation: random() * 6.28, tint: random() });
            continue;
          }
          if (random() > density || slope > 3.0) continue;
          const typeRandom = random();
          let type: Species = typeRandom < 0.42 ? 'broad' : typeRandom < 0.74 ? 'tall' : 'shrub';
          if (y < 42 && typeRandom > 0.87) type = 'palm';
          else if (dist < 55 && typeRandom > 0.78) type = 'banana';
          if (seaSide && openVista && dist < 44 && type !== 'palm') type = typeRandom < 0.55 ? 'shrub' : 'banana';
          if (slope > 1.6 && typeRandom > 0.32) type = 'shrub';
          let scale = 0.70 + random() * 0.65;
          if (dist > 120) scale *= 1.15;
          species[type].push({ x, y: y - 0.15 - Math.min(slope, 1.8) * 0.18, z, scale, rotation: random() * 6.28, tint: random() });
        }
      }
      // Small roadside groundcover follows the curved corridor without obscuring the view.
      const roadsideCount = quality === 'high' ? 128 : quality === 'medium' ? 82 : 48;
      if (Math.hypot(centerX - nearest.point.x, centerZ - nearest.point.z) < 145) {
        for (let i = 0; i < roadsideCount; i++) {
          const x = x0 + random() * BLOCK;
          const z = z0 + random() * BLOCK;
          const p = route.nearest(x, z);
          const d = Math.hypot(x - p.point.x, z - p.point.z);
          const roadEdge = p.offset > 0 ? route.rightEdge(p.distance) : 4;
          if (d < roadEdge + 3.2 || d > 30) continue;
          const y = route.terrainHeight(x, z);
          if (y < 2) continue;
          species.grass.push({ x, y: y - 0.07, z, scale: 0.7 + random() * 1.15, rotation: random() * 6.28, tint: random() });
        }
      }
      for (const kind of Object.keys(species) as Species[]) {
        const plants = species[kind];
        if (!plants.length) continue;
        const leafy = kind === 'broad' || kind === 'tall' || kind === 'shrub';
        const opaqueMaterial = leafy || kind === 'rock' ? solid : doubleSided;
        const nearMaterial = leafy && quality !== 'low' ? cutout : opaqueMaterial;
        const mesh = new THREE.InstancedMesh(near[kind], nearMaterial, plants.length);
        for (let i = 0; i < plants.length; i++) {
          const plant = plants[i];
          const stretch = plant.scale * (0.86 + random() * 0.32);
          dummy.position.set(plant.x - centerX, plant.y, plant.z - centerZ);
          dummy.scale.set(plant.scale, stretch, plant.scale * (0.87 + random() * 0.24));
          dummy.rotation.set(0, plant.rotation, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          color.setRGB(0.83 + plant.tint * 0.17, 0.91 + plant.tint * 0.09, 0.80 + plant.tint * 0.20);
          mesh.setColorAt(i, color);
        }
        mesh.position.set(centerX, 0, centerZ);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.receiveShadow = quality !== 'low';
        mesh.castShadow = false;
        group.add(mesh);
        batches.push({ mesh, x: centerX, z: centerZ, near: near[kind], far: far[kind], nearMaterial, farMaterial: opaqueMaterial });
      }
    }
  }
  return { batches, geometries: [...new Set([...Object.values(near), ...Object.values(far)])], materials: [solid, doubleSided, cutout] };
}
