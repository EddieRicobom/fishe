import * as T from 'three';
import { Part, random, type XYZ } from './shapes';
import { waterLevel } from './waves';

const white = 0xf0ede2;
const pearl = 0xd4dde0;
const gray = 0x99a9b3;
const charcoal = 0x273b4a;
const yellow = 0xf2a74d;
const dorsal = 0x477482;
const flank = 0x648a96;
const underside = 0xb5c3c0;

function blade(outline: XYZ[], ridge: XYZ) {
  const positions = outline.flatMap((a, i) => [
    ...ridge,
    ...a,
    ...outline[(i + 1) % outline.length],
  ]);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function gullBody() {
  return new Part()
    .oval(white, [-0.04, 0, 0], [0.33, 0.133, 0.128])
    .oval(white, [0.225, 0.08, 0], [0.137, 0.125, 0.098], [0, 0, 0.35])
    .oval(yellow, [0.365, 0.053, 0], [0.102, 0.031, 0.037])
    .oval(charcoal, [0.279, 0.106, 0.077], [0.025, 0.021, 0.013])
    .oval(charcoal, [0.279, 0.106, -0.077], [0.025, 0.021, 0.013])
    .put(
      blade(
        [
          [-0.23, 0.029, 0],
          [-0.49, 0.016, -0.129],
          [-0.46, 0.018, 0.13],
        ],
        [-0.33, 0.049, 0],
      ),
      pearl,
      [0, 0, 0],
    )
    .build();
}

function innerWing() {
  return new Part()
    .put(
      blade(
        [
          [0.166, 0, 0],
          [0.202, 0.029, 0.29],
          [0.109, 0.012, 0.55],
          [-0.112, -0.012, 0.58],
          [-0.191, -0.017, 0.23],
          [-0.117, 0, 0],
        ],
        [0.021, 0.046, 0.25],
      ),
      gray,
      [0, 0, 0],
    )
    .build();
}

function outerWing() {
  return new Part()
    .put(
      blade(
        [
          [0.112, 0, 0],
          [0.064, 0.012, 0.214],
          [-0.095, 0, 0.27],
          [-0.112, -0.022, 0],
        ],
        [-0.008, 0.023, 0.12],
      ),
      gray,
      [0, 0, 0],
    )
    .put(
      blade(
        [
          [0.064, 0.012, 0.214],
          [-0.054, -0.015, 0.458],
          [-0.205, -0.021, 0.553],
          [-0.152, -0.013, 0.378],
          [-0.095, 0, 0.27],
        ],
        [-0.067, 0.022, 0.32],
      ),
      charcoal,
      [0, 0, 0],
    )
    .build();
}

function dolphinBody() {
  // The offset rings narrow into the tailstock and give the melon a distinct brow.
  const rings = [
    [-1.26, -0.052, 0.052, 0.07],
    [-0.93, -0.021, 0.108, 0.096],
    [-0.58, 0.015, 0.2, 0.17],
    [-0.12, 0.006, 0.256, 0.219],
    [0.3, 0.011, 0.255, 0.226],
    [0.58, 0.003, 0.207, 0.191],
    [0.75, -0.022, 0.119, 0.126],
    [0.88, -0.061, 0.06, 0.093],
    [1.04, -0.063, 0.045, 0.067],
    [1.15, -0.055, 0.007, 0.018],
  ];
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new T.Color();
  const sides = 10;
  function vertex(ring: number, side: number) {
    const [x, y, rise, width] = rings[ring];
    const angle = (side / sides) * Math.PI * 2;
    const top = Math.cos(angle);
    positions.push(x, y + top * rise, Math.sin(angle) * width);
    color.set(top > 0.3 ? dorsal : top < -0.37 ? underside : flank);
    colors.push(color.r, color.g, color.b);
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < sides; i++) {
      vertex(r, i);
      vertex(r, i + 1);
      vertex(r + 1, i);
      vertex(r, i + 1);
      vertex(r + 1, i + 1);
      vertex(r + 1, i);
    }
  }
  const skin = new T.BufferGeometry();
  skin.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  skin.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  skin.computeVertexNormals();
  const fins = new Part().put(
    blade(
      [
        [0.15, 0.188, 0],
        [-0.166, 0.558, 0],
        [-0.226, 0.527, 0],
        [-0.202, 0.36, 0],
        [-0.32, 0.19, 0],
      ],
      [-0.12, 0.31, 0.032],
    ),
    dorsal,
    [0, 0, 0],
  );
  for (const side of [-1, 1]) {
    fins
      .oval(charcoal, [0.597, 0.026, 0.17 * side], [0.035, 0.025, 0.021])
      .put(
        blade(
          [
            [0.31, -0.157, 0.13 * side],
            [-0.2, -0.36, 0.47 * side],
            [-0.25, -0.33, 0.387 * side],
            [-0.055, -0.159, 0.118 * side],
          ],
          [0.045, -0.198, 0.24 * side],
        ),
        dorsal,
        [0, 0, 0],
      )
      .put(
        blade(
          [
            [-1.21, -0.05, 0],
            [-1.31, -0.039, 0.24 * side],
            [-1.58, -0.054, 0.46 * side],
            [-1.47, -0.068, 0.18 * side],
            [-1.36, -0.069, 0],
          ],
          [-1.34, -0.022, 0.14 * side],
        ),
        dorsal,
        [0, 0, 0],
      );
  }
  return { skin, fins: fins.build() };
}

