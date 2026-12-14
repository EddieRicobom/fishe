import { species, type Species } from '../data/species';
import { isGiant } from '../data/big-catches';
import { BOSSES } from '../data/bosses';
import { text } from '../data/game-text';
import {
  AQUARIUM_CAPACITY,
  BAITS,
  BAG_CAPACITY,
  BIOMES,
  DIVE_LICENSES,
  EQUIPMENT,
  FACILITIES,
  FIN_SPEED,
  HARPOON_RANGE,
  LAMP_RANGE,
  NET_RANGE,
  ORDERS,
  RECIPES,
  RESEARCH_PROJECTS,
  TANK_AIR,
  TIER_LABELS,
  type DishBuff,
  type DiveLicense,
  type OrderDefinition,
  type RecipeDefinition,
  type ResearchDefinition,
} from '../data/progression';
import type {
  BaitId,
  BiomeId,
  CatchMethod,
  CatchRecord,
  EquipmentId,
  FacilityId,
  GameState,
  PlayerStats,
  RecipeId,
  ResearchId,
} from './types';
import { DEEP_DEPTH, SEAFLOOR_DEPTH } from './world';

export const levelAt = (xp: number) => 1 + Math.floor(xp / 50);
export const discoveries = (state: GameState) => Object.keys(state.catalog).length;
export const hasResearch = (state: GameState, id: ResearchId) => Boolean(state.research[id]);
export const tierName = (tier: number) => TIER_LABELS[tier - 1] ?? String(tier);

export function mealBuff(meal: RecipeId | null | undefined): DishBuff {
  return meal ? (RECIPES[meal]?.buff ?? {}) : {};
}

export function licenseRequirements(state: GameState, license: DiveLicense) {
  return [
    {
      label: `Reputação ${license.level}`,
      met: levelAt(state.xp) >= license.level,
    },
    ...(license.facilities ?? []).map((id) => ({
      label: FACILITIES[id].name,
      met: state.facilities[id] > 0,
    })),
    ...license.equipment.map(([id, tier]) => ({
      label: `${EQUIPMENT[id].name} ${tierName(tier)}`,
      met: state.equipment[id] >= tier,
    })),
  ];
}

export function nextDiveLicense(state: GameState) {
  return DIVE_LICENSES.find((license) =>
    licenseRequirements(state, license).some(({ met }) => !met),
  );
}

export function licensedDepth(state: GameState): number {
  const next = nextDiveLicense(state);
  return next ? BIOMES[next.biome].depth - 0.3 : SEAFLOOR_DEPTH;
}

export function hasGift(state: GameState, gift: NonNullable<Species['special']>['gift']) {
  return species.some((f) => f.special?.gift === gift && !!state.catalog[f.id]);
}

export function stats(state: GameState): PlayerStats {
  const { equipment } = state;
  const meal = state.expedition?.meal ?? null;
  const buff = mealBuff(meal);
  const maxDepth = state.expedition?.depthLimit ?? licensedDepth(state);
  const tank = equipment.tank - 1;
  const fins = equipment.fins - 1;
  const harpoon = equipment.harpoon - 1;
  const net = equipment.net - 1;
  const lamp = equipment.lamp - 1;
  const bag = equipment.bag - 1;
  return {
    level: levelAt(state.xp),
    maxAir: (TANK_AIR[tank] ?? TANK_AIR[0]) + (hasGift(state, 'air') ? 15 : 0) + (buff.air ?? 0),
    maxHealth: 100,
    maxStamina: 100 + (buff.stamina ?? 0),
    capacity: BAG_CAPACITY[bag] ?? BAG_CAPACITY[0],
    haulWeight:
      state.expedition?.haul.reduce((sum, fish) => sum + (isGiant(fish) ? 0 : fish.weight), 0) ?? 0,
    maxDepth,
    deepUnlocked: maxDepth >= DEEP_DEPTH,
    harpoonRange: HARPOON_RANGE[harpoon] ?? HARPOON_RANGE[0],
    netRange: NET_RANGE[net] ?? NET_RANGE[0],
    speed: (FIN_SPEED[fins] ?? FIN_SPEED[0]) * (1 + (buff.speed ?? 0)),
    lamp: LAMP_RANGE[lamp] ?? LAMP_RANGE[0],
  };
}

