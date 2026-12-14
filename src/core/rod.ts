import { emptyFight, rodFight } from './rod-fight';
import { text } from '../data/game-text';
import type { ExpeditionState, GameEvent, RodState } from './types';
import { clamp } from './world';

const motion = emptyFight();
export function biteWindow(rod: RodState) {
  const fight = rodFight(rod, motion);
  return (fight.giant ? 1.86 : 2.55) - 0.54 * fight.power;
}
export const PERFECT_SHARE = 0.36;

export const newRod = (): RodState => ({
  phase: 'idle',
  timer: 0,
  tension: 0.26,
  progress: 0,
  targetMin: 0.32,
  targetMax: 0.72,
  sizeFactor: 0.5,
  slackTime: 0,
  speciesId: null,
  result: null,
});

export function tensionZone(rod: RodState) {
  if (rod.tension > rod.targetMax) return 'high';
  if (rod.tension < rod.targetMin) return 'low';
  const center = (rod.targetMin + rod.targetMax) / 2;
  return Math.abs(rod.tension - center) <= ((rod.targetMax - rod.targetMin) * PERFECT_SHARE) / 2
    ? 'perfect'
    : 'safe';
}

export function rodTick(
  expedition: ExpeditionState,
  dt: number,
  reel: boolean,
  emit: (event: GameEvent) => void,
  tier = 1,
): 'landed' | undefined {
  const rod = expedition.rod;
  if (rod.phase === 'waiting') {
    rod.timer -= dt;
    if (rod.timer <= 0) {
      rod.phase = 'bite';
      rod.timer = biteWindow(rod);
      emit({ type: 'bite', message: text.rodBite });
    }
  } else if (rod.phase === 'bite') {
    rod.timer -= dt;
    if (rod.timer <= 0) lose(rod, emit, text.rodBaitStolen);
  } else if (rod.phase === 'reeling') {
    rod.timer += dt;
    const { power, pull, side, giant, run } = rodFight(rod, motion);
    const brake = (tier - 1) / 4;
    const force = pull * (0.23 + 0.29 * power) * (1 - 0.22 * brake);
    const rate = reel ? 0.42 + power * 0.1 : -0.49 - power * 0.13;
    rod.tension = clamp(rod.tension + (rate + force) * dt, 0, 1);
    // Ease into the first run, then steer against the fish with short taps.
    const blend = clamp((rod.timer - 0.35) / 0.65, 0, 1);
    const center =
      0.52 +
      0.11 * Math.sin(rod.timer * 2.1) +
      blend * (side * 0.12 - pull * (0.065 + 0.068 * power));
    const radius =
      0.2 + blend * (0.026 * brake - 0.078 * power - 0.034 * run - (giant ? 0.025 : 0.018));
    const aim = clamp(center, radius + 0.07, 0.965 - radius);
    rod.targetMin = aim - radius;
    rod.targetMax = aim + radius;
    const zone = tensionZone(rod);
    const speed = (giant ? 0.125 : 0.245) * (1 - 0.34 * power) * (1 + 0.16 * brake);
    let progress = -(giant ? 0.048 : 0.021) * (1 + run);
    if (zone === 'safe') progress = speed * (reel ? 1 : 0.18);
    if (zone === 'perfect') progress = speed * (reel ? 1.55 : 0.39);
    rod.slackTime = rod.tension < 0.065 ? (rod.slackTime ?? 0) + dt : 0;
    rod.progress = clamp(rod.progress + progress * dt, 0, 1);
    if (rod.tension >= 0.98) lose(rod, emit, text.rodLineBroken);
    else if (rod.slackTime >= (giant ? 0.42 : 0.65)) lose(rod, emit, text.rodSlack);
    else if (rod.progress >= 1) return 'landed';
    else if (rod.timer > (giant ? 55 : 35)) lose(rod, emit, text.rodTimeout);
  }
}

export function lose(rod: RodState, emit: (event: GameEvent) => void, message: string) {
  rod.phase = 'lost';
  rod.speciesId = null;
  emit({ type: 'lost', message });
}
