import * as THREE from 'three';
import type { Route } from '../route';
import type { Quality } from '../quality';
import { seededRandom } from './terrain';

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
      varying vec3 vLocal;
      varying vec3 vWorld;
      varying vec3 vEast;
      varying vec3 vNorth;
      #include <fog_pars_fragment>
      float waveFilter(float phase) {
        return 1.0 - smoothstep(0.55, 2.5, fwidth(phase));
      }
      void main() {
        vec2 p = vLocal.xz;
        vec3 eye = cameraPosition - vWorld;
        float distanceToEye = length(eye);
        vec3 viewDir = eye / max(distanceToEye, 0.01);
        float a = dot(p, vec2(0.088, 0.20)) + sin(p.x * 0.011 - p.y * 0.008) * 1.7 - uTime * 0.48;
        float b = dot(p, vec2(-0.14, 0.106)) + sin(p.x * 0.008 + p.y * 0.012) * 2.1 + uTime * 0.41;
        float c = dot(p, vec2(0.65, 0.85)) + sin(p.y * 0.024) * 2.2 - uTime * 1.1;
        float d = dot(p, vec2(0.95, -0.52)) + sin(p.x * 0.026) * 1.1 + uTime * 0.95;
        float swellFade = 1.0 - smoothstep(350.0, 1900.0, distanceToEye);
        float fa = waveFilter(a) * swellFade;
        float fb = waveFilter(b) * swellFade;
        float fc = waveFilter(c);
        float fd = waveFilter(d);
        float fine = (1.0 - smoothstep(110.0, 590.0, distanceToEye)) * uDetail;
        float ripple = sin(a) * fa * 0.47 + sin(b) * fb * 0.27;
        vec2 slope = vec2(cos(a) * fa * 0.018 + cos(b) * fb * -0.020, cos(a) * fa * 0.043 + cos(b) * fb * 0.015);
        slope += fine * vec2(cos(c) * fc * 0.025 + cos(d) * fd * 0.027, cos(c) * fc * 0.034 - cos(d) * fd * 0.014);
        vec3 normal = normalize(vec3(0.0, 1.0, 0.0) - vEast * slope.x - vNorth * slope.y);
        vec2 encodedCoast = texture2D(uCoast, vec2(clamp((p.y + 3200.0) / 9200.0, 0.0, 1.0), 0.5)).rg;
        float coast = -600.0 + (encodedCoast.r * 65280.0 + encodedCoast.g * 255.0) / 65535.0 * 1400.0;
        float offshore = max(0.0, p.x - coast);
        float depth = smoothstep(9.0, 285.0, offshore);
        vec3 shallow = vec3(0.021, 0.225, 0.189);
        vec3 deep = vec3(0.006, 0.071, 0.153);
        vec3 base = mix(shallow, deep, depth);
        base *= 0.97 + ripple * 0.04 + fine * sin(c) * fc * 0.012;
        base *= 0.96 + sin(p.x * 0.004 + p.y * 0.005) * 0.035;
        float fresnel = 0.055 + 0.43 * pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
        vec3 reflectedSky = vec3(0.19, 0.36, 0.49);
        vec3 color = mix(base, reflectedSky, fresnel);
        vec3 sunDir = normalize(vEast * 0.76 - vNorth * 0.58 + vec3(0.0, 0.53, 0.0));
        vec3 halfVector = normalize(viewDir + sunDir);
        float angle = max(dot(normal, halfVector), 0.0);
        float glitter = max(sin(c + d) * waveFilter(c + d) * fine, -0.5);
        float glint = pow(angle, 102.0) * (0.79 + 0.21 * glitter);
        float sunGlow = pow(angle, 12.0) * 0.12;
        color += vec3(0.94, 0.75, 0.46) * (glint * 1.35 + sunGlow);
        float shoreWave = offshore - 3.0 - sin(p.y * 0.15 + uTime * 0.5) * 1.4;
        float foam = exp(-shoreWave * shoreWave * 0.095) * (0.26 + sin(p.y * 0.45) * 0.095);
        color = mix(color, vec3(0.52, 0.68, 0.63), foam);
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
    const [z, offshore] = positions[i];
    boat.position.set(route.coastX(z) + offshore, 0.03, z);
    boat.rotation.y = random() * Math.PI * 2;
    boat.scale.setScalar(0.8 + random() * 0.45);
    group.add(boat);
    boats.push({ group: boat, baseY: 0.03, phase: random() * 6.28 });
  }
  return boats;
}
