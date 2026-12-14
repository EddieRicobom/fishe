import * as T from 'three';
import type { Vec3, Weapon } from '../core/types';
import type { Diver, Drifts } from './dive';

const ease = (v: number, start: number, end: number) => T.MathUtils.smoothstep(v, start, end);
const spokes = 20,
  rows = 8;
function dynamic(count: number) {
  const g = new T.BufferGeometry();
  g.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage),
  );
  return g;
}

function meshNet() {
  const g = dynamic((rows + 1) * spokes);
  const edges: number[] = [];
  for (let row = 1; row <= rows; row++) {
    for (let i = 0; i < spokes; i++) {
      const at = row * spokes + i;
      edges.push(
        at,
        at - spokes,
        at,
        (row - 1) * spokes + ((i + (row % 2 ? 1 : -1) + spokes) % spokes),
      );
    }
  }
  g.setIndex(edges);
  return new T.LineSegments(
    g,
    new T.LineBasicMaterial({
      color: 0xbffff1,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
}

const light = (color: number) =>
  new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
export class GearCast {
  readonly root = new T.Group();
  readonly head = new T.Group();
  readonly landed: { id: string; from: T.Vector3; size: number }[] = [];
  private readonly net = meshNet();
  private readonly rim = new T.Mesh(new T.TorusGeometry(1, 0.017, 5, 60), light(0xffaf44));
  private readonly spark = new T.Mesh(new T.OctahedronGeometry(1), light(0xffdc7b));
  private readonly halo = new T.Mesh(new T.OctahedronGeometry(1), light(0xffb429));
  private readonly wave = new T.Mesh(new T.RingGeometry(0.95, 1, 48), light(0xcbfff9));
  private readonly cord = new T.Line(
    dynamic(17),
    new T.LineBasicMaterial({ transparent: true, depthWrite: false }),
  );
  private readonly hand = new T.Vector3();
  private readonly goal = new T.Vector3();
  private readonly axis = new T.Vector3();
  private readonly z = new T.Vector3(0, 0, 1);
  private time = 0;
  private wide = false;
  private arrived = false;
  progress = 0;
  constructor() {
    this.head.add(this.net, this.rim, this.spark, this.halo);
    this.halo.material.blending = T.AdditiveBlending;
    this.root.add(this.head, this.cord, this.wave);
    this.net.frustumCulled = this.cord.frustumCulled = false;
    this.reset();
  }
  reset() {
    this.root.visible = false;
    this.landed.length = 0;
    this.progress = this.time = 0;
    this.arrived = false;
  }
  start(tool: Weapon, goal: Vec3) {
    this.reset();
    this.root.visible = true;
    this.goal.copy(goal);
    this.wide = tool === 'net';
    this.rim.visible = this.net.visible = this.wide;
    this.spark.visible = this.halo.visible = !this.wide;
    this.wave.material.color.setHex(this.wide ? 0xcbfff9 : 0xffbf47);
    this.cord.material.color.setHex(this.wide ? 0xb0f8de : 0xffce70);
  }
  get reach() {
    return ease(this.progress, 0, 0.14) * (1 - ease(this.progress, 0.4, 0.94));
  }
  tick(dt: number, diver: Pick<Diver, 'hand'>, drifts: Pick<Drifts, 'burst'>, calm: boolean) {
    if (!this.root.visible) return;
    this.time += dt;
    const wide = this.wide,
      u = (this.progress = this.time / (calm ? 0.43 : wide ? 1.22 : 0.84));
    if (u >= 1) {
      this.reset();
      return;
    }
    const hit = wide ? 0.33 : 0.22;
    const out = calm ? 1 : 1 - (1 - Math.min(1, u / hit)) ** 2;
    const back = calm ? 0 : ease(u, 0.52, 1);
    const fade = 1 - ease(u, 0.76, 1);
    diver.hand(this.hand);
    const center = this.head.position.copy(this.hand).lerp(this.goal, out * (1 - back));
    if (!calm)
      center.y += Math.sin(out * Math.PI) * (wide ? 0.61 : 0.12) - Math.sin(back * Math.PI) * 0.26;
    this.axis.subVectors(this.goal, this.hand).normalize();
    this.head.quaternion.setFromUnitVectors(this.z, this.axis);
    const radius = this.landed.some((f) => f.size > 2.8) ? 2.1 : 1.22;
    if (wide) {
      const spread = (calm ? 1 : 0.06 + 0.94 * ease(u, 0.03, hit)) * radius * (1 - 0.58 * back);
      const close = calm ? 0 : ease(u, hit, 0.62);
      const pos = this.net.geometry.attributes.position;
      for (let row = 0; row <= rows; row++) {
        const v = row / rows;
        const r = spread * Math.sin(v * Math.PI * (0.5 + 0.38 * close));
        const z = spread * (v * (1.04 + 0.72 * close) - 0.74);
        for (let i = 0; i < spokes; i++) {
          const a = ((i + 0.5 * (row % 2)) * Math.PI * 2) / spokes;
          pos.setXYZ(row * spokes + i, r * Math.cos(a), r * Math.sin(a), z);
        }
        if (row === rows) {
          this.rim.scale.setScalar(r);
          this.rim.position.z = z;
        }
      }
      pos.needsUpdate = true;
      this.rim.material.opacity = fade;
      this.net.material.opacity = 0.55 * fade;
    } else {
      this.spark.scale.set(0.085, 0.085, 0.22 + 0.78 * (1 - out + back));
      this.halo.scale.copy(this.spark.scale).multiplyScalar(2.1);
      this.halo.material.opacity = 0.38 * fade;
      this.spark.material.opacity = fade;
    }
    const path = this.cord.geometry.attributes.position;
    for (let i = 0; i <= 16; i++) {
      const v = i / 16;
      path.setXYZ(
        i,
        T.MathUtils.lerp(this.hand.x, center.x, v),
        T.MathUtils.lerp(this.hand.y, center.y, v) -
          4 * v * (1 - v) * (wide ? 0.35 : 0.11) * (1 - back),
        T.MathUtils.lerp(this.hand.z, center.z, v),
      );
    }
    path.needsUpdate = true;
    this.cord.material.opacity = 0.84 * fade;
    const contact = !this.arrived && u >= hit;
    if (contact) {
      this.arrived = true;
      drifts.burst(this.goal, calm ? 4 : wide ? 28 : 16);
    } else if (!calm && dt > 0 && (u < hit || back > 0)) drifts.burst(center, 2);
    const pulse = ease(u, hit, hit + 0.31);
    this.wave.visible = this.arrived && pulse < 1;
    this.wave.position.copy(this.goal);
    this.wave.quaternion.copy(this.head.quaternion);
    this.wave.scale.setScalar(calm ? 0.4 : (wide ? radius : 0.64) * (0.2 + pulse));
    this.wave.material.opacity = (1 - pulse) * 0.84;
    return contact && this.landed.length > 0;
  }
}
