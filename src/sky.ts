import * as THREE from 'three'

export function createSky(scene: THREE.Scene, sunDirection: THREE.Vector3) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(3900, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { sunDirection: { value: sunDirection.clone().normalize() } },
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 sunDirection;
        varying vec3 vDirection;
        float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
        }
        void main() {
          vec3 d=normalize(vDirection);
          float h=max(0.0,d.y);
          vec3 sky=mix(vec3(0.55,0.70,0.80),vec3(0.055,0.26,0.54),pow(h,0.48));
          float glow=pow(max(0.0,dot(d,sunDirection)),10.0);
          sky+=vec3(0.22,0.15,0.08)*glow;
          float disc=smoothstep(0.99965,0.99991,dot(d,sunDirection));
          sky+=vec3(1.5,1.1,0.66)*disc;
          if(h>0.025) {
            vec2 p=d.xz/max(0.12,h)*1.45+vec2(4.2,1.8);
            float n=noise(p)*0.59+noise(p*2.7)*0.28+noise(p*6.2)*0.13;
            float c=smoothstep(0.56,0.82,n)*smoothstep(0.035,0.28,h)*0.68;
            sky=mix(sky,vec3(0.88,0.89,0.84),c);
          }
          gl_FragColor=vec4(sky,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
  )
  sky.frustumCulled = false
  sky.renderOrder = -100
  scene.add(sky)
  return sky
}
