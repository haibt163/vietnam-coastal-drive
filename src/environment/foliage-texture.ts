import * as THREE from 'three';
import { noise, seededRandom } from './terrain';

export const atlasTile = { plain: 0, canopy: 1, leaves: 2, bark: 3 } as const;
const CELL = 256;
const SIZE = CELL * 2;

/** Four original raster tiles: white, closed canopy, leaf silhouettes and bark. */
export function foliageAtlas() {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const random = seededRandom(917);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const cell = (x >= CELL ? 1 : 0) + (y >= CELL ? 2 : 0);
      const localX = x % CELL;
      const localY = y % CELL;
      let tone = 255;
      if (cell === atlasTile.canopy) tone = 135 + 47 * noise(localX / 17, localY / 17);
      if (cell === atlasTile.bark) {
        tone = 178 + 50 * noise(localX / 3, localY / 47) + 13 * noise(localX * 0.6, localY / 8);
      }
      data.set([tone, tone, tone, cell === atlasTile.leaves ? 0 : 255], i);
    }
  }

  function paintLeaf(cell: number, cx: number, cy: number, length: number, width: number, angle: number, tone: number) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ox = (cell % 2) * CELL;
    const oy = Math.floor(cell / 2) * CELL;
    const reach = Math.ceil(length + width + 1);
    for (let y = Math.max(3, Math.floor(cy - reach)); y <= Math.min(CELL - 4, cy + reach); y++) {
      for (let x = Math.max(3, Math.floor(cx - reach)); x <= Math.min(CELL - 4, cx + reach); x++) {
        const dx = x - cx;
        const dy = y - cy;
        const u = (dx * cos + dy * sin) / length;
        if (Math.abs(u) > 1) continue;
        const v = (-dx * sin + dy * cos) / width;
        const spread = Math.pow(1 - Math.abs(u), 0.65);
        const coverage = THREE.MathUtils.clamp((spread - Math.abs(v)) * width * 1.7, 0, 1);
        if (coverage <= 0) continue;
        const vein = Math.max(0, 1 - Math.abs(v) * 16) * 16;
        const shade = THREE.MathUtils.clamp(tone + v * 13 - Math.abs(u) * 11 + vein, 0, 255);
        const i = ((y + oy) * SIZE + x + ox) * 4;
        data[i] = THREE.MathUtils.lerp(data[i], shade * 0.98, coverage);
        data[i + 1] = THREE.MathUtils.lerp(data[i + 1], shade, coverage);
        data[i + 2] = THREE.MathUtils.lerp(data[i + 2], shade * 0.96, coverage);
        data[i + 3] = Math.max(data[i + 3], coverage * 255);
      }
    }
  }

  for (let i = 0; i < 850; i++) {
    paintLeaf(atlasTile.canopy, random() * CELL, random() * CELL, 5 + random() * 11, 2.1 + random() * 5.4, random() * 6.28, 164 + random() * 86);
  }
  // Overlapping small lobes of irregular foliage form a very different outline
  // from a solid spherical mesh, while using only a handful of crossed cards.
  for (let i = 0; i < 330; i++) {
    const lobe = i % 7;
    const angle = lobe * 2.399963;
    const radius = lobe === 0 ? 0 : 60 + (lobe % 3) * 12;
    const t = random() * 6.28;
    const r = Math.sqrt(random()) * 37;
    const x = CELL / 2 + Math.cos(angle) * radius + Math.cos(t) * r;
    const y = CELL / 2 + Math.sin(angle) * radius + Math.sin(t) * r;
    paintLeaf(atlasTile.leaves, x, y, 6 + random() * 14, 2.5 + random() * 5.5, random() * 6.28, 185 + random() * 70);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

export function mapAtlasUV(u: number, v: number, cell: number) {
  const padding = 4;
  const span = CELL - padding * 2;
  return [
    ((cell % 2) * CELL + padding + THREE.MathUtils.clamp(u, 0, 1) * span) / SIZE,
    (Math.floor(cell / 2) * CELL + padding + THREE.MathUtils.clamp(v, 0, 1) * span) / SIZE,
  ];
}
