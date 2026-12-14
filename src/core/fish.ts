import { avoidReef } from './terrain';
import { species, type Species } from '../data/species';
import type { BaitId, ExpeditionState, FishEntity, GameState, Vec3 } from './types';
import {
  BIOME_DEPTHS,
  Random,
  add,
  clamp,
  distance,
  heading,
  isNight,
  keepInWater,
  mix,
  normalize,
  scale,
  sub,
  vector,
} from './world';

export const SPECIES = Object.fromEntries(species.map((fish) => [fish.id, fish]));
export const BAIT_INDEX: Record<BaitId, number> = { crumb: 0, shrimp: 1, lure: 2, glow: 2 };
const RARITY_WEIGHT = [26, 15, 4.25, 1.6, 0.64, 0.2];

export function conditionsMatch(fish: Species, expedition: ExpeditionState): boolean {
  return (
    (fish.time === 'any' || isNight(expedition.hour) === (fish.time === 'night')) &&
    (fish.weather === 'any' || fish.weather === expedition.weather) &&
    (fish.rarity < 2 || fish.bait.includes(BAIT_INDEX[expedition.bait]))
  );
}

export function weightedSpecies(
  pool: Species[],
  expedition: ExpeditionState,
  sightings: Record<string, number>,
  rng: Random,
): Species | undefined {
  const choices = pool
    .filter((fish) => conditionsMatch(fish, expedition))
    .map((fish) => ({
      fish,
      weight:
        (RARITY_WEIGHT[fish.rarity] ?? 0.2) *
        (fish.bait.includes(BAIT_INDEX[expedition.bait]) ? 1 : 0.28) *
        (1 + Math.min(8, sightings[fish.id] ?? 0) * 0.85),
    }));
  let roll = rng.range(
    0,
    choices.reduce((sum, entry) => sum + entry.weight, 0),
  );
  for (const { fish, weight } of choices) {
    roll -= weight;
    if (roll < 0) return fish;
  }
  return choices.at(-1)?.fish;
}

function fishAt(
  id: number,
  fish: Species,
  position: Vec3,
  school: number,
  rng: Random,
): FishEntity {
  return {
    id,
    speciesId: fish.id,
    position,
    velocity: vector(),
    yaw: rng.range(-Math.PI, Math.PI),
    school,
    health: fish.rarity >= 4 ? 2 : 1,
    fleeing: 0,
    phase: rng.range(0, Math.PI * 2),
  };
}

export function createFish(
  state: GameState,
  expedition: ExpeditionState,
  limit: number,
  timedOnly = false,
): FishEntity[] {
  const rng = new Random(
    timedOnly ? expedition.seed ^ Math.floor(expedition.clock * 10) : expedition.seed,
  );
  const starting = [
    ['sardinha', 0, -2.15, -3.6],
    ['sardinha', -0.55, -2.5, -4.2],
    ['sardinha', 0.42, -2.3, -4.6],
    ['corcoroca', -1.4, -2.7, -5.3],
    ['donzela', 1.7, -2.1, -5.4],
  ] as const;
  const entities = timedOnly
    ? []
    : starting.map(([name, x, y, z], index) =>
        fishAt(index + 1, SPECIES[name], { x, y, z }, index < 3 ? 1 : 0, rng),
      );
  const idOffset = timedOnly ? expedition.fish.reduce((max, fish) => Math.max(max, fish.id), 5) : 0;
  let nextSchool = timedOnly
    ? expedition.fish.reduce((max, fish) => Math.max(max, fish.school), 1) + 1
    : 2;

  function addGroup(
    fish: Species,
    distanceMin: number,
    distanceMax: number,
    preferredAngle?: number,
  ) {
    const angle = preferredAngle ?? rng.range(-Math.PI, Math.PI);
    const radius = rng.range(distanceMin, distanceMax);
    const depth = rng.range(fish.depth[0] + 0.12, fish.depth[1] - 0.25);
    const center = { x: Math.sin(angle) * radius, y: -depth, z: -Math.cos(angle) * radius };
    const count = fish.behavior === 'school' ? (rng.next() < 0.5 ? 5 : 6) : 1;
    const school = count > 1 ? nextSchool++ : 0;
    for (let i = 0; i < count; i++) {
      const position = add(center, {
        x: rng.range(-2.1, 2.1),
        y: rng.range(-0.9, 0.9),
        z: rng.range(-2.1, 2.1),
      });
      position.y = clamp(position.y, -fish.depth[1], -fish.depth[0]);
      entities.push(fishAt(idOffset + entities.length + 1, fish, position, school, rng));
    }
  }

  for (const [biome, minDepth] of BIOME_DEPTHS.entries()) {
    if (minDepth > limit) break;
    const available = species.filter(
      (fish) => fish.biome === biome && (!timedOnly || fish.time !== 'any'),
    );
    for (const fish of available) {
      if (!conditionsMatch(fish, expedition)) continue;
      if (fish.rarity <= 1) {
        addGroup(fish, 5, 13, rng.range(-1.2, 1.2));
        continue;
      }
      const attempts = state.sightings[fish.id] ?? 0;
      const chance = [0.0, 0.0, 0.63, 0.47, 0.35, 0.22][fish.rarity] ?? 0.22;
      const researchBoost = state.research?.acustica ? 0.08 : 0;
      if (
        rng.next() <=
          Math.min(
            1,
            chance +
              attempts * 0.27 +
              researchBoost +
              (expedition.bait === 'glow' && isNight(expedition.hour) ? 0.16 : 0),
          ) ||
        attempts >= 3
      ) {
        addGroup(fish, 6, 13, rng.range(-0.75, 0.75));
      }
    }
    for (let i = 0; !timedOnly && i < (biome === 0 ? 15 : biome === 1 ? 12 : 5); i++) {
      const fish = weightedSpecies(
        available.filter((entry) => entry.rarity < 4),
        expedition,
        state.sightings,
        rng,
      );
      if (fish) addGroup(fish, 10, 36);
    }
  }
  return entities;
}

