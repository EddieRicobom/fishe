import { species, type Species } from '../data/species';
import { text } from '../data/game-text';
import {
  BAITS,
  BIOMES,
  DIVE_LICENSES,
  EQUIPMENT,
  FACILITIES,
  FIN_SPEED,
  ORDERS,
  TANK_AIR,
  type DiveLicense,
  type OrderDefinition,
} from '../data/progression';
import type { BaitId, CatchRecord, EquipmentId, FacilityId, GameState, PlayerStats } from './types';
import { DEEP_DEPTH, SEAFLOOR_DEPTH } from './world';

export const levelAt = (xp: number) => 1 + Math.floor(xp / 50);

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
      label: `${EQUIPMENT[id].name} ${tier === 2 ? 'II' : 'III'}`,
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
  const maxDepth = state.expedition?.depthLimit ?? licensedDepth(state);
  return {
    level: levelAt(state.xp),
    maxAir: (TANK_AIR[equipment.tank - 1] ?? TANK_AIR[0]) + (hasGift(state, 'air') ? 15 : 0),
    maxHealth: 100,
    maxStamina: 100,
    capacity: 36 + (equipment.bag - 1) * 32,
    haulWeight: state.expedition?.haul.reduce((sum, fish) => sum + fish.weight, 0) ?? 0,
    maxDepth,
    deepUnlocked: maxDepth >= DEEP_DEPTH,
    harpoonRange: 8 + (equipment.harpoon - 1) * 2,
    netRange: 3.7 + equipment.net - 1,
    speed: FIN_SPEED[equipment.fins - 1] ?? FIN_SPEED[0],
    lamp: 9 + (equipment.lamp - 1) * 3,
  };
}

export const saleValue = (state: GameState, fish: CatchRecord) =>
  Math.round(fish.value * (state.facilities.market ? 1.25 : 1));

export function satisfyingFish(order: OrderDefinition, inventory: CatchRecord[]): CatchRecord[] {
  return inventory
    .filter(
      (fish) =>
        (!order.biome || fish.biome === order.biome) &&
        (!order.method || fish.method === order.method) &&
        fish.weight >= (order.minWeight ?? 0),
    )
    .sort(
      (a, b) =>
        (Number(a.method === 'rod') - Number(b.method === 'rod')) * Number(order.id === 'first-crate') ||
        a.value - b.value,
    )
    .filter(
      (fish, index, list) =>
        order.id !== 'deep-survey' ||
        list.findIndex((other) => other.speciesId === fish.speciesId) === index,
    );
}

export function orderReason(state: GameState, id: string): string | undefined {
  const order = ORDERS.find((entry) => entry.id === id);
  if (!order) return text.orderUnavailable;
  const progress = state.orders[id];
  if (progress.completed) return text.orderCompleted;
  if (state.trip > progress.deadline) return text.orderExpired;
  if (satisfyingFish(order, state.inventory).length < order.count) return text.orderMissingFish;
}

export function upgradeReason(state: GameState, id: EquipmentId): string | undefined {
  const tier = state.equipment[id];
  if (tier >= 3) return text.maxTier;
  if (tier === 2 && (!state.facilities.workshop || levelAt(state.xp) < 3)) return text.tierRequirements;
  if (state.coins < EQUIPMENT[id].costs[tier - 1]) return text.insufficientCoins;
}

export function facilityReason(state: GameState, id: FacilityId): string | undefined {
  if (state.facilities[id]) return text.facilityInstalled;
  if (state.coins < FACILITIES[id].cost) return text.insufficientCoins;
}

export function baitReason(state: GameState, id: BaitId): string | undefined {
  const bait = BAITS[id];
  if (levelAt(state.xp) < bait.level) return text.levelRequired(bait.level);
  if (bait.facility && !state.facilities[bait.facility])
    return text.facilityRequired(FACILITIES[bait.facility].name);
}
