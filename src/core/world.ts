import { text } from '../data/game-text';
import type { BiomeId, Vec3 } from './types';

export const DIVE_RADIUS = 42;
export const DEEP_DEPTH = 20;
export const KELP_DEPTH = 44;
export const VENTS_DEPTH = 62;
export const ABYSS_DEPTH = 80;
export const SEAFLOOR_DEPTH = 100;
export const BIOME_ORDER = [
  'reef',
  'twilight',
  'kelp',
  'vents',
  'abyss',
] as const satisfies readonly BiomeId[];
export const BIOME_DEPTHS = [0, DEEP_DEPTH, KELP_DEPTH, VENTS_DEPTH, ABYSS_DEPTH] as const;
export const DIVE_ENTRY: Vec3 = { x: 0, y: -1.7, z: 0 };
export const SHELTERS = [
  { name: text.reefKelp, position: { x: -6, y: -7, z: -12 }, radius: 2.6 },
  { name: text.reefCrevice, position: { x: 7, y: -13, z: -20 }, radius: 2.4 },
  { name: text.deepGarden, position: { x: -9, y: -28, z: -17 }, radius: 3.1 },
  { name: text.deepArch, position: { x: 9, y: -35, z: -10 }, radius: 2.8 },
];

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (v: Vec3, n: number): Vec3 => ({ x: v.x * n, y: v.y * n, z: v.z * n });
export const length = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
export const distance = (a: Vec3, b: Vec3) => length(sub(a, b));
export const normalize = (v: Vec3) => scale(v, 1 / (length(v) || 1));
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const vector = (): Vec3 => ({ x: 0, y: 0, z: 0 });
export const heading = (v: Vec3) => Math.atan2(-v.x, -v.z);
export const direction = (yaw: number, pitch: number): Vec3 => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});

export function keepInWater(v: Vec3, depth: number, radius = DIVE_RADIUS): Vec3 {
  const multiplier = Math.min(1, radius / (Math.hypot(v.x, v.z) || 1));
  return { x: v.x * multiplier, y: clamp(v.y, -depth, -0.25), z: v.z * multiplier };
}

export function biomeAt(depth: number): BiomeId {
  for (let i = BIOME_DEPTHS.length - 1; i > 0; i--) {
    if (depth >= BIOME_DEPTHS[i]) return BIOME_ORDER[i];
  }
  return 'reef';
}
export const isNight = (hour: number) => hour < 6 || hour >= 18;

export class Random {
  constructor(private seed: number) {}

  next(): number {
    this.seed = (this.seed + 0x6d2b79f5) >>> 0;
    let result = Math.imul(this.seed ^ (this.seed >>> 15), this.seed | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return mix(min, max, this.next());
  }
}
