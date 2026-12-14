import { BOSSES } from '../data/bosses';
import {
  AQUARIUM_CARE_LIMIT,
  EQUIPMENT,
  FACILITIES,
  ORDERS,
  RECIPE_ORDER,
  RESEARCH_ORDER,
} from '../data/progression';
import { CONTROL_ACTIONS, DEFAULT_SETTINGS } from './controls';
import { licensedDepth } from './economy';
import type {
  BossEntity,
  BossId,
  BossRecord,
  CatalogEntry,
  CatchRecord,
  ControlAction,
  EquipmentId,
  ExpeditionState,
  FacilityId,
  GameState,
  OrderProgress,
  RecipeId,
  ResearchId,
  Settings,
  StorageLike,
} from './types';
import { KELP_DEPTH, clamp } from './world';

export const SAVE_KEY = 'mare-rara-save';
export const SAVE_VERSION = 4;

const bossIds = Object.keys(BOSSES) as BossId[];

export function freshState(seed: number): GameState {
  const equipment = Object.fromEntries(
    (Object.keys(EQUIPMENT) as EquipmentId[]).map((id) => [id, 1]),
  ) as Record<EquipmentId, number>;
  const facilities = Object.fromEntries(
    (Object.keys(FACILITIES) as FacilityId[]).map((id) => [id, 0]),
  ) as Record<FacilityId, number>;
  const dishes = Object.fromEntries(RECIPE_ORDER.map((id) => [id, 0])) as Record<RecipeId, number>;
  const research = Object.fromEntries(
    RESEARCH_ORDER.map((id) => [id, false]),
  ) as Record<ResearchId, boolean>;
  const bosses = Object.fromEntries(
    bossIds.map((id) => [id, { defeated: 0, bestTime: null }]),
  ) as Record<BossId, BossRecord>;
  return {
    version: SAVE_VERSION,
    seed: seed >>> 0,
    scene: 'hub',
    coins: 65,
    xp: 0,
    trip: 0,
    forecast: 'clear',
    bait: 'crumb',
    equipment,
    facilities,
    inventory: [],
    aquarium: [],
    aquariumCare: 0,
    dishes,
    meal: null,
    catalog: {},
    sightings: {},
    expedition: null,
    orders: Object.fromEntries(
      ORDERS.map((order) => [order.id, { deadline: order.duration, completed: false }]),
    ),
    research,
    bosses,
    settings: { ...DEFAULT_SETTINGS, bindings: { ...DEFAULT_SETTINGS.bindings } },
    tutorial: {},
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readSettings(raw: unknown): Settings {
  const source = isObject(raw) ? raw : {};
  const bindings: Record<ControlAction, string> = { ...DEFAULT_SETTINGS.bindings };
  if (isObject(source.bindings)) {
    for (const action of CONTROL_ACTIONS) {
      const code = source.bindings[action];
      if (typeof code === 'string' && code.length > 0 && code.length < 40) bindings[action] = code;
    }
  }
  const quality =
    source.quality === 'auto' ||
    source.quality === 'low' ||
    source.quality === 'medium' ||
    source.quality === 'high'
      ? source.quality
      : DEFAULT_SETTINGS.quality;
  return {
    quality,
    masterVolume: clamp(finiteNumber(source.masterVolume, DEFAULT_SETTINGS.masterVolume), 0, 1),
    mouseSensitivity: clamp(
      finiteNumber(source.mouseSensitivity, DEFAULT_SETTINGS.mouseSensitivity),
      0.05,
      1,
    ),
    reducedMotion:
      typeof source.reducedMotion === 'boolean'
        ? source.reducedMotion
        : DEFAULT_SETTINGS.reducedMotion,
    highContrast:
      typeof source.highContrast === 'boolean' ? source.highContrast : DEFAULT_SETTINGS.highContrast,
    largeText:
      typeof source.largeText === 'boolean' ? source.largeText : DEFAULT_SETTINGS.largeText,
    subtitles:
      typeof source.subtitles === 'boolean' ? source.subtitles : DEFAULT_SETTINGS.subtitles,
    bindings,
  };
}

export function decodeSave(raw: string): GameState | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (
      !isObject(data) ||
      (data.version !== 0 &&
        data.version !== 1 &&
        data.version !== 2 &&
        data.version !== 3 &&
        data.version !== SAVE_VERSION) ||
      typeof data.seed !== 'number'
    )
      return null;
    const initial = freshState(data.seed);
    if (
      data.version !== 0 &&
      (!Array.isArray(data.inventory) || !isObject(data.catalog) || !isObject(data.equipment))
    )
      return null;

    const savedEquipment = isObject(data.equipment) ? data.equipment : {};
    const equipment = Object.fromEntries(
      (Object.keys(EQUIPMENT) as EquipmentId[]).map((id) => [
        id,
        clamp(
          Math.round(finiteNumber(savedEquipment[id], initial.equipment[id])),
          1,
          EQUIPMENT[id].tiers.length,
        ),
      ]),
    ) as Record<EquipmentId, number>;

    const savedFacilities = isObject(data.facilities) ? data.facilities : {};
    const facilities = Object.fromEntries(
      (Object.keys(FACILITIES) as FacilityId[]).map((id) => [
        id,
        clamp(
          Math.round(finiteNumber(savedFacilities[id], initial.facilities[id])),
          0,
          FACILITIES[id].maxLevel,
        ),
      ]),
    ) as Record<FacilityId, number>;

    const savedDishes = isObject(data.dishes) ? data.dishes : {};
    const dishes = Object.fromEntries(
      RECIPE_ORDER.map((id) => [
        id,
        Math.max(0, Math.floor(finiteNumber(savedDishes[id], initial.dishes[id]))),
      ]),
    ) as Record<RecipeId, number>;

    const savedResearch = isObject(data.research) ? data.research : {};
    const research = Object.fromEntries(
      RESEARCH_ORDER.map((id) => [id, Boolean(savedResearch[id])]),
    ) as Record<ResearchId, boolean>;

    const savedBosses = isObject(data.bosses) ? data.bosses : {};
    const bosses = Object.fromEntries(
      bossIds.map((id) => {
        const rawEntry = savedBosses[id];
        const entry: Record<string, unknown> = isObject(rawEntry) ? rawEntry : {};
        const best = entry.bestTime;
        return [
          id,
          {
            defeated: Math.max(0, Math.floor(finiteNumber(entry.defeated, 0))),
            bestTime: typeof best === 'number' && Number.isFinite(best) && best >= 0 ? best : null,
          },
        ];
      }),
    ) as Record<BossId, BossRecord>;

    const trip = Math.max(0, Math.floor(finiteNumber(data.trip, initial.trip)));
    const savedOrders = isObject(data.orders) ? data.orders : {};
    const orders = Object.fromEntries(
      ORDERS.map((order) => {
        const rawEntry = savedOrders[order.id];
        const entry: Record<string, unknown> = isObject(rawEntry) ? rawEntry : {};
        const fallbackDeadline =
          order.id in savedOrders
            ? initial.orders[order.id].deadline
            : Math.max(initial.orders[order.id].deadline, trip + order.duration);
        return [
          order.id,
          {
            deadline: finiteNumber(entry.deadline, fallbackDeadline),
            completed: Boolean(entry.completed),
          } satisfies OrderProgress,
        ];
      }),
    ) as Record<string, OrderProgress>;

    const selectedMeal =
      typeof data.meal === 'string' && (RECIPE_ORDER as readonly string[]).includes(data.meal)
        ? (data.meal as RecipeId)
        : null;

    const state: GameState = {
      version: SAVE_VERSION,
      seed: data.seed >>> 0,
      scene:
        data.scene === 'boat' || data.scene === 'dive' || data.scene === 'hub' ? data.scene : 'hub',
      coins: Math.max(0, finiteNumber(data.coins, initial.coins)),
      xp: Math.max(0, finiteNumber(data.xp, initial.xp)),
      trip,
      forecast: data.forecast === 'rain' ? 'rain' : 'clear',
      bait:
        data.bait === 'crumb' || data.bait === 'shrimp' || data.bait === 'lure' || data.bait === 'glow'
          ? data.bait
          : initial.bait,
      equipment,
      facilities,
      inventory: Array.isArray(data.inventory) ? (data.inventory as CatchRecord[]) : [],
      aquarium: Array.isArray(data.aquarium) ? (data.aquarium as CatchRecord[]) : [],
      aquariumCare: clamp(
        Math.floor(finiteNumber(data.aquariumCare, 0)),
        0,
        AQUARIUM_CARE_LIMIT,
      ),
      dishes,
      meal: selectedMeal && dishes[selectedMeal] > 0 ? selectedMeal : null,
      catalog: isObject(data.catalog) ? (data.catalog as Record<string, CatalogEntry>) : {},
      orders,
      research,
      bosses,
      sightings: isObject(data.sightings) ? (data.sightings as Record<string, number>) : {},
      expedition: null,
      settings: readSettings(data.settings),
      tutorial: isObject(data.tutorial)
        ? Object.fromEntries(
            Object.entries(data.tutorial).filter((entry): entry is [string, boolean] =>
              typeof entry[1] === 'boolean',
            ),
          )
        : {},
    };

    const savedExpedition = data.expedition as unknown;
    if (
      (state.scene !== 'boat' && state.scene !== 'dive') ||
      !isObject(savedExpedition) ||
      !isObject(savedExpedition.player) ||
      !isObject(savedExpedition.rod) ||
      !Array.isArray(savedExpedition.fish) ||
      !Array.isArray(savedExpedition.predators) ||
      !Array.isArray(savedExpedition.haul)
    ) {
      state.scene = 'hub';
      state.expedition = null;
      return state;
    }

    const expedition = savedExpedition as unknown as ExpeditionState;
    // Saves through v3 did not sample the size until the fish was landed.
    const rod = expedition.rod;
    rod.sizeFactor = clamp(finiteNumber(rod.sizeFactor, 0.5), 0, 1);
    rod.slackTime = clamp(finiteNumber(rod.slackTime, 0), 0, 1);
    expedition.diveClock ??= 0;
    expedition.bosses = Array.isArray(expedition.bosses)
      ? expedition.bosses.filter(
          (entry): entry is BossEntity =>
            isObject(entry) && typeof entry.bossId === 'string' && entry.bossId in BOSSES,
        )
      : [];
    expedition.meal =
      typeof expedition.meal === 'string' && (RECIPE_ORDER as readonly string[]).includes(expedition.meal)
        ? (expedition.meal as RecipeId)
        : null;
    if (data.version === 0 || data.version === 1) {
      expedition.depthLimit = Math.min(KELP_DEPTH - 0.3, licensedDepth(state));
    } else if (!Number.isFinite(expedition.depthLimit)) {
      expedition.depthLimit = licensedDepth(state);
    } else if (data.version === 2) {
      expedition.depthLimit = Math.min(expedition.depthLimit, licensedDepth(state));
    }
    state.expedition = expedition;
    return state;
  } catch {
    return null;
  }
}

export function readSave(storage?: StorageLike): GameState | null {
  try {
    const data = storage?.getItem(SAVE_KEY);
    return data ? decodeSave(data) : null;
  } catch {
    return null;
  }
}

export function browserStorage(): StorageLike | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
