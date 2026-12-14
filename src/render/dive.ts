import * as T from "three";
import { Part, random, vec, type XYZ } from "./shapes";
import { SHELTERS, length } from "../core/world";
import type { PlayerState } from "../core/types";

const suit = 0x102035,
  black = 0x071321,
  sun = 0xffaa18,
  trim = 0x23d7c2,
  strap = 0x324959;
// Local forward is -Z. Hip and knee joints alternate through a flutter kick.
export class Diver {
  root = new T.Group();
  rig = new T.Group();
  hips: T.Group[] = [];
  knees: T.Group[] = [];
  palms: T.Group[] = [];
  lamp = new T.SpotLight(0xadfaff, 60, 12, 0.49, 0.68, 1.6);
  time = 0;
  constructor() {
    const b = new Part();
    b.oval(suit, [0, 0, 0], [0.244, 0.16, 0.42])
      .oval(black, [0, 0, 0.28], [0.22, 0.149, 0.21])
      .oval(suit, [0, 0, -0.514], [0.172, 0.172, 0.197])
      .oval(sun, [0, 0.05, -0.533], [0.175, 0.148, 0.175])
      .box(black, [0, -0.023, -0.65], [0.38, 0.2, 0.18], undefined, 0.066)
      .box(0x30add1, [0, -0.021, -0.69], [0.34, 0.15, 0.15], undefined, 0.05)
      .box(strap, [0, 0.106, 0.2], [0.46, 0.21, 0.148], undefined, 0.043)
      .pole(black, [0, 0.218, -0.3], [0, 0.218, 0.25], 0.138)
      .oval(sun, [0, 0.218, 0.25], [0.137, 0.137, 0.105])
      .oval(sun, [0, 0.218, -0.3], [0.134, 0.134, 0.088])
      .pole(black, [0, 0.218, -0.33], [0, 0.218, -0.425], 0.057)
      .tube(
        black,
        [
          [0, 0.22, -0.403],
          [0.245, 0.15, -0.445],
          [0.232, -0.125, -0.51],
          [0, -0.136, -0.69],
        ],
        0.023,
      );
    for (const s of [-1, 1]) {
      b.box(
        strap,
        [0.166 * s, 0.084, -0.047],
        [0.113, 0.124, 0.52],
        undefined,
        0.033,
      );
      b.pole(sun, [0, 0.218, 0.235 * s], [0, 0.218, 0.11 * s], 0.14);
      b.pole(trim, [0, 0.218, 0.099 * s], [0, 0.218, 0.068 * s], 0.14);
      b.oval(sun, [0.226 * s, 0, -0.249], [0.104, 0.122, 0.119]);
      const arm = new T.Group();
      arm.position.set(0.257 * s, 0, -0.227);
      arm.add(
        new Part()
          .pole(suit, [0, 0, 0], [0.136 * s, -0.19, -0.14], 0.096, 0.07)
          .oval(suit, [0.136 * s, -0.19, -0.14], [0.074, 0.08, 0.08])
          .pole(
            suit,
            [0.136 * s, -0.19, -0.14],
            [0.115 * s, -0.17, -0.444],
            0.081,
            0.052,
          )
          .pole(
            trim,
            [0.117 * s, -0.17, -0.38],
            [0.115 * s, -0.17, -0.417],
            0.064,
          )
          .oval(black, [0.11 * s, -0.17, -0.47], [0.066, 0.055, 0.103])
          .build(),
      );
      this.palms.push(arm);
      this.rig.add(arm);
      const hip = new T.Group(),
        knee = new T.Group();
      hip.position.set(s * 0.119, 0, 0.31);
      knee.position.z = 0.406;
      hip.add(
        new Part()
          .pole(suit, [0, 0, 0], [0, 0, 0.41], 0.116, 0.083)
          .pole(strap, [0, 0, 0.14], [0, 0, 0.19], 0.115)
          .oval(black, [0, 0, 0.414], [0.087, 0.089, 0.093])
          .build(),
        knee,
      );
      knee.add(
        new Part()
          .pole(suit, [0, 0, 0], [0, 0, 0.39], 0.083, 0.051)
          .pole(trim, [0, 0, 0.29], [0, 0, 0.327], 0.065)
          .oval(black, [0, -0.03, 0.418], [0.078, 0.086, 0.128])
          .box(
            sun,
            [0, -0.09, 0.674],
            [0.202, 0.035, 0.514],
            [0.078, 0, 0.045 * s],
            0.017,
          )
          .box(black, [0, -0.068, 0.669], [0.042, 0.025, 0.47], [0.078, 0, 0])
          .box(
            black,
            [0.098 * s, -0.068, 0.669],
            [0.02, 0.038, 0.51],
            [0.078, 0, 0],
          )
          .build(),
      );
      this.hips.push(hip);
      this.knees.push(knee);
      this.rig.add(hip);
    }
    this.rig.add(b.build());
    this.root.add(this.rig, this.lamp, this.lamp.target);
    this.lamp.position.set(0.31, 0.18, -0.7);
    this.lamp.target.position.z = -9;
  }
  update(p: PlayerState, dt: number, range: number) {
    const speed = Math.min(1, length(p.velocity) / 4);
    this.time += dt * (2.4 + speed * 6);
    this.root.position.copy(p.position);
    this.root.rotation.set(p.pitch, p.yaw, 0, "YXZ");
    this.rig.rotation.x = 0.47 - 0.4 * speed + 0.035 * Math.sin(this.time);
    this.rig.rotation.z = 0.061 * Math.sin(this.time * 0.5);
    this.rig.position.y = 0.045 * Math.cos(this.time * 0.5);
    this.lamp.distance = range;
    for (let i = 0; i < 2; i++) {
      const a = this.time + i * Math.PI;
      this.hips[i].rotation.x = Math.sin(a) * (0.18 + speed * 0.29);
      this.knees[i].rotation.x = -0.29 + Math.cos(a) * 0.29;
      this.palms[i].rotation.x = 0.21 * Math.cos(a);
      this.palms[i].rotation.y = 0.19 * Math.sin(a);
    }
  }
}

