import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Route } from './route'

interface BuildingMaterials {
  concrete: THREE.MeshStandardMaterial
  masonry: THREE.MeshStandardMaterial
  metal: THREE.MeshStandardMaterial
  wood: THREE.MeshStandardMaterial
}

function buildMeshes(group: THREE.Group) {
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  function add(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number,
    yaw = 0, pitch = 0) {
    if (pitch) geometry.rotateX(pitch)
    if (yaw) geometry.rotateY(yaw)
    geometry.translate(x, y, z)
    const geometries = parts.get(material)
    if (geometries) geometries.push(geometry)
    else parts.set(material, [geometry])
  }
  function box(width: number, height: number, depth: number, material: THREE.Material,
    x: number, y: number, z: number, yaw = 0, pitch = 0) {
    add(new THREE.BoxGeometry(width, height, depth), material, x, y, z, yaw, pitch)
  }
  function finish(castShadow = true) {
    for (const [material, geometries] of parts) {
      // Extruded arches are non-indexed. Normalize each batch only when mixing
      // them with boxes, which Three.js creates indexed.
      const indexed = geometries[0].index !== null
      const mixed = geometries.some(geometry => (geometry.index !== null) !== indexed)
      const sources = mixed ? geometries.map(geometry => geometry.index ? geometry.toNonIndexed() : geometry) : geometries
      const mesh = new THREE.Mesh(mergeGeometries(sources), material)
      mesh.castShadow = castShadow
      mesh.receiveShadow = true
      group.add(mesh)
      for (const geometry of new Set([...geometries, ...sources])) geometry.dispose()
    }
  }
  return { add, box, finish }
}

function brickwork() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#86766a'
  ctx.fillRect(0, 0, 128, 128)
  for (let row = 0; row < 12; row++) {
    for (let column = -1; column < 5; column++) {
      const variation = 11 * Math.sin((column % 4 + 4) % 4 * 18.3 + row * 9.79)
      const x = 32 * (column + (row % 2) / 2)
      const y = row * (128 / 12)
      const grain = ctx.createLinearGradient(x, y, x, y + 10)
      grain.addColorStop(0, `rgb(${142 + variation} ${92 + variation} ${70 + variation})`)
      grain.addColorStop(1, `rgb(${110 + variation} ${66 + variation} ${49 + variation})`)
      ctx.fillStyle = grain
      ctx.fillRect(x + 0.7, y + 0.65, 31, 9.5)
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95 })
}

function entranceArch() {
  const facade = new THREE.Shape()
  facade.moveTo(-3.8, 0)
  facade.lineTo(-1.45, 0)
  facade.lineTo(-1.45, 2.25)
  facade.absarc(0, 2.25, 1.45, Math.PI, 0, true)
  facade.lineTo(1.45, 0)
  facade.lineTo(3.8, 0)
  facade.lineTo(3.6, 5.65)
  facade.lineTo(-3.6, 5.65)
  facade.closePath()
  return new THREE.ExtrudeGeometry(facade, { depth: 3.5, bevelEnabled: false, curveSegments: 12 })
}

function gatePlaque() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#8d7966'
  ctx.fillRect(0, 0, 256, 96)
  ctx.fillStyle = '#383631'
  ctx.fillRect(9, 9, 238, 78)
  ctx.fillStyle = '#d1b58d'
  ctx.textAlign = 'center'
  ctx.font = 'bold 43px serif'
  ctx.fillText('海雲關', 128, 64)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.repeat.x = -1
  map.offset.x = 1
  return new THREE.Mesh(
    new THREE.PlaneGeometry(1.86, 0.69),
    new THREE.MeshStandardMaterial({ map, roughness: 0.9 }),
  )
}

function createHeritageGate(route: Route, materials: BuildingMaterials) {
  const group = new THREE.Group()
  group.name = 'Hải Vân Quan'
  // Fitted OSM gate centre is (25, 7086). The terrace shifts a few metres
  // onto the rendered spur so the original interpretation is visible.
  group.position.set(34, route.terrainHeight(34, 7093) + 0.45, 7093)
  group.rotation.y = Math.PI - 0.23
  const { add, box, finish } = buildMeshes(group)
  const bricks = brickwork()
  const stone = materials.masonry.clone()
  stone.vertexColors = false
  stone.color.set(0xb2aa99)
  const cap = materials.concrete.clone()
  cap.color.set(0xa5a091)
  // The uphill face sits against the slope. Two lower stone courses step
  // out below the courtyard, instead of presenting one full-height wall.
  box(20.0, 5.0, 4.55, stone, 0, -2.28, 0.60)
  box(20.1, 0.20, 4.65, cap, 0, 0.24, 0.60)
  box(17.4, 5.9, 3.75, stone, 1.10, -5.02, 3.45)
  box(17.5, 0.15, 3.78, cap, 1.10, -2.05, 3.45)
  box(13.8, 6.8, 3.70, stone, 1.25, -8.40, 5.55)
  box(13.9, 0.14, 3.75, cap, 1.25, -4.97, 5.55)
  add(entranceArch(), bricks, 0, 0.35, -1.75)
  const ring = new THREE.RingGeometry(1.45, 1.72, 18, 1, 0, Math.PI)
  add(ring, stone, 0, 2.60, 1.757)
  box(7.64, 0.34, 4.08, cap, 0, 5.99, 0)
  box(7.2, 0.61, 0.34, bricks, 0, 6.34, 1.82)
  box(7.2, 0.61, 0.34, bricks, 0, 6.34, -1.82)
  box(7.35, 0.23, 0.50, cap, 0, 6.71, 1.82)
  box(7.35, 0.23, 0.50, cap, 0, 6.71, -1.82)
  for (const side of [-1, 1]) {
    box(0.56, 0.94, 4.0, bricks, side * 3.4, 6.43, 0)
    box(0.70, 0.20, 4.2, cap, side * 3.4, 6.94, 0)
    box(6.6, 2.32, 1.34, stone, side * 6.86, 1.54, 1.4)
    box(6.65, 0.28, 1.57, cap, side * 6.86, 2.80, 1.4)
  }
  for (let step = 0; step < 14; step++) {
    const height = 0.28 - step * 0.38
    box(3.25, 2.22, 0.46, cap, 0, height - 1.11, 2.06 + step * 0.39)
  }
  const tileRoof = new THREE.MeshStandardMaterial({ color: 0x8f4a32, roughness: 0.91 })
  // A tiled outbuilding sits behind the inner stone walls.
  box(4.8, 2.7, 3.25, bricks, -7.5, 1.7, -1.45)
  for (const side of [-1, 1]) {
    box(5.28, 0.20, 2.04, tileRoof, -7.5, 3.65, -1.45 + side, 0, side * 0.34)
  }
  finish()
  const plaque = gatePlaque()
  plaque.position.set(0, 4.66, 1.762)
  group.add(plaque)
  return group
}

