import * as THREE from 'three';
import { BOSSES } from '../data/bosses';
import { predatorVisuals, species } from '../data/species';
import { fishGeometry } from './fish-geometry';
import { fishMaterial } from './fish-material';

export { updateFishTime } from './fish-material';

const sardine = species[0].visual;
const catalog = new Map([
  ...species.map((item) => [item.id, item.visual] as const),
  ...Object.entries(predatorVisuals),
  ...Object.values(BOSSES).map((boss) => [boss.id, boss.visual] as const),
]);

export function makeFish(id: string, model?: () => THREE.Object3D): THREE.Object3D {
  if (model) return model();

  const visual = catalog.get(id) ?? sardine;
  const group = new THREE.Group();
  group.name = `fish:${id}`;
  const geometry = fishGeometry(visual, id);
  for (const part of ['body', 'fin', 'iris', 'pupil', 'detail', 'glint', 'luminous'] as const) {
    const surface = geometry[part];
    if (!surface) continue;
    surface.computeBoundingSphere();
    surface.boundingSphere!.radius += visual.swim[0] * 1.8;
    group.add(new THREE.Mesh(surface, fishMaterial(visual, part)));
  }
  return group;
}

const schoolSize = 42;
const heading = new THREE.Vector3(1, 0, 0);

export function makeSchool(): {
  object: THREE.Object3D;
  update: (t: number, dt: number) => void;
} {
  const object = new THREE.Group();
  object.name = 'school:sardinha';
  const geometry = fishGeometry(sardine, 'sardinha', true);
  const body = new THREE.InstancedMesh(geometry.body!, fishMaterial(sardine, 'body'), schoolSize);
  const fins = new THREE.InstancedMesh(geometry.fin!, fishMaterial(sardine, 'fin'), schoolSize);
  for (const mesh of [body, fins]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);
    object.add(mesh);
  }
  const transform = new THREE.Object3D();
  const center = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const alignment = new THREE.Vector3();
  const cohesion = new THREE.Vector3();
  const separation = new THREE.Vector3();
  let state = 7824327;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const shoal = Array.from({ length: schoolSize }, () => ({
    p: new THREE.Vector3((random() - 0.5) * 4.8, (random() - 0.5) * 1.6, (random() - 0.5) * 2.9),
    v: new THREE.Vector3(1.4 + random() * 0.46, (random() - 0.5) * 0.16, (random() - 0.5) * 0.34),
    acceleration: new THREE.Vector3(),
    facing: heading.clone(),
    bank: 0,
    scale: 0.25 + random() * 0.12,
  }));

  function update(t: number, dt: number): void {
    dt = Math.min(dt, 0.05);
    center.set(2.7 * Math.sin(t * 0.29), 0.5 * Math.sin(t * 0.8), 2.2 * Math.cos(t * 0.29));
    forward
      .set(2.7 * Math.cos(t * 0.29), 0.35 * Math.cos(t * 0.8), -2.2 * Math.sin(t * 0.29))
      .normalize();
    for (const fish of shoal) {
      alignment.set(0, 0, 0);
      cohesion.set(0, 0, 0);
      separation.set(0, 0, 0);
      let neighbors = 0;
      for (const other of shoal) {
        if (other === fish) continue;
        delta.subVectors(other.p, fish.p);
        const distance = delta.lengthSq();
        if (distance > 2.8) continue;
        neighbors++;
        alignment.add(other.v);
        cohesion.add(other.p);
        if (distance < 0.46)
          separation.addScaledVector(delta, -(0.46 - distance) / Math.max(distance, 0.043));
      }
      fish.acceleration
        .subVectors(center, fish.p)
        .multiplyScalar(0.74)
        .addScaledVector(forward, 0.8);
      fish.acceleration.y -= fish.p.y * 0.78;
      if (neighbors > 0) {
        fish.acceleration.addScaledVector(
          alignment.multiplyScalar(1 / neighbors).sub(fish.v),
          0.83,
        );
        fish.acceleration.addScaledVector(cohesion.multiplyScalar(1 / neighbors).sub(fish.p), 0.46);
        fish.acceleration.addScaledVector(separation, 0.92);
      }
    }
    const steering = 1 - Math.exp(-dt * 8);
    for (const [i, fish] of shoal.entries()) {
      fish.v.addScaledVector(fish.acceleration, dt).clampLength(0.51, 2.1);
      fish.p.addScaledVector(fish.v, dt);
      fish.facing.lerp(delta.copy(fish.v).normalize(), steering).normalize();
      const turn = fish.acceleration.z * fish.facing.x - fish.acceleration.x * fish.facing.z;
      fish.bank = THREE.MathUtils.lerp(
        fish.bank,
        THREE.MathUtils.clamp(turn * 0.22, -0.53, 0.53),
        steering,
      );
      transform.position.copy(fish.p);
      transform.quaternion.setFromUnitVectors(heading, fish.facing);
      transform.rotateX(fish.bank);
      transform.scale.setScalar(fish.scale);
      transform.updateMatrix();
      body.setMatrixAt(i, transform.matrix);
      fins.setMatrixAt(i, transform.matrix);
    }
    body.instanceMatrix.needsUpdate = true;
    fins.instanceMatrix.needsUpdate = true;
  }
  update(0, 0);
  return { object, update };
}
