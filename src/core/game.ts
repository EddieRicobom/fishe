import {
  rodPredators,
  rodPredator,
  giantOf,
  isGiant,
  guideText,
  opportunity,
  type Specimen,
} from '../data/big-catches';
import { BOSSES } from '../data/bosses';
import { makeBosses, updateBosses } from './boss';
import {
  aquariumCapacity,
  aquariumIncome,
  baitReason,
  facilityCost,
  facilityReason,
  hasGift,
  hasResearch,
  licenseRequirements,
  licensedDepth,
  mealBuff,
  nextDiveLicense,
  orderReason,
  orderUnlocked,
  recipeMatches,
  recipeReason,
  recipeYield,
  researchReason,
  saleValue,
  satisfyingFish,
  stats,
  tierName,
  upgradeReason,
} from './economy';
import { avoidReef, blocksSight, terrain } from './terrain';
import { text } from '../data/game-text';
import {
  AQUARIUM_CARE_LIMIT,
  AQUARIUM_FEED_COST,
  AQUARIUM_FEED_TRIPS,
  BAITS,
  BIOMES,
  EQUIPMENT,
  FACILITIES,
  ORDERS,
  RECIPES,
  RESEARCH_PROJECTS,
} from '../data/progression';
import { species, type Species } from '../data/species';
import { SPECIES, conditionsMatch, createFish, updateFish, weightedSpecies } from './fish';
import { makePredators, repel, updatePredators } from './predator';
import { lose, newRod, rodTick } from './rod';
import { SAVE_KEY, browserStorage, freshState, readSave } from './save';
import type {
  ActionResult,
  BaitId,
  BossEntity,
  CatchMethod,
  CatchRecord,
  DiveInput,
  EquipmentId,
  ExpeditionState,
  FacilityId,
  FishEntity,
  GameEvent,
  GameState,
  PlayerState,
  PredatorEntity,
  RecipeId,
  ResearchId,
  Settings,
  StorageLike,
  TimeOfDay,
} from './types';
import {
  BIOME_DEPTHS,
  DEEP_DEPTH,
  DIVE_ENTRY,
  Random,
  SHELTERS,
  add,
  biomeAt,
  clamp,
  direction,
  distance,
  dot,
  isNight,
  keepInWater,
  length,
  normalize,
  scale,
  sub,
  vector,
} from './world';

const fail = (message: string): ActionResult => ({ ok: false, message });
const ok = (message: string): ActionResult => ({ ok: true, message });
const initialSeed = () => Math.floor(Math.random() * 0x100000000);

export class Game {
  state: GameState;
  private events: GameEvent[] = [];
  private elapsedSinceSave = 0;

  constructor(
    private readonly storage: StorageLike | undefined = browserStorage(),
    seed = initialSeed(),
  ) {
    this.state = readSave(storage) ?? freshState(seed);
  }

  stats() {
    return stats(this.state);
  }
  hasSave() {
    return readSave(this.storage) !== null;
  }
  takeEvents(): GameEvent[] {
    return this.events.splice(0);
  }
  forecastHour(): number {
    return [9, 21, 21, 9][this.state.trip % 4];
  }
  deepRequirements(): string {
    const license = nextDiveLicense(this.state);
    return license
      ? licenseRequirements(this.state, license)
          .map(({ label }) => label)
          .join(', ')
      : '';
  }