function instanced(geo: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geo, material, capacity);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}

const TAU = Math.PI * 2;
const JUMP_TIME = 1.38;
const POD_PERIOD = 26;
const SPEED = 5.68;
const SPRAY = 10;
const GULLS = 5;
const seeded = random(8137);
const drops = Array.from({ length: SPRAY }, (_, index) => ({
  angle: (index / SPRAY) * TAU + seeded() * 0.35,
  velocity: 0.45 + seeded() * 2.55,
  lift: 0.74 + seeded() * 1.9,
  size: 0.04 + seeded() * 0.055,
}));

export class CoastLife {
  readonly root = new T.Group();
  private readonly gulls: T.InstancedMesh;
  private readonly inner: T.InstancedMesh;
  private readonly outer: T.InstancedMesh;
  private readonly dolphin: T.InstancedMesh;
  private readonly fins: T.InstancedMesh;
  private readonly sprayMaterial = new T.MeshBasicMaterial({ color: 0xb8eeec });
  private readonly spray = instanced(new T.OctahedronGeometry(1), this.sprayMaterial, SPRAY * 2);
  private readonly transform = new T.Object3D();
  private readonly articulation = new T.Matrix4();
  private readonly bird = new T.Matrix4();
  private readonly elbow = new T.Matrix4();

  constructor() {
    const body = gullBody();
    this.gulls = instanced(body.geometry, body.material, GULLS);
    const upper = innerWing();
    const lower = outerWing();
    this.inner = instanced(upper.geometry, upper.material, GULLS * 2);
    this.outer = instanced(lower.geometry, lower.material, GULLS * 2);
    const dolphin = dolphinBody();
    this.dolphin = instanced(dolphin.skin, dolphin.fins.material, 2);
    this.fins = instanced(dolphin.fins.geometry, dolphin.fins.material, 2);
    this.root.add(this.gulls, this.inner, this.outer, this.dolphin, this.fins, this.spray);
  }

  private updateGulls(t: number, day: number, rain: boolean, calm: boolean, level: number) {
    const count = day > 0.18 ? (rain ? 2 : level > 0 ? GULLS : 3) : 0;
    this.gulls.count = count;
    this.inner.count = this.outer.count = count * 2;
    const part = this.transform;
    const clock = t * (calm ? 0.135 : 0.22);
    for (let i = 0; i < count; i++) {
      const angle = clock - i * 0.194;
      const turn = angle + 0.29 * Math.sin(angle * 2);
      const glide = T.MathUtils.smoothstep(Math.sin(t * 1.2 - i * 0.42), -0.46, 0.5);
      const beat = Math.sin(t * 9.2 - i * 1.39) * glide;
      const bank = calm ? 0.1 : 0.23 + 0.19 * Math.sin(angle * 2 + i * 0.42);
      const x = -6.4 + (13.9 + i * 0.47) * Math.cos(turn);
      const z = -20.5 + (6.1 + i * 0.42) * Math.sin(turn);
      const y = 3.6 + 0.3 * i + (calm ? 0.25 : 0.76) * Math.sin(angle + i * 0.74);
      const heading = Math.atan2(-6.1 * Math.cos(turn), -13.9 * Math.sin(turn));
      part.position.set(x, y, z);
      part.rotation.set(bank, heading, 0.015 + 0.075 * Math.cos(angle + i), 'YZX');
      part.scale.setScalar(0.96 + 0.1 * Math.cos(i * 2.27));
      part.updateMatrix();
      this.bird.copy(part.matrix);
      this.gulls.setMatrixAt(i, this.bird);
      part.scale.setScalar(1);
      for (let wing = 0; wing < 2; wing++) {
        const side = wing === 0 ? 1 : -1;
        const sweep = calm ? 0.16 : 0.17 + 0.58 * beat;
        part.position.set(0.025, 0.043, side * 0.086);
        part.rotation.set((side === 1 ? 0 : Math.PI) - side * sweep, 0, 0);
        part.updateMatrix();
        this.elbow.multiplyMatrices(this.bird, part.matrix);
        this.inner.setMatrixAt(i * 2 + wing, this.elbow);
        const flex = calm ? 0.06 : -0.035 + 0.29 * Math.sin(t * 9.2 - i * 1.39 - 0.83) * glide;
        part.position.set(0.003, 0.014, 0.55);
        part.rotation.set(flex, 0.085, 0);
        part.updateMatrix();
        this.articulation.multiplyMatrices(this.elbow, part.matrix);
        this.outer.setMatrixAt(i * 2 + wing, this.articulation);
      }
    }
    if (count > 0) {
      this.gulls.instanceMatrix.needsUpdate = true;
      this.inner.instanceMatrix.needsUpdate = true;
      this.outer.instanceMatrix.needsUpdate = true;
    }
  }

