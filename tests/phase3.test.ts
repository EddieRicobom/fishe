import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import {
  aquariumCapacity,
  aquariumIncome,
  hasResearch,
  researchReason,
  satisfyingFish,
} from '../src/core/economy';
import { decodeSave, freshState, SAVE_VERSION } from '../src/core/save';
import type { CatchRecord, ExpeditionState, StorageLike } from '../src/core/types';
import { BOSSES } from '../src/data/bosses';
import {
  EQUIPMENT,
  FACILITIES,
  ORDERS,
  RECIPES,
  TANK_AIR,
} from '../src/data/progression';
import { text } from '../src/data/game-text';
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

let sequence = 0;
function fish(patch: Partial<CatchRecord> = {}): CatchRecord {
  return {
    id: `test-${++sequence}`,
    speciesId: 'sardinha',
    length: 18,
    weight: 0.5,
    biome: 'reef',
    depth: 6,
    hour: 9,
    weather: 'clear',
    bait: 'crumb',
    rarity: 0,
    method: 'harpoon',
    value: 12,
    ...patch,
  };
}

const active = (game: Game) => game.state.expedition as ExpeditionState;

function landRodFish(game: Game) {
  expect(game.rodAction().ok).toBe(true);
  for (let step = 0; step < 100 && active(game).rod.phase === 'waiting'; step++) game.tick(0.05);
  expect(active(game).rod.phase).toBe('bite');
  expect(game.rodAction().ok).toBe(true);
  for (let step = 0; step < 200 && active(game).rod.phase === 'reeling'; step++)
    game.tick(0.05, { reel: active(game).rod.tension < 0.56 });
  expect(active(game).rod.phase).toBe('landed');
}

function discover(game: Game, count: number) {
  for (const entry of species.slice(0, count)) {
    game.state.catalog[entry.id] = {
      count: 1,
      maxLength: entry.size[0],
      maxWeight: entry.weight[0],
      lastCatch: fish({ speciesId: entry.id, rarity: entry.rarity }),
    };
  }
}

