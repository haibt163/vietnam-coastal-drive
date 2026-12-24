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
  return count
}

function checkRoadClearance(terrain: ReturnType<typeof createTerrain>, group: THREE.Group, centerS: number, radius = 170) {
  const surface = terrain.surface
  group.updateMatrixWorld(true)
  const ray = new THREE.Raycaster()
  const origin = new THREE.Vector3()
  const down = new THREE.Vector3(0, -1, 0)
  const start = Math.max(5, centerS - radius)
  const end = Math.min(route.length - 5, centerS + radius)
  let samples = 0
  for (let distance = start; distance <= end; distance += 5) {
    const roadTiles = terrain.tiles.filter(tile =>
      Math.abs(tile.mesh.position.x + 64 - route.at(distance, 0).x) <= 64.01 &&
      Math.abs(tile.mesh.position.z + 64 - route.at(distance, 0).z) <= 64.01)
    for (const side of [-1, 1]) {
      const p = route.at(distance, side * (7 + (distance % 17) * 0.51))
      ray.set(origin.set(p.x, 2000, p.z), down)
      const nearby = terrain.tiles.filter(tile => Math.abs(tile.x - p.x) <= 64.01 && Math.abs(tile.z - p.z) <= 64.01)
      const hit = ray.intersectObjects(nearby.map(tile => tile.mesh))[0]
      if (hit) {
        assert.ok(Math.abs(surface.height(p.x, p.z, NaN) - hit.point.y) < 0.0002,
          `Planting surface misses rendered bank at ${distance} m, side ${side}`)
      }
    }
    for (const offset of [-4, -2, 0, 2, 4, route.rightEdge(distance)]) {
      const road = route.at(distance, offset)
      ray.set(origin.set(road.x, 2000, road.z), down)
      const nearby = terrain.tiles.filter(tile =>
        Math.abs(tile.x - road.x) <= 64.01 &&
        Math.abs(tile.z - road.z) <= 64.01
      )
      const intersection = ray.intersectObjects(nearby.map(tile => tile.mesh))[0]
      assert.ok(intersection, `Missing terrain at ${distance} m, offset ${offset}`)
      const clearance = road.y - intersection.point.y
      assert.ok(clearance > 0.015, `Terrain penetrates asphalt at ${distance} m, offset ${offset}: ${clearance} m`)
      assert.ok(clearance < 0.72, `Excessive road/terrain gap at ${distance} m, offset ${offset}: ${clearance} m`)
      samples++
    }
    assert.ok(roadTiles.length > 0, `No detailed tile under road at ${distance} m`)
  }
  return samples
}

for (const quality of presets) {
  test(`${quality} streamed terrain covers the road with seams, clearance and outcrops`, () => {
    const group = new THREE.Group()
    const terrain = createTerrain(group, route, quality)
    const position = route.at(500, 0)
    terrain.flush(position)
    try {
      assert.ok(terrain.tiles.length > 5, 'Expected detailed terrain tiles around the car')
      assert.ok(terrain.stats().far > 2, 'Expected far terrain chunks')
      assertFiniteMeshes(group)
      const samples = checkRoadClearance(terrain, group, 500, 180)
      assert.ok(samples > 300)
      if (quality === 'low') {
        const outcrops = verifyOutcrops(group)
        assert.ok(outcrops > 0, 'Expected weathered cliff outcrops near the cut sections')
      }
    } finally {
      terrain.dispose()
      disposeMeshes(group)
    }
  })
}

test('adjacent detailed tiles share exact boundary heights and far mesh fills outside', () => {
  const group = new THREE.Group()
  const terrain = createTerrain(group, route, 'low')
  const position = route.at(500, 0)
  terrain.flush(position)
  try {
    group.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    const down = new THREE.Vector3(0, -1, 0)
    const origin = new THREE.Vector3()
    let pairs = 0
    for (const a of terrain.tiles) {
      for (const b of terrain.tiles) {
        if (a === b) continue
        const ax = a.mesh.position.x, az = a.mesh.position.z
        const bx = b.mesh.position.x, bz = b.mesh.position.z
        if (az !== bz || bx !== ax + 128) continue
        for (let step = 0; step <= 16; step++) {
          const z = az + step * 8
          ray.set(origin.set(ax + 128, 2000, z), down)
          const ha = ray.intersectObject(a.mesh)[0]
          const hb = ray.intersectObject(b.mesh)[0]
          assert.ok(ha && hb, 'Expected both tiles to cover their shared boundary')
          assert.ok(Math.abs(ha.point.y - hb.point.y) < 0.001,
            `Tile seam step at x=${ax + 128}, z=${z}: ${ha.point.y - hb.point.y}`)
        }
        pairs++
      }
    }
    assert.ok(pairs > 2, 'Expected adjacent detail tile pairs')
    assert.ok(terrain.stats().far > 2)
  } finally {
    terrain.dispose()
    disposeMeshes(group)
  }
})

