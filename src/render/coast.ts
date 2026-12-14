import * as T from "three";
import { Part, random, vec, type XYZ } from "./shapes";
import type { RodState } from "../core/types";

const milk = 0xffefcc,
  wood = 0xa55731,
  brass = 0xfab442,
  navy = 0x14374a,
  red = 0xe54123,
  glaze = 0x166787;
const pi = Math.PI;

function hoop(p: Part, x: number, y: number, z: number, r: number) {
  p.put(new T.TorusGeometry(r, r * 0.24, 9, 32), red, [x, y, z]);
  for (let k = 0; k < 4; k++)
    p.put(
      new T.TorusGeometry(r, r * 0.247, 10, 6, 0.38),
      milk,
      [x, y, z],
      [0, 0, (pi * k) / 2 + 0.55],
    );
}

export function vessel() {
  const p = new Part();
  const outline = [
    [-3.6, 0.01],
    [-2.8, 0.68],
    [-1.8, 1.02],
    [-0.45, 1.19],
    [1.9, 1.11],
    [3, 0.88],
  ];
  const ring = (y: number, s: number): XYZ[] =>
    [
      ...outline,
      ...outline
        .slice()
        .reverse()
        .map(([x, z]) => [x, -z]),
    ].map(([x, z]) => [x * s, y + 0.055 * Math.max(0, -x - 1) ** 2, z * s]);
  function strake(c: number, a: XYZ[], b: XYZ[]) {
    const g = new T.BufferGeometry().setFromPoints(
      [...a, ...b].map((v) => vec(...v)),
    );
    const idx: number[] = [];
    for (let i = 0, n = a.length; i < n; i++) {
      const j = (i + 1) % n;
      idx.push(i, i + n, j, j, i + n, j + n);
    }
    g.setIndex(idx);
    g.computeVertexNormals();
    p.put(g, c, [0, 0, 0]);
  }
  const levels = [
    [0x983620, -0.65, 0.7],
    [navy, 0.09, 0.9],
    [milk, 0.22, 0.93],
    [brass, 0.68, 1],
    [navy, 0.75, 1.01],
    [wood, 0.83, 1.026],
  ];
  for (let i = 1; i < levels.length; i++) {
    const [c, h, s] = levels[i],
      [, y, r] = levels[i - 1];
    strake(c, ring(y, r), ring(h, s));
  }
  strake(0xb07848, ring(0.79, 1.02), ring(0.79, 0));
  for (let i = 0; i < 15; i++)
    p.box(0xca8853, [-1.64 + i * 0.3, 0.8, 0], [0.287, 0.02, 1.78]);
  p.box(milk, [-0.7, 1.46, 0], [2.09, 1.5, 1.72], undefined, 0.1);
  p.box(navy, [-0.72, 2.2, 0], [2.4, 0.12, 2.03], undefined, 0.06);
  p.box(brass, [-0.72, 2.29, 0], [2.38, 0.12, 2.04], undefined, 0.055);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = -1.35 + 0.64 * i;
      p.box(
        navy,
        [x, 1.78, 0.865 * sign],
        [0.574, 0.65, 0.05],
        undefined,
        0.024,
      );
      p.box(glaze, [x, 1.78, 0.89 * sign], [0.49, 0.56, 0.03]);
      p.box(0x70bfd1, [x, 1.97, 0.91 * sign], [0.47, 0.04, 0.01]);
    }
    p.box(navy, [-1.753, 1.8, sign * 0.38], [0.04, 0.58, 0.67]);
    p.box(glaze, [-1.778, 1.8, sign * 0.38], [0.02, 0.49, 0.58]);
    p.pole(milk, [0.7, 0.8, sign], [0.7, 1.29, sign], 0.028);
    p.tube(
      milk,
      [
        [0.7, 1.29, sign],
        [2, 1.29, sign],
        [2.85, 1.29, 0.8 * sign],
        [2.9, 0.8, 0.8 * sign],
      ],
      0.032,
    );
    for (const x of [-1.95, 1.38, 2.26]) {
      const z = sign * (x < 0 ? 1 : 1.1);
      p.pole(wood, [x, 0.9, z], [x, 0.48, z], 0.021);
      p.put(new T.TorusGeometry(0.206, 0.078, 9, 24), 0x253849, [x, 0.46, z]);
    }
  }
  p.box(wood, [0.36, 1.48, -0.24], [0.075, 1.32, 0.73]);
  p.box(glaze, [0.41, 1.79, -0.24], [0.03, 0.49, 0.54]);
  hoop(p, -0.57, 1.34, 1, 0.39);
  p.pole(navy, [-0.9, 2.26, 0], [-0.9, 4.44, 0], 0.061, 0.026);
  p.pole(milk, [-1.45, 3.32, 0], [-0.27, 3.32, 0], 0.038);
  p.oval(milk, [-0.9, 4.42, 0], [0.078, 0.1, 0.078]);
  p.pole(navy, [-0.16, 2.31, 0], [-0.16, 2.79, 0], 0.148);
  p.pole(red, [-0.16, 2.66, 0], [-0.16, 2.74, 0], 0.15);
  p.pole(navy, [2.7, 0.83, -0.7], [2.7, 2.54, -0.7], 0.03);
  p.tube(
    navy,
    [
      [-0.9, 4.25, 0],
      [0.85, 3.16, -0.35],
      [2.7, 2.54, -0.7],
    ],
    0.012,
  );
  for (let i = 0; i < 8; i++) {
    const u = 0.1 + i * 0.113;
    p.pole(
      [red, brass, milk][i % 3],
      [-0.9 + 3.6 * u, 4.22 - 2.46 * u + 0.78 * u * u, -0.7 * u],
      [-0.79 + 3.6 * u, 3.88 - 2.46 * u + 0.78 * u * u, -0.7 * u],
      0.145,
      0.01,
      3,
    );
  }
  p.pole(navy, [-0.9, 4.23, 0], [-3.53, 1.21, 0], 0.012);
  for (let j = 0; j < 2; j++) {
    p.box(
      j ? 0x378896 : wood,
      [1.04 + j * 0.72, 1.02, -0.38],
      [0.63, 0.46, 0.74],
      undefined,
      0.04,
    );
    for (const a of [-1, 1])
      p.box(
        milk,
        [1.04 + j * 0.72 + a * 0.19, 1.02, -0.38],
        [0.04, 0.47, 0.75],
      );
  }
  return p.build();
}

