import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/game';
import { species } from '../src/data/species';
import { makePredators, updatePredators } from '../src/core/predator';
import { BIOME_DEPTHS } from '../src/core/world';
describe('ecossistema profundo', () => {
  it('mantém 81 identidades distintas e doze anomalias nos cinco biomas', () => {
    expect(new Set(species.map((f) => f.id)).size).toBe(81);
    expect(new Set(species.map((f) => f.name)).size).toBe(81);
    expect(new Set(species.map((f) => JSON.stringify(f.visual))).size).toBe(81);
    const anomalies = species.filter((f) => f.special);
    expect(anomalies).toHaveLength(12);
    expect(new Set(anomalies.map((f) => f.biome)).size).toBe(5);
    expect(new Set(species.map((f) => f.behavior)).size).toBeGreaterThanOrEqual(11);
    for (const f of species.filter((f) => f.biome >= 2)) {
      expect(f.depth[0]).toBeGreaterThanOrEqual(BIOME_DEPTHS[f.biome]);
      expect(f.depth[1]).toBeLessThanOrEqual(BIOME_DEPTHS[f.biome + 1] ?? 100);
    }
  });
  it('a barracuda avisa, dispara em linha reta e desiste quando distraída', () => {
    const game = new Game(undefined, 17);
    game.startExpedition();
    const e = game.state.expedition!;
    const a = makePredators(100).find((f) => f.kind === 'stalker')!;
    expect(makePredators(43.7).some((f) => f.kind === 'stalker')).toBe(false);
    e.predators = [a];
    e.player.position = { x: 0, y: -52, z: 0 };
    a.position = { x: 0, y: -52, z: -5 };
    a.home = { ...a.position };
    const events: string[] = [];
    function step() {
      updatePredators(e, 1 / 60, 100, (event) => events.push(event.type));
    }
    for (let i = 0; i < 180 && a.phase !== 'chase'; i++) step();
    expect(events).toEqual(['warning']);
    expect(a.phase).toBe('chase');
    const yaw = a.yaw;
    e.player.position.x = 3;
    step();
    expect(a.yaw).toBe(yaw);
    e.distraction = { position: { ...a.position }, time: 2 };
    step();
    expect(a.phase).toBe('retreat');
  });
});
