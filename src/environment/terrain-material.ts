import * as THREE from 'three';
import type { Quality } from '../quality';
import { coastalMist } from '../sky';

export function terrainTexture(name: string, fallback: [number, number, number], color = true) {
  const texture = typeof document === 'undefined'
    ? new THREE.DataTexture(new Uint8Array([...fallback, 255]), 1, 1)
    : new THREE.TextureLoader().load(`/terrain/${name}.webp`);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  if (texture instanceof THREE.DataTexture) texture.needsUpdate = true;
  return texture;
}

/**
 * Use the existing physically based lighting and fog. Splat weights and
 * world-coordinate UVs also keep material boundaries continuous at tile joins.
 * A broad canopy texture covers distant slopes beyond the modelled forest.
 */
export function createTerrainMaterials(quality: Quality, canopy: THREE.Texture) {
  const grass = terrainTexture('grass', [100, 101, 63]);
  const rock = terrainTexture('rock', [124, 110, 99]);
  const rockNormal = terrainTexture('rock-normal', [128, 128, 255], false);
  const gravel = terrainTexture('gravel', [126, 113, 99]);
  const litter = terrainTexture('litter', [119, 91, 66]);
  function groundMaterial(distant: boolean) {
    const material = new THREE.MeshStandardMaterial({ map: grass, vertexColors: true, roughness: 1 });
    material.onBeforeCompile = shader => {
    shader.uniforms.rockMap = { value: rock };
    shader.uniforms.gravelMap = { value: gravel };
    shader.uniforms.litterMap = { value: litter };
    shader.uniforms.canopyMap = { value: canopy };
    shader.vertexShader = shader.vertexShader
      .replace('#include <fog_vertex>', coastalMist)
      .replace('#include <common>', /* glsl */ `
        #include <common>
        attribute vec4 surfaceWeights;
        varying vec4 vSurfaceWeights;
        varying vec3 vSurfacePosition;
        varying vec3 vSurfaceNormal;
      `)
      .replace('#include <uv_vertex>', /* glsl */ `
        #include <uv_vertex>
        vSurfaceWeights = surfaceWeights;
        // UV contains absolute logical ground coordinates in metres.
        vSurfacePosition = vec3(uv.x, position.y, uv.y);
        vSurfaceNormal = normal;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        uniform sampler2D rockMap;
        uniform sampler2D gravelMap;
        uniform sampler2D litterMap;
        uniform sampler2D canopyMap;
        varying vec4 vSurfaceWeights;
        varying vec3 vSurfacePosition;
        varying vec3 vSurfaceNormal;
      `)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 p = vSurfacePosition;
        vec2 groundUv = p.xz;
        vec3 turf = texture2D(map, groundUv * 0.40).rgb;
        // The photographed dry soil/grass provides microtexture. Give the
        // green fraction the deeper tones of humid evergreen undergrowth.
        turf = turf * vec3(0.35, 1.12, 0.72) + vec3(0.007, 0.036, 0.010);
        vec3 looseStone = texture2D(gravelMap, groundUv * 0.38).rgb;
        vec3 leafFloor = texture2D(litterMap, groundUv * 0.48).rgb;
        leafFloor *= vec3(0.63, 0.94, 0.73);
        looseStone *= vec3(0.89, 0.91, 0.96);
        vec3 ground = mix(turf, mix(looseStone, leafFloor, vSurfaceWeights.z), vSurfaceWeights.y);
        // Oblique, height-aware projection retains rock texture detail on cuts.
        vec2 warp = vec2(sin(p.z * .21 + p.y * .11), cos(p.x * .23 - p.y * .14));
        vec2 rockUv = vec2(dot(p.xz, vec2(0.18, 0.14)),
                           p.y * 0.18 - p.x * 0.08 + p.z * 0.06) + .31 * warp;
        vec3 bedrock = texture2D(rockMap, rockUv).rgb;
        vec3 slope = abs(normalize(vSurfaceNormal));
        float rockFace = smoothstep(3200.0, 3800.0, p.z) * (1.0 - smoothstep(.22, .67, slope.y));
        if (rockFace > .01 && vSurfaceWeights.x > .17) {
          // The original oblique projection can run almost parallel to a
          // steep face. Blend two wall projections to keep grain in scale.
          vec3 sideZ = texture2D(rockMap, p.zy * .21 + warp * .25).rgb;
          vec3 sideX = texture2D(rockMap, p.xy * .21 + warp * .25).rgb;
          float axis = smoothstep(.18, .82, slope.x / max(.001, slope.x + slope.z));
          bedrock = mix(bedrock, mix(sideX, sideZ, axis), rockFace);
        }
        bedrock = mix(bedrock, vec3(dot(bedrock, vec3(0.299, 0.587, 0.114))), 0.47);
        float exposure = smoothstep(.12, .74, vSurfaceWeights.x + (bedrock.g - .20) * .42);
        ground = mix(ground, bedrock * vec3(1.20, 1.19, 1.15), exposure);
        vec3 forest = texture2D(canopyMap, (groundUv + warp * 2.6 + vec2(0.0,p.y * .39)) / 112.0).rgb;
        // The northern escarpments need canopy projection along their
        // faces. Top-down UVs otherwise shear crowns into vertical bands.
        float flank = smoothstep(8500.0, 9850.0, p.z) * (1.0 - smoothstep(.28, .77, slope.y));
        if (flank > .01 && vSurfaceWeights.w > .18) {
          vec3 alongZ = texture2D(canopyMap, (p.zy + warp) / 86.0).rgb;
          vec3 alongX = texture2D(canopyMap, (p.xy + warp) / 86.0).rgb;
          float axis = slope.x / max(.001, slope.x + slope.z);
          forest = mix(forest, mix(alongX, alongZ, axis), flank);
        }
        float canopyBlend = max(vSurfaceWeights.w, .86 * smoothstep(12., 50., p.y))
          * smoothstep(47.0, 156.0, length(vViewPosition));
        ground = mix(ground, forest, canopyBlend * (1. - .26 * exposure));
        float surfaceRelief = dot(ground, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb *= ground;
      `);
    if (!distant) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        // Derivatives of the sampled surface provide economical microrelief.
        // Suppress it as the photographs become subpixel-sized.
        vec3 surfaceDx = normalize(dFdx(-vViewPosition));
        vec3 surfaceDy = normalize(dFdy(-vViewPosition));
        vec3 gradX = cross(surfaceDy, normal);
        vec3 gradY = cross(normal, surfaceDx);
        float orient = dot(surfaceDx, gradX);
        float reliefScale = ${quality === 'low' ? '1.6' : '2.0'} * (1.0 - smoothstep(30.0, 140.0, length(vViewPosition)));
        vec3 gradient = sign(orient) * (dFdx(surfaceRelief) * gradX + dFdy(surfaceRelief) * gradY);
        normal = normalize(max(0.05, abs(orient)) * normal - reliefScale * gradient);
      `);
    };
    material.customProgramCacheKey = () => 'terrain-' + (distant ? 'far-' : 'detail-') + quality;
    return material;
  }
  const material = groundMaterial(false);
  const farMaterial = groundMaterial(true);
  // These textures live in shader uniforms rather than Three.js material slots.
  material.userData.terrainTextures = [rock, rockNormal, gravel, litter, canopy];
  const outcropMaterial = new THREE.MeshStandardMaterial({
    map: rock,
    normalMap: rockNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: '#f1f2ed',
    roughness: 0.94,
    metalness: 0,
    vertexColors: true,
  });
  outcropMaterial.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      #include <map_fragment>
      float stoneLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(stoneLuma), 0.76) * vec3(1.03, 1.06, 1.04);
    `);
  };
  outcropMaterial.customProgramCacheKey = () => 'terrain-outcrop-m02';
  return { material, farMaterial, outcropMaterial };
}