export function coast() {
  const p = new Part(),
    rand = random(142);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      x = -12 + Math.sin(a) * rand() * 8,
      z = -28 + Math.cos(a) * 5;
    const h = 2 + rand() * 4;
    p.rock(0x806c62, [x, 0, z], [5, h, 4], [0, a, 0.15], 1);
    p.rock(0x518145, [x, h * 0.7, z], [4.6, h * 0.42, 4], [0, a, 0.15], 1);
    for (let j = 0; j < 8; j++)
      p.rock(
        [0x76a041, 0x3c7646, 0x315d42][j % 3],
        [x + rand() * 6 - 3, h * 0.94, z + rand() * 5 - 2],
        [1.4, 1 + rand(), 1.2],
        [0, a, 0.3],
      );
  }
  for (let i = 0; i < 50; i++) {
    const a = rand() * 6.28,
      r = 66 + rand() * 27;
    p.rock(
      0x417573,
      [r * Math.cos(a), -3, r * Math.sin(a)],
      [7 + rand() * 15, 4 + rand() ** 3 * 18, 10],
      [0.1, a, 0.24],
      1,
    );
  }
  const x = -9,
    z = -21;
  p.rock(0x8d7967, [x, 0, z], [5, 4.8, 5], undefined, 1);
  for (let i = 0; i < 5; i++)
    p.pole(
      i % 2 ? red : milk,
      [x, 3.2 + i * 1.64, z],
      [x, 4.84 + i * 1.64, z],
      1.5 - 0.14 * i,
      1.36 - 0.14 * i,
      20,
    );
  p.pole(navy, [x, 11.4, z], [x, 11.68, z], 1.38, 1.38, 20);
  p.pole(0xffd269, [x, 11.68, z], [x, 13, z], 0.73, 0.73);
  p.pole(red, [x, 13, z], [x, 13.94, z], 1.07, 0.04, 20);
  p.pole(navy, [x, 13.9, z], [x, 14.8, z], 0.05);
  for (let i = 0; i < 7; i++)
    p.box(navy, [x, 4.65 + i * 1.02, z + 1.44 - i * 0.09], [0.28, 0.49, 0.17]);
  for (let i = 0; i < 21; i++) {
    const z = -2.7 - i * 0.66;
    p.box(i % 2 ? 0xb57848 : 0xca9158, [-4, 1, z], [2.9, 0.2, 0.63]);
    if (i % 4 === 0)
      for (const side of [-1, 1]) {
        const a = -4 + side * 1.3;
        p.pole(wood, [a, -1, z], [a, 1.72, z], 0.16);
        p.pole(milk, [a, 1.54, z], [a, 1.67, z], 0.165);
        if (i < 20)
          p.tube(
            0xe3c692,
            [
              [a, 1.51, z],
              [a, 1.24, z - 1.32],
              [a, 1.51, z - 2.64],
            ],
            0.034,
          );
      }
  }
  p.box(0x52a3a3, [-4, 2.48, -15], [6, 3.1, 4.2]);
  for (const s of [-1, 1]) {
    p.box(red, [-4 + 1.65 * s, 4.49, -15], [3.95, 0.26, 5], [0, 0, -s * 0.42]);
    p.box(milk, [-4 + s * 1.82, 2.59, -12.85], [1.44, 1.39, 0.12]);
    p.box(glaze, [-4 + s * 1.82, 2.61, -12.77], [1.24, 1.18, 0.08]);
    p.box(milk, [-4 + s * 1.82, 2.61, -12.7], [0.08, 1.18, 0.07]);
  }
  p.box(brass, [-4, 2.1, -12.78], [1.3, 2.29, 0.16]);
  p.box(milk, [-4, 4.36, -15], [3.5, 1.04, 4.2]);
  hoop(p, -5.34, 1.1, -2.46, 0.44);
  return p.build();
}

