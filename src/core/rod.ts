import { text } from '../data/game-text';
import type { ExpeditionState, GameEvent, RodState } from './types';
import { clamp } from './world';

export const newRod = (): RodState => ({
  phase: 'idle',
  timer: 0,
  tension: 0.26,
  progress: 0,
  targetMin: 0.32,
  targetMax: 0.72,
  speciesId: null,
  result: null,
});

export function rodTick(
  expedition: ExpeditionState,
  dt: number,
  reel: boolean,
  emit: (event: GameEvent) => void,
): 'landed' | undefined {
  const rod = expedition.rod;
  if (rod.phase === 'waiting') {
    rod.timer -= dt;
    if (rod.timer <= 0) {
      rod.phase = 'bite';
      rod.timer = 2.55;
      emit({ type: 'bite', message: text.rodBite });
    }
  } else if (rod.phase === 'bite') {
    rod.timer -= dt;
    if (rod.timer <= 0) lose(rod, emit, text.rodBaitStolen);
  } else if (rod.phase === 'reeling') {
    rod.timer += dt;
    const struggle = 0.12 * Math.sin(rod.timer * 3.6) + 0.08 * Math.cos(rod.timer * 6.1);
    rod.tension = clamp(rod.tension + (reel ? 0.36 + struggle : -0.43 + struggle) * dt, 0, 1);
    const safe = rod.tension >= rod.targetMin && rod.tension <= rod.targetMax;
    const progress = safe ? (reel ? 0.5 : 0.1) : reel ? 0.11 : -0.07;
    rod.progress = clamp(rod.progress + progress * dt, 0, 1);
    if (rod.tension >= 0.98) lose(rod, emit, text.rodLineBroken);
    else if (rod.progress >= 1) return 'landed';
    else if (rod.timer > 30) lose(rod, emit, text.rodSlack);
  }
}

export function lose(rod: RodState, emit: (event: GameEvent) => void, message: string) {
  rod.phase = 'lost';
  rod.speciesId = null;
  emit({ type: 'lost', message });
}