function garden(deep: boolean, seed: number) {
  const rand = random(seed),
    p = new Part();
  const palette = deep
    ? [0x492985, 0x22bbbe, 0x8269ff, 0xcf62de]
    : [0xff5e42, 0xf58b39, 0xfcc65c, 0xd94264];
  const coral = (point: XYZ, a: number, h: number, n: number, c: number) => {
    const end: XYZ = [
      point[0] + h * Math.sin(a),
      point[1] + h * Math.cos(a),
      point[2] + h * (rand() - 0.5),
    ];
    p.pole(c, point, end, h * 0.19, h * 0.107, 5);
    if (n > 0) {
      coral(end, a - 0.3 - rand() * 0.51, h * 0.72, n - 1, c);
      coral(end, a + 0.2 + rand() * 0.55, h * 0.8, n - 1, c);
    } else p.rock(deep ? 0x5ffaf2 : 0xffc389, end, [0.034, 0.044, 0.034]);
  };
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      x = Math.sin(a) * (1 + rand() * 1.5),
      z = Math.cos(a) * (1 + rand() * 1.5);
    const h = rand() * 0.76;
    p.rock(
      deep ? 0x31375d : 0x49716b,
      [x, h * 0.45, z],
      [1.15, 0.64 + h * 0.38, 0.92],
      [0, a, 0.22],
    );
    const c = palette[i % 4];
    if (i % 3 === 0) {
      for (let j = 0; j < 6; j++) {
        const y = h + 0.63 + rand() * 0.57;
        p.pole(
          c,
          [x, h + 0.31, z],
          [x + 0.18 * Math.sin(j), y, z + 0.2 * Math.cos(j)],
          0.092,
          0.134,
          8,
        );
        p.pole(
          0x3a3e57,
          [x + 0.18 * Math.sin(j), y, z + 0.2 * Math.cos(j)],
          [x + 0.18 * Math.sin(j), y + 0.006, z + 0.2 * Math.cos(j)],
          0.094,
        );
      }
    } else if (i % 3 === 1)
      coral([x, h + 0.38, z], rand() - 0.5, 0.34 + rand() * 0.29, 3, c);
    else
      for (let j = 0; j < 5; j++)
        p.rock(
          c,
          [x + 0.18 * j, h + 0.48 + 0.115 * j, z],
          [0.61 - 0.05 * j, 0.097, 0.5],
          [0.2, a * j, 0.1],
        );
    for (let j = 0; j < 7; j++) {
      const s = rand() - 0.5;
      p.rock(
        deep ? 0x2d899e : 0x4aaf78,
        [x + s, 0.76 + h, z + rand() * 0.48],
        [0.081, 0.5 + rand(), 0.038],
        [rand() - 0.5, a, s],
      );
    }
  }
  return p.build();
}
export function reef() {
  const root = new T.Group(),
    rand = random(1681);
  const base = new Part();
  base.box(0x416580, [0, -46, 0], [180, 2, 180]);
  for (let i = 0; i < 55; i++) {
    const a = i * 2.4,
      r = 49 + rand() * 5;
    base.rock(
      0x294e63,
      [Math.cos(a) * r, -39, Math.sin(a) * r],
      [6, 8 + rand() * 29, 9],
      [0.06, a, 0.1],
      1,
    );
  }
  root.add(base.build());
  const gardens = [
    garden(false, 33),
    garden(false, 77),
    garden(true, 88),
    garden(true, 99),
  ];
  for (let i = 0; i < 48; i++) {
    const shelter = SHELTERS[i]?.position;
    const a = i * 2.4,
      r = i < 21 ? 17 + rand() * 25 : rand() * 41;
    const x = shelter?.x ?? Math.cos(a) * r,
      z = shelter?.z ?? Math.sin(a) * r;
    const y = shelter ? shelter.y - 1.37 : i < 21 ? -6 - rand() * 34 : -44.46;
    const group = new T.Group();
    const rocks = new Part();
    for (let j = 0; j < 5; j++) {
      const ht = (45 + y) * 0.5;
      rocks.rock(
        y < -20 ? 0x35365d : 0x3d6464,
        [(rand() - 0.5) * 3, -ht - rand() * 3, (rand() - 0.5) * 3],
        [2.7, ht + 1.1, 2.8],
        [0.036, a + j, 0.058],
        1,
      );
    }
    rocks.rock(
      y < -20 ? 0x32425d : 0x4a8075,
      [0, -1.17, 0],
      [3.42, 1.51, 3.23],
      [0, a, 0.04],
      1,
    );
    const plants = gardens[(y < -20 ? 2 : 0) + (i % 2)].clone();
    plants.rotation.y = a;
    const lod = new T.LOD();
    lod.addLevel(plants, 0);
    lod.addLevel(new T.Group(), 23);
    group.add(rocks.build(), lod);
    group.position.set(x, y, z);
    root.add(group);
  }
  return root;
}

