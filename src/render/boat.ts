import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { emptyFight, rodFight } from '../core/rod-fight';
import type { RodState } from '../core/types';
import { boatMaterials, type BoatMaterials } from './boat-materials';
import { flexBlank, Spray } from './rod-motion';
import { random, vec, type XYZ } from './shapes';

type Finish = keyof BoatMaterials;
const pi = Math.PI;

class Assembly {
  private parts = new Map<Finish, T.BufferGeometry[]>();

  constructor(private readonly materials: BoatMaterials) {}

  add(
    finish: Finish,
    source: T.BufferGeometry,
    position: XYZ = [0, 0, 0],
    rotation: XYZ = [0, 0, 0],
  ) {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry
      .rotateX(rotation[0])
      .rotateY(rotation[1])
      .rotateZ(rotation[2])
      .translate(...position);
    let pieces = this.parts.get(finish);
    if (!pieces) {
      pieces = [];
      this.parts.set(finish, pieces);
    }
    pieces.push(geometry);
  }

  box(finish: Finish, position: XYZ, dimensions: XYZ, radius = 0, rotation?: XYZ) {
    this.add(
      finish,
      radius ? new RoundedBoxGeometry(...dimensions, 2, radius) : new T.BoxGeometry(...dimensions),
      position,
      rotation,
    );
  }

  rod(finish: Finish, a: XYZ, b: XYZ, start: number, end = start, sides = 12) {
    const base = vec(...a);
    const tip = vec(...b);
    const direction = tip.clone().sub(base);
    if (direction.lengthSq() < 1e-9) return;
    const rotation = new T.Quaternion().setFromUnitVectors(
      vec(0, 1),
      direction.clone().normalize(),
    );
    const geometry = new T.CylinderGeometry(end, start, direction.length(), sides).applyQuaternion(
      rotation,
    );
    this.add(finish, geometry, base.lerp(tip, 0.5).toArray());
  }

  hose(finish: Finish, points: XYZ[], radius: number, segments = 24) {
    const path = new T.CatmullRomCurve3(points.map((p) => vec(...p)));
    this.add(finish, new T.TubeGeometry(path, segments, radius, 7, false));
  }

  tie(finish: Finish, a: XYZ, b: XYZ, sag: number, thickness: number) {
    const mid = vec(...a).lerp(vec(...b), 0.5);
    mid.y -= sag;
    this.hose(finish, [a, mid.toArray(), b], thickness, 14);
  }

  ring(
    finish: Finish,
    center: XYZ,
    radius: number,
    thickness: number,
    rotation?: XYZ,
    length = 2 * pi,
    radial = 12,
    tubes = 48,
  ) {
    this.add(
      finish,
      new T.TorusGeometry(radius, thickness, radial, tubes, length),
      center,
      rotation,
    );
  }

  shell(finish: Finish, a: XYZ, b: XYZ, c: XYZ, d: XYZ) {
    this.add(
      finish,
      patch(1, 1, (u, v) =>
        vec(...a)
          .lerp(vec(...b), u)
          .lerp(vec(...d).lerp(vec(...c), u), v),
      ),
    );
  }

