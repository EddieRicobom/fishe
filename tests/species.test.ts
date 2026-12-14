import { describe, it, expect } from 'vitest';
import { species } from '../src/data/species';
import { Game } from '../src/core/game';
import { avoidReef, blocksSight, terrain } from '../src/core/terrain';
import { Random } from '../src/core/world';
import { weightedSpecies } from '../src/core/fish';

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
};
describe('condições de campo', () => {
  it.each(species)('registra $name com parâmetros válidos e aplica a recompensa', (fish) => {
    const storage = memory(),
      game = new Game(storage, 622);
    // Fixture de licença e encontros anteriores. Só o posicionamento é isolado após o spawn.
    game.state.xp = 300;
    game.state.equipment.lamp = game.state.equipment.fins = 3;
    game.state.equipment.tank = 3;
    game.state.equipment.harpoon = 2;
    game.state.facilities.workshop = game.state.facilities.research = 1;
    game.state.forecast = fish.weather === 'rain' ? 'rain' : 'clear';
    game.state.sightings[fish.id] = 3;
    game.selectBait((['crumb', 'shrimp', 'lure'] as const)[fish.bait[0]]);
    game.startExpedition(fish.time === 'night' ? 'night' : 'day');
    game.startDive();
    const expedition = game.state.expedition!;
    const specimen = expedition.fish.find((f) => f.speciesId === fish.id)!;
    expect(specimen).toBeDefined();
    const y = specimen.position.y;
    expedition.fish = [specimen];
    specimen.position = { x: 0, y, z: -3 };
    expedition.player.position = { x: 0, y, z: 0 };
    expect(game.target()).toBe(specimen);
    expect(game.fire().ok).toBe(true);
    const restored = new Game(storage);
    const record = restored.state.catalog[fish.id].lastCatch;
    expect(record).toMatchObject({
      speciesId: fish.id,
      rarity: fish.rarity,
      weather: expedition.weather,
      method: 'harpoon',
      bait: expedition.bait,
    });
    expect(record.length).toBeGreaterThanOrEqual(fish.size[0]);
    expect(record.length).toBeLessThanOrEqual(fish.size[1]);
    expect(record.weight).toBeGreaterThanOrEqual(fish.weight[0]);
    expect(record.weight).toBeLessThanOrEqual(fish.weight[1]);
    expect(restored.state.expedition!.fish).toHaveLength(0);
    if (fish.special?.gift === 'air') expect(restored.stats().maxAir).toBe(165);
    if (fish.special?.gift === 'agility') {
      restored.dodge();
      expect(restored.state.expedition!.player.dodgeCooldown).toBe(1);
    }
  });
  it('reduz a incidência de raras e aumenta após viagens sem captura', () => {
    const game = new Game(memory(), 15);
    game.state.forecast = 'clear';
    game.state.bait = 'shrimp';
    game.startExpedition('day');
    const pair = species.filter((s) => ['donzela', 'peixe-cofre'].includes(s.id));
    function count(attempts: number) {
      const rand = new Random(8188);
      return Array.from({ length: 1000 }, () =>
        weightedSpecies(pair, game.state.expedition!, { 'peixe-cofre': attempts }, rand),
      ).filter((f) => f?.rarity === 2).length;
    }
    expect(count(0)).toBeGreaterThan(40);
    expect(count(0)).toBeLessThan(240);
    expect(count(3)).toBeGreaterThan(count(0));
  });
  it('impede usar o recife como atalho ou atingir um peixe através da pedra', () => {
    const rock = terrain[0],
      p = { x: rock.x, y: rock.y - 1, z: rock.z - 4 };
    expect(blocksSight(p, { ...p, z: p.z + 8 }, rock)).toBe(true);
    expect(blocksSight({ ...p, y: -1 }, { ...p, y: -2, z: p.z + 8 }, rock)).toBe(false);
    expect(avoidReef({ ...p, z: rock.z + 0.01 }, 0.2).y).toBeCloseTo(rock.y + 0.74);
    expect(avoidReef({ ...p, y: rock.y - 8, z: rock.z + 0.01 }, 0.2).z).toBeCloseTo(
      rock.z + rock.radius + 0.2,
    );
  });
});
