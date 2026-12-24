import * as THREE from 'three';
import type { Route } from './route';
import type { Quality } from './quality';
import { canopyTexture, createTerrain, createDistantLand, createDistantCity, type TerrainStats } from './environment/terrain';
import { createVegetation, type VegetationStats } from './environment/vegetation';
import { createBoats, createWater } from './environment/water';

export interface EnvironmentStats {
  terrain: TerrainStats;
  vegetation: VegetationStats;
}

export interface Environment {
  update(time: number, position: THREE.Vector3): void;
  flush(position: THREE.Vector3): void;
  groundHeight(x: number, z: number): number | null;
  dispose(): void;
  stats(): EnvironmentStats;
}

export function createEnvironment(scene: THREE.Object3D, route: Route, quality: Quality): Environment {
  const group = new THREE.Group();
  group.name = 'Hải Vân coastal landscape';
  scene.add(group);
  // Load the authored/sourced canopy map once and share it between terrain
  // and the distant land layers.
  const canopy = canopyTexture();
  const terrain = createTerrain(group, route, quality, canopy);
  createDistantLand(group, canopy);
  createDistantCity(group, route);
  const vegetation = createVegetation(group, route, quality, terrain.surface);
  const water = createWater(group, route, quality);
  const boats = createBoats(group, route, quality);

  const lookAheadDistance = quality === 'low' ? 110 : quality === 'medium' ? 145 : 185;
  const terrainBudget = quality === 'low' ? 2.6 : quality === 'medium' ? 3.2 : 4.2;
  const vegetationBudget = quality === 'low' ? 2.0 : quality === 'medium' ? 2.6 : 3.2;
  const last = new THREE.Vector3(Infinity, 0, Infinity);
  const ahead = new THREE.Vector3();
  const center = new THREE.Vector3();
  const vegetationCenter = new THREE.Vector3();
  let hasPosition = false;

  function flush(position: THREE.Vector3) {
    last.copy(position);
    ahead.set(0, 0, 0);
    hasPosition = true;
    terrain.flush(position);
    vegetation.flush(position);
  }

  return {
    update(time, position) {
      water.uniforms.uTime.value = time;
      for (const boat of boats) {
        boat.group.position.y = boat.baseY + Math.sin(time * 0.82 + boat.phase) * 0.12;
        boat.group.rotation.z = Math.sin(time * 0.61 + boat.phase) * 0.022;
        boat.group.rotation.x = Math.sin(time * 0.76 + boat.phase + 1.2) * 0.012;
      }
      if (!hasPosition) {
        flush(position);
        return;
      }
      const dx = position.x - last.x;
      const dz = position.z - last.z;
      const moved = Math.hypot(dx, dz);
      if (moved > 220 || !Number.isFinite(moved)) {
        // Recovery, inspection and other far jumps synchronously rebuild the
        // streamed world around the new point so no empty terrain is shown.
        flush(position);
        return;
      }
      if (moved > 0.04) {
        const blend = 1 - Math.exp(-Math.min(0.2, moved / 8) * 4);
        ahead.x += (dx / moved * lookAheadDistance - ahead.x) * blend;
        ahead.z += (dz / moved * lookAheadDistance - ahead.z) * blend;
      } else {
        ahead.multiplyScalar(0.965);
      }
      last.copy(position);
      center.set(position.x + ahead.x, 0, position.z + ahead.z);
      terrain.update(center, terrainBudget, position);
      vegetationCenter.copy(position).addScaledVector(ahead, 0.55);
      vegetation.update(position, vegetationBudget, vegetationCenter);
    },
    flush,
    groundHeight(x, z) {
      const height = terrain.surface.height(x, z, NaN);
      return Number.isFinite(height) ? height : null;
    },
    dispose() {
      group.removeFromParent();
      terrain.dispose();
      vegetation.dispose();
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      textures.add(water.uniforms.uWaterMap.value);
      textures.add(water.uniforms.uWaves.value);
      textures.add(canopy);
      group.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          materials.add(material);
          for (const texture of material.userData.terrainTextures ?? []) textures.add(texture);
          if (material instanceof THREE.MeshStandardMaterial && material.map) textures.add(material.map);
        }
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      group.clear();
    },
    stats() {
      return { terrain: terrain.stats(), vegetation: vegetation.stats() };
    },
  };
}
