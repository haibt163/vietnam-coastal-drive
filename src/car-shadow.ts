import * as THREE from 'three'

// Offset is the projected direction to the shaded side in car-local metres.
// The tyres, chassis and roof need different penumbrae and contact densities.
export function createCarShadow() {
  const material = new THREE.ShaderMaterial({
    uniforms: { offset: { value: new THREE.Vector2() } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    vertexShader: `
      varying vec2 ground;
      void main() {
        ground = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 ground;
      uniform vec2 offset;
      float box(vec2 p, vec2 size, float radius, float blur) {
        vec2 d = abs(p) - size + radius;
        float edge = length(max(d, 0.)) + min(0., max(d.x,d.y)) - radius;
        return 1. - smoothstep(-blur, blur, edge);
      }
      void main() {
        float tires = box(abs(ground) - vec2(.83,1.29), vec2(.16,.27), .12,.17);
        float base = box(ground,vec2(.96,2.17),.4,.57);
        float body = box(ground-offset*.56,vec2(.94,2.16),.28,.15);
        float roof = box(ground-offset-vec2(0.,.23),vec2(.78,1.33),.32,.18);
        float sun = max(body,roof);
        float shade = 1. - (1.-.73*tires)*(1.-.66*base)*(1.-.35*sun);
        gl_FragColor = vec4(.025,.038,.055,shade);
      }
    `,
  })
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5, 7), material)
  shadow.renderOrder = 2
  return shadow
}
