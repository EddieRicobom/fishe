import { describe, expect, it } from 'vitest';
import { makeBosses, updateBosses } from '../src/core/boss';
import { Game } from '../src/core/game';
import { blocksSight, terrain } from '../src/core/terrain';
import type { BossEntity, ExpeditionState, GameEvent, StorageLike } from '../src/core/types';
import { direction } from '../src/core/world';
import { BOSSES } from '../src/data/bosses';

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

function arena(bossId: BossEntity['bossId'] = 'manta-sombria') {
  const game = new Game(new MemoryStorage(), 12);
  game.startExpedition('day');
  const expedition = active(game);
  expedition.fish = [];
  expedition.predators = [];
  expedition.bosses = makeBosses(100).filter((boss) => boss.bossId === bossId);
  return { game, expedition, boss: expedition.bosses[0] };
}

describe('chefes', () => {
  it('surge apenas na profundidade liberada e não reaparece depois de derrotado', () => {
    expect(makeBosses(19.7).map((boss) => boss.bossId)).toEqual([]);
    expect(makeBosses(43.7).map((boss) => boss.bossId)).toEqual(['manta-sombria']);
    expect(makeBosses(61.7).map((boss) => boss.bossId)).toEqual(['manta-sombria']);
    expect(makeBosses(79.7).map((boss) => boss.bossId)).toEqual([
      'manta-sombria',
      'serpente-fumegante',
    ]);
    expect(makeBosses(100).map((boss) => boss.bossId)).toEqual([
      'manta-sombria',
      'serpente-fumegante',
      'leviata-abissal',
    ]);
    const defeated = {
      'manta-sombria': { defeated: 1, bestTime: 20 },
    };
    expect(makeBosses(100, defeated).map((boss) => boss.bossId)).toEqual([
      'serpente-fumegante',
      'leviata-abissal',
    ]);
  });

  it('avisa o despertar, prepara a investida, fere com dano reduzido e recua ao sair da arena', () => {
    const { expedition, boss } = arena();
    const events: GameEvent[] = [];
    const emit = (event: GameEvent) => events.push(event);
    const definition = BOSSES[boss.bossId];
    expedition.player.position = {
      x: definition.home.x,
      y: definition.home.y,
      z: definition.home.z + 8,
    };
    updateBosses(expedition, 0.05, 100, emit);
    expect(boss.phase).toBe('circle');
    expect(events[0]).toMatchObject({ type: 'warning', boss: 'manta-sombria' });
    expect(events[0].message).toContain('despertou');

    boss.timer = 0.001;
    updateBosses(expedition, 0.05, 100, emit);
    expect(boss.phase).toBe('windup');
    expect(events[1].message).toContain('prepara uma investida');

    boss.timer = 0.001;
    updateBosses(expedition, 0.02, 100, emit);
    expect(boss.phase).toBe('charge');

    const run = direction(boss.yaw, 0);
    expedition.player.position = {
      x: boss.position.x + run.x * 1.2,
      y: boss.position.y,
      z: boss.position.z + run.z * 1.2,
    };
    expedition.player.health = 100;
    expedition.player.invulnerability = 0;
    boss.timer = 0.5;
    updateBosses(expedition, 0.02, 100, emit, 0.8);
    expect(boss.phase).toBe('recover');
    expect(expedition.player.health).toBe(100 - Math.round(definition.damage * 0.8));
    expect(events.at(-1)).toMatchObject({ type: 'damage', boss: 'manta-sombria' });

    boss.health = 2;
    boss.phase = 'recover';
    boss.timer = 1;
    events.length = 0;
    updateBosses(expedition, 0.02, 100, emit);
    expect(boss.enraged).toBe(true);
    expect(events.some((event) => event.message?.includes('furioso'))).toBe(true);

    boss.phase = 'retreat';
    boss.timer = 0.01;
    expedition.player.position = { x: 35, y: -10, z: 35 };
    updateBosses(expedition, 0.05, 100, emit);
    expect(boss.phase).toBe('patrol');
    expect(boss.health).toBe(definition.health);
    expect(boss.enraged).toBe(false);
  });

  it('atinge o ponto fraco durante a recuperação, derrota o chefe e persiste a recompensa', () => {
    const storage = new MemoryStorage();
    const game = new Game(storage, 11);
    game.state.xp = 100;
    Object.assign(game.state.equipment, { tank: 3, lamp: 2, harpoon: 2, fins: 3 });
    Object.assign(game.state.facilities, { workshop: 1, research: 1 });
    expect(game.startExpedition('day').ok).toBe(true);
    expect(game.startDive().ok).toBe(true);
    const expedition = active(game);
    expedition.fish = [];
    expedition.predators = [];
    expect(expedition.bosses.map((boss) => boss.bossId)).toEqual(['manta-sombria']);
    const boss = expedition.bosses[0];
    const definition = BOSSES[boss.bossId];
    // Deixe o chefe sair de qualquer rocha e procure um ângulo livre para mirar.
    for (let step = 0; step < 20; step++) updateBosses(expedition, 0.05, 100, () => {});
    let offset: [number, number] | undefined;
    for (const radius of [4, 5, 6]) {
      for (let angle = 0; angle < Math.PI * 2 && !offset; angle += Math.PI / 12) {
        const dx = Math.sin(angle) * radius,
          dz = Math.cos(angle) * radius;
        const from = { x: boss.position.x + dx, y: boss.position.y, z: boss.position.z + dz };
        if (!terrain.some((rock) => blocksSight(from, boss.position, rock, -0.18))) offset = [dx, dz];
      }
      if (offset) break;
    }
    expect(offset).toBeDefined();
    const player = expedition.player;
    player.position = {
      x: boss.position.x + offset![0],
      y: boss.position.y,
      z: boss.position.z + offset![1],
    };
    player.yaw = Math.atan2(-(boss.position.x - player.position.x), -(boss.position.z - player.position.z));
    player.pitch = 0;
    player.cooldown = 0;
    player.stamina = 100;
    player.health = 100;
    player.weapon = 'harpoon';
    boss.phase = 'recover';
    boss.timer = 2.5;
    expect(game.target()).toBe(boss);
    expect(game.fire().ok).toBe(true);
    expect(boss.health).toBe(definition.health - 4);
    expect(boss.phase).toBe('recover');
    game.takeEvents();

    player.cooldown = 0;
    player.stamina = 100;
    boss.phase = 'recover';
    const coins = game.state.coins;
    const xp = game.state.xp;
    expect(game.fire().ok).toBe(true);
    expect(boss.phase).toBe('defeated');
    expect(boss.health).toBe(0);
    expect(game.state.coins).toBe(coins + definition.reward.coins);
    expect(game.state.xp).toBe(xp + definition.reward.xp);
    expect(game.state.bosses['manta-sombria']).toMatchObject({ defeated: 1 });
    expect(game.state.bosses['manta-sombria'].bestTime).not.toBeNull();
    expect(game.takeEvents().some((event) => event.type === 'boss')).toBe(true);

    const loaded = new Game(storage);
    expect(loaded.state.bosses['manta-sombria'].defeated).toBe(1);
    expect(loaded.state.coins).toBe(game.state.coins);
    player.position.y = -1;
    expect(game.surface().ok).toBe(true);
    expect(game.returnToHub().ok).toBe(true);
    expect(game.startExpedition('day').ok).toBe(true);
    expect(game.startDive().ok).toBe(true);
    expect(active(game).bosses.map((entry) => entry.bossId)).toEqual([]);
  });
});