describe('Fase 3 · progressão', () => {
  it('oferece cinco níveis de equipamento com custos e requisitos progressivos', () => {
    const game = new Game(new MemoryStorage(), 1);
    game.state.coins = 10_000;
    expect(EQUIPMENT.tank.tiers).toHaveLength(5);
    expect(EQUIPMENT.tank.costs).toHaveLength(4);
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.state.equipment.tank).toBe(2);
    expect(game.buyEquipment('tank')).toEqual({ ok: false, message: text.tierRequirements });

    game.state.xp = 100;
    expect(game.buyFacility('workshop').ok).toBe(true);
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.state.equipment.tank).toBe(3);
    expect(game.buyEquipment('tank').message).toBe(text.tierIvRequirements);

    game.state.xp = 200;
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.state.equipment.tank).toBe(4);
    expect(game.buyEquipment('tank').message).toBe(text.tierVRequirements);

    expect(game.buyFacility('research').ok).toBe(true);
    game.state.xp = 400;
    expect(game.buyEquipment('tank').ok).toBe(false);
    game.state.research.pressao = true;
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.state.equipment.tank).toBe(5);
    expect(game.buyEquipment('tank').ok).toBe(false);
    expect(game.stats().maxAir).toBe(TANK_AIR[4]);
  });

  it('cozinha receitas com peixes do estoque, serve o prato e aplica o bônus na expedição', () => {
    const game = new Game(new MemoryStorage(), 2);
    game.state.coins = 3000;
    game.state.inventory = [
      fish({ weight: 0.5 }),
      fish({ weight: 0.6 }),
      fish({ rarity: 1, weight: 0.8 }),
      fish({ rarity: 1, weight: 0.9 }),
    ];
    expect(game.cook('caldeirada').ok).toBe(false);
    expect(game.buyFacility('kitchen').ok).toBe(true);
    expect(game.state.facilities.kitchen).toBe(1);
    expect(game.cook('caldeirada').ok).toBe(true);
    expect(game.state.dishes.caldeirada).toBe(1);
    expect(game.state.inventory).toHaveLength(2);
    expect(game.cook('risoto').ok).toBe(false);
    expect(game.buyFacility('kitchen').ok).toBe(true);
    expect(game.state.facilities.kitchen).toBe(2);

    game.state.inventory.push(
      fish({ speciesId: 'donzela', weight: 0.5 }),
      fish({ speciesId: 'corcoroca', weight: 0.5 }),
    );
    expect(game.cook('risoto').ok).toBe(true);
    expect(game.state.dishes.risoto).toBe(1);
    expect(game.selectMeal('caldeirada').ok).toBe(true);
    expect(game.stats().maxAir).toBe(TANK_AIR[0]);
    expect(game.startExpedition('day').ok).toBe(true);
    expect(active(game).meal).toBe('caldeirada');
    expect(game.state.dishes.caldeirada).toBe(0);
    expect(game.state.meal).toBeNull();
    expect(game.stats().maxAir).toBe(TANK_AIR[0] + 30);

    expect(game.surface().ok).toBe(false);
    expect(game.returnToHub().ok).toBe(true);
    expect(game.selectMeal('caldeirada').ok).toBe(false);
    game.state.research.culinaria = true;
    game.state.inventory = [fish({ weight: 0.5 }), fish({ weight: 0.6 })];
    expect(game.cook('caldeirada').ok).toBe(true);
    expect(game.state.dishes.caldeirada).toBe(2);
  });

  it('aplica bônus de venda e de defesa do prato na expedição', () => {
    const plain = new Game(new MemoryStorage(), 31);
    const spiced = new Game(new MemoryStorage(), 31);
    spiced.state.dishes.moqueca = 1;
    expect(spiced.selectMeal('moqueca').ok).toBe(true);
    plain.startExpedition('day');
    spiced.startExpedition('day');
    landRodFish(plain);
    landRodFish(spiced);
    const base = active(plain).haul[0];
    const boosted = active(spiced).haul[0];
    expect(boosted.speciesId).toBe(base.speciesId);
    expect(boosted.value).toBeGreaterThan(base.value);
    expect(boosted.value).toBeGreaterThanOrEqual(Math.round(base.value * 1.2));
    expect(boosted.value).toBeLessThanOrEqual(Math.ceil(base.value * 1.3));

    const feast = new Game(new MemoryStorage(), 44);
    feast.state.dishes.banquete = 1;
    expect(feast.selectMeal('banquete').ok).toBe(true);
    feast.startExpedition('day');
    expect(feast.stats().maxAir).toBe(TANK_AIR[0] + 25);
    expect(RECIPES.banquete.buff.defense).toBe(0.2);
  });

  it('amplia o aquário em três níveis, alimenta e calcula renda por diversidade', () => {
    const game = new Game(new MemoryStorage(), 3);
    game.state.coins = 3000;
    game.state.inventory = [
      fish({ speciesId: 'sardinha', biome: 'reef', rarity: 0 }),
      fish({ speciesId: 'donzela', biome: 'reef', rarity: 0 }),
      fish({ speciesId: 'corcoroca', biome: 'reef', rarity: 0 }),
      fish({ speciesId: 'camarao', biome: 'twilight', rarity: 1 }),
    ];
    for (let i = 0; i < 3; i++) expect(game.exhibit(game.state.inventory[0].id).ok).toBe(true);
    expect(game.exhibit(game.state.inventory[0].id).ok).toBe(false);
    expect(aquariumCapacity(game.state)).toBe(3);
    expect(aquariumIncome(game.state)).toBe(0);
    expect(game.feedAquarium().ok).toBe(false);

    expect(game.buyFacility('aquarium').ok).toBe(true);
    expect(game.state.facilities.aquarium).toBe(1);
    expect(aquariumCapacity(game.state)).toBe(10);
    expect(game.exhibit(game.state.inventory[0].id).ok).toBe(true);
    expect(game.state.aquarium).toHaveLength(4);
    const baseIncome = aquariumIncome(game.state);
    expect(baseIncome).toBe(3 * 3 + 4 + 6 + 3 * 2);

    const coinsBeforeFeed = game.state.coins;
    expect(game.feedAquarium().ok).toBe(true);
    expect(game.state.coins).toBe(coinsBeforeFeed - 12);
    expect(game.state.aquariumCare).toBe(3);
    const fedIncome = aquariumIncome(game.state);
    expect(fedIncome).toBe(Math.round(baseIncome * 1.5));
    const coinsBeforeTrip = game.state.coins;
    game.startExpedition('day');
    for (let step = 0; step < 620; step++) game.tick(0.05);
    expect(game.returnToHub().ok).toBe(true);
    expect(game.state.coins).toBe(coinsBeforeTrip + fedIncome);
    expect(game.state.aquariumCare).toBe(2);

    expect(game.buyFacility('aquarium').ok).toBe(true);
    expect(game.state.facilities.aquarium).toBe(2);
    expect(aquariumCapacity(game.state)).toBe(20);
    expect(game.buyFacility('aquarium').ok).toBe(true);
    expect(game.state.facilities.aquarium).toBe(3);
    expect(aquariumCapacity(game.state)).toBe(32);
    expect(game.buyFacility('aquarium').ok).toBe(false);

    game.state.aquariumCare = 0;
    const plainIncome = aquariumIncome(game.state);
    game.state.research.simbiose = true;
    expect(aquariumIncome(game.state)).toBe(Math.round(plainIncome * 1.5));
  });

  it('pesquisa projetos com descobertas, reputação, instalações e efeitos permanentes', () => {
    const game = new Game(new MemoryStorage(), 4);
    game.state.coins = 3000;
    game.state.xp = 200;
    discover(game, 48);
    expect(game.researchProject('acustica')).toEqual({
      ok: false,
      message: text.researchFacility,
    });
    expect(game.buyFacility('research').ok).toBe(true);
    expect(researchReason(game.state, 'acustica')).toBeUndefined();
    expect(game.researchProject('acustica').ok).toBe(true);
    expect(game.state.research.acustica).toBe(true);
    expect(game.researchProject('acustica').message).toBe(text.researchCompleted);
    expect(game.researchProject('pressao').ok).toBe(false);
    expect(game.researchProject('conservacao').ok).toBe(true);
    expect(game.researchProject('pressao').ok).toBe(true);
    expect(hasResearch(game.state, 'pressao')).toBe(true);
    expect(game.researchProject('culinaria').ok).toBe(false);
    expect(game.buyFacility('kitchen').ok).toBe(true);
    expect(game.researchProject('culinaria').ok).toBe(true);
    expect(game.researchProject('simbiose').ok).toBe(true);
    expect(game.state.coins).toBe(
      3000 - FACILITIES.research.cost - 90 - 120 - 220 - FACILITIES.kitchen.cost - 140 - 180,
    );

    const drain = (research: boolean) => {
      const run = new Game(new MemoryStorage(), 72);
      run.state.research.conservacao = research;
      run.startExpedition('day');
      run.startDive();
      const expedition = active(run);
      expedition.fish = [];
      expedition.predators = [];
      expedition.bosses = [];
      expedition.player.position = { x: 0, y: -10, z: 0 };
      for (let step = 0; step < 100; step++) run.tick(0.05);
      return expedition.player.air;
    };
    expect(drain(true)).toBeGreaterThan(drain(false));
  });

  it('encadeia encomendas, libera prazos e exige chefes derrotados', () => {
    expect(ORDERS.map((order) => order.step)).toEqual(ORDERS.map((_, index) => index + 1));
    for (const [index, order] of ORDERS.entries()) {
      if (index === 0) expect(order.requires).toBeUndefined();
      else expect(order.requires).toBe(ORDERS[index - 1].id);
    }
    const game = new Game(new MemoryStorage(), 5);
    expect(game.fulfillOrder('rod-survey')).toEqual({
      ok: false,
      message: text.orderLocked(ORDERS[0].title),
    });

    for (const order of ORDERS) {
      if (!order.boss) {
        expect(satisfyingFish(order, []).length).toBe(0);
      } else {
        game.state.inventory = [];
        expect(game.fulfillOrder(order.id)).toEqual({
          ok: false,
          message: text.bossOrderRequired(BOSSES[order.boss].name),
        });
        game.state.bosses[order.boss] = { defeated: 1, bestTime: 12 };
      }
      const needed = Array.from({ length: order.count }, (_, index) =>
        fish({
          speciesId: `order-${order.id}-${index}`,
          biome: order.biome ?? 'reef',
          method: order.method ?? 'harpoon',
          weight: order.minWeight ?? 0.5,
          rarity: order.minRarity ?? 0,
          value: 10 + index,
        }),
      );
      game.state.inventory = needed;
      expect(satisfyingFish(order, game.state.inventory)).toHaveLength(order.count);
      const coins = game.state.coins;
      const xp = game.state.xp;
      expect(game.fulfillOrder(order.id).ok).toBe(true);
      expect(game.state.coins).toBe(coins + order.reward);
      expect(game.state.xp).toBe(xp + order.xp);
      expect(game.state.inventory).toHaveLength(0);
      expect(game.takeEvents().some((event) => event.type === 'order')).toBe(true);
      const next = ORDERS[order.step];
      if (next) expect(game.state.orders[next.id].deadline).toBe(game.state.trip + next.duration);
    }
    expect(game.fulfillOrder(ORDERS[0].id).ok).toBe(false);
  });

  it('renova encomendas vencidas apenas quando estão liberadas', () => {
    const game = new Game(new MemoryStorage(), 6);
    game.state.trip = 100;
    game.startExpedition('day');
    expect(game.state.trip).toBe(101);
    expect(game.state.orders['first-crate'].deadline).toBe(107);
    expect(game.state.orders['rod-survey'].deadline).toBe(ORDERS[1].duration);
  });

  it('migra saves v2 para v3 preservando equipamento, expedição e preferências', () => {
    const legacy = freshState(21);
    legacy.version = 2;
    legacy.xp = 200;
    legacy.coins = 777;
    legacy.equipment.tank = 4;
    legacy.equipment.harpoon = 3;
    legacy.facilities.workshop = 1;
    legacy.facilities.research = 1;
    legacy.facilities.aquarium = 2;
    legacy.inventory = [fish()];
    legacy.aquarium = [fish()];
    legacy.catalog = { sardinha: { count: 1, maxLength: 18, maxWeight: 0.5, lastCatch: fish() } };
    const legacySettings = {
      quality: 'high',
      masterVolume: 0.4,
      mouseSensitivity: 0.7,
      reducedMotion: true,
      bindings: { forward: 'ArrowUp', bogus: 'KeyX' },
    };
    const save = {
      ...legacy,
      version: 2,
      facilities: { aquarium: 2, workshop: 1, market: 0, research: 1 },
      settings: legacySettings,
      meal: 'caldeirada',
      aquariumCare: undefined,
      dishes: undefined,
      research: undefined,
      bosses: undefined,
      orders: { 'first-crate': { deadline: 2, completed: true } },
      scene: 'dive',
      expedition: {
        seed: 7,
        depthLimit: 43.7,
        clock: 12,
        diveClock: 4,
        hour: 10,
        weather: 'clear',
        bait: 'crumb',
        player: {
          position: { x: 0, y: -4, z: 0 },
          velocity: { x: 0, y: 0, z: 0 },
          yaw: 0,
          pitch: 0,
          air: 30,
          health: 100,
          stamina: 80,
          weapon: 'harpoon',
          cooldown: 0,
          dodgeCooldown: 0,
          distractionCooldown: 0,
          invulnerability: 0,
          concealed: false,
        },
        fish: [],
        predators: [],
        haul: [],
        rod: {
          phase: 'idle',
          timer: 0,
          tension: 0,
          progress: 0,
          targetMin: 0.25,
          targetMax: 0.8,
          speciesId: null,
          result: null,
        },
        deepVisited: false,
        distraction: null,
      },
    };
    const migrated = decodeSave(JSON.stringify(save));
    expect(migrated).not.toBeNull();
    expect(migrated).toMatchObject({
      version: SAVE_VERSION,
      coins: 777,
      xp: 200,
      scene: 'dive',
      equipment: { tank: 4, harpoon: 3 },
      facilities: { aquarium: 2, workshop: 1, research: 1, kitchen: 0 },
      aquariumCare: 0,
      meal: null,
      dishes: { caldeirada: 0, moqueca: 0, risoto: 0, banquete: 0 },
      research: {
        acustica: false,
        conservacao: false,
        culinaria: false,
        simbiose: false,
        pressao: false,
      },
      bosses: {
        'manta-sombria': { defeated: 0, bestTime: null },
        'serpente-fumegante': { defeated: 0, bestTime: null },
        'leviata-abissal': { defeated: 0, bestTime: null },
      },
      settings: {
        quality: 'high',
        masterVolume: 0.4,
        mouseSensitivity: 0.7,
        reducedMotion: true,
        highContrast: false,
        largeText: false,
        subtitles: true,
        bindings: { forward: 'ArrowUp', rod: 'Space' },
      },
      orders: { 'first-crate': { deadline: 2, completed: true } },
    });
    expect(migrated!.expedition).toMatchObject({
      depthLimit: 43.7,
      bosses: [],
      meal: null,
      fish: [],
    });
    expect(migrated!.expedition!.predators).toEqual([]);
    expect(migrated!.orders['rod-survey'].completed).toBe(false);
    expect('bogus' in migrated!.settings.bindings).toBe(false);
  });

  it('faz round-trip do save v3 com pratos, pesquisa, chefes e vínculos personalizados', () => {
    const storage = new MemoryStorage();
    const game = new Game(storage, 9);
    game.state.coins = 900;
    game.state.dishes.risoto = 2;
    game.state.meal = 'risoto';
    game.state.aquariumCare = 4;
    game.state.research.acustica = true;
    game.state.bosses['manta-sombria'] = { defeated: 1, bestTime: 22.5 };
    game.state.settings.bindings.forward = 'ArrowUp';
    game.state.settings.highContrast = true;
    game.state.settings.largeText = true;
    game.state.settings.subtitles = false;
    expect(game.save().ok).toBe(true);
    const loaded = new Game(storage);
    expect(loaded.state).toEqual(game.state);
    expect(loaded.state.settings.bindings.forward).toBe('ArrowUp');
    expect(loaded.state.research.acustica).toBe(true);
    expect(loaded.state.dishes.risoto).toBe(2);
    expect(loaded.state.bosses['manta-sombria'].defeated).toBe(1);
  });
});