  build(name: string, castsShadow = true) {
    const group = new T.Group();
    group.name = name;
    for (const [finish, pieces] of this.parts) {
      const geometry = mergeGeometries(pieces);
      for (const piece of pieces) piece.dispose();
      const mesh = new T.Mesh(geometry, this.materials[finish]);
      mesh.name = finish;
      mesh.castShadow = castsShadow && finish !== 'glass';
      mesh.receiveShadow = true;
      if (finish === 'glass') mesh.renderOrder = 2;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

function patch(
  length: number,
  width: number,
  coordinate: (u: number, v: number) => T.Vector3,
  invert = false,
) {
  const positions: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= length; i++) {
    for (let j = 0; j <= width; j++) {
      const u = i / length;
      const v = j / width;
      positions.push(...coordinate(u, v).toArray());
      uv.push(u, v);
      if (i === 0 || j === 0) continue;
      const d = i * (width + 1) + j;
      const a = d - width - 2;
      const b = d - 1;
      const c = d - width - 1;
      indices.push(...(invert ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const sheer = new T.SplineCurve([
  new T.Vector2(-3.69, 0.014),
  new T.Vector2(-3.18, 0.442),
  new T.Vector2(-2.47, 0.82),
  new T.Vector2(-1.53, 1.08),
  new T.Vector2(-0.38, 1.223),
  new T.Vector2(0.86, 1.185),
  new T.Vector2(2.17, 1.068),
  new T.Vector2(2.98, 0.845),
]);

function hullPoint(u: number, v: number, side: number): T.Vector3 {
  const { x, y: beam } = sheer.getPoint(u);
  const rise = 0.316 * (1 - u) ** 6 + 0.094 * u ** 8;
  const keel = -0.67 + 0.3 * (1 - u) ** 7 + 0.33 * u ** 9;
  const depth = T.MathUtils.lerp(keel, 0.83 + rise, v);
  const longitudinal = x + 0.71 * (1 - u) ** 5 * (1 - v) ** 1.35 - 0.53 * u ** 5 * (1 - v);
  const width = beam * Math.sin(v * 1.57) ** 0.6 * (0.89 + 0.11 * v);
  return vec(longitudinal, depth, side * width);
}

function railStrake(a: Assembly, finish: Finish, v: number, radius: number) {
  for (const side of [-1, 1]) {
    const points = Array.from({ length: 42 }, (_, i) => hullPoint(i / 41, v, side).toArray());
    a.hose(finish, points, radius, 64);
  }
  a.rod(finish, hullPoint(1, v, -1).toArray(), hullPoint(1, v, 1).toArray(), radius);
}

function hull(materials: BoatMaterials) {
  const a = new Assembly(materials);
  const bands: [number, number, Finish][] = [
    [0, 0.34, 'oxide'],
    [0.34, 0.373, 'blue'],
    [0.373, 0.509, 'ivory'],
    [0.509, 0.644, 'ivory'],
    [0.644, 0.765, 'ivory'],
    [0.765, 0.906, 'yellow'],
    [0.906, 1, 'yellow'],
  ];
  for (const [from, to, finish] of bands) {
    for (const side of [-1, 1]) {
      a.add(
        finish,
        patch(64, 5, (u, v) => hullPoint(u, T.MathUtils.lerp(from, to, v), side), side < 0),
      );
    }
    a.add(
      finish,
      patch(
        12,
        5,
        (u, v) => {
          const edge = hullPoint(1, T.MathUtils.lerp(from, to, v), 1);
          edge.x += 0.073 * Math.sin(u * pi) * v;
          edge.z *= 2 * u - 1;
          return edge;
        },
        true,
      ),
    );
  }
  for (const level of [0.373, 0.506, 0.641, 0.761, 0.907]) railStrake(a, 'teak', level, 0.011);
  railStrake(a, 'teak', 0.982, 0.051);
  railStrake(a, 'yellow', 0.912, 0.034);
  a.hose(
    'teak',
    Array.from({ length: 10 }, (_, i) => hullPoint(0, i / 9, 0).toArray()),
    0.046,
    14,
  );
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 27; i++) {
      for (const v of [0.518, 0.786, 0.957]) {
        const nail = hullPoint((i + 1) / 28, v, sign);
        nail.z += sign * 0.004;
        a.rod(
          'iron',
          nail.toArray(),
          nail
            .clone()
            .add(vec(0, 0, sign * 0.004))
            .toArray(),
          0.009,
          0.007,
          7,
        );
      }
    }
  }
  for (let i = 0; i < 18; i++) {
    const left = (i / 18) * 2 - 1;
    const right = left + 0.107;
    a.add(
      i % 5 === 0 ? 'deckDark' : 'deck',
      patch(
        52,
        1,
        (u, v) => {
          const top = hullPoint(u, 1, 1);
          top.y -= 0.042;
          top.z *= T.MathUtils.lerp(left, right, v);
          return top;
        },
        true,
      ),
    );
  }
  // Rudder, propeller and keel are visible when the camera passes underwater.
  a.box('oxide', [2.59, -0.33, 0], [0.38, 0.48, 0.1], 0.036, [0, 0, -0.16]);
  a.rod('iron', [1.72, -0.41, 0], [2.34, -0.49, 0], 0.039);
  a.rod('brass', [2.11, -0.48, 0], [2.28, -0.51, 0], 0.095, 0.047);
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * 2 * pi;
    a.add(
      'brass',
      new T.SphereGeometry(1, 16, 10)
        .scale(0.029, 0.173, 0.061)
        .rotateY(0.48)
        .translate(0, 0.124, 0)
        .rotateX(angle),
      [2.18, -0.49, 0],
    );
  }
  return a.build('Casco de tábuas e convés');
}

function cabin(materials: BoatMaterials) {
  const a = new Assembly(materials);
  for (const side of [-1, 1]) {
    a.box('ivory', [-0.745, 1.168, 0.799 * side], [2.08, 0.625, 0.098], 0.026);
    a.box('teak', [-0.745, 0.853, 0.806 * side], [2.12, 0.077, 0.125], 0.018);
    a.box('ivory', [-0.745, 2.092, 0.812 * side], [2.12, 0.161, 0.104], 0.022);
    for (let i = 0; i < 4; i++) {
      const x = -1.745 + 0.664 * i;
      a.box(
        'ivory',
        [x, 1.737, 0.804 * side],
        [i === 0 || i === 3 ? 0.138 : 0.103, 0.65, 0.115],
        0.018,
      );
    }
    for (let i = 0; i < 3; i++) {
      const x = -1.418 + 0.664 * i;
      const z = 0.873 * side;
      const glassZ = 0.861 * side;
      a.box('iron', [x, 1.492, z], [0.535, 0.037, 0.028], 0.009);
      a.box('iron', [x, 2.001, z], [0.535, 0.037, 0.028], 0.009);
      for (const edge of [-1, 1])
        a.box('iron', [x + edge * 0.265, 1.746, z], [0.037, 0.512, 0.028], 0.008);
      a.shell(
        'glass',
        [x - 0.253, 1.506, glassZ],
        [x + 0.253, 1.506, glassZ],
        [x + 0.253, 1.986, glassZ],
        [x - 0.253, 1.986, glassZ],
      );
      for (const dx of [-0.255, 0.255]) {
        for (const y of [1.49, 2.008])
          a.rod('steel', [x + dx, y, 0.886 * side], [x + dx, y, 0.893 * side], 0.01, 0.009, 8);
      }
      if (i === 1)
        a.box('steel', [x + 0.158, 1.541, z + 0.025 * side], [0.09, 0.019, 0.019], 0.007);
    }
  }
  a.box('ivory', [-1.781, 1.151, 0], [0.106, 0.622, 1.54], 0.028);
  a.box('ivory', [-1.682, 2.115, 0], [0.1, 0.15, 1.639], 0.029);
  a.rod('ivory', [-1.817, 1.455, 0], [-1.683, 2.08, 0], 0.045, 0.042);
  for (const side of [-1, 1]) {
    const xTop = -1.722;
    const xBottom = -1.847;
    const low: XYZ = [xBottom, 1.49, side * 0.067];
    const outerLow: XYZ = [xBottom, 1.49, side * 0.719];
    const high: XYZ = [xTop, 2.019, side * 0.067];
    const outerHigh: XYZ = [xTop, 2.019, side * 0.719];
    a.shell('glass', low, outerLow, outerHigh, high);
    a.rod('iron', low, outerLow, 0.019);
    a.rod('iron', high, outerHigh, 0.02);
    a.rod('iron', low, high, 0.018);
    a.rod('iron', outerLow, outerHigh, 0.018);
    a.rod('steel', [-1.846, 1.542, side * 0.34], [-1.799, 1.803, side * 0.48], 0.009);
    a.rod('rubber', [-1.8, 1.742, side * 0.464], [-1.77, 1.948, side * 0.488], 0.009);
    a.box('iron', [-0.94, 2.15, side * 0.963], [0.194, 0.086, 0.103], 0.021);
    a.box(
      side > 0 ? 'navigationRed' : 'navigationGreen',
      [-0.967, 2.174, side * 0.989],
      [0.117, 0.104, 0.104],
      0.026,
    );
  }

  a.box('ivory', [0.316, 1.49, 0.442], [0.087, 1.275, 0.7], 0.027);
  a.box('woodDirty', [0.344, 1.44, -0.35], [0.073, 1.189, 0.749], 0.022);
  a.box('teak', [0.392, 1.164, -0.35], [0.047, 0.66, 0.655], 0.018);
  a.box('teak', [0.387, 2.016, -0.35], [0.057, 0.08, 0.671], 0.014);
  for (const z of [-0.68, -0.026]) a.box('teak', [0.389, 1.697, z], [0.049, 0.687, 0.073], 0.015);
  a.shell(
    'glass',
    [0.407, 1.514, -0.641],
    [0.407, 1.514, -0.066],
    [0.407, 1.968, -0.066],
    [0.407, 1.968, -0.641],
  );
  a.box('brass', [0.433, 1.369, -0.139], [0.034, 0.043, 0.15], 0.018);
  for (const y of [1.021, 1.735])
    a.rod('iron', [0.414, y - 0.045, -0.671], [0.414, y + 0.045, -0.671], 0.019);
  for (const side of [-1, 1]) {
    a.rod('steel', [0.442, 1.247, 0.33 + side * 0.098], [0.442, 1.622, 0.33 + side * 0.098], 0.016);
  }
  a.box('blue', [-0.72, 2.207, 0], [2.388, 0.103, 1.988], 0.049);
  a.add(
    'ivory',
    patch(
      32,
      18,
      (u, v) => {
        const sx = u * 2 - 1;
        const sz = v * 2 - 1;
        return vec(
          -0.72 + sx * 1.214,
          2.238 + 0.085 * (1 - sz * sz) + 0.026 * (1 - sx * sx),
          sz * (0.997 - 0.079 * sx ** 8),
        );
      },
      true,
    ),
  );
  for (const side of [-1, 1]) {
    a.hose(
      'teak',
      [
        [-1.89, 2.229, side * 0.891],
        [-1.57, 2.228, side * 0.989],
        [0.21, 2.228, side * 0.989],
        [0.47, 2.231, side * 0.899],
      ],
      0.029,
    );
  }

  a.box('woodDirty', [-1.409, 1.326, -0.055], [0.448, 0.245, 1.4], 0.035);
  a.box('iron', [-1.344, 1.497, -0.054], [0.338, 0.13, 0.94], 0.024, [0, 0, -0.14]);
  a.box('blue', [-1.208, 1.566, 0.02], [0.064, 0.197, 0.25], 0.023);
  a.box('navigationGreen', [-1.172, 1.573, 0.02], [0.012, 0.128, 0.177], 0.015);
  a.ring('teak', [-1.116, 1.388, 0.374], 0.179, 0.025, [0, pi / 2, 0]);
  a.rod('steel', [-1.302, 1.388, 0.374], [-1.084, 1.388, 0.374], 0.038);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * 2 * pi;
    a.rod(
      'steel',
      [-1.121, 1.388, 0.374],
      [-1.118, 1.388 + 0.174 * Math.sin(angle), 0.374 + 0.174 * Math.cos(angle)],
      0.009,
    );
  }
  a.box('blue', [-0.582, 1.093, 0.426], [0.285, 0.094, 0.361], 0.028);
  a.box('blue', [-0.445, 1.262, 0.426], [0.085, 0.329, 0.327], 0.034);
  a.rod('steel', [-0.582, 0.839, 0.426], [-0.582, 1.093, 0.426], 0.044);

  return a.build('Cabine envidraçada e posto de comando');
}

function hoop(a: Assembly, center: XYZ, radius: number) {
  a.ring('orange', center, radius, radius * 0.216);
  for (let i = 0; i < 4; i++) {
    const angle = (i * pi) / 2 + 0.49;
    a.ring('linen', center, radius, radius * 0.225, [0, 0, angle], 0.38, 10, 14);
    const edge = radius * 1.2;
    const around = (arc: number): XYZ => [
      center[0] + Math.cos(arc) * edge,
      center[1] + Math.sin(arc) * edge,
      center[2] + 0.024,
    ];
    a.hose(
      'rope',
      [around(angle), around(angle + 0.52), around(angle + 1.0), around(angle + 1.56)],
      0.014,
    );
  }
}

function cleat(a: Assembly, x: number, y: number, z: number) {
  a.box('steel', [x, y, z], [0.228, 0.032, 0.102], 0.02);
  a.rod('steel', [x - 0.062, y + 0.012, z], [x - 0.056, y + 0.081, z], 0.021);
  a.rod('steel', [x + 0.062, y + 0.012, z], [x + 0.056, y + 0.081, z], 0.021);
  a.rod('steel', [x - 0.128, y + 0.077, z], [x + 0.128, y + 0.077, z], 0.02, 0.02);
  for (const end of [-1, 1])
    a.rod(
      'iron',
      [x + end * 0.094, y + 0.015, z],
      [x + end * 0.094, y + 0.028, z],
      0.013,
      0.012,
      6,
    );
}

function coil(a: Assembly, x: number, y: number, z: number, size: number) {
  for (let i = 0; i < 5; i++) {
    a.ring(
      'rope',
      [x + 0.011 * Math.sin(i * 2.0), y + 0.012 * i, z],
      size - 0.016 * (i % 3),
      0.014,
      [pi / 2, 0, i * 0.72],
    );
  }
  a.hose(
    'rope',
    [
      [x - size, y + 0.038, z],
      [x - size * 1.06, y + 0.019, z + size * 1.28],
      [x + size * 0.51, y + 0.019, z + size * 1.58],
    ],
    0.013,
  );
}

function crate(a: Assembly, x: number, y: number, z: number, finish: 'woodDirty' | 'green') {
  a.box('woodDirty', [x, y, z], [0.577, 0.037, 0.434], 0.016);
  for (const s of [-1, 1]) {
    a.box(finish, [x + s * 0.267, y + 0.133, z], [0.047, 0.268, 0.437], 0.013);
    for (let i = 0; i < 3; i++)
      a.box(finish, [x, y + 0.068 + 0.08 * i, z + s * 0.208], [0.561, 0.067, 0.035], 0.008);
    a.box('teak', [x, y + 0.277, z + s * 0.215], [0.6, 0.049, 0.047], 0.012);
    a.box('teak', [x + s * 0.285, y + 0.277, z], [0.047, 0.049, 0.45], 0.012);
    for (const ex of [-1, 1])
      a.box('teak', [x + ex * 0.259, y + 0.148, z + s * 0.221], [0.045, 0.264, 0.029], 0.009);
  }
}

function rigging(materials: BoatMaterials) {
  const a = new Assembly(materials);
  const rand = random(248);
  a.rod('teak', [-0.9, 2.31, 0], [-0.9, 4.39, 0], 0.058, 0.026, 16);
  a.box('steel', [-0.9, 2.328, 0], [0.218, 0.042, 0.174], 0.019);
  a.rod('steel', [-1.39, 3.48, 0], [-0.37, 3.48, 0], 0.021, 0.012);
  a.rod('steel', [-0.9, 4.395, 0], [-0.9, 4.455, 0], 0.021, 0.012);
  a.add('linen', new T.SphereGeometry(0.04, 16, 10).scale(1, 1.24, 1), [-0.9, 4.46, 0]);
  a.rod('iron', [-0.31, 2.28, -0.42], [-0.31, 2.62, -0.42], 0.078);
  a.hose(
    'iron',
    [
      [-0.31, 2.55, -0.42],
      [-0.31, 2.676, -0.42],
      [-0.24, 2.743, -0.42],
    ],
    0.056,
  );
  a.rod('steel', [-0.54, 2.31, -0.52], [-0.54, 2.74, -0.52], 0.015, 0.009);
  for (const side of [-1, 1]) {
    a.tie('rope', [-0.9, 4.34, side * 0.015], [-3.49, 1.189, side * 0.03], 0.107, 0.011);
    a.tie('rope', [-1.17, 3.48, side * 0.026], [-0.42, 1.932, side * 0.949], 0.061, 0.01);
    for (const x of [0.57, 1.43, 2.21, 2.83]) {
      const z = side * (x > 2.5 ? 0.785 : 1.0);
      a.box('iron', [x, 0.853, z], [0.11, 0.036, 0.099], 0.016);
      a.rod('steel', [x, 0.862, z], [x, 1.283, z], 0.027, 0.021);
    }
    const rail: XYZ[] = [
      [0.56, 1.284, side],
      [1.4, 1.286, side],
      [2.36, 1.284, side * 0.959],
      [2.83, 1.285, side * 0.785],
    ];
    a.hose('steel', rail, 0.023);
    a.hose(
      'steel',
      rail.map(([x, y, z]) => [x, y - 0.197, z]),
      0.014,
    );
    for (const [x, y, z] of [
      [-2.21, 0.929, 0.71],
      [1.25, 0.848, 0.98],
      [2.29, 0.855, 0.89],
    ]) {
      cleat(a, x, y, side * z);
      const zf = side * (x < 0 ? 1.02 : x > 2 ? 1.08 : 1.22);
      const center: XYZ = [x + 0.1, 0.507, zf];
      a.tie('rope', [x - 0.09, y + 0.1, side * z], [center[0] + 0.012, 0.667, zf], 0.015, 0.014);
      a.ring('tire', center, 0.178, 0.066, [0, side * 0.065, -0.19], 2 * pi, 14, 44);
      a.ring('rubber', [center[0], center[1], zf + side * 0.05], 0.175, 0.022);
      for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * 2 * pi;
        const radius = 0.229;
        a.box(
          'rubber',
          [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius, zf],
          [0.032, 0.072, 0.094],
          0.012,
          [0, i % 2 ? -0.13 : 0.13, angle],
        );
      }
    }
  }
  a.rod('steel', [2.82, 0.86, -0.745], [2.82, 2.55, -0.745], 0.028, 0.016);
  const flagCord = new T.CatmullRomCurve3([
    vec(-0.9, 4.26, 0),
    vec(0.07, 3.53, -0.19),
    vec(1.34, 2.87, -0.48),
    vec(2.82, 2.55, -0.745),
  ]);
  a.hose(
    'rope',
    flagCord.getPoints(15).map((p) => p.toArray()),
    0.009,
    32,
  );
  for (let i = 0; i < 8; i++) {
    const u = 0.13 + i * 0.103;
    const p = flagCord.getPoint(u);
    const q = flagCord.getPoint(u + 0.067);
    const tip = p
      .clone()
      .lerp(q, 0.7)
      .add(vec(0.071 + 0.055 * rand(), -0.196 - 0.025 * rand(), 0.073));
    const finish: Finish = i % 4 === 1 ? 'linen' : i % 2 ? 'yellow' : 'orange';
    const coordinates = (x: number, y: number) =>
      p
        .clone()
        .lerp(q, x)
        .lerp(tip, y)
        .add(vec(0, 0, Math.sin(x * pi) * Math.sin(y * pi) * 0.04));
    a.add(finish, patch(6, 6, coordinates));
    a.add(finish, patch(6, 6, coordinates, true));
  }
  a.box('iron', [-3.34, 1.192, 0], [0.245, 0.067, 0.135], 0.025);
  a.rod('steel', [-3.407, 1.216, -0.084], [-3.407, 1.216, 0.084], 0.028);
  a.rod('steel', [-3.308, 1.216, -0.084], [-3.308, 1.216, 0.084], 0.028);
  a.hose(
    'rope',
    [
      [-3.49, 1.18, 0],
      [-3.28, 1.235, 0],
      [-2.95, 1.092, 0.06],
      [-2.71, 1.04, 0.2],
    ],
    0.018,
  );
  coil(a, -2.7, 1.029, 0.22, 0.143);
  hoop(a, [-0.57, 1.382, 1.0], 0.34);
  a.tie('rope', [-0.67, 1.736, 0.888], [-0.45, 1.724, 0.893], 0.069, 0.018);
  a.box('steel', [2.435, 0.858, 0.625], [0.191, 0.036, 0.117], 0.019);
  a.rod('steel', [2.435, 0.853, 0.625], [2.486, 1.179, 0.625], 0.023, 0.029);
  return a.build('Mastreação, guarda-corpos e defensas');
}

function fishingGear(materials: BoatMaterials) {
  const a = new Assembly(materials);
  crate(a, 1.023, 0.805, -0.506, 'woodDirty');
  crate(a, 1.671, 0.815, -0.516, 'green');
  a.box('blue', [2.011, 0.993, 0.297], [0.409, 0.323, 0.331], 0.038);
  a.box('ivory', [2.011, 1.171, 0.297], [0.446, 0.063, 0.35], 0.025);
  a.box('iron', [2.011, 1.133, 0.483], [0.122, 0.089, 0.02], 0.012);
  a.box('woodDirty', [-1.13, 2.365, 0.15], [0.633, 0.097, 0.435], 0.022);
  crate(a, -0.932, 2.392, 0.15, 'woodDirty');
  coil(a, 2.357, 0.852, -0.228, 0.177);

  a.rod('teak', [0.628, 0.852, 0.672], [1.541, 1.055, 0.808], 0.026, 0.018);
  const trapPoints = [
    vec(1.52, 1.056, 0.805),
    vec(1.67, 1.09, 0.952),
    vec(1.91, 1.067, 0.947),
    vec(2.041, 1.017, 0.786),
    vec(1.875, 1.003, 0.641),
    vec(1.627, 1.03, 0.657),
  ];
  a.add('steel', new T.TubeGeometry(new T.CatmullRomCurve3(trapPoints, true), 38, 0.013, 8, true));
  // The landing net sits inboard of the starboard rail.
  const netCenter = vec(1.787, 0.934, 0.804);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * 2 * pi;
    a.hose(
      'rope',
      [
        [1.786 + Math.cos(angle) * 0.225, 1.048, 0.804 + Math.sin(angle) * 0.147],
        [1.786 + Math.cos(angle + 0.28) * 0.166, 0.973, 0.804 + Math.sin(angle + 0.28) * 0.107],
        netCenter.toArray(),
      ],
      0.0039,
      8,
    );
  }
  for (let i = 0; i < 3; i++) {
    const factor = 0.29 + i * 0.22;
    a.add(
      'rope',
      new T.TorusGeometry(0.174 * factor, 0.0041, 5, 26).scale(1.23, 0.79, 1).rotateX(pi / 2),
      [1.787, 0.934 + 0.111 * factor, 0.804],
    );
  }
  return a.build('Caixas, cesta e material de pesca');
}

export function vessel(): T.Group {
  const materials = boatMaterials();
  const boat = new T.Group();
  boat.name = 'Barco da estação';
  boat.add(hull(materials), cabin(materials), rigging(materials), fishingGear(materials));
  return boat;
}

const rodTip = vec(2.76, 1.48, 0);
const threadResolution = 28;

export class FishingLine {
  root = new T.Group();
  pole = new T.Group();
  bob: T.Group;
  thread: T.Line<T.BufferGeometry, T.LineBasicMaterial>;
  private spool: T.Group;
  private tension = 0;
  private lineStart = vec();
  private lineEnd = vec();
  private bobTarget = vec();
  readonly waterAnchor = vec();
  private bend: ReturnType<typeof flexBlank>;
  private spray = new Spray();
  private phase?: RodState['phase'];
  private elapsed = 0;
  private lift = 0;
  private angle = 0.48;
  private airborne = false;
  private surging = false;
  private fight = emptyFight();
  private castFrom = vec();
  framing = 0;
  splash = 0;
  reset() {
    this.phase = undefined;
    this.tension = this.lift = this.framing = 0;
    this.spray.update(1, () => 0, true);
  }

