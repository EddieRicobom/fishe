import { expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { newRod } from '../src/core/rod';
import { rodFight } from '../src/core/rod-fight';
import { decodeSave, SAVE_VERSION } from '../src/core/save';
import { rodPredators } from '../src/data/big-catches';
import { species } from '../src/data/species';

function setup(tier = 1) {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
  const game = new Game(storage, 37);
  game.state.equipment.rod = tier;
  game.startExpedition();
  return { game, storage, exp: game.state.expedition! };
}

function hook(game: Game) {
  expect(game.rodAction().ok).toBe(true);
  const rod = game.state.expedition!.rod;
  for (let i = 0; i < 50 && rod.phase === 'waiting'; i++) game.tick(0.1);
  expect(rod.phase).toBe('bite');
  game.rodAction();
  expect(rod.phase).toBe('reeling');
  return rod;
}

it('migra uma partida v3 sem perder a fisgada ou os upgrades', () => {
  const { game } = setup();
  const rod = hook(game);
  const data = JSON.parse(JSON.stringify(game.state));
  data.version = 3;
  delete data.equipment.rod;
  delete data.expedition.rod.sizeFactor;
  delete data.expedition.rod.slackTime;
  data.equipment.net = 4;
  const loaded = decodeSave(JSON.stringify(data))!;
  expect(loaded.version).toBe(SAVE_VERSION);
  expect(loaded.equipment).toMatchObject({ rod: 1, net: 4 });
  expect(loaded.expedition!.rod).toMatchObject({
    speciesId: rod.speciesId,
    phase: 'reeling',
    sizeFactor: 0.5,
    slackTime: 0,
  });
});

it('varia a luta de cada espécie fisgável e dá mais força aos exemplares maiores', () => {
  const coastal = species.filter((f) => f.biome === 0 && f.depth[0] <= 8 && f.rarity <= 2);
  const profiles = [...coastal, ...rodPredators].map((f) => {
    const sample = (sizeFactor: number) =>
      rodFight({ ...newRod(), timer: 1.28, speciesId: f.id, sizeFactor });
    expect(sample(1).length).toBe(f.size[1]);
    expect(sample(0).length).toBe(f.size[0]);
    expect(sample(1).power).toBeGreaterThan(sample(0).power);
    expect(sample(0).pull).not.toBe(sample(1).pull);
    return sample(0.5).pull;
  });
  expect(new Set(profiles).size).toBe(profiles.length);
});

it.each(rodPredators)(
  'exige a vara certa, preserva $id no save e compartilha a boia com a rede',
  (predator) => {
    const { game, exp, storage } = setup(predator.tier - 1);
    for (let i = 1; i < predator.tier; i++) game.cycleRodTarget();
    expect(exp.rod.targetId).toBeUndefined();
    game.state.equipment.rod = predator.tier;
    for (let i = 1; i < predator.tier; i++) game.cycleRodTarget();
    expect(exp.rod.targetId).toBe(predator.id);
    const rod = hook(game);
    expect(game.cycleRodTarget().ok).toBe(false);
    const size = rodFight(rod).length;
    game.tick(0.2, { reel: true });
    game.save();
    const resumed = new Game(storage);
    const trip = resumed.state.expedition!;
    expect(trip.rod).toEqual(rod);
    for (let i = 0; i < 440 && trip.rod.phase === 'reeling'; i++) {
      const r = trip.rod;
      resumed.tick(0.125, { reel: r.tension < (r.targetMin + r.targetMax) / 2 });
    }
    expect(trip.rod.phase).toBe('landed');
    expect(trip.haul[0]).toMatchObject({ method: 'rod', speciesId: predator.id, length: size });
    expect(trip.rod.timer).toBeGreaterThan(8);
    expect(resumed.stats().haulWeight).toBe(0);
    expect(resumed.cycleRodTarget().ok).toBe(false);
    resumed.state.equipment.net = 5;
    resumed.startDive();
    expect(trip.fish.length).toBeGreaterThan(0);
    expect(resumed.giantHint(trip.predators[0])).toContain('ocupado');
    resumed.surface();
    resumed.returnToHub();
    expect(new Game(storage).state.inventory[0].speciesId).toBe(predator.id);
  },
);

it('permite comprar a vara na oficina e pune deixar a linha frouxa', () => {
  const { game } = setup();
  game.returnToHub();
  game.state.coins = 100;
  expect(game.buyEquipment('rod').ok).toBe(true);
  expect(game.state.equipment.rod).toBe(2);
  expect(game.state.coins).toBe(20);
  game.startExpedition();
  game.cycleRodTarget();
  const rod = hook(game);
  for (let i = 0; i < 40; i++) game.tick(0.1);
  expect(rod.phase).toBe('lost');
  expect(rod.targetId).toBe('eel');
  expect(game.rodAction().ok).toBe(true);
});