export const saleValue = (state: GameState, fish: CatchRecord) =>
  Math.round(fish.value * (state.facilities.market ? 1.25 : 1));

interface MatchRequirements {
  biome?: BiomeId;
  method?: CatchMethod;
  minWeight?: number;
  minRarity?: number;
  distinctSpecies?: boolean;
  id?: string;
}

function matchingFish(requirements: MatchRequirements, inventory: CatchRecord[]): CatchRecord[] {
  const matches = inventory
    .filter(
      (fish) =>
        !isGiant(fish) &&
        (!requirements.biome || fish.biome === requirements.biome) &&
        (!requirements.method || fish.method === requirements.method) &&
        fish.weight >= (requirements.minWeight ?? 0) &&
        fish.rarity >= (requirements.minRarity ?? 0),
    )
    .sort((a, b) => {
      const reserveRod = requirements.id === 'first-crate' ? 1 : 0;
      return (
        (Number(a.method === 'rod') - Number(b.method === 'rod')) * reserveRod || a.value - b.value
      );
    });
  return requirements.distinctSpecies
    ? matches.filter(
        (fish, index, list) =>
          list.findIndex((other) => other.speciesId === fish.speciesId) === index,
      )
    : matches;
}

export function satisfyingFish(order: OrderDefinition, inventory: CatchRecord[]): CatchRecord[] {
  return matchingFish(order, inventory);
}

export function recipeMatches(recipe: RecipeDefinition, inventory: CatchRecord[]): CatchRecord[] {
  return matchingFish(recipe.requirements, inventory);
}

export function orderUnlocked(state: GameState, order: OrderDefinition): boolean {
  return !order.requires || Boolean(state.orders[order.requires]?.completed);
}

export function orderBlocking(
  state: GameState,
  order: OrderDefinition,
): OrderDefinition | undefined {
  return order.requires
    ? ORDERS.find((entry) => entry.id === order.requires && !state.orders[entry.id]?.completed)
    : undefined;
}

export function orderReason(state: GameState, id: string): string | undefined {
  const order = ORDERS.find((entry) => entry.id === id);
  if (!order) return text.orderUnavailable;
  const progress = state.orders[id];
  if (!progress || progress.completed) return text.orderCompleted;
  const blocking = orderBlocking(state, order);
  if (blocking) return text.orderLocked(blocking.title);
  if (state.trip > progress.deadline) return text.orderExpired;
  if (order.boss && !(state.bosses[order.boss]?.defeated > 0))
    return text.bossOrderRequired(BOSSES[order.boss].name);
  if (satisfyingFish(order, state.inventory).length < order.count) return text.orderMissingFish;
}

export function activeOrder(state: GameState): OrderDefinition | undefined {
  return ORDERS.find((order) => !state.orders[order.id]?.completed && orderUnlocked(state, order));
}

export function upgradeReason(state: GameState, id: EquipmentId): string | undefined {
  const tier = state.equipment[id];
  const max = EQUIPMENT[id].tiers.length;
  if (tier >= max) return text.maxTier;
  const next = tier + 1;
  if (next === 3 && (!state.facilities.workshop || levelAt(state.xp) < 3))
    return text.tierRequirements;
  if (next === 4 && (!state.facilities.workshop || levelAt(state.xp) < 5))
    return text.tierIvRequirements;
  if (
    next === 5 &&
    (!state.facilities.workshop ||
      !hasResearch(state, 'pressao') ||
      !state.facilities.research ||
      levelAt(state.xp) < 8)
  )
    return text.tierVRequirements;
  if (state.coins < (EQUIPMENT[id].costs[tier - 1] ?? Infinity)) return text.insufficientCoins;
}

export function facilityMaxLevel(id: FacilityId): number {
  return FACILITIES[id].maxLevel;
}