test('streaming updates load ahead incrementally and unload memory behind', () => {
  const group = new THREE.Group()
  const terrain = createTerrain(group, route, 'low')
  const start = route.at(500, 0)
  terrain.flush(start)
  try {
    const initialDetail = terrain.stats().detail
    const target = route.at(1500, 0)
    const position = new THREE.Vector3(start.x, start.y, start.z)
    for (let frame = 0; frame < 600; frame++) {
      position.lerp(new THREE.Vector3(target.x, target.y, target.z), 0.04)
      terrain.update(position, 4)
      if (terrain.stats().pending === 0 && !terrain.stats().queued && position.distanceTo(target) < 1) break
    }
    terrain.update(target, 4)
    assert.equal(terrain.stats().pending, 0)
    assert.equal(terrain.stats().queued, false)
    assert.ok(terrain.stats().detail > 5)
    assert.ok(terrain.stats().detail <= initialDetail + 18, 'Detail tile count must stay bounded')
  } finally {
    terrain.dispose()
    disposeMeshes(group)
  }
})

test('streaming bounds old detail tiles and keeps distant terrain when travelling ahead of the queue', () => {
  const group = new THREE.Group()
  const terrain = createTerrain(group, route, 'low')
  terrain.flush(route.at(3600))
  let peakDetail = 0
  let minFar = Infinity
  let queuedUpdates = 0
  try {
    // Publishing stays limited to one mesh per update even with a generous
    // time budget. Advancing many metres between updates keeps targets moving
    // before their entire detail square can finish.
    for (let station = 3648; station <= 16400; station += 48) {
      terrain.update(route.at(station + 110), Infinity, route.at(station))
      const stats = terrain.stats()
      peakDetail = Math.max(peakDetail, stats.detail)
      minFar = Math.min(minFar, stats.far)
      queuedUpdates += Number(stats.pending > 0)
    }
    assert.ok(queuedUpdates > 150, 'The test must keep the streaming queue under pressure')
    assert.ok(peakDetail <= 98, `Expected at most two Low detail squares, got ${peakDetail} tiles`)
    assert.ok(minFar > 0, 'Coarse terrain must remain resident while detailed chunks are loading')
  } finally {
    terrain.dispose()
    disposeMeshes(group)
  }
})

test('detail mesh and nearest projection cover the northern turnaround shoulder', () => {
  const group = new THREE.Group()
  const terrain = createTerrain(group, route, 'low')
  terrain.flush(route.at(route.length, 0))
  try {
    for (const offset of [-4, 4, 9, route.rightEdge(route.length)]) {
      const spot = route.at(route.length, offset)
      const nearest = route.nearest(spot.x, spot.z)
      assert.ok(Math.abs(nearest.offset - offset) < 0.07, `Endpoint offset lost at ${offset} m`)
      const ground = terrain.surface.height(spot.x, spot.z, NaN)
      const clearance = spot.y - ground
      assert.ok(clearance > 0.015 && clearance < 0.72,
        `Endpoint surface clearance is ${clearance} m at offset ${offset}`)
    }
    assert.ok(checkRoadClearance(terrain, group, route.length - 80, 65) > 100)
    const tile = terrain.tiles.find(candidate => candidate.resolution === 64)
    assert.ok(tile, 'Expected a full-resolution detail tile near the northern turnaround')
    const { geometry } = tile.mesh
    const cap = new THREE.BufferGeometry()
    cap.setAttribute('position', geometry.getAttribute('position'))
    cap.setIndex(new THREE.BufferAttribute(geometry.index!.array.slice(0, 64 * 64 * 6), 1))
    cap.computeVertexNormals()
    const actual = geometry.getAttribute('normal')
    const expected = cap.getAttribute('normal')
    for (let i = 0; i < 65; i++) {
      assert.ok(Math.hypot(actual.getX(i) - expected.getX(i), actual.getY(i) - expected.getY(i),
        actual.getZ(i) - expected.getZ(i)) < 0.00001, 'Skirts must not tint the visible surface normals')
    }
    cap.dispose()
  } finally {
    terrain.dispose()
  }
})

test('distant landform meshes have finite vertices and bounding spheres', () => {
  const group = new THREE.Group()
  createDistantLand(group)
  try {
    assertFiniteMeshes(group)
  } finally {
    disposeMeshes(group)
  }
})
