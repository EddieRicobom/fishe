import { describe, it, expect } from 'vitest';
import * as T from 'three';
import { species, predatorVisuals } from '../src/data/species';
import { BOSSES } from '../src/data/bosses';
import { makeFish, makeSchool } from '../src/render/fish';
import { dispose } from '../src/render/shapes';
import { Medusae } from '../src/render/medusae';
import { CoastLife } from '../src/render/coast-life';

describe('vida marinha', () => {
  it('mantém as duas resoluções válidas e limita os triângulos por espécie', () => {
    const ids = [
      ...species.map((s) => s.id),
      ...Object.keys(predatorVisuals),
      ...Object.keys(BOSSES),
    ];
    for (const id of ids) {
      for (const far of [true, false]) {
        const model = makeFish(id, undefined, far);
        let triangles = 0;
        for (const part of model.children) {
          const g = (part as T.Mesh<T.BufferGeometry>).geometry;
          expect(
            Object.values(g.attributes).every((a) => a.array.every(Number.isFinite)),
            id,
          ).toBe(true);
          if (g.index)
            expect(
              g.index.array.every((i) => i < g.attributes.position.count),
              id,
            ).toBe(true);
          triangles += (g.index?.count ?? g.attributes.position.count) / 3;
        }
        expect(triangles, id).toBeGreaterThan(100);
        expect(triangles, id).toBeLessThanOrEqual(far ? 320 : 1650);
        expect(model.children.length, id).toBeLessThanOrEqual(5);
        dispose(model);
      }
    }
  });
  it('desvia o cardume do mergulhador com duas chamadas de desenho', () => {
    const a = makeSchool(),
      b = makeSchool();
    for (let i = 0; i < 12; i++) {
      a.update(i * 0.04, 0.04, 14);
      b.update(i * 0.04, 0.04, 14, { x: 0, y: 0, z: 0 });
    }
    const fish = (school: typeof a) => school.object.children[0] as T.InstancedMesh;
    expect(b.object.children).toHaveLength(2);
    expect(fish(b).count).toBe(14);
    expect(fish(a).instanceMatrix.array).not.toEqual(fish(b).instanceMatrix.array);
    dispose(a.object);
    dispose(b.object);
  });
  it('limita a fauna no celular e desativa saltos com movimento reduzido', () => {
    const coast = new CoastLife();
    const visible = () =>
      coast.root.children.filter((o) => (o as T.InstancedMesh).count > 0).length;
    coast.update(5, 1, false, false, 0, () => 0);
    const day = visible();
    expect(day).toBeGreaterThan(3);
    coast.update(5, 1, false, true, 0, () => 0);
    expect(visible()).toBeLessThan(day);
    coast.update(5, 0, false, false, 0, () => 0);
    expect(visible()).toBe(0);
    const medusae = new Medusae();
    medusae.update(2, { x: 0, y: -6, z: -8 }, 0);
    expect(medusae.root.count).toBeGreaterThan(0);
    expect(medusae.root.count).toBeLessThanOrEqual(10);
    dispose(coast.root);
    dispose(medusae.root);
  });
});
