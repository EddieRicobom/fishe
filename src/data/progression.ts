import type {
  BaitId,
  BiomeId,
  BossId,
  EquipmentId,
  FacilityId,
  RecipeId,
  ResearchId,
  Weather,
} from '../core/types';
import { ABYSS_DEPTH, DEEP_DEPTH, KELP_DEPTH, VENTS_DEPTH } from '../core/world';

export const BIOMES: Record<BiomeId, { name: string; description: string; depth: number }> = {
  reef: {
    name: 'Recife Costeiro',
    description: 'Jardins de alga e cardumes na faixa iluminada da plataforma.',
    depth: 0,
  },
  twilight: {
    name: 'Zona Crepuscular',
    description: 'Uma encosta escura onde a água aberta dá lugar à bioluminescência.',
    depth: DEEP_DEPTH,
  },
  kelp: {
    name: 'Floresta de Algas',
    description: 'Colunas de algas profundas abrigam peixes entre as folhas e a rocha.',
    depth: KELP_DEPTH,
  },
  vents: {
    name: 'Fontes Hidrotermais',
    description: 'Chaminés nas rochas abrigam animais adaptados à água aquecida.',
    depth: VENTS_DEPTH,
  },
  abyss: {
    name: 'Fossa Abissal',
    description: 'Nas profundezas da fossa, pequenos clarões revelam o que vive no escuro.',
    depth: ABYSS_DEPTH,
  },
};

export const WEATHER: Record<Weather, string> = {
  clear: 'Céu aberto',
  rain: 'Chuva costeira',
};

export const TIER_LABELS = ['I', 'II', 'III', 'IV', 'V'] as const;
export const TANK_AIR = [50, 90, 150, 210, 280] as const;
export const FIN_SPEED = [3.1, 4.2, 5.1, 5.8, 6.5] as const;
export const BAG_CAPACITY = [36, 68, 100, 132, 164] as const;
export const HARPOON_RANGE = [8, 10, 12, 14, 16] as const;
export const NET_RANGE = [3.7, 4.7, 5.7, 6.7, 7.7] as const;
export const LAMP_RANGE = [9, 12, 15, 18, 21] as const;
const finTier = (speed: number) => `Nado a ${String(speed).replace('.', ',')} m/s`;
const meters = (range: number) => `${String(range).replace('.', ',')} m de alcance`;
const beam = (range: number) => `Facho de ${range} m`;
const kilos = (capacity: number) => `${capacity} kg de coleta`;

export type EquipmentDefinition = {
  name: string;
  description: string;
  tiers: readonly [string, string, string, string, string];
  costs: readonly [number, number, number, number];
};

export const EQUIPMENT: Record<EquipmentId, EquipmentDefinition> = {
  tank: {
    name: 'Cilindro',
    description: 'Amplia a reserva de ar e prepara o mergulho profundo.',
    tiers: TANK_AIR.map((air) => `${air} un. de ar`) as unknown as EquipmentDefinition['tiers'],
    costs: [85, 170, 320, 620],
  },
  fins: {
    name: 'Nadadeiras',
    description: 'Dão mais velocidade e ajudam a recuperar o fôlego entre impulsos.',
    tiers: FIN_SPEED.map(finTier) as unknown as EquipmentDefinition['tiers'],
    costs: [75, 150, 290, 560],
  },
  harpoon: {
    name: 'Arpão',
    description: 'Aumenta o alcance e o impacto contra peixes resistentes e chefes.',
    tiers: HARPOON_RANGE.map(meters) as unknown as EquipmentDefinition['tiers'],
    costs: [86, 160, 310, 600],
  },
  rod: {
    name: 'Vara',
    description: 'Melhora o freio e o controle da tensão. No barco, troque o alvo antes de lançar.',
    tiers: ['Pesca costeira', 'Moreia', 'Barracuda', 'Tubarão', 'Freio oceânico · mais controle'],
    costs: [80, 180, 370, 680],
  },
  net: {
    name: 'Rede',
    description:
      'Reúne até três peixes do cardume. A partir do nível II, transporta um gigante por viagem.',
    tiers: NET_RANGE.map(
      (range, i) => meters(range) + ['', ' · Moreia', ' · Barracuda', ' · Tubarão', ' · Chefes'][i],
    ) as unknown as EquipmentDefinition['tiers'],
    costs: [69, 145, 280, 540],
  },
  lamp: {
    name: 'Lanterna',
    description: 'Ilumina a zona profunda e ajuda a encontrar animais sensíveis à luz.',
    tiers: LAMP_RANGE.map(beam) as unknown as EquipmentDefinition['tiers'],
    costs: [65, 135, 260, 500],
  },
  bag: {
    name: 'Bolsa',
    description: 'Aumenta a capacidade da coleta e reduz o impacto do peso.',
    tiers: BAG_CAPACITY.map(kilos) as unknown as EquipmentDefinition['tiers'],
    costs: [77, 140, 270, 520],
  },
};