export function facilityCost(state: GameState, id: FacilityId): number | null {
  const definition = FACILITIES[id];
  const level = state.facilities[id] ?? 0;
  if (level >= definition.maxLevel) return null;
  if (level === 0) return definition.cost;
  return definition.upgradeCosts?.[level - 1] ?? null;
}

export function facilityReason(state: GameState, id: FacilityId): string | undefined {
  const level = state.facilities[id] ?? 0;
  const definition = FACILITIES[id];
  if (level >= definition.maxLevel)
    return definition.maxLevel > 1 ? text.facilityMaxed : text.facilityInstalled;
  const cost = facilityCost(state, id);
  if (cost === null) return text.facilityMaxed;
  if (state.coins < cost) return text.insufficientCoins;
}

export function aquariumCapacity(state: GameState): number {
  const level = state.facilities.aquarium ?? 0;
  return AQUARIUM_CAPACITY[Math.min(AQUARIUM_CAPACITY.length - 1, level)];
}

export function aquariumIncome(state: GameState): number {
  if (!state.facilities.aquarium || state.aquarium.length === 0) return 0;
  let total = state.aquarium.reduce((sum, fish) => sum + 3 + fish.rarity, 0);
  const biomes = new Set(state.aquarium.map((fish) => fish.biome)).size;
  const distinct = new Set(state.aquarium.map((fish) => fish.speciesId)).size;
  total += Math.max(0, biomes - 1) * 6 + Math.max(0, distinct - 1) * 2;
  if (state.aquariumCare > 0) total *= 1.5;
  if (hasResearch(state, 'simbiose')) total *= 1.5;
  return Math.round(total);
}

export function recipeYield(state: GameState): number {
  return hasResearch(state, 'culinaria') ? 2 : 1;
}

export function recipeReason(state: GameState, id: RecipeId): string | undefined {
  const recipe = RECIPES[id];
  if (!recipe) return text.orderUnavailable;
  if ((state.facilities.kitchen ?? 0) < recipe.kitchenLevel)
    return text.kitchenLevelRequired(recipe.kitchenLevel);
  if (recipeMatches(recipe, state.inventory).length < recipe.requirements.count)
    return text.recipeMissing;
}

export function researchRequirements(state: GameState, project: ResearchDefinition) {
  return [
    { label: `Reputação ${project.level}`, met: levelAt(state.xp) >= project.level },
    { label: `${project.discoveries} descobertas`, met: discoveries(state) >= project.discoveries },
    ...(project.requires ?? []).map((id) => ({
      label: RESEARCH_PROJECTS[id].name,
      met: hasResearch(state, id),
    })),
    ...(project.facilities ?? []).map((id) => ({
      label: FACILITIES[id].name,
      met: (state.facilities[id] ?? 0) > 0,
    })),
  ];
}

export function researchReason(state: GameState, id: ResearchId): string | undefined {
  const project = RESEARCH_PROJECTS[id];
  if (!project) return text.orderUnavailable;
  if (state.research[id]) return text.researchCompleted;
  if (!state.facilities.research) return text.researchFacility;
  if (project.requires) {
    const missing = project.requires.find((dependency) => !state.research[dependency]);
    if (missing) return text.researchPrerequisite(RESEARCH_PROJECTS[missing].name);
  }
  for (const facility of project.facilities ?? []) {
    if (!state.facilities[facility]) {
      return text.facilityRequired(FACILITIES[facility].name);
    }
  }
  if (levelAt(state.xp) < project.level) return text.levelRequired(project.level);
  if (discoveries(state) < project.discoveries)
    return text.researchDiscoveries(project.discoveries);
  if (state.coins < project.cost) return text.insufficientCoins;
}

export function baitReason(state: GameState, id: BaitId): string | undefined {
  const bait = BAITS[id];
  if (levelAt(state.xp) < bait.level) return text.levelRequired(bait.level);
  if (bait.facility && !state.facilities[bait.facility])
    return text.facilityRequired(FACILITIES[bait.facility].name);
}
