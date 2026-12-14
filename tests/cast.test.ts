import { it, expect, vi } from 'vitest';
import { Vector3 } from 'three';
import { GearCast } from '../src/render/cast';

const diver = { hand: (v: Vector3) => v.set(0, 0, 0) };
const goal = new Vector3(0, 0, -5);

it.each(['net', 'harpoon'] as const)(
  'anima %s, confirma uma vez e libera o peixe antes da recarga',
  (tool) => {
    const cast = new GearCast(),
      drifts = { burst: vi.fn() };
    cast.start(tool, goal);
    cast.landed.push({ id: 'eel', size: 2.81, from: goal.clone() });
    let count = 0;
    for (let i = 0; i < 40; i++) {
      if (cast.tick(0.04, diver, drifts, false)) {
        count++;
        expect(cast.head.position.distanceTo(goal)).toBeLessThan(0.001);
      }
      if (i === 24 && tool === 'harpoon') expect(cast.root.visible).toBe(false);
    }
    expect(count).toBe(1);
    expect(cast.landed).toHaveLength(0);
    expect(cast.root.visible).toBe(false);
  },
);
it('movimento reduzido mantém o efeito no alvo, sem arrasto ou rastro', () => {
  const cast = new GearCast(),
    drifts = { burst: vi.fn() };
  cast.start('net', goal);
  for (let i = 0; i < 4; i++) {
    cast.tick(0.1, diver, drifts, true);
    expect(cast.head.position.distanceTo(goal)).toBeLessThan(0.001);
  }
  expect(drifts.burst).toHaveBeenCalledTimes(1);
  cast.tick(0.1, diver, drifts, true);
  expect(cast.root.visible).toBe(false);
});
