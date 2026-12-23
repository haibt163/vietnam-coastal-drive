import * as THREE from 'three'
import { Route } from './route'

type Edge = number | ((s: number) => number)
const value = (edge: Edge, s: number) => typeof edge === 'number' ? edge : edge(s)

function grainTexture(base = 89, amplitude = 27) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  let seed = 73913
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  const image = ctx.createImageData(256, 256)
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4
      const noise = (random() - 0.5) * amplitude
      const tone = base + noise
      image.data[i] = tone + 4
      image.data[i + 1] = tone + 3
      image.data[i + 2] = tone
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

function masonryTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#706e61'
  ctx.fillRect(0, 0, 256, 256)
  let seed = 187
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  for (let row = 0; row < 5; row++) {
    let x = -24 - (row % 2) * 24
    while (x < 256) {
      const w = 39 + random() * 46
      const tone = Math.round(126 + random() * 39)
      ctx.fillStyle = `rgb(${tone + 6},${tone + 2},${tone - 6})`
      ctx.fillRect(x + 2, row * 52 + 2, w - 4, 48)
      x += w
    }
  }
  const image = ctx.getImageData(0, 0, 256, 256)
  for (let i = 0; i < image.data.length; i += 4) {
    const noise = (random() - 0.5) * 24
    image.data[i] += noise
    image.data[i + 1] += noise
    image.data[i + 2] += noise
  }
  ctx.putImageData(image, 0, 0)
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 2
  return map
}

