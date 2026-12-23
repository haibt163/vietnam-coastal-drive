import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface Vehicle {
  group: THREE.Group;
  update(speed: number, steer: number, braking: boolean, dt: number, pitch: number, roll: number): void;
}

const wheelRadius = 0.34;
const wheelbase = 1.29;
const wheelPositions = [-wheelbase, wheelbase];

// Each station describes the body shoulder and deck. The lower edge is cut around
// the wheels, allowing the tyres to sit inside the wheel wells during steering.
const stations = [
  [-2.20, 0.73, 0.84], [-2.12, 0.86, 0.92], [-1.94, 0.91, 0.99],
  [-1.48, 0.94, 1.01], [-0.85, 0.93, 0.98], [0, 0.91, 0.97],
  [0.78, 0.92, 0.96], [1.34, 0.94, 0.93], [1.86, 0.88, 0.86],
  [2.10, 0.81, 0.80], [2.20, 0.72, 0.74],
];

function profile(z: number): [number, number] {
  for (let i = 1; i < stations.length; i++) {
    if (z <= stations[i][0]) {
      const a = stations[i - 1], b = stations[i];
      const before = stations[Math.max(0, i - 2)];
      const after = stations[Math.min(stations.length - 1, i + 1)];
      const span = b[0] - a[0];
      const t = THREE.MathUtils.clamp((z - a[0]) / span, 0, 1);
      const interpolate = (channel: number) => {
        const slopeA = (b[channel] - before[channel]) / (b[0] - before[0]);
        const slopeB = (after[channel] - a[channel]) / (after[0] - a[0]);
        return (2 * t ** 3 - 3 * t ** 2 + 1) * a[channel] + (t ** 3 - 2 * t ** 2 + t) * slopeA * span
          + (-2 * t ** 3 + 3 * t ** 2) * b[channel] + (t ** 3 - t ** 2) * slopeB * span;
      };
      return [interpolate(1), interpolate(2)];
    }
  }
  const end = stations[stations.length - 1];
  return [end[1], end[2]];
}

function wheelArch(z: number): number {
  let height = 0.23;
  for (const center of wheelPositions) {
    const d = Math.abs(z - center);
    if (d < 0.43) height = Math.max(height, wheelRadius + Math.sqrt(0.43 ** 2 - d ** 2) - 0.015);
  }
  return height;
}

function bodySide(z: number, y: number): number {
  const [w, top] = profile(z);
  const lower = Math.min(wheelArch(z) + 0.02, top - 0.13);
  const middle = Math.min(Math.max(0.48, lower + 0.045), top - 0.105);
  const contour = [[lower, 0.84], [lower + 0.025, 0.97], [middle, 1], [top - 0.07, 0.99], [top - 0.018, 0.91]];
  for (let i = 1; i < contour.length; i++) {
    if (y <= contour[i][0]) {
      const a = contour[i - 1], b = contour[i];
      return w * THREE.MathUtils.lerp(a[1], b[1], THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1));
    }
  }
  return w * 0.91;
}

function bodyGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  const steps = 132;
  const sides = 16;
  for (let s = 0; s <= steps; s++) {
    const z = -2.2 + 4.4 * s / steps;
    const [width, top] = profile(z);
    const arch = wheelArch(z);
    const lower = Math.min(arch + 0.02, top - 0.13);
    const middle = Math.min(Math.max(0.48, lower + 0.045), top - 0.105);
    const ring = [
      [0, 0.24], [0.61, 0.24], [0.84, lower], [0.97, lower + 0.025],
      [1, middle], [0.99, top - 0.07], [0.91, top - 0.018],
      [0.62, top + 0.007], [0, top + 0.019], [-0.62, top + 0.007],
      [-0.91, top - 0.018], [-0.99, top - 0.07], [-1, middle],
      [-0.97, lower + 0.025], [-0.84, lower], [-0.61, 0.24],
    ];
    for (const [x, y] of ring) vertices.push(x * width, y, z);
    if (s > 0) {
      for (let j = 0; j < sides; j++) {
        const a = (s - 1) * sides + j;
        const b = (s - 1) * sides + (j + 1) % sides;
        indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  }
  for (let side = 0; side < 2; side++) {
    const end = side === 0 ? 0 : sides * steps;
    const z = side === 0 ? -2.2 : 2.2;
    const center = vertices.length / 3;
    vertices.push(0, 0.48, z);
    for (let j = 0; j < sides; j++) {
      const a = end + j;
      const b = end + (j + 1) % sides;
      if (side === 0) indices.push(center, b, a);
      else indices.push(center, a, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function roofGeometry(): THREE.BufferGeometry {
  const sections = [
    [-0.95, -1.01, 0.62, 1.41, 1.46], [-0.65, -0.65, 0.64, 1.49, 1.535],
    [-0.25, -0.25, 0.64, 1.49, 1.535], [0.10, 0.10, 0.63, 1.49, 1.535],
    [0.27, 0.32, 0.61, 1.44, 1.49],
  ];
  const across = 12;
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row < sections.length; row++) {
    const [edgeZ, centerZ, width, edgeY, centerY] = sections[row];
    for (let j = 0; j <= across; j++) {
      const u = j / across * 2 - 1;
      const crown = row === 0 || row === sections.length - 1 ? 1 - Math.abs(u) : 1 - u ** 2;
      vertices.push(u * width, THREE.MathUtils.lerp(edgeY, centerY, crown), THREE.MathUtils.lerp(edgeZ, centerZ, crown));
      if (row > 0 && j < across) {
        const a = (row - 1) * (across + 1) + j;
        const b = a + across + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function standard(color: THREE.ColorRepresentation, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mesh(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
  x = 0, y = 0, z = 0): THREE.Mesh {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function box(parent: THREE.Group, material: THREE.Material, size: number[], position: number[]): THREE.Mesh {
  return mesh(parent, new THREE.BoxGeometry(size[0], size[1], size[2]), material,
    position[0], position[1], position[2]);
}

function vector(values: number[]): THREE.Vector3 {
  return new THREE.Vector3(values[0], values[1], values[2]);
}

// Panel vertices follow the contour of the coachwork. Explicit outward normals
// keep tinted glass invisible from the driver's seat.
function panel(parent: THREE.Group, material: THREE.Material, points: number[][], outward: number[]): void {
  const geometry = new THREE.BufferGeometry();
  const a = vector(points[0]);
  const b = vector(points[1]);
  const c = vector(points[2]);
  const reverse = b.sub(a).cross(c.sub(a)).dot(vector(outward)) < 0;
  const indices: number[] = [];
  for (let i = 1; i < points.length - 1; i++) indices.push(0, reverse ? i + 1 : i, reverse ? i : i + 1);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  mesh(parent, geometry, material);
}

function beam(parent: THREE.Group, material: THREE.Material, from: number[], to: number[], width: number, depth = width): void {
  const a = vector(from), b = vector(to);
  const direction = b.clone().sub(a);
  const center = a.add(b).multiplyScalar(0.5);
  const object = mesh(parent, new THREE.BoxGeometry(width, direction.length(), depth), material,
    center.x, center.y, center.z);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
}

function archTrim(parent: THREE.Group, material: THREE.Material, side: number, center: number): void {
  const position: number[] = [];
  const indices: number[] = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const angle = Math.PI * i / steps;
    for (const radius of [0.429, 0.455]) {
      const z = center + Math.cos(angle) * radius;
      const y = wheelRadius + Math.sin(angle) * radius + 0.02;
      const [w] = profile(z);
      position.push(side * w * 1.006, y, z);
    }
    if (i < steps) indices.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  if (side > 0) indices.reverse();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  mesh(parent, geometry, material);
}

function axleCylinder(parent: THREE.Group, material: THREE.Material, radius: number, width: number,
  x = 0, outerRadius = radius): void {
  const object = mesh(parent, new THREE.CylinderGeometry(radius, outerRadius, width, 24), material, x);
  object.rotation.z = Math.PI / 2;
}

// Batching the static components by material keeps a detailed vehicle cheap to draw.
function batch(group: THREE.Group, shadows: boolean): void {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const objects = group.children.filter(child => child instanceof THREE.Mesh) as THREE.Mesh[];
  for (const object of objects) {
    if (Array.isArray(object.material)) continue;
    object.updateMatrix();
    const source = object.geometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.applyMatrix4(object.matrix);
    if (!geometry.hasAttribute('uv')) {
      geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
    }
    const geometries = byMaterial.get(object.material) ?? [];
    geometries.push(geometry);
    byMaterial.set(object.material, geometries);
    group.remove(object);
    source.dispose();
  }
  for (const [material, geometries] of byMaterial) {
    const merged = mergeGeometries(geometries);
    if (merged) {
      const object = mesh(group, merged, material);
      object.castShadow = shadows;
      object.receiveShadow = true;
    }
    for (const geometry of geometries) geometry.dispose();
  }
}

function makeWheel(parent: THREE.Group, x: number, z: number, tire: THREE.Material,
  alloy: THREE.Material, dark: THREE.Material, hubMaterial: THREE.Material): { steering: THREE.Group; rolling: THREE.Group } {
  const steering = new THREE.Group();
  const rolling = new THREE.Group();
  steering.position.set(x, wheelRadius, z);
  parent.add(steering);
  steering.add(rolling);
  const points = [
    [0.22, -0.107], [0.27, -0.114], [0.31, -0.097], [0.335, -0.074],
    [wheelRadius, -0.05], [wheelRadius, 0.05], [0.335, 0.074], [0.31, 0.097],
    [0.27, 0.114], [0.22, 0.107], [0.22, -0.107],
  ].map(([r, a]) => new THREE.Vector2(r, a));
  const tyre = mesh(rolling, new THREE.LatheGeometry(points, 36), tire);
  tyre.rotation.z = Math.PI / 2;
  axleCylinder(rolling, dark, 0.231, 0.179);
  const side = Math.sign(x);
  const rim = mesh(rolling, new THREE.TorusGeometry(0.218, 0.012, 8, 36), alloy, side * 0.112);
  rim.rotation.y = Math.PI / 2;
  axleCylinder(rolling, hubMaterial, 0.198, 0.008, side * 0.091);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    for (const spread of [-0.15, 0.15]) {
      const a = angle + spread;
      const spoke = box(rolling, alloy, [0.024, 0.153, 0.029], [side * 0.11, Math.cos(a) * 0.127, Math.sin(a) * 0.127]);
      spoke.rotation.x = a;
    }
  }
  axleCylinder(rolling, alloy, 0.059, 0.024, side * 0.107);
  axleCylinder(rolling, dark, 0.025, 0.006, side * 0.122);
  batch(rolling, true);
  return { steering, rolling };
}

function plateMaterial(): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 48;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ecebe2';
  context.fillRect(0, 0, 192, 48);
  context.strokeStyle = '#222b2c';
  context.lineWidth = 2;
  context.strokeRect(3, 3, 186, 42);
  context.fillStyle = '#222b2c';
  context.font = 'bold 30px Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('43A-000.26', 96, 25);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 });
}

function reflectionTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const light = context.createLinearGradient(0, 0, 0, 128);
  light.addColorStop(0, '#6895ac');
  light.addColorStop(0.4, '#aac9d6');
  light.addColorStop(0.49, '#e4e3cb');
  light.addColorStop(0.51, '#697e62');
  light.addColorStop(0.64, '#414e37');
  light.addColorStop(1, '#343631');
  context.fillStyle = light;
  context.fillRect(0, 0, 256, 128);
  const glow = context.createRadialGradient(80, 36, 0, 80, 36, 26);
  glow.addColorStop(0, '#fff7dd');
  glow.addColorStop(0.16, '#f3e6c6');
  glow.addColorStop(1, '#f3e6c600');
  context.fillStyle = glow;
  context.fillRect(0, 0, 256, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function rearWindowPoint(u: number, v: number): number[] {
  const edge = Math.abs(u);
  const baseY = THREE.MathUtils.lerp(1.002, 0.99, edge);
  const roofY = THREE.MathUtils.lerp(1.46, 1.41, edge);
  const baseZ = THREE.MathUtils.lerp(-1.56, -1.53, edge);
  const roofZ = THREE.MathUtils.lerp(-1.01, -0.95, edge);
  return [u * THREE.MathUtils.lerp(0.76, 0.62, v),
    THREE.MathUtils.lerp(baseY, roofY, v), THREE.MathUtils.lerp(baseZ, roofZ, v)];
}

function instrumentDisplay(): { material: THREE.MeshStandardMaterial; update(speed: number): void } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  let displayed = -1;
  let reverse = false;
  const update = (speed: number) => {
    const kmh = Math.round(Math.abs(speed) * 3.6);
    const reversing = speed < -0.2;
    if (kmh === displayed && reversing === reverse) return;
    displayed = kmh;
    reverse = reversing;
    context.fillStyle = '#0e1b20';
    context.fillRect(0, 0, 256, 96);
    context.strokeStyle = '#66848d';
    context.lineWidth = 2;
    for (let i = 0; i < 17; i++) {
      const angle = Math.PI * (0.84 + 1.32 * i / 16);
      context.beginPath();
      context.moveTo(128 + 47 * Math.cos(angle), 53 + 47 * Math.sin(angle));
      context.lineTo(128 + 41 * Math.cos(angle), 53 + 41 * Math.sin(angle));
      context.stroke();
    }
    context.fillStyle = '#d6e8dc';
    context.font = '600 39px Arial, sans-serif';
    context.textAlign = 'center';
    context.fillText(String(kmh), 128, 56);
    context.fillStyle = '#8cadab';
    context.font = '15px Arial, sans-serif';
    context.fillText('km/h', 128, 75);
    context.fillStyle = '#b4cbc6';
    context.font = '19px Arial, sans-serif';
    context.fillText(reverse ? 'R' : 'D', 42, 54);
    context.fillStyle = '#769d88';
    context.fillRect(211, 47, 20, 5);
    texture.needsUpdate = true;
  };
  update(0);
  const material = new THREE.MeshStandardMaterial({ map: texture, emissive: '#a0c3c7', emissiveMap: texture, emissiveIntensity: 0.6, roughness: 0.66 });
  return { material, update };
}

export function createVehicle(): Vehicle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.name = 'Coastal tourer';
  group.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: '#b45d43', metalness: 0.17, roughness: 0.33, clearcoat: 0.65, clearcoatRoughness: 0.25 });
  const trim = standard('#202528', 0.7);
  const roof = standard('#344044', 0.37, 0.17);
  const valance = standard('#303638', 0.72);
  const rubber = standard('#202326', 0.92);
  const alloy = standard('#aeb7b8', 0.34, 0.55);
  const brakeDisc = standard('#586063', 0.65, 0.4);
  const glass = standard('#354a53', 0.18, 0.25);
  const mirrorGlass = standard('#a7c1c7', 0.21, 0.4);
  const upholstery = standard('#393d3e', 0.96);
  const headliner = standard('#535658', 0.97);
  headliner.side = THREE.BackSide;
  const panelGap = standard('#643f2e', 0.82);
  const rearLight = new THREE.MeshStandardMaterial({ color: '#aa171e', emissive: '#ef2025', emissiveIntensity: 0.26, roughness: 0.24 });
  const runningLight = new THREE.MeshStandardMaterial({ color: '#e24b38', emissive: '#ff3027', emissiveIntensity: 0.32, roughness: 0.26 });
  const clearLight = new THREE.MeshStandardMaterial({ color: '#d8e7ec', emissive: '#bdd5dd', emissiveIntensity: 0.12, roughness: 0.26, metalness: 0.14 });
  const reflectedEnvironment = reflectionTexture();
  for (const material of [paint, roof, glass, alloy, mirrorGlass]) {
    material.envMap = reflectedEnvironment;
    material.envMapIntensity = material === glass ? 1.25 : 0.68;
  }
  mesh(body, bodyGeometry(), paint);

  // Cabin glazing, painted pillars and gently curved roof.
  mesh(body, roofGeometry(), roof);
  mesh(body, roofGeometry(), headliner);
  // Windscreen is bowed slightly in plan, with independent seam geometry at each edge.
  const windscreen = [
    [-0.785, 0.977, 0.81], [0, 0.993, 0.88], [0.785, 0.977, 0.81],
    [0.61, 1.44, 0.27], [0, 1.49, 0.32], [-0.61, 1.44, 0.27],
  ];
  panel(body, glass, [windscreen[0], windscreen[1], windscreen[4], windscreen[5]], [0, 0, 1]);
  panel(body, glass, [windscreen[1], windscreen[2], windscreen[3], windscreen[4]], [0, 0, 1]);
  beam(body, upholstery, [-0.61, 1.435, 0.257], [0, 1.482, 0.307], 0.045, 0.05);
  beam(body, upholstery, [0, 1.482, 0.307], [0.61, 1.435, 0.257], 0.045, 0.05);
  for (const side of [-1, 1]) {
    panel(body, trim, [rearWindowPoint(0, 0), rearWindowPoint(side, 0), rearWindowPoint(side, 1), rearWindowPoint(0, 1)], [0, 0, -1]);
    const inset = [rearWindowPoint(0, 0.11), rearWindowPoint(side * 0.87, 0.11), rearWindowPoint(side * 0.87, 0.91), rearWindowPoint(0, 0.91)];
    for (const point of inset) point[2] -= 0.012;
    panel(body, glass, inset, [0, 0, -1]);
  }
  const wiperFrom = rearWindowPoint(0.16, 0.13), wiperTo = rearWindowPoint(-0.76, 0.22);
  wiperFrom[2] -= 0.023;
  wiperTo[2] -= 0.023;
  beam(body, trim, wiperFrom, wiperTo, 0.019, 0.018);
  for (const side of [-1, 1]) {
    panel(body, glass, [[side * 0.785, 0.977, 0.81], [side * 0.61, 1.44, 0.27], [side * 0.63, 1.49, 0.1], [side * 0.8, 0.98, -0.29]], [side, 0, 0]);
    panel(body, glass, [[side * 0.8, 0.98, -0.29], [side * 0.63, 1.49, 0.1], [side * 0.64, 1.49, -0.65], [side * 0.62, 1.41, -0.95], [side * 0.76, 0.99, -1.53]], [side, 0, 0]);
    beam(body, paint, [side * 0.785, 0.98, 0.81], [side * 0.61, 1.44, 0.27], 0.043, 0.043);
    beam(body, upholstery, [side * 0.772, 0.983, 0.795], [side * 0.598, 1.436, 0.255], 0.035, 0.033);
    beam(body, trim, [side * 0.80, 0.98, -0.29], [side * 0.63, 1.49, 0.1], 0.07, 0.046);
    beam(body, paint, [side * 0.76, 0.99, -1.53], [side * 0.62, 1.41, -0.95], 0.11, 0.055);
    beam(body, trim, [side * 0.79, 0.985, 0.78], [side * 0.77, 1.005, -1.52], 0.027, 0.026);
    for (const z of [-0.24, -1.01]) {
      const [w, top] = profile(z);
      box(body, trim, [0.025, 0.034, 0.215], [side * w * 0.965, top - 0.115, z]);
      box(body, paint, [0.032, 0.018, 0.16], [side * w * 0.98, top - 0.109, z]);
    }
    // Shallow door shut lines follow the side surface, above the sculpted sill.
    for (const coordinates of [
      [[0.71, 0.91], [0.64, 0.77], [0.60, 0.51], [0.54, 0.33], [-0.31, 0.33], [-0.35, 0.91]],
      [[-0.39, 0.91], [-0.40, 0.33], [-0.70, 0.33], [-0.78, 0.55], [-0.83, 0.88], [-1.06, 0.94]],
    ]) {
      const points = coordinates.map(([z, y]) => new THREE.Vector3(side * (bodySide(z, y) + 0.006), y, z));
      for (let i = 1; i < points.length; i++) {
        const path = new THREE.LineCurve3(points[i - 1], points[i]);
        mesh(body, new THREE.TubeGeometry(path, 1, 0.003, 6, false), panelGap);
      }
    }
    // Mirrors, black sill trim and wheel arch mouldings.
    beam(body, trim, [side * 0.79, 1.04, 0.64], [side * 1.01, 1.07, 0.60], 0.045);
    const mirror = mesh(body, new THREE.SphereGeometry(1, 16, 10), paint, side * 1.025, 1.085, 0.6);
    mirror.scale.set(0.133, 0.071, 0.11);
    const mirrorRim = mesh(body, new THREE.SphereGeometry(1, 16, 8), trim, side * 1.025, 1.085, 0.505);
    mirrorRim.scale.set(0.115, 0.06, 0.025);
    const reflector = mesh(body, new THREE.SphereGeometry(1, 16, 8), mirrorGlass, side * 1.025, 1.085, 0.484);
    reflector.scale.set(0.104, 0.05, 0.009);
    box(body, trim, [0.07, 0.06, 1.54], [side * 0.861, 0.28, 0]);
    for (const z of wheelPositions) archTrim(body, trim, side, z);
  }
  // Dashboard and interior details are visible in the driver view.
  const dashboard = mesh(body, new THREE.SphereGeometry(1, 28, 14), upholstery, 0, 1.032, 0.64);
  dashboard.scale.set(0.735, 0.087, 0.16);
  box(body, trim, [0.16, 0.052, 0.37], [0, 0.97, 0.18]);
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0.36, 1.10, 0.43);
  steeringWheelPivot.rotation.x = -0.27;
  const steeringWheel = new THREE.Group();
  steeringWheelPivot.add(steeringWheel);
  body.add(steeringWheelPivot);
  mesh(steeringWheel, new THREE.TorusGeometry(0.15, 0.021, 14, 36), trim);
  beam(steeringWheel, upholstery, [-0.142, 0.023, 0], [0, -0.006, 0], 0.035, 0.029);
  beam(steeringWheel, upholstery, [0.142, 0.023, 0], [0, -0.006, 0], 0.035, 0.029);
  beam(steeringWheel, alloy, [0, -0.14, 0.003], [0, -0.027, 0.003], 0.035, 0.022);
  const centerCap = mesh(steeringWheel, new THREE.SphereGeometry(0.069, 20, 12), trim, 0, 0, -0.017);
  centerCap.scale.z = 0.36;
  batch(steeringWheel, false);
  const binnacle = mesh(body, new THREE.SphereGeometry(1, 20, 12), trim, 0.36, 1.118, 0.635);
  binnacle.scale.set(0.175, 0.073, 0.095);
  const display = instrumentDisplay();
  const displayPanel = mesh(body, new THREE.PlaneGeometry(0.273, 0.095), display.material, 0.36, 1.114, 0.539);
  displayPanel.rotation.y = Math.PI;
  // Demist vents and a quiet horizontal instrument-panel accent.
  box(body, alloy, [0.57, 0.008, 0.006], [-0.31, 1.055, 0.491]);
  box(body, trim, [0.2, 0.035, 0.012], [-0.39, 1.074, 0.491]);
  for (let i = 0; i < 3; i++) box(body, upholstery, [0.17, 0.004, 0.008], [-0.39, 1.061 + i * 0.012, 0.482]);
  for (const x of [-0.37, 0.37]) {
    const seatBack = mesh(body, new THREE.SphereGeometry(1, 16, 8), upholstery, x, 1.12, -0.36);
    seatBack.scale.set(0.225, 0.26, 0.09);
    const headrest = mesh(body, new THREE.SphereGeometry(1, 12, 8), upholstery, x, 1.37, -0.37);
    headrest.scale.set(0.105, 0.08, 0.068);
  }
  // Thin wiper arms and rear spoiler.
  beam(body, trim, [-0.04, 1.005, 0.872], [-0.66, 1.066, 0.735], 0.014);
  beam(body, trim, [0.32, 1.01, 0.849], [0.65, 1.075, 0.723], 0.014);
  box(body, runningLight, [0.43, 0.018, 0.018], [0, 1.412, -1.083]);

  // Recessed-looking intake, white lamp lenses and the rear light signature.
  panel(body, trim, [[-0.58, 0.35, 2.206], [0.58, 0.35, 2.206], [0.65, 0.50, 2.206], [-0.65, 0.50, 2.206]], [0, 0, 1]);
  panel(body, trim, [[-0.24, 0.62, 2.207], [0.24, 0.62, 2.207], [0.28, 0.68, 2.207], [-0.28, 0.68, 2.207]], [0, 0, 1]);
  box(body, alloy, [0.44, 0.012, 0.012], [0, 0.655, 2.219]);
  box(body, alloy, [1.04, 0.018, 0.017], [0, 0.405, 2.219]);
  box(body, trim, [1.27, 0.06, 0.075], [0, 0.30, 2.16]);
  // The hatch has a dark, integrated horizontal lamp panel and a shaped bumper valance.
  panel(body, trim, [[-0.69, 0.678, -2.207], [0.69, 0.678, -2.207], [0.665, 0.806, -2.207], [-0.665, 0.806, -2.207]], [0, 0, -1]);
  panel(body, valance, [[-0.59, 0.244, -2.207], [0.59, 0.244, -2.207], [0.68, 0.385, -2.207], [0.65, 0.445, -2.207], [-0.65, 0.445, -2.207], [-0.68, 0.385, -2.207]], [0, 0, -1]);
  panel(body, trim, [[-0.50, 0.265, -2.214], [0.50, 0.265, -2.214], [0.59, 0.355, -2.214], [-0.59, 0.355, -2.214]], [0, 0, -1]);
  box(body, alloy, [0.85, 0.027, 0.02], [0, 0.265, -2.222]);
  box(body, runningLight, [0.58, 0.016, 0.009], [0, 0.766, -2.221]);
  box(body, panelGap, [1.18, 0.009, 0.012], [0, 0.465, -2.208]);
  for (const side of [-1, 1]) {
    panel(body, trim, [[side * 0.29, 0.59, 2.207], [side * 0.69, 0.59, 2.207], [side * 0.67, 0.696, 2.207], [side * 0.32, 0.66, 2.207]], [0, 0, 1]);
    panel(body, clearLight, [[side * 0.32, 0.608, 2.21], [side * 0.667, 0.608, 2.21], [side * 0.649, 0.68, 2.21], [side * 0.34, 0.647, 2.21]], [0, 0, 1]);
    panel(body, rearLight, [[side * 0.285, 0.678, -2.213], [side * 0.684, 0.678, -2.213], [side * 0.66, 0.785, -2.213], [side * 0.3, 0.747, -2.213]], [0, 0, -1]);
    panel(body, runningLight, [[side * 0.285, 0.755, -2.219], [side * 0.624, 0.755, -2.219], [side * 0.656, 0.797, -2.219], [side * 0.678, 0.782, -2.219], [side * 0.642, 0.737, -2.219], [side * 0.285, 0.737, -2.219]], [0, 0, -1]);
    box(body, clearLight, [0.105, 0.025, 0.012], [side * 0.355, 0.696, -2.223]);
    box(body, rearLight, [0.13, 0.026, 0.018], [side * 0.48, 0.389, -2.217]);
    // Small wraparound side lamps are on the shaped shoulder, independently of the tailgate.
    const z1 = -2.13, z2 = -2.01, y1 = 0.73, y2 = 0.79;
    panel(body, rearLight, [[side * (bodySide(z1, y1) + 0.015), y1, z1], [side * (bodySide(z2, y1) + 0.015), y1, z2], [side * (bodySide(z2, y2) + 0.015), y2, z2], [side * (bodySide(z1, y2) + 0.015), y2, z1]], [side, 0, 0]);
  }
  box(body, trim, [0.49, 0.143, 0.02], [0, 0.555, -2.211]);
  box(body, trim, [0.49, 0.143, 0.02], [0, 0.581, 2.211]);
  batch(body, true);

  const plate = plateMaterial();
  mesh(body, new THREE.PlaneGeometry(0.46, 0.115), plate, 0, 0.581, 2.224);
  const rearPlate = mesh(body, new THREE.PlaneGeometry(0.46, 0.115), plate, 0, 0.555, -2.224);
  rearPlate.rotation.y = Math.PI;
  const wheels = wheelPositions.flatMap(z => [-0.85, 0.85].map(x => makeWheel(body, x, z, rubber, alloy, trim, brakeDisc)));
  let rotation = 0;
  return {
    group,
    update(speed, steer, braking, dt, pitch, roll) {
      rotation = (rotation + speed / wheelRadius * dt) % (2 * Math.PI);
      for (const wheel of wheels) {
        wheel.rolling.rotation.x = rotation;
        if (wheel.steering.position.z > 0) wheel.steering.rotation.y = steer;
      }
      steeringWheel.rotation.z = -steer * 4.5;
      display.update(speed);
      body.rotation.x = pitch;
      body.rotation.z = roll;
      rearLight.emissiveIntensity = braking ? 2.4 : 0.26;
      runningLight.emissiveIntensity = braking ? 1.4 : 0.32;
    },
  };
}
