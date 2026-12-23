export type Quality = 'low' | 'medium' | 'high'

export const qualitySettings = {
  low: { pixelRatio: 1, maxHeight: 720, shadows: false, shadowSize: 512, far: 4500 },
  medium: { pixelRatio: 1, maxHeight: 1080, shadows: true, shadowSize: 1024, far: 6500 },
  high: { pixelRatio: 1.5, maxHeight: 1440, shadows: true, shadowSize: 2048, far: 8000 },
} as const
