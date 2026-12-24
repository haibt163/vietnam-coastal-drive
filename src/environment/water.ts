import * as THREE from 'three';
import type { Route } from '../route';
import type { Quality } from '../quality';
import { seededRandom } from './terrain';
import { sunlight } from '../sky';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  const coastSamples = new Uint8Array(1024 * 4);
  for (let i = 0; i < 1024; i++) {
    const z = -3200 + i * 9200 / 1023;
    const coast = Math.round(THREE.MathUtils.clamp((route.coastX(z) + 600) / 1400, 0, 1) * 65535);
    coastSamples.set([coast >> 8, coast & 255, 0, 255], i * 4);
  }
  const coastTexture = new THREE.DataTexture(coastSamples, 1024, 1, THREE.RGBAFormat);
  coastTexture.minFilter = coastTexture.magFilter = THREE.LinearFilter;
  coastTexture.needsUpdate = true;
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uDetail: { value: quality === 'low' ? 0.55 : quality === 'medium' ? 0.85 : 1.0 },
      uCoast: { value: null },
    },
  ]);
  uniforms.uCoast.value = coastTexture;
  uniforms.uWaves = { value: windTexture() };
  uniforms.uSun = { value: sunlight };
  const material = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vWorld;
      varying vec3 vEast;
      varying vec3 vNorth;
      #include <fog_pars_vertex>
      void main() {
        vLocal = position;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vEast = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
        vNorth = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDetail;
      uniform sampler2D uCoast;
      uniform sampler2D uWaves;
      uniform vec3 uSun;
      varying vec3 vLocal;
      varying vec3 vWorld;
      varying vec3 vEast;
      varying vec3 vNorth;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vLocal.xz;
        vec3 eye = cameraPosition - vWorld;
        float distanceToEye = length(eye);
        vec3 viewDir = eye / max(distanceToEye, 0.01);
        // Bend crests around broad patches of wind. A straight, uniformly
        // repeated slope field turns into parallel lines across the bay.
        vec3 shelf = texture2D(uWaves, p / 1450.0).rgb;
        vec2 flow = p + 7.0 * (shelf.rg - 0.5) + 4.5 * sin(p.yx * .061);
        vec3 swell = texture2D(uWaves, flow / 95.0 + uTime * vec2(0.013,0.003)).rgb - 0.5;
        vec3 chop = texture2D(uWaves, vec2(p.x+0.37*p.y,p.y-0.37*p.x) / 23.0 +
                             uTime * vec2(0.04,-0.014)).rgb - 0.5;
        float wind = 0.56 + 0.69 * shelf.g;
        vec2 slope = (swell.xy * 0.14 + chop.xy * (0.12 + 0.11*uDetail)) * wind;
        vec3 normal = normalize(vec3(0.0, 1.0, 0.0) - vEast * slope.x - vNorth * slope.y);
        vec2 encodedCoast = texture2D(uCoast, vec2(clamp((p.y + 3200.0) / 9200.0, 0.0, 1.0), 0.5)).rg;
        float coast = -600.0 + (encodedCoast.r * 65280.0 + encodedCoast.g * 255.0) / 65535.0 * 1400.0;
        float offshore = p.x - coast;
        float sandbars = shelf.b;
        float depth = smoothstep(-8., 220., offshore + 43. * (sandbars - 0.5));
        vec3 base = mix(vec3(0.033,0.224,0.194),vec3(0.008,0.081,0.143),depth);
        base *= 0.85 + 0.26 * sandbars + 0.11 * swell.z + 0.12 * chop.z;
        // Grazing angles reflect pale sky, steeper ones reveal the shelf.
        float grazing = 1.0 - max(0., dot(normal,viewDir));
        float fresnel = 0.035 + 0.49 * pow(grazing,4.);
        vec3 sky = mix(vec3(.09,.24,.47),vec3(.39,.51,.59),grazing);
        vec3 color = mix(base, sky, fresnel);
        float specular = max(dot(normal,normalize(viewDir+uSun)),0.);
        color += vec3(1.,.87,.63)*(0.12*pow(specular,18.) + 3.5*pow(specular,420.));
        float breaker = offshore - 4.0 - 8.0*swell.z - 3.0*chop.z;
        float foam = (1.0-smoothstep(0.,4.0+fwidth(breaker),abs(breaker))) *
                     (0.4 + 0.42*chop.z + 0.28*swell.x);
        color = mix(color, vec3(.58,.71,.66), foam);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  const geometry = new THREE.PlaneGeometry(18000, 16000);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(4400, -0.035, 1600);
  const water = new THREE.Mesh(geometry, material);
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
  const positions = [
    [-380, 200], [280, 238], [760, 365], [1280, 310], [1830, 550], [2310, 305], [2760, 600],
  ];
  for (let i = 0; i < (quality === 'low' ? 5 : positions.length); i++) {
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
    const [z, offshore] = positions[i];
    boat.position.set(route.coastX(z) + offshore, 0.03, z);
    boat.rotation.y = random() * Math.PI * 2;
    boat.scale.setScalar(1.08 + random() * 0.61);
    group.add(boat);
    boats.push({ group: boat, baseY: 0.03, phase: random() * 6.28 });
  }
  return boats;
}
