import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Route } from '../src/route'
import { createDistantLand, createTerrain } from '../src/environment/terrain'
import type { Quality } from '../src/quality'

const route = new Route()
const presets: Quality[] = ['low', 'medium', 'high']

function assertFiniteMeshes(group: THREE.Group) {
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    const position = object.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      assert.ok(
        Number.isFinite(position.getX(i)) &&
        Number.isFinite(position.getY(i)) &&
        Number.isFinite(position.getZ(i)),
        `Non-finite mesh vertex ${i} in geometry ${object.geometry.uuid}`
      )
    }
    object.geometry.computeBoundingSphere()
    assert.ok(Number.isFinite(object.geometry.boundingSphere?.radius))
  })
}

function disposeMeshes(group: THREE.Group) {
  const materials = new Set<THREE.MeshStandardMaterial>()
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    if (object.material instanceof THREE.MeshStandardMaterial) materials.add(object.material)
  })
  for (const material of materials) {
    material.map?.dispose()
    material.dispose()
  }
}

for (const quality of presets) {
  test(`${quality} terrain mesh covers the 3 km road without intersecting its surface`, () => {
    const group = new THREE.Group()
    const tiles = createTerrain(group, route, quality)
    group.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    const origin = new THREE.Vector3()
    const down = new THREE.Vector3(0, -1, 0)
    let minimum = Infinity
    let maximum = -Infinity
    let samples = 0
    try {
      assertFiniteMeshes(group)
      for (let distance = 0; distance <= route.length; distance += 5) {
        for (const offset of [-4, -2, 0, 2, 4, route.rightEdge(distance)]) {
          const road = route.at(distance, offset)
          ray.set(origin.set(road.x, 2000, road.z), down)
          const nearby = tiles.filter(tile =>
            Math.abs(tile.x - road.x) <= 64.01 &&
            Math.abs(tile.z - road.z) <= 64.01
          )
          const intersection = ray.intersectObjects(nearby.map(tile => tile.mesh))[0]
          assert.ok(intersection, `Missing terrain at ${distance} m, offset ${offset}`)
          const clearance = road.y - intersection.point.y
          minimum = Math.min(minimum, clearance)
          maximum = Math.max(maximum, clearance)
          samples++
          assert.ok(clearance > 0.015, `Terrain penetrates asphalt at ${distance} m, offset ${offset}: ${clearance} m`)
          assert.ok(clearance < 0.45, `Excessive road/terrain gap at ${distance} m, offset ${offset}: ${clearance} m`)
        }
      }
      console.log({ quality, samples, minimum, maximum })
    } finally {
      disposeMeshes(group)
    }
  })
}

test('distant landform meshes have finite vertices and bounding spheres', () => {
  const group = new THREE.Group()
  createDistantLand(group)
  try {
    assertFiniteMeshes(group)
  } finally {
    disposeMeshes(group)
  }
})