function createCoastalTrack(route: Route, materials: BuildingMaterials) {
  const group = new THREE.Group()
  group.name = 'North–South Railway on Lăng Cô approach'
  // An exposed part of mapped way 52664483. Other parts of the line are
  // represented by the surrounding folds and lie outside the playable road.
  const points = [[-3226.7, 11741.8], [-3171.6, 11673.6], [-3129.2, 11618.3],
    [-3115.8, 11605.7], [-3103.5, 11594.6], [-3088.9, 11589.2]]
    .map(([x, z]) => new THREE.Vector3(x, route.terrainHeight(x, z) + 0.9, z))
  const origin = points[0].clone()
  group.position.copy(origin)
  const curve = new THREE.CatmullRomCurve3(points.map(point => point.sub(origin)))
  const { box, finish } = buildMeshes(group)
  const ballast = materials.concrete.clone()
  ballast.color.set(0x838074)
  const length = curve.getLength()
  const divisions = Math.ceil(length / 0.95)
  let a = curve.getPointAt(0)
  for (let i = 1; i <= divisions; i++) {
    const b = curve.getPointAt(i / divisions)
    const delta = b.clone().sub(a)
    const heading = Math.atan2(delta.x, delta.z)
    const pitch = -Math.atan2(delta.y, Math.hypot(delta.x, delta.z))
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2
    const depth = delta.length() + 0.047
    const ground = route.terrainHeight(origin.x + x, origin.z + z) - origin.y
    const support = Math.max(0.32, y - ground + 0.4)
    box(2.5, support, depth, ballast, x, y - support / 2, z, heading)
    box(1.85, 0.13, 0.21, materials.wood, x, y + 0.025, z, heading)
    for (const side of [-1, 1]) {
      box(0.07, 0.12, depth, materials.metal, x + side * 0.5 * Math.cos(heading), y + 0.12,
        z - side * 0.5 * Math.sin(heading), heading, pitch)
    }
    a = b
  }
  finish(false)
  return group
}

function createLagoonHouses(route: Route, materials: BuildingMaterials) {
  const group = new THREE.Group()
  group.name = 'Lăng Cô lagoon-edge houses'
  group.position.set(-4400, 0, 12070)
  const { box, finish } = buildMeshes(group)
  const walls = [0xc2b69c, 0xd4cbad, 0xa3b5ac].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.96 }))
  const clay = new THREE.MeshStandardMaterial({ color: 0x845f4b, roughness: 0.89 })
  const tin = new THREE.MeshStandardMaterial({ color: 0x667a7c, roughness: 0.74, metalness: 0.18 })
  const sites = [
    [-4417, 12059, 6.6, 5.4], [-4397, 12067, 7.7, 6.1], [-4422, 12090, 8.1, 5.1],
    [-4400, 12101, 6.2, 4.7], [-4401, 12119, 7.8, 5.8], [-4385, 12150, 6.2, 5.0],
    [-4399, 12161, 6.5, 5.1], [-4388, 12176, 8.0, 6.1],
  ]
  for (const [index, [x, z, width, depth]] of sites.entries()) {
    const ground = route.terrainHeight(x, z)
    if (!route.isLand(x, z) || ground < 0) continue
    const localX = x - group.position.x, localZ = z - group.position.z
    const height = index % 4 === 0 ? 5.0 : 3.3
    const roof = index % 3 === 1 ? tin : clay
    const foundation = Math.max(1, 2 - ground)
    const base = ground + 0.25
    box(width + 0.22, foundation, depth + 0.25, materials.concrete,
      localX, base - foundation / 2, localZ)
    box(width, height, depth, walls[index % walls.length], localX, base + height / 2, localZ)
    for (const side of [-1, 1]) {
      box(width + 0.85, 0.19, depth * 0.59, roof, localX, base + height + depth * 0.06,
        localZ + side * depth * 0.26, 0, side * 0.29)
      box(1.15, 0.88, 0.05, materials.wood, localX + side * width * 0.29, base + height - 1.45,
        localZ - depth / 2 - 0.035)
    }
    box(1.05, 2.15, 0.055, materials.wood, localX, base + 1.12, localZ - depth / 2 - 0.04)
  }
  finish()
  return group
}

export function createRoadsideLandmarks(parent: THREE.Object3D, route: Route, materials: BuildingMaterials) {
  parent.add(createHeritageGate(route, materials), createCoastalTrack(route, materials), createLagoonHouses(route, materials))
}
