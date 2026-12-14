import { describe, expect, it } from 'vitest';
import { tensionZone } from '../src/core/rod';
import { Game } from '../src/core/game';
import { conditionsMatch, createFish } from '../src/core/fish';
import { decodeSave, SAVE_KEY, SAVE_VERSION } from '../src/core/save';
import type { BaitId, ExpeditionState, StorageLike, Weather } from '../src/core/types';
import { species } from '../src/data/species';

class MemoryStorage implements StorageLike {
  values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

const active = (game: Game) => game.state.expedition as ExpeditionState;
const wait = (game: Game, seconds: number) => {
  for (let step = 0; step < seconds * 20; step++) game.tick(0.05);
};

function landRodFish(game: Game) {
  expect(game.rodAction().ok).toBe(true);
  for (let step = 0; step < 100 && active(game).rod.phase === 'waiting'; step++) game.tick(0.05);
  expect(active(game).rod.phase).toBe('bite');
  expect(game.rodAction().ok).toBe(true);
  for (let step = 0; step < 200 && active(game).rod.phase === 'reeling'; step++)
    game.tick(0.05, { reel: active(game).rod.tension < 0.56 });
  expect(active(game).rod.phase).toBe('landed');
}

describe('campanha e persistência', () => {
  it('pesca, captura com rede, entrega pedidos, vende e licencia um primeiro mergulho profundo', () => {
    const storage = new MemoryStorage();
    const game = new Game(storage, 31);
    expect(game.startExpedition().ok).toBe(true);
    landRodFish(game);
    expect(active(new Game(storage)).rod.phase).toBe('landed');
    expect(game.startDive().ok).toBe(true);
    game.switchWeapon();
    expect(game.fire().ok).toBe(true);
    expect(active(game).haul).toHaveLength(4);
    expect(active(new Game(storage)).fish.some((fish) => fish.id === 1)).toBe(false);
    expect(game.surface().ok).toBe(true);
    expect(game.returnToHub().ok).toBe(true);
    expect(game.fulfillOrder('first-crate').ok).toBe(true);
    expect(game.fulfillOrder('rod-survey').ok).toBe(true);
    expect(game.fulfillOrder('rod-survey').ok).toBe(false);
    expect(game.sellAll().ok).toBe(true);
    expect(game.stats().deepUnlocked).toBe(false);
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.buyFacility('research').ok).toBe(true);
    expect(game.stats().deepUnlocked).toBe(false);
    expect(game.buyFacility('workshop').ok).toBe(true);
    expect(game.stats().deepUnlocked).toBe(true);
    game.startExpedition('night');
    game.startDive();
    for (let step = 0; step < 100 && !active(game).deepVisited; step++)
      game.tick(0.05, { vertical: -1, sprint: true });
    expect(active(game).player.position.y).toBeLessThan(-20);
    expect(active(game).deepVisited).toBe(true);
    expect(game.save().ok).toBe(true);
    const loaded = new Game(storage, 0);
    expect(loaded.state).toEqual(game.state);
    expect(loaded.stats().deepUnlocked).toBe(true);
  });

  it('migra a versão inicial, mantém preferências ao reiniciar e recupera dados inválidos', () => {
    expect(decodeSave('{')).toBeNull();
    expect(decodeSave('{"version":90,"seed":8}')).toBeNull();
    expect(decodeSave('{"version":1,"seed":8}')).toBeNull();
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{"version":0,"seed":8,"coins":95,"settings":{"quality":"low"}}');
    const game = new Game(storage);
    expect(game.state).toMatchObject({
      version: SAVE_VERSION,
      seed: 8,
      coins: 95,
      scene: 'hub',
      settings: { quality: 'low', masterVolume: 0.7 },
    });
    expect(game.newGame(17).ok).toBe(true);
    expect(game.state).toMatchObject({ seed: 17, coins: 65, settings: { quality: 'low' } });
  });

  it('exige nível, instalações e conchas e aplica aquário e mercado na economia', () => {
    const game = new Game(new MemoryStorage(), 4);
    expect(game.buyEquipment('tank').ok).toBe(false);
    expect(game.selectBait('glow').ok).toBe(false);
    game.state.coins = 1000;
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.buyEquipment('tank').ok).toBe(false);
    expect(game.buyFacility('workshop').ok).toBe(true);
    expect(game.buyFacility('research').ok).toBe(true);
    expect(game.stats().deepUnlocked).toBe(false);
    game.state.xp = 100;
    expect(game.stats().deepUnlocked).toBe(true);
    expect(game.selectBait('glow').ok).toBe(true);
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.buyEquipment('tank').ok).toBe(false);
    game.startExpedition();
    landRodFish(game);
    game.returnToHub();
    const fish = game.state.inventory[0];
    expect(game.exhibit(fish.id).ok).toBe(true);
    expect(game.buyFacility('aquarium').ok).toBe(true);
    const previous = game.state.coins;
    game.startExpedition();
    landRodFish(game);
    game.returnToHub();
    expect(game.state.coins).toBe(previous + 3);
    expect(game.removeExhibit(fish.id).ok).toBe(true);
    expect(game.buyFacility('market').ok).toBe(true);
    expect(game.saleValue(fish.id)).toBe(Math.round(fish.value * 1.25));
  });
});