  update(
    t: number,
    day: number,
    rain: boolean,
    calm: boolean,
    level: number,
    height: (x: number, z: number) => number,
  ) {
    this.updateGulls(t, day, rain, calm, level);
    this.dolphin.count = this.fins.count = this.spray.count = 0;
    if (calm || day < 0.16 || rain) return;
    const clock = t + 21.5;
    const cycle = Math.floor(clock / POD_PERIOD);
    const phase = clock % POD_PERIOD;
    const direction = cycle % 2 === 0 ? 1 : -1;
    const part = this.transform;
    for (let i = 0; i < 2; i++) {
      const elapsed = phase - i * 0.53;
      if (elapsed < -0.18 || elapsed > JUMP_TIME + 0.63) continue;
      const startX = -6.3 + direction * (-4.25 - i * 1.33);
      const startZ = -22 - i * 2.1;
      const x = startX + direction * SPEED * elapsed;
      const z = startZ + 0.6 * elapsed;
      if (elapsed <= JUMP_TIME + 0.21) {
        const crest = 4.905 * elapsed * (JUMP_TIME - elapsed);
        part.position.set(x, height(x, z) + crest - 0.11, z);
        part.rotation.set(
          0.11 - 0.14 * i,
          Math.atan2(-0.6, direction * SPEED),
          Math.atan2(4.905 * (JUMP_TIME - 2 * elapsed), SPEED),
          'YZX',
        );
        part.scale.setScalar(i === 0 ? 1.04 : 0.86);
        part.updateMatrix();
        this.dolphin.setMatrixAt(this.dolphin.count++, part.matrix);
        this.fins.setMatrixAt(this.fins.count++, part.matrix);
      }
      const landing = elapsed >= JUMP_TIME;
      const age = landing ? elapsed - JUMP_TIME : elapsed;
      if (age >= 0 && age <= 0.6) {
        const edge = landing ? JUMP_TIME : 0;
        const impactX = startX + direction * (SPEED * edge + (landing ? 0.53 : 0));
        const impactZ = startZ + 0.6 * edge;
        const water = waterLevel(impactX, impactZ, t - age, 0);
        const droplets = level > 0 ? SPRAY : 6;
        for (let j = 0; j < droplets; j++) {
          const drop = drops[j];
          const lift = (landing ? 1.2 : 0.76) * drop.lift;
          const elevation = lift * age - 4.905 * age * age;
          if (elevation < 0) continue;
          const spread = age * drop.velocity;
          const size = drop.size * (1 - age / 0.65);
          part.position.set(
            impactX + Math.cos(drop.angle) * spread + direction * age * 1.25,
            water + elevation + 0.033,
            impactZ + Math.sin(drop.angle) * spread,
          );
          part.rotation.set(0, drop.angle, age + drop.angle * 0.19);
          part.scale.set(size, size * 1.8, size);
          part.updateMatrix();
          this.spray.setMatrixAt(this.spray.count++, part.matrix);
        }
      }
    }
    if (this.dolphin.count > 0) {
      this.dolphin.instanceMatrix.needsUpdate = true;
      this.fins.instanceMatrix.needsUpdate = true;
    }
    if (this.spray.count > 0) this.spray.instanceMatrix.needsUpdate = true;
    this.sprayMaterial.color.setRGB(0.39 * day, 0.77 * day, 0.81 * day);
  }
}
