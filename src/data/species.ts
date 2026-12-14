export type FishPattern = 'silver' | 'bands' | 'spots' | 'marble' | 'stripe' | 'rings' | 'lights' | 'scales';
export type FishShape = 'fusiform' | 'deep' | 'flat' | 'ribbon' | 'eel' | 'ray' | 'angler' | 'shark';
export type FishBehavior = 'school' | 'dart' | 'hide' | 'graze' | 'curious' | 'hover' | 'wander' | 'glide';

export interface FishVisual {
  shape: FishShape;
  colors: [string, string, string, string];
  pattern: FishPattern;
  height: number;
  width: number;
  tail: [spread: number, fork: number];
  fins: [dorsal: number, pectoral: number];
  swim: [amplitude: number, frequency: number];
  glow?: number;
}

export interface Species {
  id: string;
  name: string;
  description: string;
  rarity: number;
  biome: number;
  depth: [number, number];
  time: 'any' | 'day' | 'night';
  weather: 'any' | 'clear' | 'rain';
  bait: number[];
  behavior: FishBehavior;
  size: [number, number];
  weight: [number, number];
  value: number;
  hint: string;
  visual: FishVisual;
}

export const species: Species[] = [
  {
    id: 'sardinha', name: 'Sardinha-prata', description: 'Os flancos refletem o sol quando o cardume muda de direção.',
    rarity: 0, biome: 0, depth: [1, 11], time: 'any', weather: 'any', bait: [0, 1],
    behavior: 'school', size: [12, 24], weight: [0.10, 0.35], value: 12, hint: 'Forma cardumes na água mais rasa.',
    visual: { shape: 'fusiform', colors: ['#214d67', '#7fbac9', '#edeadc', '#cee2d3'], pattern: 'silver', height: .128, width: .075, tail: [.137, .9], fins: [.11, .112], swim: [.076, 8.1] },
  },
  {
    id: 'donzela', name: 'Donzela-azul', description: 'Pequena e inquieta. As faixas claras continuam visíveis entre os corais.',
    rarity: 0, biome: 0, depth: [1, 13], time: 'any', weather: 'any', bait: [0, 1],
    behavior: 'dart', size: [9, 19], weight: [0.09, 0.31], value: 14, hint: 'Procure as faixas azuis junto aos corais.',
    visual: { shape: 'deep', colors: ['#122556', '#0f69a5', '#ebc65e', '#6cd8f6'], pattern: 'bands', height: .205, width: .105, tail: [.14, .32], fins: [.15, .15], swim: [.045, 10.1] },
  },
  {
    id: 'corcoroca', name: 'Corcoroca-de-cobre', description: 'Vasculha a areia com focinho arredondado e solta estalos quando acuada.',
    rarity: 0, biome: 0, depth: [1, 15], time: 'any', weather: 'any', bait: [0, 2],
    behavior: 'graze', size: [19, 41], weight: [0.25, 0.9], value: 18, hint: 'Patrulha os limites entre areia e pedra.',
    visual: { shape: 'fusiform', colors: ['#633438', '#c57640', '#ffe3a4', '#694447'], pattern: 'scales', height: .17, width: .123, tail: [.16, .12], fins: [.18, .17], swim: [.055, 5.6] },
  },
  {
    id: 'linguado', name: 'Linguado-de-areia', description: 'Os dois olhos espiam da mesma face salpicada de manchas.',
    rarity: 1, biome: 0, depth: [3, 16], time: 'any', weather: 'any', bait: [0, 2],
    behavior: 'hide', size: [23, 61], weight: [0.65, 2.1], value: 27, hint: 'Observe o relevo da areia entre 3 e 16 m.',
    visual: { shape: 'flat', colors: ['#5a4a37', '#b98655', '#f3d4a3', '#332b2e'], pattern: 'marble', height: .074, width: .26, tail: [.11, .07], fins: [.06, .15], swim: [.039, 5.1] },
  },
  {
    id: 'salema', name: 'Salema-de-mel', description: 'Frisos dourados percorrem o corpo como linhas traçadas com régua.',
    rarity: 1, biome: 0, depth: [4, 19], time: 'day', weather: 'any', bait: [0, 1],
    behavior: 'graze', size: [25, 55], weight: [0.42, 1.6], value: 31, hint: 'Alimenta-se de algas de dia, a partir de 4 m.',
    visual: { shape: 'deep', colors: ['#284740', '#648572', '#e6dfb3', '#edc14a'], pattern: 'stripe', height: .235, width: .091, tail: [.195, .68], fins: [.11, .12], swim: [.064, 5.7] },
  },
  {
    id: 'trilha', name: 'Trilha-rosada', description: 'Um par de barbilhões móveis remexe o cascalho em busca de alimento.',
    rarity: 1, biome: 0, depth: [5, 19], time: 'any', weather: 'any', bait: [0, 1],
    behavior: 'curious', size: [21, 43], weight: [0.33, 1.1], value: 33, hint: 'Remexe o cascalho a partir de 5 m.',
    visual: { shape: 'fusiform', colors: ['#92394f', '#d77580', '#fbd2b0', '#edc881'], pattern: 'stripe', height: .139, width: .098, tail: [.17, .78], fins: [.21, .21], swim: [.055, 6.6] },
  },
  {
    id: 'peixe-cofre', name: 'Cofre-pintado', description: 'A carapaça rígida deixa apenas a cauda e as pequenas nadadeiras ondularem.',
    rarity: 2, biome: 0, depth: [6, 18], time: 'day', weather: 'clear', bait: [1],
    behavior: 'hover', size: [18, 34], weight: [0.48, 1.25], value: 55, hint: 'Em tardes claras, surge entre 6 e 18 m com a segunda isca.',
    visual: { shape: 'deep', colors: ['#74552e', '#e4a735', '#ffda84', '#472e45'], pattern: 'spots', height: .245, width: .17, tail: [.119, .04], fins: [.055, .082], swim: [.038, 9] },
  },
  {
    id: 'peixe-fita', name: 'Fita-de-nácar', description: 'Tem corpo fino como lâmina e uma crista que ondula enquanto se mantém no lugar.',
    rarity: 2, biome: 0, depth: [8, 19], time: 'night', weather: 'any', bait: [0, 1],
    behavior: 'glide', size: [37, 94], weight: [0.52, 1.8], value: 67, hint: 'Vem à luz da lua entre 8 e 19 m.',
    visual: { shape: 'ribbon', colors: ['#4a3c73', '#b7a4ca', '#eef0ed', '#ea5d7e'], pattern: 'silver', height: .095, width: .042, tail: [.104, .51], fins: [.165, .052], swim: [.115, 5.4] },
  },
  {
    id: 'lampreia-de-vidro', name: 'Lampreia-de-vidro', description: 'Suas manchas somem e reaparecem conforme o corpo transparente se curva.',
    rarity: 3, biome: 0, depth: [10, 19], time: 'any', weather: 'rain', bait: [1, 2],
    behavior: 'wander', size: [31, 78], weight: [0.44, 1.8], value: 102, hint: 'Em dia de chuva, busque o brilho leitoso entre 10 e 19 m com isca 2 ou 3.',
    visual: { shape: 'eel', colors: ['#365b69', '#75c1b1', '#d2f8dd', '#aaffec'], pattern: 'rings', height: .093, width: .061, tail: [.065, .06], fins: [.056, .047], swim: [.14, 4.9], glow: .19 },
  },
  {
    id: 'mosaico', name: 'Mosaico Errante', description: 'Ladrilhos vivos atravessam as abas do seu corpo. Parece um pedaço de recife que decidiu nadar.',
    rarity: 5, biome: 0, depth: [11, 19], time: 'night', weather: 'rain', bait: [2],
    behavior: 'hide', size: [52, 126], weight: [2.2, 5.1], value: 365, hint: 'Em noite de chuva, leve a terceira isca a 11–19 m. Observe as manchas nas pedras.',
    visual: { shape: 'ray', colors: ['#34294e', '#614b7e', '#d79083', '#ffd474'], pattern: 'marble', height: .09, width: .39, tail: [.04, .09], fins: [.08, .22], swim: [.085, 3.8], glow: .52 },
  },
  {
    id: 'lanterna', name: 'Lanterna-de-jade', description: 'Fileiras de pontos verdes marcam o ventre de um dos menores habitantes da penumbra.',
    rarity: 0, biome: 1, depth: [20, 38], time: 'any', weather: 'any', bait: [0, 1, 2],
    behavior: 'school', size: [15, 34], weight: [0.25, 0.83], value: 28, hint: 'Segue pequenos cardumes a partir de 20 m.',
    visual: { shape: 'fusiform', colors: ['#143646', '#27676d', '#6fb3a4', '#86ffd0'], pattern: 'lights', height: .135, width: .106, tail: [.148, .58], fins: [.185, .10], swim: [.064, 7.3], glow: .64 },
  },
  {
    id: 'carangideo', name: 'Carangídeo-listrado', description: 'O dorso escuro se desfaz em anéis índigo junto à base da cauda.',
    rarity: 1, biome: 1, depth: [20, 42], time: 'any', weather: 'any', bait: [0, 2],
    behavior: 'dart', size: [28, 73], weight: [0.76, 2.9], value: 42, hint: 'Corta a água aberta da zona crepuscular em arrancadas.',
    visual: { shape: 'fusiform', colors: ['#143447', '#537b9a', '#adc8d7', '#343a73'], pattern: 'rings', height: .159, width: .115, tail: [.218, .96], fins: [.24, .165], swim: [.055, 6.35] },
  },
  {
    id: 'peixe-lua', name: 'Lua-escarlate', description: 'O corpo em disco é impulsionado por duas nadadeiras altas, que batem em oposição.',
    rarity: 2, biome: 1, depth: [21, 36], time: 'day', weather: 'any', bait: [0, 1],
    behavior: 'hover', size: [32, 76], weight: [1.25, 3.9], value: 71, hint: 'Durante o dia, procure a silhueta de disco a 21–36 m.',
    visual: { shape: 'deep', colors: ['#4a244b', '#a84c70', '#d193a2', '#f5bd8f'], pattern: 'spots', height: .33, width: .107, tail: [.215, .04], fins: [.26, .21], swim: [.043, 3.6] },
  },
  {
    id: 'dragao-de-nevoa', name: 'Dragão-de-névoa', description: 'Nadadeiras em forma de espinhos cortam o rastro deixado pelo corpo longo.',
    rarity: 2, biome: 1, depth: [23, 44], time: 'night', weather: 'any', bait: [1, 2],
    behavior: 'wander', size: [50, 122], weight: [1.25, 3.7], value: 84, hint: 'À noite, cruze a penumbra abaixo de 23 m com isca 2 ou 3.',
    visual: { shape: 'eel', colors: ['#2a2b58', '#635c83', '#a39baa', '#f3ac79'], pattern: 'bands', height: .109, width: .081, tail: [.143, .34], fins: [.135, .125], swim: [.132, 4.0] },
  },
  {
    id: 'boca-de-ambar', name: 'Boca-de-âmbar', description: 'Uma haste arqueada leva a luz até a frente dos lábios espessos.',
    rarity: 3, biome: 1, depth: [26, 44], time: 'night', weather: 'any', bait: [1, 2],
    behavior: 'curious', size: [28, 82], weight: [1.4, 4.2], value: 128, hint: 'A pequena luz âmbar aparece à noite abaixo de 26 m.',
    visual: { shape: 'angler', colors: ['#321e27', '#633438', '#91674e', '#ffc66a'], pattern: 'scales', height: .246, width: .198, tail: [.142, .14], fins: [.105, .19], swim: [.085, 4.0], glow: .68 },
  },
  {
    id: 'raia-de-veludo', name: 'Raia-de-veludo', description: 'Bate as abas claras em ondas lentas. A cauda parece um fio de veludo.',
    rarity: 3, biome: 1, depth: [25, 42], time: 'any', weather: 'rain', bait: [1, 2],
    behavior: 'glide', size: [62, 145], weight: [2.9, 6.2], value: 145, hint: 'A chuva favorece o encontro entre 25 e 42 m com isca 2 ou 3.',
    visual: { shape: 'ray', colors: ['#1f294d', '#544d89', '#ada4c6', '#98d2ef'], pattern: 'spots', height: .08, width: .47, tail: [.025, .1], fins: [.045, .25], swim: [.077, 3.0], glow: .18 },
  },
  {
    id: 'cometa-negro', name: 'Cometa Negro', description: 'Os lóbulos compridos da cauda deixam um arco vermelho quando ele muda de rumo.',
    rarity: 4, biome: 1, depth: [31, 44], time: 'day', weather: 'clear', bait: [2],
    behavior: 'dart', size: [81, 156], weight: [4.2, 7.5], value: 228, hint: 'Leve a terceira isca abaixo de 31 m durante um dia claro.',
    visual: { shape: 'shark', colors: ['#101829', '#24304b', '#78819f', '#f56c62'], pattern: 'stripe', height: .135, width: .113, tail: [.245, .94], fins: [.205, .225], swim: [.067, 6.0], glow: .28 },
  },
  {
    id: 'constelacao', name: 'Constelação Viva', description: 'O véu trilobado do dorso flutua sobre um mapa móvel de órgãos luminosos.',
    rarity: 5, biome: 1, depth: [32, 44], time: 'night', weather: 'clear', bait: [2],
    behavior: 'glide', size: [75, 165], weight: [3.8, 7.95], value: 550, hint: 'Em noite de céu claro, desça a pelo menos 32 m com a terceira isca. Siga as estrelas suspensas.',
    visual: { shape: 'ribbon', colors: ['#221d53', '#514582', '#a9a2d8', '#9ff6ff'], pattern: 'lights', height: .132, width: .066, tail: [.225, .85], fins: [.265, .215], swim: [.106, 3.2], glow: 1.45 },
  },
];

export const predatorVisuals: Record<string, FishVisual> = {
  shark: { shape: 'shark', colors: ['#263140', '#596a71', '#c7c9ba', '#37484d'], pattern: 'silver', height: .153, width: .141, tail: [.215, .88], fins: [.232, .245], swim: [.084, 4.2] },
  eel: { shape: 'eel', colors: ['#362d40', '#6c514c', '#b59176', '#d6a65b'], pattern: 'rings', height: .133, width: .102, tail: [.098, .10], fins: [.105, .08], swim: [.154, 4.8], glow: .10 },
};
