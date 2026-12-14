import { BOSSES } from '../data/bosses';
import { text } from '../data/game-text';
import { avoidReef } from './terrain';
import type {
  BossEntity,
  BossId,
  BossPhase,
  BossRecord,
  ExpeditionState,
  GameEvent,
  Vec3,
} from './types';
import {
  add,
  direction,
  distance,
  heading,
  keepInWater,
  mix,
  normalize,
  scale,
  sub,
  vector,
} from './world';

export function makeBosses(
  limit: number,
  defeated?: Partial<Record<BossId, BossRecord>>,
): BossEntity[] {
  return (Object.keys(BOSSES) as BossId[])
    .filter((id) => BOSSES[id].depth <= limit && !(defeated?.[id]?.defeated ?? 0))
    .map((bossId, index) => {
      const definition = BOSSES[bossId];
      return {
        id: 2001 + index,
        bossId,
        position: { ...definition.home },
        home: { ...definition.home },
        velocity: vector(),
        yaw: index * 1.7,
        phase: 'patrol',
        timer: 0,
        health: definition.health,
        maxHealth: definition.health,
        enraged: false,
      };
    });
}

function transition(boss: BossEntity, phase: BossPhase, timer: number): void {
  boss.phase = phase;
  boss.timer = timer;
}

function tether(position: Vec3, home: Vec3, limit: number): Vec3 {
  const dx = position.x - home.x;
  const dz = position.z - home.z;
  const horizontal = Math.hypot(dx, dz);
  if (horizontal <= limit) return position;
  const factor = limit / horizontal;
  position.x = home.x + dx * factor;
  position.z = home.z + dz * factor;
  return position;
}

export function updateBosses(
  expedition: ExpeditionState,
  dt: number,
  maxDepth: number,
  emit: (event: GameEvent) => void,
  damageScale = 1,
): void {
  const player = expedition.player;
  for (const boss of expedition.bosses) {
    if (boss.phase === 'defeated') continue;
    const definition = BOSSES[boss.bossId];
    if (!definition) continue;
    const gap = distance(boss.position, player.position);
    const playerFromHome = distance(player.position, boss.home);
    const enraged = boss.health <= boss.maxHealth * 0.4;
    if (enraged && !boss.enraged) {
      boss.enraged = true;
      emit({
        type: 'warning',
        message: text.bossEnraged(definition.name),
        position: boss.position,
        boss: boss.bossId,
      });
    }
    const speedScale = boss.enraged ? 1.18 : 1;
    const timerScale = boss.enraged ? 0.78 : 1;
    const clock = expedition.clock * 0.72 + boss.id * 0.31;
    const retreated = playerFromHome > definition.arena + 7 || gap > 32;
    let target = add(boss.home, {
      x: Math.sin(clock * 1.7) * 2.6,
      y: Math.sin(clock * 1.1) * 0.7,
      z: Math.cos(clock * 1.7) * 2.6,
    });
    let speed = 1.9;
    let charging = false;
    boss.timer -= dt;

    switch (boss.phase) {
      case 'patrol':
        if (gap < definition.detect && playerFromHome < definition.arena + 5) {
          transition(boss, 'circle', definition.circleTime * timerScale);
          emit({
            type: 'warning',
            message: text.bossAwakened(definition.name),
            position: boss.position,
            boss: boss.bossId,
          });
        }
        break;
      case 'circle': {
        const angle = clock * 2.1;
        const radius = definition.arena * 0.4;
        target = add(boss.home, {
          x: Math.cos(angle) * radius,
          y: Math.sin(clock * 1.4) * 1.7,
          z: Math.sin(angle) * radius,
        });
        speed = definition.circleSpeed * speedScale;
        if (retreated) transition(boss, 'retreat', 2.4);
        else if (boss.timer <= 0) {
          boss.yaw = heading(sub(player.position, boss.position));
          transition(boss, 'windup', definition.windupTime * timerScale);
          emit({
            type: 'warning',
            message: text.bossAttack(definition.name),
            position: boss.position,
            boss: boss.bossId,
          });
        }
        break;
      }
      case 'windup':
        target = boss.position;
        speed = 0.3;
        boss.yaw = heading(sub(player.position, boss.position));
        if (retreated) transition(boss, 'retreat', 2.4);
        else if (boss.timer <= 0) {
          boss.yaw = heading(sub(player.position, boss.position));
          transition(boss, 'charge', definition.chargeTime * (boss.enraged ? 0.92 : 1));
        }
        break;
      case 'charge': {
        charging = true;
        target = add(boss.position, scale(direction(boss.yaw, 0), 6));
        speed = definition.chargeSpeed * speedScale;
        if (gap <= definition.reach && player.invulnerability <= 0) {
          const damage = Math.max(
            1,
            Math.round(definition.damage * (boss.enraged ? 1.15 : 1) * damageScale),
          );
          player.health = Math.max(0, player.health - damage);
          player.invulnerability = 1.15;
          emit({
            type: 'damage',
            message: text.predatorBite(definition.name),
            amount: damage,
            position: player.position,
            boss: boss.bossId,
          });
          transition(boss, 'recover', definition.recoverTime * timerScale);
          charging = false;
          speed = 0.4;
        } else if (boss.timer <= 0) {
          transition(boss, 'recover', definition.recoverTime * timerScale);
        }
        break;
      }
      case 'recover':
        target = add(boss.home, {
          x: Math.sin(clock * 0.8) * 1.3,
          y: Math.sin(clock * 1.5) * 0.5,
          z: Math.cos(clock * 0.8) * 1.3,
        });
        speed = 0.55;
        if (retreated) transition(boss, 'retreat', 2.2);
        else if (boss.timer <= 0) transition(boss, 'circle', definition.circleTime * timerScale);
        break;
      case 'retreat':
        target = boss.home;
        speed = 5.8;
        if (boss.timer <= 0) {
          boss.health = boss.maxHealth;
          boss.enraged = false;
          transition(boss, 'patrol', 0);
        }
        break;
    }

    if (charging) {
      const launch = scale(direction(boss.yaw, 0), definition.chargeSpeed * speedScale);
      boss.velocity = { x: launch.x, y: mix(boss.velocity.y, 0, dt * 5), z: launch.z };
    } else {
      const offset = sub(target, boss.position);
      const gapToTarget = distance(target, boss.position);
      const desired = scale(normalize(offset), Math.min(speed, gapToTarget * 2));
      boss.velocity = {
        x: mix(boss.velocity.x, desired.x, dt * (boss.phase === 'recover' ? 5 : 3.2)),
        y: mix(boss.velocity.y, desired.y, dt * 3.2),
        z: mix(boss.velocity.z, desired.z, dt * (boss.phase === 'recover' ? 5 : 3.2)),
      };
    }
    let next = add(boss.position, scale(boss.velocity, dt));
    next = keepInWater(next, maxDepth);
    next = avoidReef(next, 0.55);
    next = tether(next, boss.home, definition.arena + 5);
    boss.position = keepInWater(next, maxDepth);
    if (!charging && Math.abs(boss.velocity.x) + Math.abs(boss.velocity.z) > 0.06) {
      boss.yaw = heading(boss.velocity);
    }
  }
}