  constructor() {
    const m = boatMaterials();
    const rod = new Assembly(m);
    const blank = new T.CatmullRomCurve3([
      vec(-0.04, -0.016, 0),
      vec(0.62, 0.362, 0),
      vec(1.3, 0.803, 0),
      vec(2.02, 1.188, 0),
      rodTip,
    ]);
    for (let i = 0; i < 34; i++) {
      const a = i / 34,
        b = (i + 1) / 34;
      rod.rod(
        'blue',
        blank.getPoint(a).toArray(),
        blank.getPoint(b).toArray(),
        0.033 - 0.026 * a,
        0.033 - 0.026 * b,
      );
    }
    rod.rod('teak', [-0.45, -0.24, 0], [0.26, 0.149, 0], 0.059, 0.043, 16);
    rod.rod('rubber', [-0.47, -0.249, 0], [-0.404, -0.215, 0], 0.065, 0.059, 16);
    rod.rod('steel', [0.223, 0.126, 0], [0.307, 0.171, 0], 0.047, 0.042);
    for (const t of [0.13, 0.34, 0.53, 0.7, 0.84, 0.938, 1]) {
      const mount = blank.getPoint(t);
      const radius = 0.036 * (1 - t) + 0.01;
      const ring = mount.clone().add(vec(0.007, 0.018 - 0.008 * t, 0));
      rod.rod('steel', mount.toArray(), ring.toArray(), 0.008 - 0.005 * t);
      rod.ring(
        'steel',
        ring.toArray(),
        radius,
        0.005 - 0.002 * t,
        [0, pi / 2, -0.49],
        2 * pi,
        8,
        18,
      );
    }
    const r: XYZ = [0.12, -0.155, -0.028];
    rod.rod('steel', [0.093, -0.066, 0], [0.185, -0.097, 0], 0.047);
    rod.add('iron', new T.SphereGeometry(1, 22, 16).scale(0.115, 0.111, 0.071), r);
    rod.ring('steel', [0.12, -0.155, 0.014], 0.087, 0.012);
    rod.ring('rubber', [0.12, -0.155, -0.087], 0.077, 0.013);
    rod.rod('brass', [0.12, -0.155, -0.015], [0.12, -0.155, 0.112], 0.039);
    const assembly = rod.build('Vara e molinete');
    this.bend = flexBlank(assembly);
    this.pole.add(assembly);
    this.root.add(this.spray.root);

    const moving = new Assembly(m);
    moving.rod('steel', [0, 0, 0], [0, 0, 0.051], 0.032);
    moving.rod('steel', [0, 0, 0.05], [0.142, 0.012, 0.072], 0.017);
    moving.rod('rubber', [0.142, 0.012, 0.069], [0.142, 0.012, 0.137], 0.032, 0.025);
    this.spool = moving.build('Manivela');
    this.spool.position.set(0.12, -0.155, 0.07);
    this.pole.add(this.spool);
    this.pole.position.set(2.46, 1.12, 0.63);

    const float = new Assembly(m);
    float.add('orange', new T.SphereGeometry(0.102, 24, 18).scale(1, 1.36, 1));
    float.ring('linen', [0, 0.016, 0], 0.1, 0.013, [pi / 2, 0, 0]);
    float.rod('blue', [0, 0.102, 0], [0, 0.268, 0], 0.016, 0.012);
    float.rod('orange', [0, 0.237, 0], [0, 0.287, 0], 0.017, 0.015);
    float.rod('steel', [0, -0.109, 0], [0, -0.172, 0], 0.026, 0.011);
    this.bob = float.build('Boia de pesca');

    const lineGeometry = new T.BufferGeometry();
    lineGeometry.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array(threadResolution * 3), 3).setUsage(T.DynamicDrawUsage),
    );
    this.thread = new T.Line(
      lineGeometry,
      new T.LineBasicMaterial({
        color: 0xeee9ce,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    );
    this.thread.frustumCulled = false;
    this.root.add(this.pole, this.thread, this.bob);
  }

  update(
    t: number,
    rod: RodState,
    height: (x: number, z: number) => number,
    dt: number,
    boat: T.Object3D,
    calm: boolean,
    pulling: boolean,
  ) {
    const bite = rod.phase === 'bite';
    const reel = rod.phase === 'reeling';
    const hooked = bite || reel;
    const out = rod.phase === 'waiting' || hooked;
    const waiting = rod.phase === 'waiting',
      landed = rod.phase === 'landed';
    const fight = rodFight(rod, this.fight);
    const changed = this.phase !== rod.phase;
    const first = this.phase === undefined;
    if (changed) {
      this.elapsed = first ? 2 : 0;
      this.phase = rod.phase;
      this.castFrom.copy(this.bob.position);
      this.airborne = this.surging = false;
    }
    const previous = this.elapsed;
    this.elapsed += dt;
    const ease = first ? 1 : 1 - Math.exp(-14 * dt);
    const framing = Number(fight.giant && (hooked || landed));
    this.framing = T.MathUtils.lerp(this.framing, framing, calm ? 1 : ease);
    const motion = calm ? 0 : 1;
    const strength = 0.45 + 0.55 * fight.power;
    const beat = Math.sin(fight.beat);
    const lateral = hooked ? motion * fight.side * strength : 0;
    const jerk = hooked
      ? motion * (fight.pull * 0.21 + fight.run * 0.18 + beat * 0.055) * strength
      : 0;
    this.tension = T.MathUtils.lerp(
      this.tension,
      reel ? rod.tension : bite ? 0.17 + 0.27 * fight.power : landed ? 0.15 : 0,
      ease,
    );
    const load = Math.max(0, Math.min(1, this.tension + jerk));
    const cast = waiting && !calm ? Math.min(1, this.elapsed / 0.62) : 1;
    this.pole.position.set(2.46, 1.12, 0.63).applyQuaternion(boat.quaternion).add(boat.position);
    const targetAngle = reel
      ? 0.1 + this.tension * 0.36 + jerk * 0.32
      : out
        ? -0.13 + 0.46 * (1 - cast) ** 3 - 0.19 * Math.sin(cast * pi) - jerk * 0.36
        : 0.48;
    this.angle = T.MathUtils.lerp(this.angle, targetAngle, ease);
    this.pole.rotation.z = boat.rotation.z + this.angle;
    this.pole.rotation.y = -0.14 * lateral;
    if (reel && !calm) this.spool.rotation.z += dt * (pulling ? -13 : 3 * this.tension);
    this.bend(load, this.lineStart);
    this.pole.localToWorld(this.lineStart);
    this.root.worldToLocal(this.lineStart);
    let arc = fight.jump;
    if (!rod.speciesId) {
      const leapPhase = (rod.timer * 0.68 + 0.09 * Math.sin(3.6 * rod.timer)) % 1;
      arc = Math.max(0, 1 - ((leapPhase - 0.32) / 0.23) ** 2);
    }
    const breach = rod.speciesId === 'barracuda-ghost' ? 1.23 : 1;
    const leapHeight = breach * (0.74 + 0.43 * fight.size + (fight.giant ? 0.42 : 0));
    this.lift = hooked ? motion * arc * leapHeight * (bite ? 0.6 : 1) : 0;
    if (out) {
      const x =
        6.86 -
        (reel ? rod.progress * 2.65 : 0) +
        (hooked
          ? motion * strength * (0.68 * fight.run + 0.37 * fight.pull)
          : 0.06 * Math.cos(t) * motion);
      const z =
        -0.76 +
        (reel ? rod.progress * 1.63 : 0) +
        (hooked ? lateral * 1.28 : 0.14 * Math.sin(t * 2) * motion);
      this.bobTarget.set(x, 0, z);
      if (cast < 1) {
        this.bobTarget.y = height(x, z) + 0.06;
        this.bob.position.lerpVectors(this.castFrom, this.bobTarget, cast);
        this.bob.position.y += 4 * cast * (1 - cast) * 1.22;
      } else {
        const p = this.bob.position;
        p.x = T.MathUtils.lerp(p.x, x, ease);
        p.z = T.MathUtils.lerp(p.z, z, ease);
        // Follow the waterline so jumps never throw the meter out of view.
        const water = height(p.x, p.z) + 0.06;
        const follow = changed ? 1 : 1 - Math.exp(-9 * dt);
        this.waterAnchor.lerp(this.bobTarget.set(p.x, water, p.z), follow);
        p.y =
          water + this.lift + (hooked ? motion * strength * (0.11 * beat - 0.14 * fight.run) : 0);
      }
      const surge = hooked && motion > 0 && fight.run > 0.71;
      const impact = (this.airborne && this.lift === 0) || (surge && !this.surging && !this.lift);
      if (!calm && ((waiting && previous < 0.62 && cast === 1) || (changed && hooked) || impact))
        this.spray.burst(
          this.bob.position.x,
          this.bob.position.z,
          hooked
            ? 0.6 + strength * (impact ? 0.98 : 0.36) + (fight.giant && impact ? 0.29 : 0)
            : 0.68,
        );
      this.airborne = this.lift > 0;
      this.surging = surge;
    } else {
      this.bobTarget.copy(this.lineStart).y -= landed ? 1.08 : 1.4;
      this.bob.position.lerp(this.bobTarget, landed && !first ? 1 - Math.exp(-6 * dt) : ease);
    }
    this.spray.update(dt, height, calm);
    this.splash =
      out && cast === 1
        ? hooked
          ? 1.4 + strength * (1.1 + motion * (1.2 * fight.run + 0.38 * Math.abs(beat)))
          : 1
        : 0;
    this.bob.rotation.z = out
      ? motion * (hooked ? strength * (0.29 * beat + 0.62 * fight.pull) : Math.sin(t * 2.8) * 0.19)
      : 0;
    const danger = reel && rod.tension > rod.targetMax;
    this.thread.material.color.setHex(danger ? 0xff8148 : reel ? 0xfff5c9 : 0xeee9ce);
    this.thread.material.opacity = reel ? 1 : 0.78;
    this.lineEnd.set(0, 0.181, 0).applyEuler(this.bob.rotation).add(this.bob.position);
    const pos = this.thread.geometry.attributes.position;
    const slack = out ? (reel ? 0.55 * (1 - load) ** 3 : 0.24 * (1 - load) + 0.34 * (1 - cast)) : 0;
    for (let i = 0; i < threadResolution; i++) {
      const k = i / (threadResolution - 1);
      const y = T.MathUtils.lerp(this.lineStart.y, this.lineEnd.y, k) - slack * Math.sin(k * pi);
      pos.setXYZ(
        i,
        T.MathUtils.lerp(this.lineStart.x, this.lineEnd.x, k),
        y,
        T.MathUtils.lerp(this.lineStart.z, this.lineEnd.z, k) +
          slack * motion * 0.19 * Math.sin(k * pi) * Math.sin(t * 3),
      );
    }
    pos.needsUpdate = true;
  }
  fish(model: T.Object3D, rod: RodState, calm: boolean) {
    const id = rod.result?.speciesId ?? rod.speciesId;
    const landed = rod.phase === 'landed';
    const fight = this.fight;
    const energy = calm ? 0 : landed ? Math.exp(-this.elapsed * 1.45) : 0.55 + 0.45 * fight.power;
    const beat = landed ? fight.beat + this.elapsed * 14 : fight.beat;
    const flick = Math.sin(beat) * energy;
    const bank = id === 'eel' ? 1.28 : id === 'shark' ? 0.31 : 0.43;
    const turn = id === 'barracuda-ghost' ? 0.32 : id === 'shark' ? 0.62 : 0.46;
    const pitch = landed ? 1.34 + 0.23 * flick : 0.06 + 0.46 * this.lift + 0.22 * flick;
    model.rotation.set(
      bank * flick,
      landed && !fight.giant ? 0.3 * flick : pi + turn * energy * fight.side + 0.16 * flick,
      pitch,
      'YXZ',
    );
    const length = Math.sqrt(Math.max(0, fight.length));
    const size = fight.giant
      ? Math.min(3.2, 0.95 + length * 0.115)
      : Math.min(1.91, 0.59 + length * 0.083);
    model.scale.setScalar(size);
    const nose =
      id === 'barracuda-ghost' ? 0.56 : id === 'shark' ? 0.485 : id === 'eel' ? 0.455 : 0.43;
    model.position
      .set(-nose * size, 0, 0)
      .applyQuaternion(model.quaternion)
      .add(this.bob.position);
    model.position.y += landed ? -0.12 : 0.065;
    for (const child of model.children) child.visible = true;
  }
}
