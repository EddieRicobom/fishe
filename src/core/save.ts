import { ORDERS } from '../data/progression';
import { licensedDepth } from './economy';
import type { GameState, StorageLike } from './types';
import { KELP_DEPTH } from './world';

export const SAVE_KEY = 'mare-rara-save';
export const SAVE_VERSION = 2;

export function freshState(seed: number): GameState {
  return {
    version: SAVE_VERSION,
    seed: seed >>> 0,
    scene: 'hub',
    coins: 65,
    xp: 0,
    trip: 0,
    forecast: 'clear',
    bait: 'crumb',
    equipment: { tank: 1, fins: 1, harpoon: 1, net: 1, lamp: 1, bag: 1 },
    facilities: { aquarium: 0, workshop: 0, market: 0, research: 0 },
    inventory: [],
    aquarium: [],
    catalog: {},
    sightings: {},
    expedition: null,
    orders: Object.fromEntries(
      ORDERS.map((order) => [order.id, { deadline: order.duration, completed: false }]),
    ),
    settings: { quality: 'auto', masterVolume: 0.7, mouseSensitivity: 0.5, reducedMotion: false },
    tutorial: {},
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function decodeSave(raw: string): GameState | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (
      !isObject(data) ||
      (data.version !== 0 && data.version !== 1 && data.version !== SAVE_VERSION) ||
      typeof data.seed !== 'number'
    )
      return null;
    const initial = freshState(data.seed);
    const save = data as Partial<GameState>;
    if (
      save.version !== 0 &&
      (!Array.isArray(save.inventory) || !isObject(save.catalog) || !isObject(save.equipment))
    )
      return null;
    const state: GameState = {
      ...initial,
      ...save,
      version: SAVE_VERSION,
      equipment: { ...initial.equipment, ...save.equipment },
      facilities: { ...initial.facilities, ...save.facilities },
      settings: { ...initial.settings, ...save.settings },
      orders: { ...initial.orders, ...save.orders },
    };
    if (
      (state.scene !== 'boat' && state.scene !== 'dive') ||
      !isObject(state.expedition) ||
      !isObject(state.expedition.player) ||
      !isObject(state.expedition.rod) ||
      !Array.isArray(state.expedition.fish) ||
      !Array.isArray(state.expedition.predators) ||
      !Array.isArray(state.expedition.haul)
    ) {
      state.scene = 'hub';
      state.expedition = null;
    } else {
      state.expedition.diveClock ??= 0;
      if (save.version !== SAVE_VERSION) {
        state.expedition.depthLimit = Math.min(KELP_DEPTH - 0.3, licensedDepth(state));
      } else if (!Number.isFinite(state.expedition.depthLimit)) {
        state.expedition.depthLimit = licensedDepth(state);
      }
    }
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
