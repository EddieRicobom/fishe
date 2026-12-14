export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export type SceneId = 'hub' | 'boat' | 'dive';
export type Weather = 'clear' | 'rain';
export type TimeOfDay = 'day' | 'night';
export type Quality = 'auto' | 'low' | 'medium' | 'high';
export type BiomeId = 'reef' | 'twilight' | 'kelp' | 'vents' | 'abyss';
export type Weapon = 'harpoon' | 'net';
export type CatchMethod = Weapon | 'rod';
export type PredatorKind = 'territorial' | 'ambush' | 'stalker';
export type PredatorPhase = 'patrol' | 'detect' | 'windup' | 'chase' | 'bite' | 'retreat';
export type BossId = 'manta-sombria' | 'serpente-fumegante' | 'leviata-abissal';
export type BossPhase = 'patrol' | 'circle' | 'windup' | 'charge' | 'recover' | 'retreat' | 'defeated';
export type EquipmentId = 'tank' | 'fins' | 'harpoon' | 'net' | 'rod' | 'lamp' | 'bag';
export type FacilityId = 'aquarium' | 'workshop' | 'market' | 'research' | 'kitchen';
export type BaitId = 'crumb' | 'shrimp' | 'lure' | 'glow';
export type RecipeId = 'caldeirada' | 'moqueca' | 'risoto' | 'banquete';
export type ResearchId = 'acustica' | 'conservacao' | 'culinaria' | 'simbiose' | 'pressao';
export type ControlAction =
  | 'rod'
  | 'interact'
  | 'port'
  | 'weapon'
  | 'dodge'
  | 'lure'
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'sprint'
  | 'pause';

export interface DiveInput {
  yaw?: number;
  pitch?: number;
  forward?: number;
  strafe?: number;
  vertical?: number;
  sprint?: boolean;
  reel?: boolean;
}

export interface Settings {
  quality: Quality;
  masterVolume: number;
  mouseSensitivity: number;
  reducedMotion: boolean;
  highContrast: boolean;
  largeText: boolean;
  subtitles: boolean;
  bindings: Record<ControlAction, string>;
}

export interface CatchRecord {
  id: string;
  speciesId: string;
  length: number;
  weight: number;
  biome: BiomeId;
  depth: number;
  hour: number;
  weather: Weather;
  bait: BaitId;
  rarity: number;
  method: CatchMethod;
  value: number;
}

export interface CatalogEntry {
  count: number;
  maxLength: number;
  maxWeight: number;
  lastCatch: CatchRecord;
}

export interface FishEntity {
  id: number;
  speciesId: string;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  school: number;
  health: number;
  fleeing: number;
  phase: number;
}

export interface PredatorEntity {
  id: number;
  kind: PredatorKind;
  position: Vec3;
  home: Vec3;
  velocity: Vec3;
  yaw: number;
  phase: PredatorPhase;
  timer: number;
  health: number;
}

export interface BossEntity {
  id: number;
  bossId: BossId;
  position: Vec3;
  home: Vec3;
  velocity: Vec3;
  yaw: number;
  phase: BossPhase;
  timer: number;
  health: number;
  maxHealth: number;
  enraged: boolean;
}

export interface BossRecord {
  defeated: number;
  bestTime: number | null;
}

export interface PlayerState {
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  air: number;
  health: number;
  stamina: number;
  weapon: Weapon;
  cooldown: number;
  dodgeCooldown: number;
  distractionCooldown: number;
  invulnerability: number;
  concealed: boolean;
}

export type RodPhase = 'idle' | 'waiting' | 'bite' | 'reeling' | 'landed' | 'lost';
export interface RodState {
  sizeFactor?: number;
  targetId?: string;
  slackTime?: number;
  phase: RodPhase;
  timer: number;
  tension: number;
  progress: number;
  targetMin: number;
  targetMax: number;
  speciesId: string | null;
  result: CatchRecord | null;
}

export interface ExpeditionState {
  seed: number;
  depthLimit: number;
  clock: number;
  diveClock: number;
  hour: number;
  weather: Weather;
  bait: BaitId;
  player: PlayerState;
  fish: FishEntity[];
  predators: PredatorEntity[];
  bosses: BossEntity[];
  haul: CatchRecord[];
  rod: RodState;
  meal: RecipeId | null;
  deepVisited: boolean;
  distraction: { position: Vec3; time: number } | null;
}

export interface OrderProgress {
  deadline: number;
  completed: boolean;
}

export interface GameState {
  version: number;
  seed: number;
  scene: SceneId;
  coins: number;
  xp: number;
  trip: number;
  forecast: Weather;
  bait: BaitId;
  equipment: Record<EquipmentId, number>;
  facilities: Record<FacilityId, number>;
  inventory: CatchRecord[];
  aquarium: CatchRecord[];
  aquariumCare: number;
  dishes: Record<RecipeId, number>;
  meal: RecipeId | null;
  catalog: Record<string, CatalogEntry>;
  orders: Record<string, OrderProgress>;
  research: Record<ResearchId, boolean>;
  bosses: Record<BossId, BossRecord>;
  sightings: Record<string, number>;
  expedition: ExpeditionState | null;
  settings: Settings;
  tutorial: Record<string, boolean>;
}

export interface PlayerStats {
  level: number;
  maxAir: number;
  maxHealth: number;
  maxStamina: number;
  capacity: number;
  haulWeight: number;
  maxDepth: number;
  deepUnlocked: boolean;
  harpoonRange: number;
  netRange: number;
  speed: number;
  lamp: number;
}

export type GameEvent = {
  type:
    | 'scene'
    | 'cast'
    | 'bite'
    | 'hook'
    | 'lost'
    | 'catch'
    | 'shot'
    | 'miss'
    | 'repel'
    | 'warning'
    | 'damage'
    | 'rescue'
    | 'dodge'
    | 'distract'
    | 'upgrade'
    | 'sale'
    | 'order'
    | 'unlock'
    | 'cook'
    | 'research'
    | 'boss'
    | 'notice';
  message?: string;
  position?: Vec3;
  target?: Vec3;
  weapon?: Weapon;
  record?: CatchRecord;
  predator?: PredatorKind;
  boss?: BossId;
  amount?: number;
};

export interface ActionResult {
  ok: boolean;
  message: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
