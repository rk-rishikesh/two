/**
 * Art direction for the seed Spirits. Identity (hair, wardrobe, face, palette) is fixed per Spirit;
 * each shot only moves the camera, the light and the weather.
 */

type Rgb = [number, number, number]
type Vec3 = [number, number, number]

export type Identity = {
  hair: number
  wear: number
  place: number
  key: Rgb
  rim: Rgb
  fill: Rgb
  skin: Rgb
  hairCol: Rgb
  cloth: Rgb
  /** jaw width, lip fullness, brow weight */
  face: Vec3
  wind?: number
}

export type Shot = {
  /** Spirit head: yaw, pitch, roll */
  head: Vec3
  /** Camera: yaw, pitch, distance */
  cam: Vec3
  pan?: [number, number]
  keyDir: Vec3
  rimDir: Vec3
  keyI?: number
  rimI?: number
  /** 0 is closed. Only unlocked snaps look back at you. */
  eyes?: number
  seed: number
  rain?: number
  flash?: number
  swap?: boolean
}

const hex = (h: string): Rgb => {
  const n = parseInt(h.slice(1), 16)
  // sRGB to linear, because the shader lights in linear space.
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.pow(c / 255, 2.2)) as Rgb
}

export const identities: Record<string, Identity> = {
  jonah: {
    hair: 3, wear: 4, place: 0,
    key: hex('#ffb53d'), rim: hex('#ff6b4a'), fill: hex('#4a2c12'),
    skin: hex('#d8a987'), hairCol: hex('#14110f'), cloth: hex('#8a6420'),
    face: [1.05, 0.96, 1.15],
  },
  noor: {
    hair: 5, wear: 0, place: 0,
    key: hex('#ffe0a0'), rim: hex('#3ddc84'), fill: hex('#1d4030'),
    skin: hex('#b98563'), hairCol: hex('#1c1210'), cloth: hex('#1c5a3a'),
    face: [0.96, 1.04, 1.05],
  },
  walt: {
    hair: 1, wear: 1, place: 0,
    key: hex('#ffc98a'), rim: hex('#7fb2ff'), fill: hex('#1b2d4a'),
    skin: hex('#6a4330'), hairCol: hex('#8d8d92'), cloth: hex('#22304a'),
    face: [1.12, 1.00, 1.25],
  },
  bee: {
    hair: 4, wear: 5, place: 1,
    key: hex('#ffd9a8'), rim: hex('#8fd46a'), fill: hex('#29401f'),
    skin: hex('#e8bfa4'), hairCol: hex('#8a3d1c'), cloth: hex('#4c6a34'),
    face: [1.00, 1.00, 0.95],
  },
  selene: {
    hair: 2, wear: 2, place: 1,
    key: hex('#4fd8c8'), rim: hex('#c9a7ff'), fill: hex('#123c44'),
    skin: hex('#ddb091'), hairCol: hex('#5b5864'), cloth: hex('#0d3b40'),
    face: [0.96, 1.02, 0.92],
  },
  omar: {
    hair: 1, wear: 3, place: 1,
    key: hex('#e8b75a'), rim: hex('#e2606b'), fill: hex('#4a1f2a'),
    skin: hex('#9a6a48'), hairCol: hex('#17110e'), cloth: hex('#3a1426'),
    face: [1.08, 0.98, 1.30],
  },
  juno: {
    hair: 0, wear: 0, place: 2,
    key: hex('#ffb27a'), rim: hex('#6aa8ff'), fill: hex('#16305f'),
    skin: hex('#5c3a2a'), hairCol: hex('#0f0d10'), cloth: hex('#1b2c50'),
    face: [0.98, 1.10, 1.00],
  },
  wren: {
    hair: 5, wear: 5, place: 2,
    key: hex('#b79bff'), rim: hex('#6fe0ff'), fill: hex('#2a2360'),
    skin: hex('#e6cbbb'), hairCol: hex('#b9bcc8'), cloth: hex('#4a4a5c'),
    face: [0.98, 0.94, 0.85],
  },
}

/** Shared shot list. `teaser` and `story` are public; the rest are private media. */
export const shots: Record<string, Shot> = {
  teaser: { head: [0.42, 0.05, 0.05], cam: [0.10, 0.02, 7.4], pan: [0.02, -0.52], keyDir: [-0.75, 0.55, 0.75], rimDir: [0.9, 0.35, -0.75], seed: 1.3, rain: 0.5 },
  story: { head: [-0.95, 0.02, -0.04], cam: [-0.16, -0.04, 8.4], pan: [0.06, -0.66], keyDir: [-0.5, 0.35, -0.55], rimDir: [0.85, 0.5, 0.35], rimI: 1.9, keyI: 2.3, seed: 4.1, rain: 0.8 },
  'pool-1': { head: [0.62, -0.10, 0.10], cam: [0.25, 0.10, 6.6], pan: [0.02, -0.40], keyDir: [0.85, 0.35, 0.65], rimDir: [-0.9, 0.55, -0.55], seed: 12.4, rain: 0.9 },
  'pool-2': { head: [-0.48, 0.10, -0.12], cam: [-0.30, -0.08, 6.0], pan: [-0.04, -0.28], keyDir: [-0.9, 0.05, 0.55], rimDir: [0.8, 0.6, -0.5], eyes: 0.55, swap: true, seed: 15.8 },
  'pool-3': { head: [-0.30, 0.14, 0.10], cam: [0.14, 0.16, 6.7], pan: [0.02, -0.42], keyDir: [-0.60, 0.30, 0.90], rimDir: [0.55, 0.75, -0.80], keyI: 1.7, rimI: 3.6, seed: 18.6 },
  'pool-4': { head: [0.18, 0.02, 0.03], cam: [0.06, 0.02, 9.4], pan: [0.0, -0.80], keyDir: [-0.65, 0.45, 0.80], rimDir: [0.90, 0.45, -0.60], seed: 21.7 },
}

/** Per-Spirit tweaks where the shared shot does not suit the wardrobe or the place. */
export const overrides: Record<string, Partial<Record<string, Partial<Shot>>>> = {
  ...Object.fromEntries(Object.keys(identities).map((slug) => [slug, Object.fromEntries(Object.keys(shots).map((s) => [s, { rain: 0 }]))])),
}
