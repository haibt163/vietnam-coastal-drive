import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Route } from '../src/route'
import { createDistantLand, createTerrain, plantingSurface } from '../src/environment/terrain'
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
  const textures = new Set<THREE.Texture>()
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    if (object.material instanceof THREE.MeshStandardMaterial) materials.add(object.material)
  })
  for (const material of materials) {
    if (material.map) textures.add(material.map)
    if (material.normalMap) textures.add(material.normalMap)
    for (const texture of material.userData.terrainTextures ?? []) textures.add(texture)
    material.dispose()
  }
  for (const texture of textures) texture.dispose()
}

function verifyOutcrops(group: THREE.Group) {
  const matrix = new THREE.Matrix4()
  const vertex = new THREE.Vector3()
  let count = 0
  group.traverse(object => {
    if (!(object instanceof THREE.InstancedMesh) || object.name !== 'Weathered cliff outcrops') return
    const positions = object.geometry.getAttribute('position')
    for (let index = 0; index < object.count; index++) {
      object.getMatrixAt(index, matrix)
      let embedded = false
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i).applyMatrix4(matrix)
        const nearest = route.nearest(vertex.x, vertex.z)
        const edge = nearest.offset > 0 ? route.rightEdge(nearest.distance) : 4
        const distance = Math.hypot(vertex.x - nearest.point.x, vertex.z - nearest.point.z)
        assert.ok(distance > edge + 1.8, 'A cliff outcrop extends into the road clearance')
        embedded ||= vertex.y < route.terrainHeight(vertex.x, vertex.z) - 0.15
      }
      assert.ok(embedded, 'A cliff outcrop is entirely above the ground')
      count++
    }
  })
  assert.ok(count > 0, 'Expected weathered cliff outcrops')
  console.log({ outcrops: count })
}

for (const quality of presets) {
  test(`${quality} terrain mesh covers the 3 km road without intersecting its surface`, () => {
    const group = new THREE.Group()
    const tiles = createTerrain(group, route, quality)
    const ground = plantingSurface(tiles)
    group.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    const origin = new THREE.Vector3()
    const down = new THREE.Vector3(0, -1, 0)
    let minimum = Infinity
    let maximum = -Infinity
    let samples = 0
    try {
      assertFiniteMeshes(group)
      if (quality === 'low') verifyOutcrops(group)
      for (let distance = 0; distance <= route.length; distance += 5) {
        for (const side of [-1, 1]) {
          const p = route.at(distance, side * (7 + (distance % 17) * 0.51))
          ray.set(origin.set(p.x, 2000, p.z), down)
          const nearby = tiles.filter(tile => Math.abs(tile.x - p.x) <= 64.01 && Math.abs(tile.z - p.z) <= 64.01)
          const hit = ray.intersectObjects(nearby.map(tile => tile.mesh))[0]
          assert.ok(hit && Math.abs(ground.height(p.x, p.z, NaN) - hit.point.y) < 0.0001,
            `Planting surface misses rendered bank at ${distance} m, side ${side}`)
        }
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