export class FishingLine {
  root = new T.Group();
  pole = new T.Group();
  bob = new Part()
    .oval(red, [0, 0, 0], [0.11, 0.17, 0.11])
    .pole(milk, [0, 0.05, 0], [0, 0.12, 0], 0.11, 0.086)
    .pole(navy, [0, 0.13, 0], [0, 0.31, 0], 0.017)
    .build();
  thread = new T.Line(
    new T.BufferGeometry().setFromPoints(
      Array.from({ length: 16 }, () => vec()),
    ),
    new T.LineBasicMaterial({
      color: 0xfff7db,
      transparent: true,
      opacity: 0.82,
    }),
  );
  constructor() {
    this.pole.add(
      new Part()
        .pole(wood, [-0.4, -0.21, 0], [0.28, 0.14, 0], 0.072, 0.061)
        .pole(navy, [0, 0, 0], [2.76, 1.48, 0], 0.043, 0.014)
        .pole(brass, [0.1, -0.083, -0.08], [0.1, -0.083, 0.08], 0.154)
        .build(),
    );
    this.pole.position.set(2.46, 1.12, 0.63);
    this.thread.frustumCulled = false;
    this.root.add(this.pole, this.thread, this.bob);
  }
  update(t: number, rod: RodState) {
    const bite = rod.phase === "bite",
      reel = rod.phase === "reeling";
    const out = rod.phase === "waiting" || bite || reel;
    this.pole.rotation.z = out
      ? -0.22 + (reel ? rod.tension * 0.47 : 0.03 * Math.sin(5 * t))
      : 0.48;
    const a = this.pole.localToWorld(vec(2.76, 1.48, 0));
    const b = this.bob.position;
    const goal = out
      ? vec(
          6.8 - (reel ? rod.progress * 2.8 : 0),
          0.05 + 0.085 * Math.sin(2 * t) + (bite ? 0.18 * Math.sin(20 * t) : 0),
          -1.3 + Math.sin(3 * t) * (reel ? 0.65 : 0.12),
        )
      : a.clone().sub(vec(0, 1.4, 0));
    b.lerp(goal, 0.18);
    const pos = this.thread.geometry.attributes.position;
    for (let i = 0; i < 16; i++) {
      const k = i / 15,
        v = a.clone().lerp(b, k);
      pos.setXYZ(i, v.x, v.y - (out ? 0.19 : 0) * Math.sin(k * pi), v.z);
    }
    pos.needsUpdate = true;
  }
}