export function updateFish(
  expedition: ExpeditionState,
  dt: number,
  maxDepth: number,
  sprinting: boolean,
): void {
  const centers = new Map<number, { sum: Vec3; members: FishEntity[] }>();
  for (const fish of expedition.fish) {
    if (!fish.school) continue;
    const school = centers.get(fish.school);
    if (school) {
      school.sum = add(school.sum, fish.position);
      school.members.push(fish);
    } else centers.set(fish.school, { sum: fish.position, members: [fish] });
  }
  const player = expedition.player;
  for (const fish of expedition.fish) {
    // Freeze distant layers as a unit, keeping school cohesion and save determinism.
    if (Math.abs(fish.position.y - player.position.y) > 35) continue;
    const data = SPECIES[fish.speciesId];
    if (!data) continue;
    const time = expedition.diveClock;
    const away = sub(fish.position, player.position);
    const playerDistance = distance(fish.position, player.position);
    const starter = fish.id <= 5 && time < 5;
    const direction = time * 0.2 + (fish.school ? fish.school : fish.phase);
    const swim = {
      x: Math.sin(direction),
      y: Math.cos(time * 0.7 + fish.phase) * (data.behavior === 'hover' ? 0.05 : 0.25),
      z: Math.cos(direction),
    };
    let speed = starter
      ? 0.25
      : {
          school: 1,
          dart: 1.13,
          hide: 0.36,
          graze: 0.56,
          curious: 0.65,
          hover: 0.27,
          wander: 0.85,
          glide: 0.73,
          migrate: 1.2,
          spiral: 0.91,
          ambush: 0.1,
        }[data.behavior];
    let movement = scale(swim, speed);
    if (
      !starter &&
      playerDistance < (sprinting ? 4.5 : 1.7) &&
      data.behavior !== 'curious' &&
      !player.concealed
    )
      fish.fleeing = Math.max(fish.fleeing, 1.05);
    if (fish.fleeing > 0) {
      fish.fleeing -= dt;
      speed = data.behavior === 'dart' ? 4.15 : 2.75;
      movement = scale(normalize(away), speed);
    } else {
      const center = centers.get(fish.school);
      if (center) {
        const toCenter = sub(scale(center.sum, 1 / center.members.length), fish.position);
        movement = add(movement, scale(toCenter, 0.32));
        for (const neighbor of center.members) {
          if (neighbor.id === fish.id || neighbor.school !== fish.school) continue;
          const apart = sub(fish.position, neighbor.position);
          const gap = Math.hypot(apart.x, apart.y, apart.z);
          if (gap > 0 && gap < 0.95) movement = add(movement, scale(apart, (0.95 - gap) / gap));
        }
      }
      if (data.behavior === 'curious' && playerDistance < 6 && playerDistance > 2.5)
        movement = scale(normalize(away), -0.95);
      if (data.behavior === 'dart')
        movement = scale(movement, 1 + Math.max(0, Math.sin(time * 3 + fish.phase)) ** 5 * 1.65);
      if (data.behavior === 'ambush') {
        const burst = (time + fish.phase * 2) % 9;
        movement = scale(swim, burst < 0.94 ? 3.3 : 0.048);
      } else if (data.behavior === 'spiral') {
        const a = time * 0.92 + fish.phase;
        movement = { x: Math.cos(a), z: Math.sin(a), y: 0.62 * Math.sin(a * 0.32) };
      } else if (data.behavior === 'migrate') {
        const lane = fish.phase;
        const stride = 1.55 * Math.sin(time * 0.13 + lane);
        movement = {
          x: stride * Math.cos(lane),
          z: stride * Math.sin(lane),
          y: 0.34 * Math.cos(time * 0.32 + lane),
        };
      }
      if (data.behavior === 'hide') movement.y *= 0.15;
      if (data.special?.motion === 'camouflage') {
        // Still for most of its cycle, then an abrupt flutter across the reef.
        const beat = (time + fish.phase) % 7;
        movement = scale(swim, beat < 5 ? 0.018 : 1.54);
        movement.y = 0.21 * Math.sin(beat * 2);
      } else if (data.special?.motion === 'orbit') {
        const angle = time * 0.47 + fish.phase;
        movement = {
          x: Math.sin(angle) * 1.11,
          y: 0.56 * Math.cos(angle * 2),
          z: Math.cos(angle) * 1.11,
        };
      }
      if (data.behavior === 'graze') movement.y += Math.sin(time * 0.9 + fish.phase) * 0.22;
    }
    fish.velocity = {
      x: mix(fish.velocity.x, movement.x, 3 * dt),
      y: mix(fish.velocity.y, movement.y, 3 * dt),
      z: mix(fish.velocity.z, movement.z, 3 * dt),
    };
    fish.position = avoidReef(
      keepInWater(add(fish.position, scale(fish.velocity, dt)), maxDepth, 39),
    );
    fish.position.y = clamp(
      fish.position.y,
      -Math.min(maxDepth, data.depth[1], (BIOME_DEPTHS[data.biome + 1] ?? 101) - 0.1),
      -data.depth[0],
    );
    if (Math.abs(fish.velocity.x) + Math.abs(fish.velocity.z) > 0.06)
      fish.yaw = heading(fish.velocity);
  }
}