describe('expedição', () => {
  it('determina peixes pela seed, exclui condições inválidas, e permite obter as 81 espécies', () => {
    const game = new Game(new MemoryStorage(), 72);
    game.startExpedition();
    const expedition = active(game);
    const baseline = createFish(game.state, expedition, 19.7);
    expect(createFish(game.state, expedition, 19.7)).toEqual(baseline);
    expect(baseline.filter((fish) => fish.id <= 5)).toHaveLength(5);
    expect(baseline.some((fish) => fish.speciesId === 'mosaico')).toBe(false);
    expect(baseline.every((fish) => fish.position.y > -20)).toBe(true);
    const obtainable = new Set<string>();
    game.state.sightings = Object.fromEntries(species.map((fish) => [fish.id, 3]));
    for (const hour of [9, 21])
      for (const weather of ['clear', 'rain'] satisfies Weather[])
        for (const bait of ['crumb', 'shrimp', 'lure'] satisfies BaitId[]) {
          const context = { ...expedition, hour, weather, bait };
          const spawn = createFish(game.state, context, 100);
          for (const fish of spawn) {
            const data = species.find((entry) => entry.id === fish.speciesId)!;
            expect(conditionsMatch(data, context)).toBe(true);
            expect(-fish.position.y).toBeGreaterThanOrEqual(data.depth[0]);
            expect(-fish.position.y).toBeLessThanOrEqual(data.depth[1]);
            obtainable.add(data.id);
          }
        }
    expect(obtainable.size).toBe(81);
  });

  it('muda o horário durante a viagem e libera a janela de espécies noturnas', () => {
    const game = new Game(new MemoryStorage(), 10);
    game.state.forecast = 'rain';
    game.state.bait = 'lure';
    game.state.sightings.mosaico = 3;
    game.startExpedition('day');
    game.startDive();
    const expedition = active(game);
    expect(expedition.fish.some((fish) => fish.speciesId === 'mosaico')).toBe(false);
    expedition.hour = 17.995;
    wait(game, 1);
    expect(expedition.hour).toBeGreaterThan(18);
    expect(expedition.fish.some((fish) => fish.speciesId === 'mosaico')).toBe(true);
  });

  it('move a faixa da boia e acelera a captura no centro dourado', () => {
    const game = new Game(new MemoryStorage(), 52);
    game.startExpedition();
    game.rodAction();
    wait(game, 4.3);
    game.rodAction();
    const rod = active(game).rod;
    const initial = rod.targetMin;
    game.tick(0.4);
    expect(rod.targetMin).toBeGreaterThan(initial);
    expect(rod.targetMax - rod.targetMin).toBeCloseTo(0.4);
    expect(tensionZone(rod)).toBe('low');
    const advance = (offset: number) => {
      rod.tension = (rod.targetMin + rod.targetMax) / 2 + offset;
      rod.progress = 0;
      game.tick(0.01, { reel: true });
      return rod.progress;
    };
    const green = advance(-0.14);
    expect(tensionZone(rod)).toBe('safe');
    expect(advance(0)).toBeGreaterThan(green);
    expect(tensionZone(rod)).toBe('perfect');
    advance(0.23);
    expect(tensionZone(rod)).toBe('high');
  });

  it('quebra a linha ao manter pressão e permite relançar', () => {
    const game = new Game(new MemoryStorage(), 52);
    game.startExpedition();
    game.rodAction();
    for (let step = 0; step < 100 && active(game).rod.phase === 'waiting'; step++) game.tick(0.05);
    game.rodAction();
    for (let step = 0; step < 100 && active(game).rod.phase === 'reeling'; step++)
      game.tick(0.05, { reel: true });
    expect(active(game).rod.phase).toBe('lost');
    expect(game.rodAction().ok).toBe(true);
    expect(active(game).rod.phase).toBe('waiting');
  });

  it('telegrafa ameaça, repele com arpão e salva catálogo e XP durante o resgate', () => {
    const game = new Game(new MemoryStorage(), 51);
    game.startExpedition();
    game.startDive();
    expect(game.fire().ok).toBe(true);
    const expedition = active(game);
    const predator = expedition.predators[0];
    expedition.player.position = { ...predator.position, z: predator.position.z + 4.5 };
    wait(game, 0.8);
    expect(predator.phase).toBe('windup');
    expect(game.takeEvents().some((event) => event.type === 'warning')).toBe(true);
    expedition.fish = [];
    wait(game, 0.3);
    expect(game.target()).toBe(predator);
    expect(game.fire().ok).toBe(true);
    expect(predator.phase).toBe('retreat');
    expedition.player.air = 0.01;
    const xp = game.state.xp;
    game.tick(0.05);
    expect(game.state.scene).toBe('hub');
    expect(game.state.xp).toBe(xp);
    expect(game.state.catalog.sardinha.count).toBe(1);
    expect(game.state.inventory).toHaveLength(0);
    expect(game.takeEvents()).toContainEqual(expect.objectContaining({ type: 'rescue', amount: 1 }));
  });
});
