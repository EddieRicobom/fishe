import { describe, it, expect } from 'vitest';
import { Game } from '../src/core/game';
import { makeBosses } from '../src/core/boss';
import { makePredators } from '../src/core/predator';
import { giantOf, giants, guideText } from '../src/data/big-catches';
import { recipeMatches } from '../src/core/economy';
import { RECIPES } from '../src/data/progression';
import { species } from '../src/data/species';

function setup() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
  const game = new Game(storage, 42);
  game.startExpedition();
  game.startDive();
  const e = game.state.expedition!;
  e.fish = [];
  e.player.weapon = 'net';
  return { game, e, storage };
}
describe('boia de transporte', () => {
  it.each([
    ...makePredators(100).filter((a) => [1001, 1002, 1005].includes(a.id)),
    ...makeBosses(100),
  ])('registra e transporta o exemplar $id após a melhoria certa', (animal) => {
    const { game, e, storage } = setup();
    const info = giantOf(animal);
    const boss = 'bossId' in animal;
    e.predators = boss ? [] : [animal];
    e.bosses = boss ? [animal] : [];
    animal.position = { x: 0, y: e.player.position.y, z: -2.5 };
    game.state.equipment.net = info.tier - 1;
    expect(game.fire().ok).toBe(false);
    expect(e.player.cooldown).toBe(0);
    game.state.equipment.net = info.tier;
    expect(game.fire().ok).toBe(false);
    if ('bossId' in animal) animal.phase = 'recover';
    else animal.phase = 'retreat';
    expect(game.fire().ok).toBe(true);
    const restored = new Game(storage);
    const trip = restored.state.expedition!;
    expect(trip.haul[0]).toMatchObject({ speciesId: info.id, method: 'net' });
    expect(restored.stats().haulWeight).toBe(0);
    expect(restored.state.catalog[info.id].count).toBe(1);
    expect(restored.target()).toBeNull();
    expect(restored.surface().ok).toBe(true);
    restored.startDive();
    expect(restored.state.expedition!.fish).toHaveLength(0);
    restored.surface();
    restored.returnToHub();
    for (const recipe of Object.values(RECIPES))
      expect(recipeMatches(recipe, restored.state.inventory)).toHaveLength(0);
    expect(restored.exhibit(restored.state.inventory[0].id).ok).toBe(true);
    expect(new Game(storage).state.aquarium[0].speciesId).toBe(info.id);
  });
  it('preserva a vaga única e protege a boia no resgate', () => {
    const { game, e } = setup();
    game.state.equipment.net = 4;
    for (const a of e.predators) {
      a.position = { x: 0, y: -1.7, z: -3 };
      a.phase = 'retreat';
    }
    expect(game.fire().ok).toBe(true);
    e.player.cooldown = 0;
    expect(game.fire().message).toBe(guideText.occupied);
    e.player.air = 0.001;
    e.player.position.y = -7;
    game.tick(0.1);
    expect(game.state.inventory).toHaveLength(1);
  });
  it('libera um reencontro para quem já venceu, sem repetir o prêmio', () => {
    const { game } = setup();
    game.surface();
    game.returnToHub();
    game.state.xp = 400;
    game.state.equipment.net = 5;
    game.state.equipment.tank = 2;
    game.state.facilities.research = game.state.facilities.workshop = 1;
    game.state.bosses['manta-sombria'] = { defeated: 1, bestTime: 33 };
    const coins = game.state.coins;
    game.startExpedition();
    game.startDive();
    const e = game.state.expedition!;
    e.fish = [];
    e.predators = [];
    const boss = e.bosses[0];
    boss.phase = 'recover';
    boss.position = { x: 0, y: -1.7, z: -2 };
    e.player.weapon = 'net';
    expect(game.fire().ok).toBe(true);
    expect(game.state.coins).toBe(coins);
    expect(game.state.bosses['manta-sombria'].bestTime).toBe(33);
    expect(game.state.catalog['manta-sombria'].count).toBe(1);
  });
  it('mantém identidades separadas do cardume', () => {
    const ids = [...species, ...giants].map((f) => f.id);
    expect(new Set(ids).size).toBe(87);
  });
});
