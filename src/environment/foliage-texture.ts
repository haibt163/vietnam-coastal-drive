import * as THREE from 'three';

export const atlasTile = {
  plain: 0, bark: 1, broad: 2, broad2: 3, fine: 4, compound: 5,
  fern: 6, grass: 7, banana: 8, broadFar: 9, tallFar: 10, shrubFar: 11,
  frond: 12, leaf: 13, dense: 14, grass2: 15,
} as const;

const CELL = 512;
const SIZE = CELL * 4;
const PADDING = 8;

/** Locally bundled atlas of photographic leaf scans, bark and baked cutouts. */
export function foliageAtlas() {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([70, 120, 55, 255]), 1, 1);
    fallback.colorSpace = THREE.SRGBColorSpace;
    fallback.needsUpdate = true;
    return fallback;
  }
  const base = import.meta.env?.BASE_URL ?? '/';
  const texture = new THREE.TextureLoader().load(base + 'foliage/tropical-atlas.webp');
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 2;
  return texture;
}

export function mapAtlasUV(u: number, v: number, cell: number) {
  const span = CELL - PADDING * 2;
  return [
    ((cell % 4) * CELL + PADDING + THREE.MathUtils.clamp(u, 0, 1) * span) / SIZE,
    1 - ((Math.floor(cell / 4) + 1) * CELL - PADDING - THREE.MathUtils.clamp(v, 0, 1) * span) / SIZE,
  ];
}
