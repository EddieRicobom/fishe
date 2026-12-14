import * as T from 'three';

// Deform the blank and its guides together. The handle and reel stay rigid.
export function flexBlank(rod: T.Group) {
  const parts = rod.children.flatMap((mesh) => {
    if (!(mesh instanceof T.Mesh) || !['blue', 'steel'].includes(mesh.name)) return [];
    const position = mesh.geometry.getAttribute('position') as T.BufferAttribute;
    const rest = position.array.slice();
    const weights = new Float32Array(position.count);
    for (let i = 0; i < weights.length; i++) {
      const s = Math.max(0, (position.getX(i) - 0.31) / 2.45);
      weights[i] = s * s * (0.55 + 0.45 * s);
    }
    position.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    return [{ position, rest, weights }];
  });
  let previous = -1;
  return (load: number, tip: T.Vector3) => {
    const dx = load * (0.62 - 0.56 * load),
      dy = -1.51 * load;
    tip.set(2.767 + dx, 1.49 + dy, 0);
    if (Math.abs(previous - load) < 0.0005) return;
    previous = load;
    for (const { position, rest, weights } of parts) {
      for (let i = 0; i < weights.length; i++) {
        if (!weights[i]) continue;
        position.setXY(i, rest[3 * i] + dx * weights[i], rest[3 * i + 1] + dy * weights[i]);
      }
      position.needsUpdate = true;
    }
  };
}

// Ballistic beads and a spreading surface ring, one draw call each.
export class Spray {
  root = new T.Group();
  private beads = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({
      color: 0xd9fbff,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
    32,
  );
  private ring = new T.Mesh(
    new T.RingGeometry(0.91, 1, 48),
    new T.MeshBasicMaterial({
      color: 0xc0f6ff,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  private drop = new T.Object3D();
  private age = 1;
  private power = 1;
  constructor() {
    this.beads.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.beads.frustumCulled = false;
    this.ring.rotation.x = -Math.PI / 2;
    this.root.add(this.ring, this.beads);
    this.root.visible = false;
  }
  burst(x: number, z: number, power: number) {
    this.root.position.set(x, 0, z);
    this.age = 0;
    this.power = power;
  }
  update(dt: number, height: (x: number, z: number) => number, calm: boolean) {
    this.age += dt;
    const t = this.age;
    this.root.visible = t < 0.85 && !calm;
    if (!this.root.visible) return;
    const p = this.root.position;
    p.y = height(p.x, p.z) + 0.036;
    this.ring.scale.setScalar(0.08 + this.power * t * 1.55);
    this.ring.material.opacity = 0.5 * (1 - t / 0.85) ** 2;
    this.beads.visible = t < 0.61;
    if (!this.beads.visible) return;
    for (let i = 0; i < this.beads.count; i++) {
      const a = i * 2.39996,
        speed = 1.2 + ((i * 13) % 17) * 0.13;
      const radius = (0.06 + t * (0.39 + (i % 7) * 0.21)) * this.power;
      const y = t * (speed * this.power - 6.6 * t);
      this.drop.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
      this.drop.scale.setScalar(y < 0 ? 0 : 0.014 + 0.006 * (i % 5));
      this.drop.scale.y *= 1.8;
      this.drop.rotation.z = -Math.cos(a) * 0.7;
      this.drop.updateMatrix();
      this.beads.setMatrixAt(i, this.drop.matrix);
    }
    this.beads.instanceMatrix.needsUpdate = true;
  }
}
