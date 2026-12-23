import * as THREE from 'three';
import type { Route } from './route';
import type { Quality } from './quality';
import { createTerrain, createDistantLand, createDistantCity } from './environment/terrain';
import { createVegetation } from './environment/vegetation';
import { createBoats, createWater } from './environment/water';

export interface Environment {
  update(time: number, position: THREE.Vector3): void;
  dispose(): void;
}

export function createEnvironment(scene: THREE.Object3D, route: Route, quality: Quality): Environment {
  const group = new THREE.Group();
  group.name = 'Hải Vân coastal landscape';
  scene.add(group);
  const terrain = createTerrain(group, route, quality);
  createDistantLand(group);
  createDistantCity(group, route);
  const vegetation = createVegetation(group, route, quality);
  const water = createWater(group, route, quality);
  const boats = createBoats(group, route, quality);
  let lastX = Infinity;
  let lastZ = Infinity;
  const foliageDistance = quality === 'low' ? 565 : quality === 'medium' ? 960 : 1350;
  const detailDistance = quality === 'low' ? 95 : quality === 'medium' ? 95 : 190;
  const shadowDistance = quality === 'high' ? 145 : 90;
  const terrainDistance = quality === 'low' ? 4600 : quality === 'medium' ? 6900 : 8200;

  return {
    update(time, position) {
      water.uniforms.uTime.value = time;
      for (const boat of boats) {
        boat.group.position.y = boat.baseY + Math.sin(time * 0.82 + boat.phase) * 0.12;
        boat.group.rotation.z = Math.sin(time * 0.61 + boat.phase) * 0.022;
        boat.group.rotation.x = Math.sin(time * 0.76 + boat.phase + 1.2) * 0.012;
      }
      // Logical (route-space) position is stable under a reflected scene parent.
      if (Math.hypot(position.x - lastX, position.z - lastZ) < 22) return;
      lastX = position.x;
      lastZ = position.z;
      for (const tile of terrain) {
        const distance = Math.hypot(position.x - tile.x, position.z - tile.z);
        tile.mesh.visible = distance < terrainDistance;
      }
      for (const batch of vegetation.batches) {
        const distance = Math.hypot(position.x - batch.x, position.z - batch.z);
        batch.mesh.visible = distance < foliageDistance + 145;
        const close = distance < detailDistance + 65;
        batch.mesh.geometry = close ? batch.near : batch.far;
        batch.mesh.material = close ? batch.nearMaterial : batch.farMaterial;
        batch.mesh.castShadow = quality !== 'low' && distance < shadowDistance + 100;
      }
    },
    dispose() {
      group.removeFromParent();
      const geometries = new Set<THREE.BufferGeometry>(vegetation.geometries);
      const materials = new Set<THREE.Material>(vegetation.materials);
      const textures = new Set<THREE.Texture>();
      textures.add(water.uniforms.uCoast.value);
      for (const material of vegetation.materials) if (material.map) textures.add(material.map);
      group.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          materials.add(material);
          if (material instanceof THREE.MeshStandardMaterial && material.map) textures.add(material.map);
        }
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      group.clear();
    },
  };
}
