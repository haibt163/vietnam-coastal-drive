import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Route } from './route'
import { createRoadMaterials, roadShade } from './road-materials'

type Edge = number | ((s: number) => number)
const value = (edge: Edge, s: number) => typeof edge === 'number' ? edge : edge(s)

function strip(route: Route, start: number, end: number, left: Edge, right: Edge,
  yLeft: number, yRight: number, material: THREE.Material, step = 2, across = 1,
  tint = (_s: number, _offset: number, _fraction: number) => 1) {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [], shade: number[] = [], colors: number[] = []
  const n = Math.max(1, Math.ceil((end - start) / step))
  const stride = across + 1
  for (let i = 0; i <= n; i++) {
    const s = start + (end - start) * i / n
    for (let j = 0; j <= across; j++) {
      const fraction = j / across
      const offset = THREE.MathUtils.lerp(value(left, s), value(right, s), fraction)
      const p = route.at(Math.max(0, s), offset)
      if (s < 0) {
        const heading = route.sample(0).heading
        p.x += s * Math.sin(heading)
        p.z += s * Math.cos(heading)
        p.y = Math.max(p.y + s * 0.018, route.terrainHeight(p.x, p.z) + 0.02)
      }
      vertices.push(p.x, p.y + THREE.MathUtils.lerp(yLeft, yRight, fraction), p.z)
      uv.push(offset / 3.5, s / 3.5)
      shade.push(roadShade(s, offset))
      const tone = tint(s, offset, fraction)
      colors.push(tone, tone, tone)
      if (i < n && j < across) {
        const a = i * stride + j
        indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('roadShade', new THREE.Float32BufferAttribute(shade, 1))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

// Keep frustum culling by section and collapse faces with a shared material
// into a single draw call.
function batch(group: THREE.Group, pieces: THREE.Mesh[]) {
  if (!pieces.length) return
  if (pieces.length === 1) {
    group.add(pieces[0])
    return
  }
  const geometry = mergeGeometries(pieces.map(mesh => mesh.geometry))
  if (!geometry) throw new Error('Road strip geometries have incompatible attributes')
  const mesh = new THREE.Mesh(geometry, pieces[0].material)
  mesh.receiveShadow = true
  group.add(mesh)
  for (const piece of pieces) piece.geometry.dispose()
}

function guardrailMesh(route: Route, start: number, end: number, barrier: (s: number) => number, material: THREE.Material) {
  // Shared normals around the rounded folds give the galvanised beam
  // highlights and shadow without the harsh bands of flat faces.
  const profile = [
    [0.004, 0.46, 0.79], [-0.054, 0.485, 0.90], [-0.090, 0.52, 1.02],
    [-0.078, 0.55, 0.93], [-0.013, 0.588, 0.84], [0.007, 0.62, 0.77],
    [-0.013, 0.652, 0.86], [-0.087, 0.687, 1.02], [-0.078, 0.724, 1.0],
    [-0.025, 0.774, 0.88], [0.008, 0.82, 0.81],
  ]
  const n = Math.ceil((end - start) / 2), stride = profile.length
  const positions: number[] = [], uv: number[] = [], colors: number[] = [], indices: number[] = []
  for (let i = 0; i <= n; i++) {
    const s = start + (end - start) * i / n
    for (let j = 0; j < stride; j++) {
      const [offset, height, tone] = profile[j]
      const p = route.at(s, barrier(s) + offset)
      positions.push(p.x, p.y + height, p.z)
      uv.push(s / 3.5, height / 3.5)
      colors.push(tone, tone, tone)
      if (i < n && j < stride - 1) {
        const a = i * stride + j
        indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

function signTexture(kind: 'bend' | 'hairpin' | 'lookout' | 'start' | 'finish' | 'stall') {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = kind === 'bend' || kind === 'hairpin' ? 512 : 256
  const ctx = canvas.getContext('2d')!
  if (kind === 'bend' || kind === 'hairpin') {
    ctx.beginPath()
    ctx.moveTo(256, 23)
    ctx.lineTo(491, 455)
    ctx.lineTo(21, 455)
    ctx.closePath()
    ctx.fillStyle = '#f5c842'
    ctx.fill()
    ctx.strokeStyle = '#ab2e28'
    ctx.lineWidth = 30
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.strokeStyle = '#232823'
    ctx.lineWidth = 32
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(224, 385)
    if (kind === 'bend') {
      ctx.bezierCurveTo(224, 315, 328, 285, 266, 192)
    } else {
      ctx.bezierCurveTo(223, 320, 197, 269, 255, 256)
      ctx.bezierCurveTo(335, 237, 320, 333, 287, 365)
    }
    ctx.stroke()
  } else {
    ctx.fillStyle = kind === 'stall' ? '#eee1b9' : '#1b5966'
    ctx.fillRect(0, 0, 512, 256)
    ctx.strokeStyle = '#f4f0d8'
    ctx.lineWidth = 9
    ctx.strokeRect(12, 12, 488, 232)
    ctx.fillStyle = kind === 'stall' ? '#692e1c' : '#fff9df'
    ctx.textAlign = 'center'
    ctx.font = 'bold 57px Arial'
    ctx.fillText({ lookout: 'ĐIỂM NGẮM CẢNH', start: 'ĐÈO HẢI VÂN', finish: 'HẢI VÂN', stall: 'NƯỚC MÍA' }[kind], 256, 107, 460)
    ctx.font = '32px Arial'
    ctx.fillText({ lookout: '200 m  →', start: 'HƯỚNG BẮC', finish: 'ĐIỂM NGẮM CẢNH', stall: 'CÀ PHÊ  •  TRÀ ĐÁ' }[kind], 256, 178, 455)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  // The scenery root is reflected into render space. Counter-reflect
  // signage so the Vietnamese lettering reads correctly from the road.
  texture.repeat.x = -1
  texture.offset.x = 1
  return texture
}

export function createRoad(scene: THREE.Object3D, route: Route) {
  const group = new THREE.Group()
  group.name = 'Mountain road and roadside infrastructure'
  scene.add(group)
  const { asphalt, repair, shoulder, concrete, concreteSurface, drainDark,
    masonry, metal, rail, white, whitePaint, yellowPaint, red } = createRoadMaterials()
  const edge = (s: number) => route.rightEdge(s)
  const barrier = (s: number) => edge(s) + 0.9
  const pavementTone = (s: number, offset: number) => {
    // Broad age variation and faint wheel paths have much longer scales
    // than the photographic aggregate.
    const wheelPath = Math.min(Math.abs(Math.abs(offset) - 1.1), Math.abs(Math.abs(offset) - 2.64))
    return 1.0 + 0.045 * Math.sin(s / 17) + 0.06 * Math.sin(s / 47 + offset * 0.47)
      - 0.075 * Math.exp(-wheelPath * wheelPath / 0.10)
  }
  const stripeWander = (s: number) => 0.006 * Math.sin(s * 2.5) + 0.009 * Math.sin(s * 0.79)

  // Sections keep the long road and barriers independently frustum-cullable.
  for (let start = 0; start < route.length; start += 125) {
    const end = Math.min(start + 125, route.length)
    batch(group, [
      strip(route, start, end, -4, 0, 0, 0, asphalt, 2, 8, pavementTone),
      strip(route, start, end, 0, edge, 0, 0, asphalt, 2, 10, pavementTone),
    ])
    const vergeTone = (_s: number, _offset: number, fraction: number) => 0.79 + fraction * 0.21
    batch(group, [
      strip(route, start, end, -5.25, -4, -0.09, -0.008, shoulder, 2, 3, vergeTone),
      strip(route, start, end, edge, s => edge(s) + 1.1, -0.008, -0.13, shoulder, 2, 6,
        (_s, _o, f) => 1 - 0.35 * Math.exp(-Math.pow((f - 0.84) / 0.19, 2))),
      strip(route, start, end, s => edge(s) + 1.1, s => edge(s) + 1.1, -0.13, -0.43, shoulder, 2, 1, () => 0.68),
    ])

    // Worn concrete V drain with a dark, silty gutter at its lowest point.
    batch(group, [
      strip(route, start, end, -5.25, -5.25, -0.092, -0.025, concreteSurface, 2, 1, (_s, _o, f) => 0.65 + f * 0.25),
      strip(route, start, end, -5.25, -5.55, -0.025, -0.110, concreteSurface, 2, 2, (_s, _o, f) => 1 - f * 0.46),
      strip(route, start, end, -5.70, -6.05, -0.110, 0.08, concreteSurface, 2, 2, (_s, _o, f) => 0.54 + f * 0.46),
      strip(route, start, end, -6.05, -6.05, 0.08, -0.43, concreteSurface),
    ])
    group.add(strip(route, start, end, -5.55, -5.70, -0.109, -0.109, drainDark))

    batch(group, [
      strip(route, start, end, s => -3.83 + stripeWander(s), s => -3.70 - stripeWander(s), 0.018, 0.018, whitePaint, 1.5),
      strip(route, start, end, s => 3.70 - stripeWander(s), s => 3.83 + stripeWander(s), 0.018, 0.018, whitePaint, 1.5),
    ])
    // Short patches of newer bitumen and swept-over repair boundaries.
    const patches = []
    for (let j = 0; j < 2; j++) {
      const a = start + 18 + j * 59 + 9 * Math.sin(start * 0.37 + j)
      const b = Math.min(a + 3.2 + 2.8 * (1 + Math.sin(a * 0.7)), end - 1)
      const centre = (Math.sin(start * 0.23 + j * 2) < 0 ? -1 : 1) * (1.6 + 0.5 * Math.sin(a))
      const halfWidth = 0.5 + 0.4 * Math.abs(Math.cos(a * 0.13))
      const width = (s: number) => halfWidth * Math.min(1, 0.26 + Math.sin((s - a) / (b - a) * Math.PI) * 2.4)
      patches.push(strip(route, a, b, s => centre - width(s) + 0.09 * Math.sin(s * 2.1),
        s => centre + width(s) + 0.05 * Math.cos(s * 3.7),
        0.012, 0.012, repair, 0.9, 3, pavementTone))
    }
    batch(group, patches)

    group.add(guardrailMesh(route, start, end, barrier, rail))

    // Use the global dash cadence through section boundaries. A sharp
    // bend receives a continuous centerline through its restricted view.
    const centreline = []
    for (let s = Math.floor(start / 6) * 6; s < end; s += 6) {
      const a = Math.max(start, s)
      const b = Math.min(s + (Math.abs(route.sample(s).curvature) > 0.012 ? 6 : 2), end)
      if (b <= a) continue
      centreline.push(strip(route, a, b, s => -0.075 + stripeWander(s) * 0.5,
        s => 0.075 - stripeWander(s) * 0.5, 0.018, 0.018, yellowPaint, 1.5))
    }
    batch(group, centreline)
  }

  // A small, non-drivable gravel apron grounds the road's start and its
  // collision boundary without extending the measured 3 km alignment.
  group.add(strip(route, -8, 0, s => -5.25 - s * 0.12, s => 5.1 + s * 0.12,
    -0.008, -0.008, shoulder, 1, 12))

  const weepHoles: { s: number; offset: number; height: number }[] = []
  // Short uphill masonry retaining walls break up the cut faces. Dark
  // courses at the base suggest run-off and accumulated organic staining.
  for (const [start, end, height] of [[435, 525, 1.1], [1280, 1360, 1.4], [2300, 2430, 1.2]]) {
    const wall = strip(route, start, end, -6.3, -6.3, -0.38, height, masonry, 2, 4,
      (s, _offset, fraction) => 0.47 + 0.5 * Math.pow(fraction, 0.65) + 0.08 * Math.sin(s * 1.87))
    const uv = wall.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), i % 5 / 4 * (height + 0.38) / 3.5)
    uv.needsUpdate = true
    wall.castShadow = true
    group.add(wall)
    group.add(strip(route, start, end, -6.48, -6.18, height, height, concrete))
    for (let s = start + 1.7; s < end - 1; s += 3.6) {
      weepHoles.push({ s, offset: -6.275, height: 0.22 + 0.035 * Math.sin(s) })
    }
  }

  const postGeometry = new THREE.BoxGeometry(0.135, 1.07, 0.13)
  const postBracket = new THREE.BoxGeometry(0.23, 0.19, 0.18).translate(-0.075, 0.33, 0)
  const bolt = new THREE.CylinderGeometry(0.027, 0.027, 0.034, 6)
    .rotateZ(Math.PI / 2).translate(-0.17, 0.32, 0)
  const guardrailPost = mergeGeometries([postGeometry, postBracket, bolt])!
  postBracket.dispose()
  bolt.dispose()
  const markerGeometry = new THREE.BoxGeometry(0.19, 0.78, 0.19)
  const capGeometry = new THREE.BoxGeometry(0.195, 0.12, 0.195)
  const blockGeometry = new THREE.BoxGeometry(0.48, 0.65, 2.1)
  const dummy = new THREE.Object3D()
  function instances(geometry: THREE.BufferGeometry, material: THREE.Material, items: { s: number; offset: number; height: number }[]) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length)
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      dummy.position.copy(route.at(item.s, item.offset))
      dummy.position.y += item.height
      dummy.rotation.set(0, route.sample(item.s).heading, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  const weepGeometry = new THREE.CircleGeometry(0.057, 9).rotateY(Math.PI / 2)
  const dampOpening = new THREE.MeshStandardMaterial({ color: 0x2f332b, roughness: 1, side: THREE.DoubleSide })
  instances(weepGeometry, dampOpening, weepHoles)
  for (let start = 0; start < route.length; start += 250) {
    const posts = [], markers = [], caps = [], blocks = []
    for (let s = start + 2; s < Math.min(start + 250, route.length); s += 4) {
      posts.push({ s, offset: barrier(s) + 0.06, height: 0.28 })
    }
    if (start + 250 >= route.length) {
      posts.push({ s: route.length, offset: barrier(route.length) + 0.06, height: 0.28 })
    }
    for (let s = start + 8; s < Math.min(start + 250, route.length); s += 23) {
      for (const offset of [-5.2, edge(s) + 1.13]) {
        const base = offset > 0 ? 0.20 : 0.30
        markers.push({ s, offset, height: base })
        caps.push({ s, offset, height: base + 0.41 })
      }
    }
    if (start === 1750 || start === 2000) {
      for (let s = start + 10; s < start + 80; s += 2.25) {
        blocks.push({ s, offset: -5.28, height: 0.22 })
      }
    }
    instances(guardrailPost, metal, posts)
    instances(markerGeometry, white, markers)
    instances(capGeometry, red, caps)
    if (blocks.length) instances(blockGeometry, concrete, blocks)
  }

  const pole = new THREE.CylinderGeometry(0.045, 0.065, 2.4, 8)
  function addSign(s: number, kind: 'bend' | 'hairpin' | 'lookout' | 'start' | 'finish', offset = 5.2) {
    const p = route.sample(s)
    const position = route.at(s, offset)
    const sign = new THREE.Group()
    sign.position.set(position.x, Math.min(position.y - 0.12, route.terrainHeight(position.x, position.z)), position.z)
    sign.rotation.y = p.heading + Math.PI
    const stand = new THREE.Mesh(pole, metal)
    stand.position.y = 1.2
    const triangular = kind === 'bend' || kind === 'hairpin'
    const face = new THREE.Mesh(new THREE.PlaneGeometry(triangular ? 0.95 : 1.8, triangular ? 0.95 : 0.9),
      new THREE.MeshBasicMaterial({ map: signTexture(kind), transparent: triangular, alphaTest: 0.5, side: THREE.DoubleSide }))
    face.position.set(0, 2.05, 0.055)
    sign.add(stand, face)
    group.add(sign)
  }
  addSign(28, 'start')
  addSign(360, 'bend')
  addSign(782, 'bend')
  addSign(1440, 'bend')
  addSign(2065, 'hairpin')
  addSign(2660, 'lookout')
  addSign(2967, 'finish', 10.2)

  // Modest open-front refreshment stand on the uphill shoulder.
  const stall = new THREE.Group()
  const site = route.at(2902, -8.5)
  site.y = route.terrainHeight(site.x, site.z) + 0.14
  stall.position.copy(site)
  stall.rotation.y = route.sample(2902).heading + Math.PI / 2
  const wood = new THREE.MeshStandardMaterial({ color: 0x81563d, roughness: 1 })
  const roof = new THREE.MeshStandardMaterial({ color: 0x774b35, roughness: 0.86 })
  const wall = new THREE.MeshStandardMaterial({ color: 0xd4c5a4, roughness: 1 })
  function box(w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    stall.add(mesh)
    return mesh
  }
  box(3.7, 0.35, 2.6, 0, 0.04, 0, concrete)
  box(3.3, 2.35, 0.16, 0, 1.35, -1.05, wall)
  box(0.13, 2.3, 2.0, -1.59, 1.32, 0, wall)
  box(0.13, 2.3, 2.0, 1.59, 1.32, 0, wall)
  for (const x of [-1.62, 1.62]) box(0.14, 2.47, 0.14, x, 1.38, 1.1, wood)
  box(3.1, 0.9, 0.56, 0, 0.66, 0.72, wood)
  box(3.7, 0.15, 3.1, 0, 2.62, 0.06, roof).rotation.x = -0.10
  for (let x = -1.8; x <= 1.8; x += 0.18) {
    box(0.035, 0.065, 3.1, x, 2.70, 0.06, metal).rotation.x = -0.10
  }
  const stallSign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.6),
    new THREE.MeshBasicMaterial({ map: signTexture('stall'), side: THREE.DoubleSide }))
  stallSign.position.set(0, 2.29, 1.25)
  stall.add(stallSign)
  for (let i = 0; i < 3; i++) {
    box(0.38, 0.36, 0.38, -1.1 + i * 1.1, 0.34, 1.72, i === 1 ? red : wood)
  }
  group.add(stall)

  // Low safety railing along the end of the lookout preserves the panorama.
  const endPoint = route.sample(route.length)
  const endWidth = barrier(route.length) + 4.8
  const end = new THREE.Mesh(new THREE.BoxGeometry(endWidth, 0.28, 0.32), concrete)
  end.position.copy(route.at(route.length, barrier(route.length) - endWidth / 2))
  end.position.y += 0.09
  end.rotation.y = endPoint.heading
  group.add(end)
  const endRail = new THREE.Mesh(new THREE.BoxGeometry(endWidth, 0.22, 0.13), metal)
  endRail.position.copy(end.position)
  endRail.position.y += 0.58
  endRail.rotation.y = endPoint.heading
  group.add(endRail)
  for (let offset = -4; offset <= 10; offset += 2) {
    const support = new THREE.Mesh(postGeometry, metal)
    support.position.copy(route.at(route.length, offset))
    support.position.y += 0.33
    support.rotation.y = endPoint.heading
    group.add(support)
  }
  const parkingLines = []
  for (let s = 2910; s < 2980; s += 6.5) {
    parkingLines.push(strip(route, s, s + 0.13, 4.6, 8.7, 0.018, 0.018, whitePaint, 1))
  }
  batch(group, parkingLines)
  return group
}
