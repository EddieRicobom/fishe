import type { BiomeId, BossId, Vec3 } from '../core/types';
import type { FishVisual } from './species';

export interface BossDefinition {
  id: BossId;
  name: string;
  epithet: string;
  description: string;
  biome: BiomeId;
  depth: number;
  home: Vec3;
  health: number;
  detect: number;
  arena: number;
  circleSpeed: number;
  circleTime: number;
  windupTime: number;
  chargeSpeed: number;
  chargeTime: number;
  recoverTime: number;
  reach: number;
  damage: number;
  scale: number;
  reward: { coins: number; xp: number };
  visual: FishVisual;
}

export const BOSSES: Record<BossId, BossDefinition> = {
  'manta-sombria': {
    id: 'manta-sombria',
    name: 'Manta Sombria',
    epithet: 'Asa da penumbra',
    description:
      'Planador enorme que risca a encosta crepuscular. Depois da investida, abre as nadadeiras e expõe o ponto fraco.',
    biome: 'twilight',
    depth: 34,
    home: { x: 14, y: -34, z: 0 },
    health: 6,
    detect: 11,
    arena: 16,
    circleSpeed: 4.1,
    circleTime: 2.7,
    windupTime: 1.2,
    chargeSpeed: 10.4,
    chargeTime: 1.45,
    recoverTime: 2.9,
    reach: 1.9,
    damage: 26,
    scale: 5.8,
    reward: { coins: 180, xp: 60 },
    visual: {
      shape: 'ray',
      colors: ['#171f45', '#4b3f8c', '#b6c7f2', '#7cf5ff'],
      pattern: 'spots',
      height: 0.11,
      width: 0.42,
      tail: [0.06, 0.2],
      fins: [0.05, 0.28],
      swim: [0.085, 3.2],
      glow: 0.58,
    },
  },
  'serpente-fumegante': {
    id: 'serpente-fumegante',
    name: 'Serpente Fumegante',
    epithet: 'Corda de brasa',
    description:
      'Corpo longo e incandescente que ronda as chaminés. Encurta o bote quando a água ferve ao redor.',
    biome: 'vents',
    depth: 72,
    home: { x: -20, y: -72, z: -8 },
    health: 9,
    detect: 11,
    arena: 17,
    circleSpeed: 4.6,
    circleTime: 2.4,
    windupTime: 1.05,
    chargeSpeed: 11.6,
    chargeTime: 1.5,
    recoverTime: 2.65,
    reach: 2,
    damage: 30,
    scale: 6.4,
    reward: { coins: 300, xp: 95 },
    visual: {
      shape: 'eel',
      colors: ['#351713', '#9e3d21', '#ffd59b', '#ff7a2f'],
      pattern: 'rings',
      height: 0.145,
      width: 0.11,
      tail: [0.085, 0.02],
      fins: [0.095, 0.06],
      swim: [0.16, 4.1],
      glow: 0.74,
    },
  },
  'leviata-abissal': {
    id: 'leviata-abissal',
    name: 'Leviatã Abissal',
    epithet: 'Rei sem luz',
    description:
      'A silhueta que fecha o fundo da fossa. Aos 40% de vigor, acelera as investidas e encurta a recuperação.',
    biome: 'abyss',
    depth: 92,
    home: { x: 6, y: -92, z: 20 },
    health: 12,
    detect: 12,
    arena: 18,
    circleSpeed: 5,
    circleTime: 2.2,
    windupTime: 0.95,
    chargeSpeed: 13.2,
    chargeTime: 1.55,
    recoverTime: 2.4,
    reach: 2.1,
    damage: 36,
    scale: 7.4,
    reward: { coins: 480, xp: 140 },
    visual: {
      shape: 'shark',
      colors: ['#0d1635', '#2f4d8c', '#bfd9f4', '#63b6ff'],
      pattern: 'bands',
      height: 0.162,
      width: 0.147,
      tail: [0.225, 0.88],
      fins: [0.242, 0.252],
      swim: [0.086, 3.8],
      glow: 0.48,
    },
  },
};

export const BOSS_ORDER = Object.keys(BOSSES) as BossId[];
