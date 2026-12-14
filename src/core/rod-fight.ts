import { rodPredator } from '../data/big-catches';
import { SPECIES } from './fish';
import type { RodState } from './types';
import { clamp } from './world';

// Beat frequency, run period, acceleration, lateral sweep, leap height and strength.
type Pattern = [number, number, number, number, number, number];
const patterns: Record<string, Pattern> = {
  sardinha: [25, 1.54, 3, 0.62, 0.81, 0.12],
  donzela: [31, 1.16, 6, 0.92, 0.64, 0.14],
  corcoroca: [18, 2.22, 2, 0.46, 0.4, 0.23],
  linguado: [14, 2.74, 5, 0.84, 0.08, 0.36],
  salema: [20, 1.91, 2, 0.93, 0.52, 0.28],
  trilha: [23, 1.73, 4, 0.72, 0.87, 0.3],
  'peixe-cofre': [13, 2.52, 6, 0.36, 0.21, 0.38],
  'peixe-fita': [16, 2.18, 2, 1, 0.69, 0.42],
  eel: [21, 1.94, 3, 1, 0.18, 0.6],
  'barracuda-ghost': [24, 1.53, 7, 0.84, 1, 0.72],
  shark: [12, 2.85, 2, 0.98, 0.55, 0.85],
};

export function emptyFight() {
  return { pull: 0, run: 0, side: 0, jump: 0, beat: 0, power: 0, size: 0, length: 0, giant: false };
}

export function rodFight(rod: RodState, out = emptyFight()) {
  const id = rod.speciesId ?? 'sardinha';
  const predator = rodPredator(id);
  const fish = predator ?? SPECIES[id] ?? SPECIES.sardinha;
  const [frequency, period, burst, sweep, leap, strength] = patterns[id] ?? patterns.sardinha;
  const size = rod.sizeFactor ?? 0.5;
  const t = rod.timer;
  const phase = (t * 2 * Math.PI) / (period * (0.87 + 0.26 * size));
  const wave = phase + 0.32 * Math.sin(phase * 0.61 + size * 4);
  const run = Math.pow(0.5 + 0.5 * Math.sin(wave), burst);
  const turn = Math.sin(phase * 0.67 + size * 2.7);
  const flick = Math.sin(wave * 2.2 + turn);
  out.giant = !!predator;
  out.length = Math.round(fish.size[0] + (fish.size[1] - fish.size[0]) * size);
  out.power = Math.min(1, strength + 0.19 * size);
  out.size = size;
  out.run = run;
  out.pull = clamp(1.34 * run - 0.34 + 0.24 * flick + 0.18 * turn, -1, 1);
  out.beat = frequency * t * (1.12 - 0.29 * size) + 2.4 * Math.sin(wave);
  out.side = sweep * (0.75 * turn + 0.25 * flick);
  const arc = (Math.sin(wave - 0.37) - 0.45) / 0.55;
  out.jump = leap * Math.max(0, arc) * (0.76 + 0.24 * size);
  return out;
}
