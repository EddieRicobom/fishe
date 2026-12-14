import type { BaitId, BiomeId, EquipmentId, FacilityId, Weather } from '../core/types';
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

export const TANK_AIR = [50, 90, 150] as const;
export const FIN_SPEED = [3.1, 4.2, 5.1] as const;
const finTier = (speed: number) => `Nado a ${String(speed).replace('.', ',')} m/s`;

export type EquipmentDefinition = {
  name: string;
  description: string;
  tiers: [string, string, string];
  costs: [number, number];
};

export const EQUIPMENT: Record<EquipmentId, EquipmentDefinition> = {
  tank: {
    name: 'Cilindro',
    description: 'Amplia a reserva de ar e prepara o mergulho profundo.',
    tiers: [`${TANK_AIR[0]} un. de ar`, `${TANK_AIR[1]} un. de ar`, `${TANK_AIR[2]} un. de ar`],
    costs: [85, 170],
  },
  fins: {
    name: 'Nadadeiras',
    description: 'Dão mais velocidade e ajudam a recuperar o fôlego entre impulsos.',
    tiers: [finTier(FIN_SPEED[0]), finTier(FIN_SPEED[1]), finTier(FIN_SPEED[2])],
    costs: [75, 150],
  },
  harpoon: {
    name: 'Arpão',
    description: 'Aumenta o alcance e o impacto contra peixes resistentes.',
    tiers: ['8 m de alcance', '10 m de alcance', '12 m de alcance'],
    costs: [86, 160],
  },
  net: {
    name: 'Rede',
    description: 'Captura até três peixes pequenos da mesma espécie por lançamento.',
    tiers: ['3,7 m de alcance', '4,7 m de alcance', '5,7 m de alcance'],
    costs: [69, 145],
  },
  lamp: {
    name: 'Lanterna',
    description: 'Ilumina a zona profunda e ajuda a encontrar animais sensíveis à luz.',
    tiers: ['Facho de 9 m', 'Facho de 12 m', 'Facho de 15 m'],
    costs: [65, 135],
  },
  bag: {
    name: 'Bolsa',
    description: 'Aumenta a capacidade da coleta e reduz o impacto do peso.',
    tiers: ['36 kg de coleta', '68 kg de coleta', '100 kg de coleta'],
    costs: [77, 140],
  },
};

export const FACILITIES: Record<
  FacilityId,
  { name: string; description: string; effect: string; cost: number }
> = {
  aquarium: {
    name: 'Aquário',
    description: 'Instale um tanque panorâmico para exibir suas descobertas.',
    effect:
      'Amplia de 3 para 10 exemplares. Cada peixe exibido rende 3 conchas no retorno com coleta ou após 30 segundos de expedição.',
    cost: 78,
  },
  workshop: {
    name: 'Oficina',
    description: 'Instale uma bancada para equipamentos certificados.',
    effect: 'Habilita equipamentos de nível III.',
    cost: 68,
  },
  market: {
    name: 'Mercado',
    description: 'Equipe o balcão para conservar sua coleta.',
    effect: 'Aumenta o valor de venda em 25%.',
    cost: 98,
  },
  research: {
    name: 'Sala de Pesquisa',
    description: 'Equipe o laboratório para analisar água e sinais bioluminescentes.',
    effect:
      'Libera a isca luminosa e emite licenças de mergulho conforme a reputação e o equipamento.',
    cost: 72,
  },
};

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

export interface OrderDefinition {
  id: string;
  npc: string;
  title: string;
  description: string;
  count: number;
  reward: number;
  xp: number;
  duration: number;
  biome?: BiomeId;
  method?: 'rod';
  minWeight?: number;
}

export const ORDERS: OrderDefinition[] = [
  {
    id: 'first-crate',
    npc: 'Nina do Cais',
    title: 'Primeira caixa',
    description: 'Dois peixes do Recife Costeiro para o almoço no cais.',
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
    count: 1,
    reward: 60,
    xp: 20,
    duration: 7,
    method: 'rod',
  },
  {
    id: 'market-sample',
    npc: 'Dona Celina',
    title: 'Para o balcão',
    description: 'Três peixes de qualquer bioma, com pelo menos 1 kg cada.',
    count: 3,
    reward: 145,
    xp: 38,
    duration: 9,
    minWeight: 1,
  },
  {
    id: 'deep-survey',
    npc: 'Dra. Lia',
    title: 'Amostras do fundo',
    description: 'Duas espécies da Zona Crepuscular para estudar a adaptação à escuridão.',
    count: 2,
    reward: 215,
    xp: 58,
    duration: 12,
    biome: 'twilight',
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
