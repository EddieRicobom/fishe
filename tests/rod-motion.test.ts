import * as T from 'three';
import { expect, it } from 'vitest';
import { newRod } from '../src/core/rod';
import { FishingLine } from '../src/render/boat';
import { dispose } from '../src/render/shapes';

it('enverga a ponta e estica a linha sem deslocar a empunhadura', () => {
  const rig = new FishingLine();
  const boat = new T.Group();
  const rod = newRod();
  rod.phase = 'reeling';
  function sample(tension: number) {
    rod.tension = tension;
    rig.update(0, rod, () => 0, 1, boat, true, false);
    const line = rig.thread.geometry.attributes.position;
    const tip = rig.pole.worldToLocal(new T.Vector3().fromBufferAttribute(line, 0));
    const k = 14 / (line.count - 1);
    const slack = T.MathUtils.lerp(line.getY(0), line.getY(line.count - 1), k) - line.getY(14);
    return { tip, slack, base: rig.pole.position.clone() };
  }
  const loose = sample(0.1), tight = sample(0.9);
  expect(tight.base.equals(loose.base)).toBe(true);
  expect(tight.tip.y).toBeLessThan(loose.tip.y - 1);
  expect(tight.slack).toBeLessThan(loose.slack / 10);
  dispose(rig.root);
});

it('sincroniza o salto com a boia e mantém o contato com o mar em movimento reduzido', () => {
  const rig = new FishingLine();
  const boat = new T.Group();
  const rod = newRod();
  rod.phase = 'reeling';
  rod.timer = 0.35;
  rod.tension = 0.6;
  rig.update(1, rod, () => 0.1, 0.05, boat, false, true);
  expect(rig.bob.position.y).toBeGreaterThan(0.75);
  expect(rig.waterAnchor.y).toBeCloseTo(0.16);
  expect(rig.waterAnchor.x).toBeCloseTo(rig.bob.position.x);
  rig.update(1, rod, () => 0.1, 0.05, boat, true, true);
  expect(rig.bob.position.y).toBeCloseTo(0.16);
  expect(rig.splash).toBeGreaterThan(1);
  rod.phase = 'lost';
  rig.update(1, rod, () => 0.1, 0.05, boat, true, false);
  expect(rig.splash).toBe(0);
  dispose(rig.root);
});
