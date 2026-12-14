import type { BaitId, BiomeId, EquipmentId, FacilityId, Weather } from '../core/types';

export const BIOMES: Record<BiomeId, { name: string; description: string; depth: number }> = {
  reef: {
    name: 'Recife Costeiro',
    description: 'Jardins de alga e cardumes na faixa iluminada da plataforma.',
    depth: 0,
  },
  twilight: {
    name: 'Zona Crepuscular',
    description: 'Uma encosta escura onde a água aberta dá lugar à bioluminescência.',
    depth: 20,
  },
};

export const WEATHER: Record<Weather, string> = { clear: 'Céu aberto', rain: 'Chuva costeira' };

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
    tiers: ['45 un. de ar', '68 un. de ar', '94 un. de ar'],
    costs: [85, 170],
  },
  fins: {
    name: 'Nadadeiras',
    description: 'Dão mais velocidade e ajudam a recuperar o fôlego entre impulsos.',
    tiers: ['Nado a 3,1 m/s', 'Nado a 3,6 m/s', 'Nado a 4,1 m/s'],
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
    effect: 'Libera a isca luminosa e emite a licença profunda com Oficina, reputação 2 e cilindro II.',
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

export const DEPTH_REQUIREMENTS = 'Reputação 2, Oficina, Sala de Pesquisa e Cilindro II';
