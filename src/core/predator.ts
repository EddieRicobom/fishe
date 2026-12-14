import { avoidReef, blocksSight, terrain } from './terrain';
import { text } from '../data/game-text';
import type {
  ExpeditionState,
  GameEvent,
  PredatorEntity,
  PredatorKind,
  PredatorPhase,
  Vec3,
} from './types';
import { add, distance, heading, keepInWater, mix, normalize, scale, sub, vector } from './world';

const ATTACK = {
  stalker: {
    name: text.stalker,
    detect: 12,
    windup: 1.6,
    patrol: 1.8,
    chase: 9.2,
    reach: 1.65,
    damage: 32,
  },
  territorial: {
    name: text.shark,
    detect: 9.6,
    windup: 1.25,
    patrol: 1.45,
    chase: 5.2,
    reach: 1.55,
    damage: 25,
  },
  ambush: {
    name: text.eel,
    detect: 6.6,
    windup: 0.95,
    patrol: 0.7,
    chase: 7.7,
    reach: 1.7,
    damage: 34,
  },
};

export function makePredators(limit: number): PredatorEntity[] {
  function create(id: number, kind: PredatorKind, home: Vec3): PredatorEntity {
    return {
      id,
      kind,
      position: { ...home },
      home,
      velocity: vector(),
      yaw: 0,
      phase: 'patrol',
      timer: 0,
      health: 2,
    };
  }
  const predators = [
    create(1001, 'territorial', { x: 4.8, y: -7.5, z: -15 }),
    create(1002, 'ambush', { x: -5.5, y: -13, z: -11.7 }),
  ];
  if (limit >= 20)
    predators.push(
      create(1003, 'territorial', { x: 3, y: -30, z: -17 }),
      create(1004, 'ambush', { x: -8, y: -34, z: -10 }),
    );
  for (const [index, y] of [-52, -71, -91].entries()) {
    if (limit >= -y) predators.push(create(1005 + index, 'stalker', { x: 2, y, z: -11 }));
  }
  return predators;
}

function transition(entity: PredatorEntity, phase: PredatorPhase, timer: number) {
  entity.phase = phase;
  entity.timer = timer;
}

export function repel(entity: PredatorEntity, player: Vec3): void {
  entity.health = Math.max(0, entity.health - 1);
  entity.velocity = scale(normalize(sub(entity.position, player)), entity.health ? 5.2 : 7.4);
  transition(entity, 'retreat', entity.health ? 7.5 : 13);
}

export function updatePredators(
  expedition: ExpeditionState,
  dt: number,
  maxDepth: number,
  emit: (event: GameEvent) => void,
  damageScale = 1,
): void {
  for (const animal of expedition.predators) {
    const player = expedition.player;
    const config = ATTACK[animal.kind];
    const stalker = animal.kind === 'stalker';
    const ambush = animal.kind === 'ambush';
    const playerGap = distance(animal.position, player.position);
    const loseInterest =
      playerGap > (ambush ? 12 : 19) ||
      distance(animal.home, player.position) > (ambush ? 15 : 24) ||
      player.concealed ||
      Boolean(expedition.distraction);
    const clock = expedition.clock * (ambush ? 0.8 : 0.46) + animal.id;
    const patrol = add(animal.home, {
      x: Math.sin(clock) * (ambush ? 0.95 : 4.4),
      y: Math.sin(clock * 0.6) * 0.5,
      z: Math.cos(clock) * (ambush ? 1.15 : 4.7),
    });
    let target = patrol;
    let speed = config.patrol;
    animal.timer -= dt;
    switch (animal.phase) {
      case 'patrol': {
        const distraction = expedition.distraction;
        if (distraction && distance(animal.position, distraction.position) < 18) {
          target = distraction.position;
          speed = ambush ? 2.2 : 3.1;
          break;
        }
        if (
          playerGap < config.detect &&
          !player.concealed &&
          !terrain.some((r) => blocksSight(player.position, animal.position, r))
        )
          transition(animal, 'detect', ambush ? 0.22 : 0.6);
        break;
      }
      case 'detect':
        target = player.position;
        speed = ambush ? 0.15 : 2.2;
        if (loseInterest) transition(animal, 'retreat', 2.6);
        else if (animal.timer <= 0) {
          transition(animal, 'windup', config.windup);
          emit({
            type: 'warning',
            message: text.attackWarning(config.name),
            position: animal.position,
            predator: animal.kind,
          });
        }
        break;
      case 'windup':
        target = player.position;
        speed = ambush ? 0.02 : 0.45;
        if (stalker) {
          // Circle before committing to a straight run. A lateral dodge breaks the line.
          const side = normalize(sub(player.position, animal.position));
          target = add(animal.position, { x: -side.z * 3, y: 0, z: side.x * 3 });
          speed = 2.8;
          if (animal.timer <= 0) animal.yaw = heading(side);
        }
        if (loseInterest) transition(animal, 'retreat', 2.8);
        else if (animal.timer <= 0)
          transition(animal, 'chase', stalker ? 1.65 : ambush ? 1.7 : 4.8);
        break;
      case 'chase':
        target = player.position;
        if (stalker)
          target = add(animal.position, {
            x: -Math.sin(animal.yaw) * 6,
            y: player.position.y - animal.position.y,
            z: -Math.cos(animal.yaw) * 6,
          });
        speed = config.chase;
        if (loseInterest || animal.timer <= 0) transition(animal, 'retreat', 3.7);
        else if (playerGap <= config.reach) transition(animal, 'bite', ambush ? 0.11 : 0.2);
        break;
      case 'bite':
        target = player.position;
        speed = config.chase * 0.5;
        if (animal.timer <= 0) {
          if (!loseInterest && playerGap < config.reach + 0.6 && player.invulnerability <= 0) {
            const damage = Math.max(1, Math.round(config.damage * damageScale));
            player.health = Math.max(0, player.health - damage);
            player.invulnerability = 1.15;
            emit({
              type: 'damage',
              message: text.predatorBite(config.name),
              amount: damage,
              position: player.position,
              predator: animal.kind,
            });
          }
          transition(animal, 'retreat', ambush ? 4.8 : 5.6);
        }
        break;
      case 'retreat':
        target = animal.home;
        speed = 3.9;
        if (playerGap < 3)
          target = add(animal.position, scale(normalize(sub(animal.position, player.position)), 6));
        if (animal.timer <= 0) {
          animal.health = 2;
          transition(animal, 'patrol', 0);
        }
        break;
    }
    const offset = sub(target, animal.position);
    const next = scale(normalize(offset), Math.min(speed, distance(target, animal.position) * 2));
    animal.velocity = {
      x: mix(animal.velocity.x, next.x, dt * 4),
      y: mix(animal.velocity.y, next.y, dt * 4),
      z: mix(animal.velocity.z, next.z, dt * 4),
    };
    animal.position = avoidReef(
      keepInWater(add(animal.position, scale(animal.velocity, dt)), maxDepth),
      0.38,
    );
    if (stalker && animal.phase === 'chase') continue;
    const pointing =
      animal.phase === 'windup' ? sub(player.position, animal.position) : animal.velocity;
    if (Math.abs(pointing.x) + Math.abs(pointing.z) > 0.06) animal.yaw = heading(pointing);
  }
}
