import * as THREE from 'three'

// The panorama contains just the upper hemisphere. Match the brightest cloud
// gap to the key light and blend the bottom into the same air as distant land.
export const sunlight = new THREE.Vector3(0.59, 0.74, -0.32).normalize()
export const horizon = 0xb6cdd7

// Coastal humidity softens nearby forest contrast before the exponential
// distance fog takes over. Apply in the vertex stage, in view-space metres.
export const coastalMist = `
  #include <fog_vertex>
  #ifdef USE_FOG
    vFogDepth = sqrt(max(0., vFogDepth * (vFogDepth + 1700.)));
  #endif
`

export function createSky(scene: THREE.Scene) {
  const skyMap = new THREE.TextureLoader().load('/sky/kloofendal.jpg')
  skyMap.colorSpace = THREE.SRGBColorSpace
  skyMap.wrapS = THREE.RepeatWrapping
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        sky: { value: skyMap },
        haze: { value: new THREE.Color(horizon) },
        azimuth: { value: 0.598 - Math.atan2(sunlight.z, sunlight.x) / (2 * Math.PI) },
      },
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = clip.xyww;
        }
      `,
      fragmentShader: `
        uniform sampler2D sky;
        uniform vec3 haze;
        uniform float azimuth;
        varying vec3 direction;
        void main() {
          vec3 d = normalize(direction);
          float elevation = asin(clamp(d.y, 0.0, 1.0)) * 0.63662;
          vec2 uv = vec2(atan(d.z,d.x) * 0.159155 + azimuth, elevation);
          // Seam-safe gradients across the wrapped longitude.
          vec2 dx = dFdx(uv), dy = dFdy(uv);
          dx.x -= round(dx.x);
          dy.x -= round(dy.x);
          vec3 clouds = textureGrad(sky, uv, dx, dy).rgb;
          float humidity = 0.12 + 0.88 * exp(-elevation * 11.0);
          gl_FragColor = vec4(mix(clouds * vec3(1.04,1.16,1.07), haze, humidity), 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  )
  sky.frustumCulled = false
  sky.renderOrder = 100 // Let opaque surfaces reject covered sky pixels.
  scene.add(sky)
  return sky
}