export interface FacilityDefinition {
  name: string;
  description: string;
  effect: string;
  cost: number;
  maxLevel: number;
  upgradeCosts?: readonly number[];
}

export const FACILITIES: Record<FacilityId, FacilityDefinition> = {
  aquarium: {
    name: 'Aquário',
    description: 'Instale um tanque panorâmico para exibir suas descobertas.',
    effect:
      'Exibe 10, 20 ou 32 exemplares. Cada peixe rende conchas no retorno; raridade e biomas variados ampliam a renda. Alimentar o tanque aumenta a renda por três viagens.',
    cost: 78,
    maxLevel: 3,
    upgradeCosts: [160, 300],
  },
  kitchen: {
    name: 'Cozinha do Chef',
    description: 'Monte uma cozinha costeira com o Chef Bento.',
    effect:
      'Transforma peixes do estoque em pratos que valem por uma expedição. Cada nível libera novas receitas.',
    cost: 110,
    maxLevel: 3,
    upgradeCosts: [180, 300],
  },
  workshop: {
    name: 'Oficina',
    description: 'Instale uma bancada para equipamentos certificados.',
    effect: 'Habilita equipamentos de nível III e superior.',
    cost: 68,
    maxLevel: 1,
  },
  market: {
    name: 'Mercado',
    description: 'Equipe o balcão para conservar sua coleta.',
    effect: 'Aumenta o valor de venda em 25%.',
    cost: 98,
    maxLevel: 1,
  },
  research: {
    name: 'Sala de Pesquisa',
    description: 'Equipe o laboratório para analisar água e sinais bioluminescentes.',
    effect:
      'Libera a isca luminosa, projetos de pesquisa e licenças de mergulho conforme a reputação e o equipamento.',
    cost: 72,
    maxLevel: 1,
  },
};

export const AQUARIUM_CAPACITY = [3, 10, 20, 32] as const;
export const AQUARIUM_FEED_COST = 12;
export const AQUARIUM_FEED_TRIPS = 3;
export const AQUARIUM_CARE_LIMIT = 9;

export const BAITS: Record<
  BaitId,
  { name: string; description: string; level: number; facility?: FacilityId }
> = {
  crumb: {
    name: 'Farinha de alga',
    description: 'Mistura leve para cardumes e espécies do recife.',
    level: 1,
  },
  shrimp: {
    name: 'Camarão',
    description: 'Um petisco que atrai caçadores e peixes de porte maior.',
    level: 1,
  },
  lure: {
    name: 'Isca de nácar',
    description: 'Reflete a luz e desperta a curiosidade de peixes esquivos.',
    level: 2,
  },
  glow: {
    name: 'Isca luminosa',
    description:
      'Receita bioluminescente. À noite, aumenta a chance de encontros raros em 16 pontos percentuais.',
    level: 2,
    facility: 'research',
  },
};

export interface DishBuff {
  air?: number;
  sale?: number;
  speed?: number;
  stamina?: number;
  xp?: number;
  defense?: number;
}

export interface RecipeDefinition {
  id: RecipeId;
  name: string;
  description: string;
  effect: string;
  kitchenLevel: number;
  requirements: {
    count: number;
    biome?: BiomeId;
    minRarity?: number;
    minWeight?: number;
    distinctSpecies?: boolean;
  };
  buff: DishBuff;
}

export const RECIPE_ORDER: readonly RecipeId[] = ['caldeirada', 'moqueca', 'risoto', 'banquete'];