function strip(route: Route, start: number, end: number, left: Edge, right: Edge,
  yLeft: number, yRight: number, material: THREE.Material, step = 2) {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = []
  const n = Math.max(1, Math.ceil((end - start) / step))
  for (let i = 0; i <= n; i++) {
    const s = start + (end - start) * i / n
    const a = route.at(s, value(left, s))
    const b = route.at(s, value(right, s))
    vertices.push(a.x, a.y + yLeft, a.z, b.x, b.y + yRight, b.z)
    uv.push(value(left, s) / 3.5, s / 3.5, value(right, s) / 3.5, s / 3.5)
    if (i < n) {
      const j = i * 2
      indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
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
  const texture = grainTexture()
  const asphalt = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.94, color: 0xe3e1dc })
  const shoulder = new THREE.MeshStandardMaterial({ map: grainTexture(175, 55), color: 0xb2a186, roughness: 1, side: THREE.DoubleSide })
  const concrete = new THREE.MeshStandardMaterial({ map: grainTexture(211, 24), color: 0xb9b5a9, roughness: 0.95, side: THREE.DoubleSide })
  const drainDark = new THREE.MeshStandardMaterial({ color: 0x79796e, roughness: 1 })
  const masonry = new THREE.MeshStandardMaterial({ map: masonryTexture(), roughness: 1, side: THREE.DoubleSide })
  const metal = new THREE.MeshStandardMaterial({ color: 0x9ca9a9, roughness: 0.56, metalness: 0.5, side: THREE.DoubleSide })
  const white = new THREE.MeshStandardMaterial({ color: 0xe6e6da, roughness: 0.91 })
  const yellow = new THREE.MeshStandardMaterial({ color: 0xe4b83f, roughness: 0.92 })
  const red = new THREE.MeshStandardMaterial({ color: 0x9e3a2a, roughness: 0.93 })
  const edge = (s: number) => route.rightEdge(s)
  const barrier = (s: number) => edge(s) + 0.9

  // Sections keep the long road and barriers independently frustum-cullable.
  for (let start = 0; start < route.length; start += 125) {
    const end = Math.min(start + 125, route.length)
    group.add(strip(route, start, end, -4, 0, 0, 0, asphalt))
    group.add(strip(route, start, end, 0, edge, 0, 0, asphalt))
    group.add(strip(route, start, end, -5.25, -4, -0.09, -0.008, shoulder))
    group.add(strip(route, start, end, edge, s => edge(s) + 1.1, -0.008, -0.13, shoulder))
    group.add(strip(route, start, end, s => edge(s) + 1.1, s => edge(s) + 1.1, -0.13, -0.43, shoulder))
    group.add(strip(route, start, end, -5.25, -5.55, -0.025, -0.08, concrete))
    group.add(strip(route, start, end, -5.55, -5.70, -0.075, -0.075, drainDark))
    group.add(strip(route, start, end, -5.70, -6.05, -0.08, 0.08, concrete))
    group.add(strip(route, start, end, -6.05, -6.05, 0.08, -0.43, concrete))
    group.add(strip(route, start, end, -3.83, -3.70, 0.015, 0.015, white))
    group.add(strip(route, start, end, 3.70, 3.83, 0.015, 0.015, white))
    // Galvanized roadside beam: three folded faces and a raised cap.
    group.add(strip(route, start, end, s => barrier(s) - 0.09, barrier, 0.49, 0.60, metal))
    group.add(strip(route, start, end, barrier, s => barrier(s) - 0.085, 0.60, 0.72, metal))
    group.add(strip(route, start, end, s => barrier(s) - 0.085, barrier, 0.72, 0.83, metal))
  }

  // Combine short centreline pieces into one mesh per 250 m.
  for (let start = 0; start < route.length; start += 250) {
    const positions: number[] = [], indices: number[] = []
    for (let s = start; s < Math.min(start + 250, route.length); s += 6) {
      const end = Math.min(s + (Math.abs(route.sample(s).curvature) > 0.012 ? 6 : 2), route.length, start + 250)
      const n = Math.ceil((end - s) / 1.5)
      const base = positions.length / 3
      for (let j = 0; j <= n; j++) {
        const p = s + (end - s) * j / n
        for (const offset of [-0.075, 0.075]) {
          const v = route.at(p, offset)
          positions.push(v.x, v.y + 0.018, v.z)
        }
        if (j < n) {
          const i = base + j * 2
          indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
        }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, yellow)
    mesh.receiveShadow = true
    group.add(mesh)
  }

  // Short uphill masonry retaining walls break up the cut faces.
  for (const [start, end, height] of [[435, 525, 1.1], [1280, 1360, 1.4], [2300, 2430, 1.2]]) {
    const wall = strip(route, start, end, -6.3, -6.3, -0.08, height, masonry)
    const uv = wall.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), i % 2 ? height / 1.8 : 0)
    uv.needsUpdate = true
    wall.castShadow = true
    group.add(wall)
    group.add(strip(route, start, end, -6.48, -6.18, height, height, concrete))
  }

  const postGeometry = new THREE.BoxGeometry(0.13, 0.93, 0.13)
  const markerGeometry = new THREE.BoxGeometry(0.19, 0.78, 0.19)
  const capGeometry = new THREE.BoxGeometry(0.195, 0.13, 0.195)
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
  for (let start = 0; start < route.length; start += 250) {
    const posts = [], markers = [], caps = [], blocks = []
    for (let s = start + 2; s < Math.min(start + 250, route.length); s += 4) {
      posts.push({ s, offset: barrier(s) + 0.06, height: 0.34 })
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
    instances(postGeometry, metal, posts)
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
  const end = new THREE.Mesh(new THREE.BoxGeometry(15, 0.28, 0.32), concrete)
  end.position.copy(route.at(route.length, 2.7))
  end.position.y += 0.09
  end.rotation.y = endPoint.heading
  group.add(end)
  const rail = new THREE.Mesh(new THREE.BoxGeometry(15, 0.22, 0.13), metal)
  rail.position.copy(end.position)
  rail.position.y += 0.58
  rail.rotation.y = endPoint.heading
  group.add(rail)
  for (let offset = -4; offset <= 10; offset += 2) {
    const support = new THREE.Mesh(postGeometry, metal)
    support.position.copy(route.at(route.length, offset))
    support.position.y += 0.33
    support.rotation.y = endPoint.heading
    group.add(support)
  }
  for (let s = 2910; s < 2980; s += 6.5) {
    group.add(strip(route, s, s + 0.13, 4.6, 8.7, 0.018, 0.018, white, 1))
  }
  return group
}