export class Drifts {
  root = new T.Group();
  rain: T.Points;
  motes: T.Points;
  bubbles: T.Points;
  private pos = new T.BufferAttribute(new Float32Array(3 * 160), 3);
  private lives = new Float32Array(160);
  private cursor = 0;
  private timer = 0;
  constructor() {
    const rand = random(66);
    function cloud(rain: boolean) {
      const g = new T.BufferGeometry().setFromPoints(
        Array.from({ length: 2100 }, () =>
          vec(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(
            rain ? 23 : 39,
          ),
        ),
      );
      const m = new T.ShaderMaterial({
        uniforms: { t: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float t; void main(){
     vec3 p=position;
     p.y=mod(p.y+t*${rain ? "-11." : ".18"},${rain ? "23." : "39."})-${rain ? "11.5" : "19.5"};
     vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
     gl_PointSize=clamp(${rain ? "76." : "15."}/-mv.z,1.,${rain ? "25." : "4."});}`,
        fragmentShader: `void main(){vec2 uv=gl_PointCoord-.5;${rain ? "uv.x=uv.x*9.+uv.y;" : ""}
     gl_FragColor=vec4(.76,.98,1.,.54*(1.-smoothstep(.1,.5,length(uv))));}`,
      });
      return new T.Points(g, m);
    }
    this.rain = cloud(true);
    this.motes = cloud(false);
    const g = new T.BufferGeometry().setAttribute("position", this.pos);
    this.bubbles = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `void main(){vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;gl_PointSize=clamp(28./-mv.z,1.,24.);}`,
        fragmentShader: `void main(){vec2 p=gl_PointCoord-.5;float l=length(p);gl_FragColor=vec4(.65,1.,1.,(1.-smoothstep(.01,.09,abs(l-.38)))*.53+(1.-smoothstep(.03,.12,length(p+.21))));}`,
      }),
    );
    this.bubbles.frustumCulled = false;
    this.root.add(this.motes, this.rain, this.bubbles);
  }
  burst(v: { x: number; y: number; z: number }, count: number) {
    for (let i = 0; i < count; i++) {
      const n = this.cursor++ % 160,
        amount = count > 5 ? 0.85 : 0.15;
      this.pos.setXYZ(
        n,
        v.x + (Math.random() - 0.5) * amount,
        v.y + Math.random() * amount,
        v.z + (Math.random() - 0.5) * amount,
      );
      this.lives[n] = 1.3 + Math.random();
    }
  }
  tick(
    t: number,
    dt: number,
    cam: T.Vector3,
    diver: Diver,
    under: boolean,
    rain: boolean,
    quality: number,
  ) {
    this.motes.visible = under;
    this.rain.visible = !under && rain;
    this.bubbles.visible = diver.root.visible;
    const cloud = under ? this.motes : this.rain;
    cloud.position.copy(cam);
    cloud.geometry.setDrawRange(0, [500, 1200, 2100][quality]);
    (cloud.material as T.ShaderMaterial).uniforms.t.value = t;
    if (!diver.root.visible) return;
    this.timer -= dt;
    if (this.timer < 0) {
      this.timer = 0.14;
      this.burst(diver.root.localToWorld(vec(-0.155, 0.15, -0.61)), 3);
    }
    for (let i = 0; i < 160; i++) {
      this.lives[i] -= dt;
      if (this.lives[i] <= 0 || this.pos.getY(i) > -0.06)
        this.pos.setY(i, -500);
      else {
        this.pos.setY(i, this.pos.getY(i) + dt * (0.74 + (i % 7) * 0.09));
        this.pos.setX(i, this.pos.getX(i) + Math.sin(t * 3 + i) * dt * 0.17);
      }
    }
    this.pos.needsUpdate = true;
  }
}