export const RECIPES: Record<RecipeId, RecipeDefinition> = {
  caldeirada: {
    id: 'caldeirada',
    name: 'Caldeirada do cais',
    description: 'Dois peixes do Recife cozidos devagar com ervas da costa.',
    effect: '+30 de ar na próxima expedição.',
    kitchenLevel: 1,
    requirements: { count: 2, biome: 'reef', minWeight: 0.2 },
    buff: { air: 30 },
  },
  moqueca: {
    id: 'moqueca',
    name: 'Moqueca de panela',
    description: 'Dois peixes incomuns ou melhores, com peso mínimo de 0,4 kg.',
    effect: '+25% no valor das capturas da próxima expedição.',
    kitchenLevel: 1,
    requirements: { count: 2, minRarity: 1, minWeight: 0.4 },
    buff: { sale: 0.25 },
  },
  risoto: {
    id: 'risoto',
    name: 'Risoto de maré',
    description: 'Três espécies diferentes para um prato leve e energético.',
    effect: '+12% de velocidade e +25 de estamina na próxima expedição.',
    kitchenLevel: 2,
    requirements: { count: 3, minWeight: 0.3, distinctSpecies: true },
    buff: { speed: 0.12, stamina: 25 },
  },
  banquete: {
    id: 'banquete',
    name: 'Banquete crepuscular',
    description: 'Dois peixes raros ou melhores da Zona Crepuscular.',
    effect: '+25 de ar, -20% de dano de predadores e +20% de XP na próxima expedição.',
    kitchenLevel: 3,
    requirements: { count: 2, biome: 'twilight', minRarity: 1 },
    buff: { air: 25, defense: 0.2, xp: 0.2 },
  },
};

export interface ResearchDefinition {
  id: ResearchId;
  name: string;
  description: string;
  effect: string;
  cost: number;
  level: number;
  discoveries: number;
  requires?: readonly ResearchId[];
  facilities?: readonly FacilityId[];
}

export const RESEARCH_ORDER: readonly ResearchId[] = [
  'acustica',
  'conservacao',
  'culinaria',
  'simbiose',
  'pressao',
];

export const RESEARCH_PROJECTS: Record<ResearchId, ResearchDefinition> = {
  acustica: {
    id: 'acustica',
    name: 'Acústica de cardume',
    description: 'Hidrofones distinguem o eco de espécies raras entre os cardumes.',
    effect: 'Aumenta em 8 pontos percentuais a chance de encontros raros.',
    cost: 90,
    level: 2,
    discoveries: 8,
  },
  conservacao: {
    id: 'conservacao',
    name: 'Conservação de ar',
    description: 'Um regulador de baixo consumo estende o fôlego nas camadas fundas.',
    effect: 'Reduz o consumo de ar em 18%.',
    cost: 120,
    level: 3,
    discoveries: 18,
  },
  culinaria: {
    id: 'culinaria',
    name: 'Culinária de campo',
    description: 'O Chef Bento aprende a reaproveitar cada corte sem perder sabor.',
    effect: 'Cada receita rende duas porções.',
    cost: 140,
    level: 3,
    discoveries: 22,
    facilities: ['kitchen'],
  },
  simbiose: {
    id: 'simbiose',
    name: 'Simbiose do aquário',
    description: 'O laboratório equilibra o ecossistema do tanque para prosperar.',
    effect: 'Aumenta em 50% a renda do aquário.',
    cost: 180,
    level: 4,
    discoveries: 36,
    requires: ['acustica'],
  },
  pressao: {
    id: 'pressao',
    name: 'Ligas de pressão',
    description: 'Novas ligas permitem certificar equipamentos de nível V na oficina.',
    effect: 'Libera os equipamentos de nível V.',
    cost: 220,
    level: 5,
    discoveries: 48,
    requires: ['conservacao'],
  },
};

export interface OrderDefinition {
  id: string;
  npc: string;
  title: string;
  description: string;
  chain: string;
  step: number;
  count: number;
  reward: number;
  xp: number;
  duration: number;
  requires?: string;
  biome?: BiomeId;
  method?: 'rod';
  minWeight?: number;
  minRarity?: number;
  distinctSpecies?: boolean;
  boss?: BossId;
}

