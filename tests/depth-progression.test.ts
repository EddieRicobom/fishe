import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { decodeSave, freshState, SAVE_VERSION } from '../src/core/save';
import { BIOME_DEPTHS, BIOME_ORDER, biomeAt, SEAFLOOR_DEPTH } from '../src/core/world';

describe('licenças de mergulho', () => {
  it('atribui cada limite ao bioma que começa nessa profundidade', () => {
    for (const [index, depth] of BIOME_DEPTHS.entries()) {
      expect(biomeAt(depth)).toBe(BIOME_ORDER[index]);
      if (index > 0) expect(biomeAt(depth - 0.01)).toBe(BIOME_ORDER[index - 1]);
    }
    expect(biomeAt(SEAFLOOR_DEPTH)).toBe('abyss');
  });

  it('libera os biomas em sequência com reputação, instalações e equipamento', () => {
    const game = new Game(undefined, 76);
    const region = () => biomeAt(game.stats().maxDepth);
    game.state.coins = 1500;
    game.state.xp = 50;
    expect(region()).toBe('reef');

    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(game.buyFacility('research').ok).toBe(true);
    expect(region()).toBe('reef');
    expect(game.buyFacility('workshop').ok).toBe(true);
    expect(region()).toBe('twilight');

    game.state.xp = 100;
    expect(game.buyEquipment('tank').ok).toBe(true);
    expect(region()).toBe('twilight');
    expect(game.buyEquipment('lamp').ok).toBe(true);
    expect(region()).toBe('kelp');
    expect(game.buyEquipment('lamp').ok).toBe(true);
    expect(region()).toBe('kelp');

    game.state.xp = 150;
    expect(region()).toBe('vents');
    expect(game.buyEquipment('fins').ok).toBe(true);
    expect(game.buyEquipment('fins').ok).toBe(true);
    expect(region()).toBe('vents');
    game.startExpedition();
    game.state.xp = 200;
    expect(region()).toBe('vents');
    game.returnToHub();
    expect(region()).toBe('abyss');
    expect(game.stats().maxDepth).toBe(SEAFLOOR_DEPTH);
    expect(
      game
        .takeEvents()
        .filter(({ type }) => type === 'unlock')
        .at(-1)?.message,
    ).toContain('Fossa Abissal');
  });

  it('alcança a fossa e volta ao barco com reserva de ar', () => {
    const game = new Game(undefined, 76);
    game.state.xp = 200;
    Object.assign(game.state.equipment, { tank: 3, lamp: 3, fins: 3 });
    Object.assign(game.state.facilities, { workshop: 1, research: 1 });
    game.startExpedition();
    game.startDive();
    const expedition = game.state.expedition!;
    expedition.predators = [];
    expedition.fish = [];
    for (let i = 0; i < 600 && expedition.player.position.y > -95; i++) {
      game.tick(0.05, { vertical: -1 });
    }
    expect(expedition.player.position.y).toBeLessThanOrEqual(-95);
    for (let i = 0; i < 700 && expedition.player.position.y < -2.4; i++) {
      game.tick(0.05, { vertical: 1 });
    }
    expect(expedition.player.air).toBeGreaterThan(90);
    expect(game.surface().ok).toBe(true);
  });

  it('preserva o equipamento e o mergulho ativo ao migrar um save v1', () => {
    const game = new Game(undefined, 21);
    game.state = freshState(21);
    game.state.xp = 200;
    Object.assign(game.state.equipment, { tank: 3, lamp: 3, fins: 3 });
    Object.assign(game.state.facilities, { workshop: 1, research: 1 });
    game.startExpedition();
    game.startDive();
    const legacy = {
      ...game.state,
      version: 1,
      expedition: {
        ...game.state.expedition!,
        depthLimit: undefined,
        fish: [],
        predators: [],
      },
    };

    const migrated = decodeSave(JSON.stringify(legacy));
    expect(migrated).toMatchObject({
      version: SAVE_VERSION,
      scene: 'dive',
      xp: 200,
      equipment: { tank: 3, lamp: 3, fins: 3 },
      expedition: {
        depthLimit: BIOME_DEPTHS[2] - 0.3,
        player: legacy.expedition.player,
      },
    });
    game.state = migrated!;
    expect(game.surface().ok).toBe(true);
    expect(game.returnToHub().ok).toBe(true);
    expect(game.stats().maxDepth).toBe(SEAFLOOR_DEPTH);
  });
});
