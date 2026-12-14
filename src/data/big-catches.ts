import { BOSSES } from './bosses';
import { species, type Species } from './species';
import type { BossEntity, CatchRecord, PredatorEntity, PredatorKind } from '../core/types';

export type Specimen = Pick<
  Species,
  'id' | 'name' | 'weight' | 'size' | 'rarity' | 'value' | 'special'
>;
export type Giant = Specimen & { tier: number; habitat: string };

const predators: Record<PredatorKind, Giant> = {
  ambush: {
    id: 'eel',
    name: 'Moreia-da-fenda',
    tier: 2,
    weight: [12, 28],
    size: [135, 210],
    rarity: 2,
    value: 125,
    habitat: 'Fendas do recife e da encosta · 13–34 m',
  },
  stalker: {
    id: 'barracuda-ghost',
    name: 'Barracuda-fantasma',
    tier: 3,
    weight: [34, 57],
    size: [175, 240],
    rarity: 3,
    value: 238,
    habitat: 'Da floresta até a fossa · 52–91 m',
  },
  territorial: {
    id: 'shark',
    name: 'Tubarão-de-crista',
    tier: 4,
    weight: [175, 315],
    size: [275, 365],
    rarity: 4,
    value: 340,
    habitat: 'Recife e zona crepuscular · 7–30 m',
  },
};
export const giants: Giant[] = [
  predators.ambush,
  predators.stalker,
  predators.territorial,
  ...Object.values(BOSSES).map((b): Giant => ({
    id: b.id,
    name: b.name,
    tier: 5,
    habitat: b.epithet + ' · ' + b.depth + ' m',
    size: [Math.round(b.scale * 85), Math.round(b.scale * 110)],
    weight: [Math.round(b.scale ** 3 * 2), Math.round(b.scale ** 3 * 3.6)],
    rarity: 5,
    value: b.reward.coins + 460,
  })),
];
export const rodPredators = Object.values(predators);
export const rodPredator = (id?: string | null) => rodPredators.find((g) => g.id === id);
const lookup = new Map(giants.map((g) => [g.id, g]));
export const giantOf = (animal: PredatorEntity | BossEntity) =>
  'kind' in animal ? predators[animal.kind] : lookup.get(animal.bossId)!;
export const isGiant = (record: CatchRecord) => lookup.has(record.speciesId);
export const catchName = (id: string) =>
  lookup.get(id)?.name ?? species.find((f) => f.id === id)?.name ?? '—';
export function opportunity(animal: PredatorEntity | BossEntity, distracted = false) {
  return 'kind' in animal
    ? animal.phase === 'retreat' || (animal.phase === 'patrol' && distracted)
    : animal.phase === 'recover';
}
export const guideText = {
  occupied: 'Transporte ocupado. Volte ao cais para descarregar.',
  empty: 'Transporte livre',
  ready: 'Lance a rede agora!',
  retreat: 'Espere o recuo ou use a isca.',
  recover: 'Espere a recuperação após a investida.',
  instructions:
    'A vara e a rede compartilham uma boia para um gigante por viagem, sem ocupar a bolsa. No barco, escolha o alvo antes de lançar. No mergulho, use a rede durante o recuo ou a recuperação do chefe.',
};