  save(): ActionResult {
    if (!this.storage) return fail(text.storageUnavailable);
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.state));
      this.elapsedSinceSave = 0;
      return ok(text.saved);
    } catch {
      return fail(text.saveBlocked);
    }
  }

  newGame(seed = initialSeed()): ActionResult {
    const settings = this.state.settings;
    this.state = freshState(seed);
    this.state.settings = settings;
    this.events = [{ type: 'scene', message: text.welcome }];
    return this.save();
  }

  updateSettings(patch: Partial<Settings>): ActionResult {
    Object.assign(this.state.settings, patch);
    return this.save();
  }

  private refreshOrders() {
    for (const order of ORDERS) {
      const progress = this.state.orders[order.id];
      if (!progress || progress.completed || !orderUnlocked(this.state, order)) continue;
      if (this.state.trip > progress.deadline) progress.deadline = this.state.trip + order.duration;
    }
  }

  startExpedition(time?: TimeOfDay): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.expeditionActive);
    const hour = time ? (time === 'day' ? 9 : 21) : this.forecastHour();
    this.state.trip++;
    this.refreshOrders();
    const meal =
      this.state.meal && (this.state.dishes[this.state.meal] ?? 0) > 0 ? this.state.meal : null;
    if (meal) {
      this.state.dishes[meal]--;
      this.state.meal = null;
    }
    const player: PlayerState = {
      position: { ...DIVE_ENTRY },
      velocity: vector(),
      yaw: 0,
      pitch: 0,
      air: 0,
      health: 100,
      stamina: 100,
      weapon: 'harpoon',
      cooldown: 0,
      dodgeCooldown: 0,
      distractionCooldown: 0,
      invulnerability: 0,
      concealed: false,
    };
    this.state.expedition = {
      seed: (this.state.seed + Math.imul(this.state.trip, 2654435761)) >>> 0,
      depthLimit: licensedDepth(this.state),
      clock: 0,
      diveClock: 0,
      hour,
      weather: this.state.forecast,
      bait: this.state.bait,
      player,
      haul: [],
      fish: [],
      predators: [],
      bosses: [],
      rod: newRod(),
      meal,
      deepVisited: false,
      distraction: null,
    };
    const attributes = this.stats();
    this.state.expedition.player.air = attributes.maxAir;
    this.state.expedition.player.stamina = attributes.maxStamina;
    this.state.expedition.depthLimit = attributes.maxDepth;
    return this.changeScene('boat', text.departed);
  }

  startDive(): ActionResult {
    const expedition = this.state.expedition;
    if (!expedition || this.state.scene !== 'boat') return fail(text.diveRequiresBoat);
    const attributes = this.stats();
    if (
      expedition.predators.length === 0 &&
      !expedition.haul.some((f) => f.method === 'net' && isGiant(f))
    ) {
      expedition.fish = createFish(this.state, expedition, attributes.maxDepth);
      expedition.predators = makePredators(attributes.maxDepth);
      // A final net opens a second encounter for previously defeated, uncollected bosses.
      expedition.bosses = makeBosses(attributes.maxDepth).filter(
        ({ bossId }) =>
          !this.state.bosses[bossId]?.defeated ||
          (this.state.equipment.net === 5 && !this.state.catalog[bossId]),
      );
      for (const fish of species) {
        if (
          fish.rarity >= 2 &&
          BIOME_DEPTHS[fish.biome] <= attributes.maxDepth &&
          conditionsMatch(fish, expedition)
        ) {
          this.state.sightings[fish.id] = (this.state.sightings[fish.id] ?? 0) + 1;
        }
      }
    }
    Object.assign(expedition.player, {
      position: { ...DIVE_ENTRY },
      velocity: vector(),
      yaw: 0,
      pitch: 0,
      air: attributes.maxAir,
      stamina: attributes.maxStamina,
      invulnerability: 2,
    });
    expedition.rod = newRod();
    return this.changeScene('dive', text.diveStarted);
  }

  surface(): ActionResult {
    const expedition = this.state.expedition;
    if (!expedition || this.state.scene !== 'dive') return fail(text.alreadyAshore);
    if (expedition.player.position.y < -2.4) return fail(text.tooDeepToSurface);
    expedition.player.air = this.stats().maxAir;
    expedition.player.health = Math.min(100, expedition.player.health + 20);
    return this.changeScene('boat', text.aboard);
  }

  returnToHub(): ActionResult {
    if (this.state.scene !== 'boat') return fail(text.returnRequiresBoat);
    this.finishExpedition();
    return this.changeScene('hub', text.returned);
  }

  cycleRodTarget(): ActionResult {
    const exp = this.state.expedition;
    if (!exp || this.state.scene !== 'boat') return fail(text.rodRequiresBoat);
    if (!['idle', 'lost', 'landed'].includes(exp.rod.phase)) return fail(text.lineOut);
    if (exp.haul.some(isGiant)) return fail(guideText.occupied);
    const next = rodPredators.findIndex((g) => g.id === exp.rod.targetId) + 1;
    const target = rodPredators[next];
    exp.rod.targetId = target && target.tier <= this.state.equipment.rod ? target.id : undefined;
    this.save();
    return ok(exp.rod.targetId ? target.name : 'Pesca costeira');
  }

  rodAction(): ActionResult {
    const expedition = this.state.expedition;
    if (!expedition || this.state.scene !== 'boat') return fail(text.rodRequiresBoat);
    const rod = expedition.rod;
    if (rod.phase === 'bite') {
      Object.assign(rod, { phase: 'reeling', tension: 0.4, timer: 0 });
      return this.report('hook', text.hooked);
    }
    if (rod.phase === 'waiting' || rod.phase === 'reeling') return ok(text.lineOut);
    const target = rodPredator(rod.targetId);
    if (target && this.state.equipment.rod < target.tier) return fail('Melhore a vara na Oficina.');
    if (target && expedition.haul.some(isGiant)) return fail(guideText.occupied);
    const rng = this.random(expedition, 3511);
    const eligible = species.filter(
      (fish) => fish.biome === 0 && fish.depth[0] <= 8 && fish.rarity <= 2,
    );
    const fish =
      target ??
      weightedSpecies(eligible, expedition, this.state.sightings, rng) ??
      SPECIES.sardinha;
    expedition.rod = {
      ...newRod(),
      phase: 'waiting',
      timer: rng.range(2.1, 4.2),
      speciesId: fish.id,
      targetId: target?.id,
      sizeFactor: rng.next(),
    };
    return this.report('cast', text.cast);
  }

  target(): FishEntity | PredatorEntity | BossEntity | null {
    const expedition = this.state.expedition;
    if (!expedition || this.state.scene !== 'dive') return null;
    const player = expedition.player;
    const attributes = this.stats();
    const harpoon = player.weapon === 'harpoon';
    const maxRange = harpoon ? attributes.harpoonRange : attributes.netRange;
    const aim = direction(player.yaw, player.pitch);
    const candidates = [
      ...expedition.fish,
      ...expedition.predators,
      ...expedition.bosses.filter((boss) => boss.phase !== 'defeated'),
    ];
    let best: FishEntity | PredatorEntity | BossEntity | null = null;
    let bestScore = Infinity;
    for (const candidate of candidates) {
      if (!harpoon && 'speciesId' in candidate && !this.netEligible(SPECIES[candidate.speciesId]))
        continue;
      const delta = sub(candidate.position, player.position);
      const gap = length(delta);
      const alignment = gap < 0.35 ? 1 : dot(aim, scale(delta, 1 / gap));
      if (gap > maxRange || alignment < (harpoon ? 0.82 : 0.69)) continue;
      if (terrain.some((r) => blocksSight(player.position, candidate.position, r, -0.18))) continue;
      const window = !harpoon && !('speciesId' in candidate) ? this.giantHint(candidate) : null;
      // A locked animal must never intercept a catchable school.
      const score =
        (1 - alignment) * 5 +
        (gap / maxRange) * 0.65 +
        (window ? (window === guideText.ready ? -0.6 : 3) : 0);
      if (score >= bestScore) continue;
      bestScore = score;
      best = candidate;
    }
    return best;
  }

  giantHint(animal: PredatorEntity | BossEntity): string {
    const entry = giantOf(animal);
    const exp = this.state.expedition;
    if (this.state.equipment.net < entry.tier)
      return 'Requer Rede ' + tierName(entry.tier) + ' na Oficina';
    if (exp?.haul.some(isGiant)) return guideText.occupied;
    const distracted =
      !!exp?.distraction && distance(exp.distraction.position, animal.position) < 4;
    if (opportunity(animal, distracted)) return guideText.ready;
    return 'kind' in animal ? guideText.retreat : guideText.recover;
  }

  fire(): ActionResult {
    const expedition = this.state.expedition;
    if (!expedition || this.state.scene !== 'dive') return fail(text.fireRequiresDive);
    const player = expedition.player;
    if (player.cooldown > 0) return fail(text.reloading);
    if (player.stamina < 8) return fail(text.restNeeded);
    const target = this.target();
    const weapon = player.weapon;
    if (weapon === 'net' && target && !('speciesId' in target)) {
      const hint = this.giantHint(target);
      if (hint !== guideText.ready) return fail(hint);
    }
    player.stamina -= weapon === 'harpoon' ? 8 : 6;
    player.cooldown = weapon === 'harpoon' ? 1.03 : 1.65;
    const end =
      target?.position ??
      add(
        player.position,
        scale(
          direction(player.yaw, player.pitch),
          weapon === 'net' ? this.stats().netRange : this.stats().harpoonRange,
        ),
      );
    this.emit({ type: 'shot', position: player.position, target: end, weapon });
    if (!target) return this.report('miss', weapon === 'net' ? text.netMiss : text.harpoonMiss);
    if (weapon === 'net' && !('speciesId' in target)) {
      const entry = giantOf(target);
      this.capture(entry, 'net', -target.position.y, target.position, target.id, true);
      if ('bossId' in target) this.finishBoss(target);
      else expedition.predators = expedition.predators.filter((a) => a.id !== target.id);
      this.save();
      return ok(text.captureRegistered);
    }
    if ('bossId' in target) return this.hitBoss(target);
    if ('kind' in target) {
      repel(target, player.position);
      return this.report('repel', text.repelled, {
        position: target.position,
        predator: target.kind,
      });
    }
    target.health -= weapon === 'harpoon' ? (this.state.equipment.harpoon >= 2 ? 2 : 1) : 2;
    if (target.health > 0) {
      target.fleeing = 1.3;
      return this.report('notice', text.fishResisted, { position: target.position });
    }
    const gather = [target];
    if (weapon === 'net' && target.school) {
      gather.push(
        ...expedition.fish
          .filter(
            (fish) =>
              fish.id !== target.id &&
              fish.school === target.school &&
              distance(fish.position, target.position) < 2.25,
          )
          .slice(0, 2),
      );
    }
    const landed = new Set<number>();
    for (const fish of gather) {
      if (this.capture(SPECIES[fish.speciesId], weapon, -fish.position.y, fish.position, fish.id))
        landed.add(fish.id);
    }
    expedition.fish = expedition.fish.filter((fish) => !landed.has(fish.id));
    if (landed.size) this.save();
    return landed.size ? ok(text.captureRegistered) : fail(text.bagFull);
  }

  private hitBoss(boss: BossEntity): ActionResult {
    const expedition = this.state.expedition;
    if (!expedition) return fail(text.fireRequiresDive);
    const definition = BOSSES[boss.bossId];
    const tier = this.state.equipment.harpoon;
    const base = tier >= 5 ? 4 : tier >= 4 ? 3 : tier >= 2 ? 2 : 1;
    const exposed = boss.phase === 'recover';
    const damage = base + (exposed ? 2 : 0);
    boss.health = Math.max(0, boss.health - damage);
    if (boss.health > 0) {
      return this.report('notice', text.bossHit(definition.name, damage), {
        position: boss.position,
        boss: boss.bossId,
      });
    }
    const result = this.finishBoss(boss);
    this.save();
    return result;
  }

  private finishBoss(boss: BossEntity) {
    const expedition = this.state.expedition!;
    const definition = BOSSES[boss.bossId];
    boss.health = 0;
    boss.phase = 'defeated';
    boss.timer = 0;
    boss.velocity = vector();
    const record = (this.state.bosses[boss.bossId] ??= { defeated: 0, bestTime: null });
    if (record.defeated > 0)
      return this.report('notice', definition.name + ' · reencontro concluído');
    record.defeated += 1;
    const elapsed = Math.round(expedition.clock * 10) / 10;
    record.bestTime = record.bestTime === null ? elapsed : Math.min(record.bestTime, elapsed);
    this.state.coins += definition.reward.coins;
    this.state.xp += definition.reward.xp;
    return this.report(
      'boss',
      text.bossDefeated(definition.name, definition.reward.coins, definition.reward.xp),
      {
        position: boss.position,
        boss: boss.bossId,
        amount: definition.reward.coins,
      },
    );
  }

  switchWeapon(): ActionResult {
    const player = this.state.expedition?.player;
    if (!player || this.state.scene !== 'dive') return fail(text.equipRequiresDive);
    player.weapon = player.weapon === 'harpoon' ? 'net' : 'harpoon';
    return this.report(
      'notice',
      player.weapon === 'net' ? text.netEquipped : text.harpoonEquipped,
      {
        weapon: player.weapon,
      },
    );
  }

  dodge(): ActionResult {
    const player = this.state.expedition?.player;
    if (!player || this.state.scene !== 'dive') return fail(text.dodgeRequiresDive);
    if (player.dodgeCooldown > 0 || player.stamina < 24) return fail(text.dodgeRestNeeded);
    const escape =
      length(player.velocity) > 0.8
        ? normalize(player.velocity)
        : direction(player.yaw - Math.PI / 2, 0);
    player.velocity = scale(escape, 13.2);
    player.stamina -= 24;
    player.dodgeCooldown = hasGift(this.state, 'agility') ? 1 : 1.55;
    player.invulnerability = 0.75;
    return this.report('dodge', text.dodged, { position: player.position });
  }

  distract(): ActionResult {
    const expedition = this.state.expedition;
    if (!expedition || this.state.scene !== 'dive') return fail(text.distractRequiresDive);
    const player = expedition.player;
    if (player.distractionCooldown > 0) return fail(text.distractionReloading);
    player.distractionCooldown = 14;
    const position = keepInWater(
      add(player.position, scale(direction(player.yaw, player.pitch), 6)),
      this.stats().maxDepth,
    );
    expedition.distraction = { position, time: 6.5 };
    return this.report('distract', text.distracted, { position });
  }

  tick(dt: number, input: DiveInput = {}): void {
    const expedition = this.state.expedition;
    if (!expedition || !Number.isFinite(dt) || dt <= 0) return;
    const elapsed = Math.min(dt, 0.3);
    const steps = Math.ceil(elapsed / 0.04);
    for (let step = 0; step < steps && this.state.expedition; step++)
      this.step(expedition, elapsed / steps, input);
    this.elapsedSinceSave += elapsed;
    if (this.elapsedSinceSave >= 7) {
      this.elapsedSinceSave = 0;
      this.save();
    }
  }

  private step(expedition: ExpeditionState, dt: number, input: DiveInput): void {
    expedition.clock += dt;
    const wasNight = isNight(expedition.hour);
    expedition.hour = (expedition.hour + dt / 20) % 24;
    if (wasNight !== isNight(expedition.hour) && expedition.predators.length > 0) {
      expedition.fish = expedition.fish.filter((fish) =>
        conditionsMatch(SPECIES[fish.speciesId], expedition),
      );
      expedition.fish.push(...createFish(this.state, expedition, expedition.depthLimit, true));
    }
    if (this.state.scene === 'boat') {
      if (
        rodTick(expedition, dt, Boolean(input.reel), this.emit, this.state.equipment.rod) ===
        'landed'
      ) {
        const rod = expedition.rod;
        const predator = rodPredator(rod.speciesId);
        if (
          predator &&
          (this.state.equipment.rod < predator.tier || expedition.haul.some(isGiant))
        ) {
          lose(
            rod,
            this.emit,
            expedition.haul.some(isGiant) ? guideText.occupied : 'Melhore a vara na Oficina.',
          );
          return;
        }
        const regular = SPECIES[rod.speciesId ?? 'sardinha'] ?? SPECIES.sardinha;
        const record = this.capture(
          predator ?? regular,
          'rod',
          predator ? 0 : regular.depth[0],
          undefined,
          0,
          !!predator,
        );
        if (record) {
          Object.assign(expedition.rod, { phase: 'landed', result: record, targetId: undefined });
          this.save();
        } else lose(expedition.rod, this.emit, text.rodFull);
      }
      return;
    }
    expedition.diveClock += dt;
    const player = expedition.player;
    const attributes = this.stats();
    player.yaw = input.yaw ?? player.yaw;
    player.pitch = clamp(input.pitch ?? player.pitch, -1.45, 1.45);
    const desired = add(
      add(
        scale(direction(player.yaw, player.pitch), input.forward ?? 0),
        scale(direction(player.yaw - Math.PI / 2, 0), input.strafe ?? 0),
      ),
      { x: 0, y: input.vertical ?? 0, z: 0 },
    );
    const sprint = Boolean(input.sprint && player.stamina > 1 && length(desired) > 0.05);
    const load = Math.min(1, attributes.haulWeight / attributes.capacity);
    const momentum = player.invulnerability > 0.3 && player.dodgeCooldown > 1.05 ? 2.5 : 6.2;
    const velocity = scale(
      normalize(desired),
      Math.min(1, length(desired)) * attributes.speed * (sprint ? 1.78 : 1) * (1 - load * 0.25),
    );
    player.velocity = add(player.velocity, scale(sub(velocity, player.velocity), dt * momentum));
    player.position = keepInWater(
      avoidReef(
        keepInWater(add(player.position, scale(player.velocity, dt)), attributes.maxDepth),
        0.36,
      ),
      attributes.maxDepth,
    );
    player.concealed =
      !sprint &&
      SHELTERS.some((shelter) => distance(player.position, shelter.position) < shelter.radius);
    player.cooldown = Math.max(0, player.cooldown - dt);
    player.invulnerability = Math.max(0, player.invulnerability - dt);
    player.dodgeCooldown = Math.max(0, player.dodgeCooldown - dt);
    player.distractionCooldown = Math.max(0, player.distractionCooldown - dt);
    if (expedition.distraction) {
      expedition.distraction.time -= dt;
      if (expedition.distraction.time <= 0) expedition.distraction = null;
    }
    const depth = -player.position.y;
    const airEfficiency = hasResearch(this.state, 'conservacao') ? 0.82 : 1;
    const airRate =
      (0.72 + Number(sprint) * 0.42 + Number(depth >= DEEP_DEPTH) * 0.22) * airEfficiency;
    player.air = clamp(player.air + dt * (depth <= 0.63 ? 14 : -airRate), 0, attributes.maxAir);
    player.stamina = clamp(
      player.stamina + dt * (sprint ? -18 : 13 + (this.state.equipment.fins - 1) * 2),
      0,
      attributes.maxStamina,
    );
    if (depth >= DEEP_DEPTH && !expedition.deepVisited) {
      expedition.deepVisited = true;
      this.state.xp += 18;
      this.report('unlock', text.deepReached);
    }
    const defense = 1 - (mealBuff(expedition.meal).defense ?? 0);
    updateFish(expedition, dt, attributes.maxDepth, sprint);
    updatePredators(expedition, dt, attributes.maxDepth, this.emit, defense);
    updateBosses(expedition, dt, attributes.maxDepth, this.emit, defense);
    if (player.air <= 0 || player.health <= 0) this.rescue(player.air <= 0);
  }

  private netEligible(fish: Species): boolean {
    return fish.weight[0] <= 1.05 + (this.state.equipment.net - 1) * 1.03;
  }

  private random(expedition: ExpeditionState, salt: number) {
    return new Random(expedition.seed ^ (Math.floor(expedition.clock * 10000) + salt));
  }

  private capture(
    data: Specimen,
    method: CatchMethod,
    depth: number,
    position?: FishEntity['position'],
    salt = 0,
    transport = false,
  ): CatchRecord | null {
    const expedition = this.state.expedition;
    if (!expedition) return null;
    const scaleFactor =
      method === 'rod' ? (expedition.rod.sizeFactor ?? 0.5) : this.random(expedition, salt).next();
    const weight =
      Math.round((data.weight[0] + (data.weight[1] - data.weight[0]) * scaleFactor) * 100) / 100;
    const attributes = this.stats();
    if (!transport && attributes.haulWeight + weight > attributes.capacity) {
      this.report('notice', text.diveFull);
      return null;
    }
    const buff = mealBuff(expedition.meal);
    const record: CatchRecord = {
      id: `${this.state.trip}-${Object.values(this.state.catalog).reduce((sum, entry) => sum + entry.count, 0) + 1}`,
      speciesId: data.id,
      length: Math.round(data.size[0] + (data.size[1] - data.size[0]) * scaleFactor),
      weight,
      biome: biomeAt(depth),
      depth: Math.round(depth * 10) / 10,
      hour: Math.floor(expedition.hour),
      weather: expedition.weather,
      bait: expedition.bait,
      rarity: data.rarity,
      method,
      value: Math.round(data.value * (0.84 + scaleFactor * 0.32) * (1 + (buff.sale ?? 0))),
    };
    expedition.haul.push(record);
    const known = this.state.catalog[data.id];
    this.state.catalog[data.id] = {
      count: (known?.count ?? 0) + 1,
      maxLength: Math.max(known?.maxLength ?? 0, record.length),
      maxWeight: Math.max(known?.maxWeight ?? 0, weight),
      lastCatch: record,
    };
    if (!known && data.special) this.report('unlock', data.name + ' · ' + data.special.reward);
    this.state.sightings[data.id] = 0;
    this.state.xp += Math.round((9 + data.rarity * 7 + (known ? 0 : 8)) * (1 + (buff.xp ?? 0)));
    this.emit({ type: 'catch', message: text.caught(data.name, record.length), record, position });
    return record;
  }

  private rescue(outOfAir: boolean) {
    const expedition = this.state.expedition;
    if (!expedition) return;
    const loose = expedition.haul.filter((f) => !isGiant(f));
    const lost = Math.ceil(loose.length * 0.38);
    expedition.haul = loose.slice(0, loose.length - lost).concat(expedition.haul.filter(isGiant));
    this.report('rescue', text.rescue(outOfAir, lost), { amount: lost });
    this.finishExpedition();
    this.changeScene('hub', text.rescued);
  }

  private finishExpedition() {
    const expedition = this.state.expedition;
    if (!expedition) return;
    this.state.inventory.push(...expedition.haul);
    if (this.state.facilities.aquarium && (expedition.haul.length > 0 || expedition.clock >= 30)) {
      const income = aquariumIncome(this.state);
      this.state.coins += income;
      if (income > 0 && this.state.aquariumCare > 0) this.state.aquariumCare--;
    }
    this.state.expedition = null;
    this.state.forecast = this.state.trip % 2 === 0 ? 'clear' : 'rain';
    this.reportDepthUnlock(expedition.depthLimit);
  }

  private changeScene(scene: GameState['scene'], message: string) {
    this.state.scene = scene;
    this.save();
    return this.report('scene', message);
  }

  private emit = (event: GameEvent) => {
    this.events.push(event);
  };

  private report(
    type: GameEvent['type'],
    message: string,
    details: Partial<GameEvent> = {},
  ): ActionResult {
    this.emit({ ...details, type, message });
    return ok(message);
  }

  orderMatches(id: string): CatchRecord[] {
    const order = ORDERS.find((entry) => entry.id === id);
    return order ? satisfyingFish(order, this.state.inventory) : [];
  }

  saleValue(id: string): number {
    const fish = this.state.inventory.find((entry) => entry.id === id);
    return fish ? saleValue(this.state, fish) : 0;
  }

  selectBait(id: BaitId): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.baitRequiresHub);
    const reason = baitReason(this.state, id);
    if (reason) return fail(reason);
    this.state.bait = id;
    this.save();
    return ok(text.baitSelected(BAITS[id].name));
  }

  buyEquipment(id: EquipmentId): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.equipmentRequiresHub);
    const reason = upgradeReason(this.state, id);
    if (reason) return fail(reason);
    const previousDepth = this.stats().maxDepth;
    this.state.coins -= EQUIPMENT[id].costs[this.state.equipment[id] - 1];
    this.state.equipment[id]++;
    return this.purchase(
      text.equipmentUpgraded(EQUIPMENT[id].name, this.state.equipment[id]),
      previousDepth,
    );
  }

  buyFacility(id: FacilityId): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.facilityRequiresHub);
    const reason = facilityReason(this.state, id);
    const cost = facilityCost(this.state, id);
    if (reason || cost === null) return fail(reason ?? text.facilityMaxed);
    const previousDepth = this.stats().maxDepth;
    this.state.coins -= cost;
    this.state.facilities[id]++;
    return this.purchase(
      text.facilityUpgraded(FACILITIES[id].name, this.state.facilities[id]),
      previousDepth,
    );
  }

  private purchase(message: string, previousDepth: number): ActionResult {
    this.save();
    this.reportDepthUnlock(previousDepth);
    return this.report('upgrade', message);
  }

  private reportDepthUnlock(previousDepth: number) {
    const depth = this.stats().maxDepth;
    if (depth > previousDepth)
      this.report('unlock', text.depthLicense(BIOMES[biomeAt(depth)].name));
  }

  fulfillOrder(id: string): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.orderRequiresHub);
    const reason = orderReason(this.state, id);
    if (reason) return fail(reason);
    const order = ORDERS.find((entry) => entry.id === id)!;
    const matches = new Set(
      this.orderMatches(id)
        .slice(0, order.count)
        .map((fish) => fish.id),
    );
    this.state.inventory = this.state.inventory.filter((fish) => !matches.has(fish.id));
    const previousDepth = this.stats().maxDepth;
    this.state.orders[id].completed = true;
    for (const next of ORDERS) {
      if (next.requires !== id) continue;
      const progress = this.state.orders[next.id];
      if (progress && !progress.completed) progress.deadline = this.state.trip + next.duration;
    }
    this.state.coins += order.reward;
    this.state.xp += order.xp;
    this.save();
    this.reportDepthUnlock(previousDepth);
    return this.report('order', text.orderDelivered(order.npc, order.reward), {
      amount: order.reward,
    });
  }

  sell(id: string): ActionResult {
    return this.sellMatching((fish) => fish.id === id);
  }
  sellAll(): ActionResult {
    return this.sellMatching(() => true);
  }

  private sellMatching(matches: (fish: CatchRecord) => boolean): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.saleRequiresHub);
    let total = 0;
    this.state.inventory = this.state.inventory.filter((fish) => {
      if (!matches(fish)) return true;
      total += saleValue(this.state, fish);
      return false;
    });
    if (!total) return fail(text.inventoryEmpty);
    this.state.coins += total;
    this.save();
    return this.report('sale', text.saleCompleted(total), { amount: total });
  }

  cook(id: RecipeId): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.cookingRequiresHub);
    const reason = recipeReason(this.state, id);
    if (reason) return fail(reason);
    const recipe = RECIPES[id];
    const matches = new Set(
      recipeMatches(recipe, this.state.inventory)
        .slice(0, recipe.requirements.count)
        .map((fish) => fish.id),
    );
    this.state.inventory = this.state.inventory.filter((fish) => !matches.has(fish.id));
    const portions = recipeYield(this.state);
    const previousDepth = this.stats().maxDepth;
    this.state.dishes[id] = (this.state.dishes[id] ?? 0) + portions;
    this.state.xp += 5;
    this.save();
    this.reportDepthUnlock(previousDepth);
    return this.report('cook', text.dishCooked(recipe.name, portions), { amount: portions });
  }

  selectMeal(id: RecipeId | null): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.cookingRequiresHub);
    if (id === null) {
      this.state.meal = null;
      this.save();
      return this.report('notice', text.mealCleared);
    }
    const recipe = RECIPES[id];
    if (!recipe) return fail(text.orderUnavailable);
    if ((this.state.dishes[id] ?? 0) <= 0) return fail(text.dishUnavailable);
    this.state.meal = id;
    this.save();
    return this.report('notice', text.mealSelected(recipe.name));
  }

  feedAquarium(): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.aquariumRequiresHub);
    if (!this.state.facilities.aquarium) return fail(text.aquariumNeedsTank);
    if (!this.state.aquarium.length) return fail(text.aquariumEmpty);
    if (this.state.aquariumCare >= AQUARIUM_CARE_LIMIT) return fail(text.aquariumCareFull);
    if (this.state.coins < AQUARIUM_FEED_COST) return fail(text.insufficientCoins);
    this.state.coins -= AQUARIUM_FEED_COST;
    const granted = Math.min(AQUARIUM_FEED_TRIPS, AQUARIUM_CARE_LIMIT - this.state.aquariumCare);
    this.state.aquariumCare += granted;
    this.save();
    return this.report('notice', text.aquariumFed(granted));
  }

  researchProject(id: ResearchId): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.researchRequiresHub);
    const reason = researchReason(this.state, id);
    if (reason) return fail(reason);
    const project = RESEARCH_PROJECTS[id];
    const previousDepth = this.stats().maxDepth;
    this.state.coins -= project.cost;
    this.state.research[id] = true;
    this.save();
    this.reportDepthUnlock(previousDepth);
    return this.report('research', text.researchDone(project.name), { amount: project.cost });
  }

  exhibit(id: string): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.aquariumRequiresHub);
    if (this.state.aquarium.length >= aquariumCapacity(this.state)) return fail(text.aquariumFull);
    const index = this.state.inventory.findIndex((fish) => fish.id === id);
    if (index < 0) return fail(text.fishUnavailable);
    this.state.aquarium.push(this.state.inventory.splice(index, 1)[0]);
    this.save();
    return this.report('notice', text.exhibited);
  }

  removeExhibit(id: string): ActionResult {
    if (this.state.scene !== 'hub') return fail(text.aquariumRequiresHub);
    const index = this.state.aquarium.findIndex((fish) => fish.id === id);
    if (index < 0) return fail(text.exhibitUnavailable);
    this.state.inventory.push(this.state.aquarium.splice(index, 1)[0]);
    this.save();
    return this.report('notice', text.exhibitRemoved);
  }
}