export const ORDERS: OrderDefinition[] = [
  {
    id: 'first-crate',
    npc: 'Nina do Cais',
    title: 'Primeira caixa',
    description: 'Dois peixes do Recife Costeiro para o almoço no cais.',
    chain: 'Linha da Maré',
    step: 1,
    count: 2,
    reward: 92,
    xp: 32,
    duration: 6,
    biome: 'reef',
  },
  {
    id: 'rod-survey',
    npc: 'Ivo, o Faroleiro',
    title: 'Linha de amostragem',
    description: 'Um peixe de vara para comparar com as espécies que rondam o farol.',
    chain: 'Linha da Maré',
    step: 2,
    count: 1,
    reward: 60,
    xp: 20,
    duration: 7,
    requires: 'first-crate',
    method: 'rod',
  },
  {
    id: 'market-sample',
    npc: 'Dona Celina',
    title: 'Para o balcão',
    description: 'Três peixes de qualquer bioma, com pelo menos 1 kg cada.',
    chain: 'Linha da Maré',
    step: 3,
    count: 3,
    reward: 145,
    xp: 38,
    duration: 9,
    requires: 'rod-survey',
    minWeight: 1,
  },
  {
    id: 'deep-survey',
    npc: 'Dra. Lia',
    title: 'Amostras do fundo',
    description: 'Duas espécies diferentes da Zona Crepuscular.',
    chain: 'Linha da Maré',
    step: 4,
    count: 2,
    reward: 215,
    xp: 58,
    duration: 12,
    requires: 'market-sample',
    biome: 'twilight',
    distinctSpecies: true,
  },
  {
    id: 'kelp-crate',
    npc: 'Nina do Cais',
    title: 'Colheita das algas',
    description: 'Dois peixes da Floresta de Algas para a próxima remessa.',
    chain: 'Linha da Maré',
    step: 5,
    count: 2,
    reward: 300,
    xp: 75,
    duration: 12,
    requires: 'deep-survey',
    biome: 'kelp',
  },
  {
    id: 'manta-contract',
    npc: 'Ivo, o Faroleiro',
    title: 'A asa da penumbra',
    description: 'Derrote a Manta Sombria na Zona Crepuscular e traga o registro da investida.',
    chain: 'Linha da Maré',
    step: 6,
    count: 0,
    reward: 360,
    xp: 90,
    duration: 10,
    requires: 'kelp-crate',
    boss: 'manta-sombria',
  },
  {
    id: 'vents-crate',
    npc: 'Dra. Lia',
    title: 'Calor das chaminés',
    description: 'Dois peixes das Fontes Hidrotermais para analisar a água aquecida.',
    chain: 'Linha da Maré',
    step: 7,
    count: 2,
    reward: 420,
    xp: 90,
    duration: 13,
    requires: 'manta-contract',
    biome: 'vents',
  },
  {
    id: 'serpent-contract',
    npc: 'Ivo, o Faroleiro',
    title: 'Corda de brasa',
    description: 'Derrote a Serpente Fumegante nas Fontes Hidrotermais.',
    chain: 'Linha da Maré',
    step: 8,
    count: 0,
    reward: 520,
    xp: 120,
    duration: 12,
    requires: 'vents-crate',
    boss: 'serpente-fumegante',
  },
  {
    id: 'abyss-crate',
    npc: 'Dra. Lia',
    title: 'Ecos da fossa',
    description: 'Dois peixes incomuns ou melhores da Fossa Abissal.',
    chain: 'Linha da Maré',
    step: 9,
    count: 2,
    reward: 620,
    xp: 120,
    duration: 14,
    requires: 'serpent-contract',
    biome: 'abyss',
    minRarity: 1,
  },
  {
    id: 'leviathan-contract',
    npc: 'Ivo, o Faroleiro',
    title: 'O rei sem luz',
    description: 'Derrote o Leviatã Abissal no fundo da fossa.',
    chain: 'Linha da Maré',
    step: 10,
    count: 0,
    reward: 750,
    xp: 160,
    duration: 14,
    requires: 'abyss-crate',
    boss: 'leviata-abissal',
  },
  {
    id: 'tide-feast',
    npc: 'Nina do Cais',
    title: 'Festa da Maré',
    description: 'Quatro espécies raras ou melhores, de qualquer bioma, para celebrar a costa.',
    chain: 'Linha da Maré',
    step: 11,
    count: 4,
    reward: 900,
    xp: 220,
    duration: 15,
    requires: 'leviathan-contract',
    minRarity: 2,
    distinctSpecies: true,
  },
];

export interface DiveLicense {
  biome: Exclude<BiomeId, 'reef'>;
  level: number;
  equipment: readonly (readonly [EquipmentId, 2 | 3])[];
  facilities?: readonly FacilityId[];
}

export const DIVE_LICENSES: readonly DiveLicense[] = [
  {
    biome: 'twilight',
    level: 2,
    equipment: [['tank', 2]],
    facilities: ['workshop', 'research'],
  },
  {
    biome: 'kelp',
    level: 3,
    equipment: [
      ['tank', 3],
      ['lamp', 2],
    ],
  },
  { biome: 'vents', level: 4, equipment: [['lamp', 3]] },
  { biome: 'abyss', level: 5, equipment: [['fins', 3]] },
];
