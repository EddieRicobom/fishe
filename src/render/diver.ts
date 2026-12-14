import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlayerState } from '../core/types';
import type { XYZ } from './shapes';

type Ring = [z: number, x: number, y: number, rx: number, ry: number];
type Finish =
  'neoprene' | 'nylon' | 'rubber' | 'polymer' | 'alloy' | 'paint' | 'glass' | 'skin' | 'screen';
type Surface = [finish: Finish, color: number];

const materials: Record<Finish, T.Material> = {
  neoprene: new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.91,
    sheen: 0.55,
    sheenColor: 0x7a8790,
    sheenRoughness: 0.92,
  }),
  nylon: new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.82,
    sheen: 0.37,
    sheenColor: 0x707d7c,
  }),
  rubber: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 }),
  polymer: new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.44,
    clearcoat: 0.35,
    clearcoatRoughness: 0.38,
  }),
  alloy: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.33, metalness: 0.58 }),
  paint: new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.41,
    metalness: 0.22,
    clearcoat: 0.58,
    clearcoatRoughness: 0.27,
  }),
  glass: new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.09,
    metalness: 0.16,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    clearcoat: 1,
  }),
  skin: new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.62,
    sheen: 0.27,
    sheenColor: 0xbc875f,
  }),
  screen: new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.25,
    emissive: 0x147e72,
    emissiveIntensity: 0.24,
  }),
};

const suit: Surface = ['neoprene', 0x202c31];
const suitInset: Surface = ['neoprene', 0x2d3b3e];
const suitSeam: Surface = ['nylon', 0x53636a];
const padding: Surface = ['nylon', 0x19242a];
const tape: Surface = ['nylon', 0x121a1e];
const elastomer: Surface = ['rubber', 0x141d20];
const darkPlastic: Surface = ['polymer', 0x1b252a];
const nickel: Surface = ['alloy', 0x9aabae];
const brass: Surface = ['alloy', 0xa98951];
const blue: Surface = ['paint', 0x3f6770];
const safety: Surface = ['paint', 0xc5a647];
const yellowCord: Surface = ['nylon', 0xc2ab59];
const face: Surface = ['skin', 0x9d6550];
const lens: Surface = ['glass', 0x388986];
const display: Surface = ['screen', 0x678a79];
const pi = Math.PI;
const v = (point: XYZ) => new T.Vector3(...point);

class Assembly {
  private parts = new Map<Finish, T.BufferGeometry[]>();

  add(geometry: T.BufferGeometry, [finish, hex]: Surface): this {
    if (!geometry.index)
      geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i));
    const color = new T.Color(hex);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    const bucket = this.parts.get(finish);
    if (bucket) bucket.push(geometry);
    else this.parts.set(finish, [geometry]);
    return this;
  }

  oval(surface: Surface, center: XYZ, radius: XYZ): this {
    return this.add(new T.SphereGeometry(1, 24, 16).scale(...radius).translate(...center), surface);
  }

  round(
    surface: Surface,
    start: XYZ,
    end: XYZ,
    nearRadius: number,
    farRadius = nearRadius,
    sides = 24,
  ): this {
    const delta = v(end).sub(v(start));
    const center = v(start).addScaledVector(delta, 0.5);
    const rotation = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      delta.clone().normalize(),
    );
    const geometry = new T.CylinderGeometry(farRadius, nearRadius, delta.length(), sides);
    return this.add(
      geometry.applyQuaternion(rotation).translate(center.x, center.y, center.z),
      surface,
    );
  }

  tube(surface: Surface, points: XYZ[], radius: number, segments = 20): this {
    return this.add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v)), segments, radius, 8, false),
      surface,
    );
  }

  loop(
    surface: Surface,
    center: XYZ,
    radius: number,
    section: number,
    rotation: XYZ = [0, 0, 0],
  ): this {
    const geometry = new T.TorusGeometry(radius, section, 8, 28);
    geometry.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    return this.add(geometry.translate(...center), surface);
  }

  roundedRect(
    surface: Surface,
    center: XYZ,
    width: number,
    height: number,
    depth: number,
    bevel: number,
  ): this {
    return this.outline(
      surface,
      center,
      [
        [-width / 2, -height / 2],
        [width / 2, -height / 2],
        [width / 2, height / 2],
        [-width / 2, height / 2],
      ],
      depth,
      bevel,
    );
  }

  outline(
    surface: Surface,
    center: XYZ,
    points: [number, number][],
    depth: number,
    bevel: number,
  ): this {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
    });
    return this.add(geometry.translate(center[0], center[1], center[2] - depth * 0.5), surface);
  }

  make(): T.Group {
    const group = new T.Group();
    for (const [finish, geometries] of this.parts) {
      const geometry = mergeGeometries(geometries);
      if (geometry) {
        const mesh = new T.Mesh(geometry, materials[finish]);
        mesh.renderOrder = finish === 'glass' ? 2 : 0;
        group.add(mesh);
      }
      geometries.forEach((geometry) => geometry.dispose());
    }
    return group;
  }
}

function profileAt(profile: Ring[], z: number): Ring {
  const found = profile.findIndex((ring) => ring[0] >= z);
  const next = found < 0 ? profile.length - 1 : Math.max(1, found);
  const a = profile[next - 1],
    b = profile[next];
  const previous = profile[Math.max(0, next - 2)],
    following = profile[Math.min(profile.length - 1, next + 1)];
  const fraction = T.MathUtils.clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
  const t2 = fraction * fraction,
    t3 = t2 * fraction;
  const result: Ring = [z, 0, 0, 0, 0];
  for (let axis = 1; axis < result.length; axis++) {
    const aSlope = ((b[axis] - previous[axis]) * (b[0] - a[0])) / (b[0] - previous[0]);
    const bSlope = ((following[axis] - a[axis]) * (b[0] - a[0])) / (following[0] - a[0]);
    result[axis] =
      a[axis] * (2 * t3 - 3 * t2 + 1) +
      b[axis] * (-2 * t3 + 3 * t2) +
      aSlope * (t3 - 2 * t2 + fraction) +
      bSlope * (t3 - t2);
  }
  return result;
}

function pointOn(ring: Ring, angle: number, offset = 0): XYZ {
  const [z, x, y, rx, ry] = ring;
  return [x + Math.cos(angle) * (rx + offset), y + Math.sin(angle) * (ry + offset), z];
}

function grid(
  width: number,
  height: number,
  point: (u: number, t: number) => XYZ,
  reverse = false,
): T.BufferGeometry {
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let row = 0; row <= height; row++) {
    for (let col = 0; col <= width; col++) {
      positions.push(...point(col / width, row / height));
      uv.push(col / width, row / height);
      if (col === width || row === height) continue;
      const a = row * (width + 1) + col;
      const b = a + 1,
        c = a + width + 1,
        d = c + 1;
      index.push(...(reverse ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function loft(
  build: Assembly,
  surface: Surface,
  profile: Ring[],
  angles: [number, number] = [0, pi * 2],
  ends: [number, number] = [profile[0][0], profile[profile.length - 1][0]],
  offset = 0,
) {
  const slices = Array.from({ length: 31 }, (_, i) =>
    profileAt(profile, T.MathUtils.lerp(...ends, i / 30)),
  );
  build.add(
    grid(36, 30, (u, t) =>
      pointOn(slices[Math.round(t * 30)], T.MathUtils.lerp(...angles, u), offset),
    ),
    surface,
  );
}

function seam(
  build: Assembly,
  profile: Ring[],
  from: number,
  to: number,
  angle: number,
  twist = 0,
) {
  const points = Array.from({ length: 12 }, (_, i) =>
    pointOn(
      profileAt(profile, T.MathUtils.lerp(from, to, i / 11)),
      angle + Math.sin((i / 11) * pi) * twist,
      0.0016,
    ),
  );
  build.tube(suitSeam, points, 0.003, 22);
  for (let i = 1; i < 16; i++) {
    const t = i / 16;
    const ring = profileAt(profile, T.MathUtils.lerp(from, to, t));
    const a = angle + Math.sin(t * pi) * twist;
    const left = pointOn(ring, a - 0.045, 0.0021),
      right = pointOn(ring, a + 0.045, 0.0021);
    build.round(
      tape,
      [left[0], left[1], left[2] - 0.0015],
      [right[0], right[1], right[2] + 0.0015],
      0.0013,
      0.0013,
      5,
    );
  }
}

function hose(build: Assembly, points: XYZ[], quality = 34) {
  const path = new T.CatmullRomCurve3(points.map(v));
  build.tube(elastomer, points, 0.013, 30);
  for (let i = 1; i < quality; i++) {
    const t = i / quality;
    const p = path.getPointAt(t),
      tangent = path.getTangentAt(t);
    const start = p.clone().addScaledVector(tangent, -0.003);
    const end = p.clone().addScaledVector(tangent, 0.003);
    build.round(elastomer, [start.x, start.y, start.z], [end.x, end.y, end.z], 0.017, 0.017, 12);
  }
}

function createBody(): T.Group {
  const b = new Assembly();
  const torso: Ring[] = [
    [-0.458, 0, -0.014, 0.072, 0.069],
    [-0.375, 0, 0, 0.121, 0.096],
    [-0.3, 0, 0.004, 0.192, 0.123],
    [-0.207, 0, 0.006, 0.222, 0.135],
    [-0.08, 0, 0.005, 0.193, 0.142],
    [0.057, 0, 0.008, 0.162, 0.122],
    [0.169, 0, 0.009, 0.163, 0.106],
    [0.252, 0, 0.011, 0.187, 0.126],
    [0.321, 0, 0.006, 0.174, 0.132],
    [0.388, 0, -0.008, 0.132, 0.092],
    [0.416, 0, -0.015, 0.065, 0.037],
    [0.432, 0, -0.015, 0.002, 0.002],
  ];
  loft(b, suit, torso);
  for (const side of [-1, 1]) {
    const flank = side === 1 ? 0 : pi;
    loft(b, suitInset, torso, [flank - 0.29, flank + 0.29], [-0.276, 0.322], 0.002);
    seam(b, torso, -0.273, 0.331, flank + 0.32, side * 0.15);
    const s = side;
    const bcd: Ring[] = [
      [-0.277, s * 0.151, 0.088, 0.027, 0.028],
      [-0.203, s * 0.165, 0.087, 0.054, 0.057],
      [-0.045, s * 0.167, 0.08, 0.05, 0.048],
      [0.089, s * 0.153, 0.064, 0.064, 0.048],
      [0.208, s * 0.16, 0.042, 0.064, 0.05],
      [0.275, s * 0.139, 0.024, 0.039, 0.032],
      [0.291, s * 0.126, 0.019, 0.004, 0.004],
    ];
    loft(b, padding, bcd);
    seam(b, bcd, -0.225, 0.262, s === 1 ? 0.75 : pi - 0.75, s * 0.17);
    b.tube(
      tape,
      [
        [s * 0.127, 0.143, -0.235],
        [s * 0.163, 0.145, -0.183],
        [s * 0.164, 0.139, -0.04],
        [s * 0.166, 0.119, 0.125],
        [s * 0.194, 0.066, 0.218],
      ],
      0.022,
    );
    b.round(elastomer, [s * 0.159, 0.103, -0.114], [s * 0.169, 0.105, -0.06], 0.034, 0.031, 15);
    b.loop(nickel, [s * 0.182, 0.077, -0.045], 0.024, 0.004, [0, pi * 0.33, 0]);
    b.tube(
      tape,
      [
        [s * 0.206, 0.075, 0.162],
        [s * 0.197, -0.002, 0.198],
        [s * 0.143, -0.092, 0.204],
        [s * 0.04, -0.109, 0.203],
      ],
      0.016,
    );
    b.oval(darkPlastic, [s * 0.181, 0.117, 0.107], [0.03, 0.012, 0.057]);
    b.tube(
      yellowCord,
      [
        [s * 0.203, 0.096, 0.144],
        [s * 0.224, 0.081, 0.159],
        [s * 0.224, 0.063, 0.163],
        [s * 0.199, 0.053, 0.152],
      ],
      0.0038,
      10,
    );
  }

  const tank: Ring[] = [
    [-0.395, 0, 0.227, 0.023, 0.023],
    [-0.378, 0, 0.227, 0.052, 0.052],
    [-0.35, 0, 0.227, 0.088, 0.088],
    [-0.302, 0, 0.227, 0.106, 0.106],
    [-0.245, 0, 0.227, 0.11, 0.11],
    [0.184, 0, 0.227, 0.11, 0.11],
    [0.236, 0, 0.227, 0.105, 0.105],
    [0.277, 0, 0.227, 0.081, 0.081],
    [0.302, 0, 0.227, 0.033, 0.033],
    [0.311, 0, 0.227, 0.001, 0.001],
  ];
  loft(b, ['paint', 0xa8b3ad], tank);
  loft(b, safety, tank, [0, pi * 2], [-0.278, -0.222], 0.002);
  loft(b, elastomer, tank, [0, pi * 2], [0.209, 0.311], 0.004);
  for (const z of [-0.133, 0.142]) {
    b.round(tape, [0, 0.227, z - 0.016], [0, 0.227, z + 0.016], 0.114);
    b.round(darkPlastic, [0, 0.227, z - 0.017], [0, 0.227, z - 0.009], 0.115);
    b.round(darkPlastic, [0, 0.227, z + 0.009], [0, 0.227, z + 0.017], 0.115);
    b.oval(nickel, [0.081, 0.31, z], [0.018, 0.01, 0.027]);
  }
  for (let i = 0; i < 3; i++) {
    b.tube(
      i === 0 ? blue : nickel,
      [
        [-0.036, 0.333, -0.208 + 0.009 * i],
        [0, 0.34, -0.208 + 0.009 * i],
        [0.035, 0.333, -0.208 + 0.009 * i],
      ],
      0.0019,
      10,
    );
  }
  b.round(brass, [0, 0.227, -0.409], [0, 0.227, -0.384], 0.024, 0.03, 12);
  b.round(nickel, [-0.035, 0.227, -0.423], [0.034, 0.227, -0.423], 0.019, 0.019, 12);
  b.round(elastomer, [-0.055, 0.227, -0.423], [-0.03, 0.227, -0.423], 0.024, 0.024, 12);
  b.round(safety, [0.033, 0.227, -0.423], [0.054, 0.227, -0.423], 0.026, 0.026, 12);
  b.round(nickel, [0, 0.228, -0.448], [0, 0.228, -0.432], 0.027, 0.025, 12);
  b.tube(
    elastomer,
    [
      [0, 0.227, -0.442],
      [-0.074, 0.237, -0.438],
      [-0.169, 0.177, -0.396],
      [-0.185, 0.125, -0.335],
      [-0.178, -0.008, -0.25],
    ],
    0.013,
    22,
  );
  hose(b, [
    [0.02, 0.229, -0.439],
    [0.145, 0.22, -0.435],
    [0.242, 0.151, -0.436],
    [0.245, 0.036, -0.501],
    [0.199, -0.067, -0.615],
    [0.114, -0.102, -0.693],
    [0, -0.112, -0.71],
  ]);
  hose(
    b,
    [
      [-0.171, 0.135, -0.256],
      [-0.211, 0.089, -0.263],
      [-0.246, 0.008, -0.257],
      [-0.228, -0.085, -0.171],
      [-0.191, -0.087, -0.109],
    ],
    22,
  );
  b.round(darkPlastic, [-0.19, -0.087, -0.12], [-0.179, -0.087, -0.07], 0.022, 0.016, 14);
  b.oval(safety, [-0.19, -0.071, -0.102], [0.013, 0.008, 0.015]);
  const body = b.make();
  body.add(createHead());
  return body;
}

function createHead(): T.Group {
  const b = new Assembly();
  const hood: Ring[] = [
    [-0.701, 0, -0.068, 0.016, 0.024],
    [-0.686, 0, -0.031, 0.063, 0.076],
    [-0.653, 0, -0.015, 0.084, 0.096],
    [-0.597, 0, -0.009, 0.096, 0.101],
    [-0.535, 0, -0.009, 0.096, 0.09],
    [-0.476, 0, -0.012, 0.074, 0.078],
    [-0.433, 0, -0.014, 0.071, 0.067],
    [-0.402, 0, -0.014, 0.078, 0.069],
  ];
  loft(b, suit, hood);
  seam(b, hood, -0.64, -0.435, pi / 2);
  for (const side of [-1, 1]) {
    const s = side;
    b.oval(face, [s * 0.041, -0.062, -0.664], [0.045, 0.049, 0.042]);
    b.tube(
      tape,
      [
        [s * 0.08, -0.017, -0.685],
        [s * 0.099, -0.016, -0.628],
        [s * 0.096, -0.011, -0.565],
        [s * 0.066, -0.008, -0.532],
        [0, -0.008, -0.52],
      ],
      0.01,
    );
    b.oval(darkPlastic, [s * 0.099, -0.022, -0.636], [0.011, 0.016, 0.023]);
    const center: XYZ = [s * 0.048, -0.027, -0.711];
    const rim: [number, number][] = [
      [-0.039, -0.028],
      [-0.044, 0.018],
      [-0.031, 0.032],
      [0.03, 0.031],
      [0.042, 0.014],
      [0.035, -0.023],
      [0.015, -0.033],
    ];
    b.outline(elastomer, center, rim, 0.019, 0.007);
    b.outline(
      blue,
      [center[0], center[1], center[2] - 0.008],
      rim.map(([x, y]) => [x * 0.9, y * 0.87]),
      0.011,
      0.004,
    );
    b.outline(
      lens,
      [center[0], center[1], center[2] - 0.017],
      rim.map(([x, y]) => [x * 0.81, y * 0.76]),
      0.005,
      0.002,
    );
  }
  b.oval(elastomer, [0, -0.059, -0.714], [0.019, 0.024, 0.016]);
  b.oval(darkPlastic, [0, -0.103, -0.708], [0.046, 0.027, 0.032]);
  b.round(nickel, [0, -0.107, -0.732], [0, -0.107, -0.738], 0.031, 0.029);
  b.round(darkPlastic, [0, -0.107, -0.739], [0, -0.107, -0.743], 0.024, 0.023);
  b.round(safety, [0, -0.107, -0.744], [0, -0.107, -0.746], 0.009, 0.008);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * pi * 2;
    const x = Math.cos(angle) * 0.019,
      y = -0.107 + Math.sin(angle) * 0.019;
    b.round(elastomer, [x, y, -0.743], [x, y, -0.745], 0.0026, 0.0026, 8);
  }
  return b.make();
}

function createArm(side: number) {
  const shoulder = new T.Group(),
    elbow = new T.Group(),
    wrist = new T.Group();
  shoulder.position.set(side * 0.198, -0.013, -0.232);
  elbow.position.set(side * 0.016, -0.01, 0.283);
  wrist.position.set(-side * 0.005, 0.001, 0.243);
  const upper: Ring[] = [
    [-0.078, -side * 0.013, 0.006, 0.011, 0.012],
    [-0.054, -side * 0.011, 0.008, 0.062, 0.069],
    [-0.008, 0, 0.009, 0.078, 0.082],
    [0.05, 0.008 * side, 0.005, 0.076, 0.073],
    [0.136, 0.008 * side, 0.002, 0.066, 0.056],
    [0.204, 0.008 * side, -0.006, 0.052, 0.05],
    [0.278, 0.01 * side, -0.012, 0.05, 0.046],
    [0.315, 0.01 * side, -0.009, 0.026, 0.027],
  ];
  const forearm: Ring[] = [
    [-0.029, 0, 0, 0.031, 0.029],
    [0.006, 0, 0, 0.052, 0.046],
    [0.06, -side * 0.002, 0.001, 0.053, 0.044],
    [0.122, -side * 0.003, 0.003, 0.045, 0.036],
    [0.181, -side * 0.006, 0.002, 0.035, 0.03],
    [0.24, -side * 0.005, 0, 0.03, 0.025],
    [0.262, -side * 0.005, 0, 0.025, 0.022],
  ];
  const sleeve = new Assembly(),
    gauntlet = new Assembly(),
    glove = new Assembly();
  loft(sleeve, suit, upper);
  loft(sleeve, suitInset, upper, [0.35, 2.78], [-0.054, 0.138], 0.0022);
  seam(sleeve, upper, -0.032, 0.272, side === 1 ? -0.25 : pi + 0.25, 0.14 * side);
  loft(gauntlet, suit, forearm);
  loft(gauntlet, padding, forearm, [0.47, 2.67], [0.004, 0.126], 0.0026);
  loft(gauntlet, elastomer, forearm, [0, pi * 2], [0.209, 0.241], 0.0019);
  seam(gauntlet, forearm, 0.018, 0.196, side === 1 ? -0.3 : pi + 0.3, 0.17 * side);
  for (let i = 0; i < 4; i++) {
    const z = 0.031 + i * 0.02;
    const ring = profileAt(forearm, z);
    gauntlet.tube(
      elastomer,
      [0.65, 1.03, 1.56, 2.16, 2.51].map((angle) => pointOn(ring, angle, 0.0033)),
      0.0018,
      12,
    );
  }

  glove.oval(elastomer, [0, -0.002, 0.032], [0.038, 0.024, 0.05]);
  glove.oval(suitInset, [0, 0.013, 0.046], [0.033, 0.014, 0.037]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.014;
    const tip = 0.068 + (i === 1 || i === 2 ? 0.011 : 0.004);
    glove.tube(
      elastomer,
      [
        [x, -0.003, 0.047],
        [x, -0.005, tip],
        [x, -0.021, tip + 0.004],
        [x * 0.88, -0.027, tip - 0.008],
      ],
      0.0094,
      12,
    );
    glove.oval(padding, [x, 0.001, tip - 0.001], [0.008, 0.008, 0.012]);
  }
  glove.tube(
    elastomer,
    [
      [-side * 0.021, -0.006, 0.018],
      [-side * 0.041, -0.014, 0.035],
      [-side * 0.04, -0.022, 0.052],
      [-side * 0.022, -0.025, 0.055],
    ],
    0.012,
    12,
  );

  if (side < 0) {
    const computer = new Assembly();
    computer.roundedRect(darkPlastic, [0, 0, 0.004], 0.063, 0.043, 0.016, 0.006);
    computer.roundedRect(display, [0, 0, 0.015], 0.05, 0.032, 0.003, 0.002);
    for (let i = 0; i < 3; i++) {
      computer.round(
        darkPlastic,
        [-0.014, -0.008 + i * 0.007, 0.018],
        [0.007 + i * 0.004, -0.008 + i * 0.007, 0.018],
        0.0018,
        0.0018,
        7,
      );
    }
    const module = computer.make();
    module.position.set(0, 0.036, 0.207);
    module.rotation.x = -pi / 2;
    elbow.add(module);
  } else {
    glove.round(darkPlastic, [0, -0.029, 0.018], [0, -0.029, 0.122], 0.018, 0.022, 20);
    for (let i = 0; i < 4; i++) {
      glove.round(
        elastomer,
        [0, -0.029, 0.045 + i * 0.01],
        [0, -0.029, 0.049 + i * 0.01],
        0.02,
        0.02,
        18,
      );
    }
    glove.round(nickel, [0, -0.029, 0.123], [0, -0.029, 0.133], 0.022, 0.021);
    glove.round(display, [0, -0.029, 0.133], [0, -0.029, 0.134], 0.016, 0.016);
  }

  shoulder.add(sleeve.make(), elbow);
  elbow.add(gauntlet.make(), wrist);
  wrist.add(glove.make());
  return { shoulder, elbow, wrist };
}

// The fin's rails and blade share the same profile and flex at the end of each kick.
function bladePoint(u: number, t: number, top: boolean, offset = 0): XYZ {
  const lateral = -1 + 2 * u;
  const width =
    T.MathUtils.lerp(0.052, 0.109, Math.sin(t * pi * 0.66)) * (1 - Math.max(0, t - 0.78) * 0.48);
  const z =
    T.MathUtils.lerp(0.105, 0.584, t) -
    Math.pow(t, 7) *
      (0.028 * Math.pow(Math.abs(lateral), 5) + 0.014 * (1 - Math.min(1, Math.abs(lateral) * 3.8)));
  const y =
    -0.027 -
    t * 0.026 +
    Math.abs(lateral) ** 2 * 0.015 +
    (top ? 0.009 * (1 - t * 0.8) : 0) +
    offset;
  return [lateral * width, y, z];
}

function createFin() {
  const boot = new Assembly(),
    blade = new Assembly();
  const foot: Ring[] = [
    [-0.055, 0, 0.001, 0.018, 0.02],
    [-0.025, 0, -0.006, 0.043, 0.042],
    [0.03, 0, -0.012, 0.047, 0.047],
    [0.084, 0, -0.019, 0.056, 0.04],
    [0.139, 0.005, -0.022, 0.055, 0.025],
    [0.18, 0.01, -0.028, 0.038, 0.02],
    [0.205, 0.01, -0.026, 0.002, 0.002],
  ];
  loft(boot, elastomer, foot);
  loft(boot, darkPlastic, foot, [0.2, 2.93], [0.061, 0.185], 0.002);
  seam(boot, foot, 0.024, 0.177, 0.98);
  boot.tube(
    tape,
    [
      [-0.045, -0.025, 0.049],
      [-0.037, 0.017, 0.054],
      [0, 0.031, 0.056],
      [0.037, 0.018, 0.054],
      [0.045, -0.025, 0.049],
    ],
    0.012,
    18,
  );
  boot.oval(darkPlastic, [-0.046, -0.004, 0.05], [0.008, 0.016, 0.023]);
  boot.oval(nickel, [0.044, -0.003, 0.05], [0.007, 0.007, 0.01]);
  blade.add(
    grid(22, 23, (u, t) => bladePoint(u, t, true), true),
    darkPlastic,
  );
  blade.add(
    grid(22, 23, (u, t) => bladePoint(u, t, false)),
    elastomer,
  );
  for (const side of [0, 1]) {
    const edge = Array.from({ length: 15 }, (_, i) => bladePoint(side, i / 14, true));
    blade.tube(elastomer, edge, 0.0068, 22);
    blade.tube(
      blue,
      Array.from({ length: 12 }, (_, i) =>
        bladePoint(side ? 0.79 : 0.21, 0.05 + (i / 11) * 0.78, true, 0.003),
      ),
      0.0037,
      22,
    );
    const center = side ? 0.7 : 0.3;
    blade.add(
      grid(
        7,
        18,
        (u, t) => {
          const span = 0.105 * Math.sin(t * pi * 0.9);
          return bladePoint(center + (u - 0.5) * span, 0.18 + t * 0.8, true, 0.0014);
        },
        true,
      ),
      safety,
    );
  }
  blade.tube(
    elastomer,
    Array.from({ length: 17 }, (_, i) => bladePoint(i / 16, 1, true)),
    0.0038,
    20,
  );
  for (let rib = 1; rib < 4; rib++) {
    blade.tube(
      elastomer,
      Array.from({ length: 8 }, (_, i) =>
        bladePoint(0.37 + (i / 7) * 0.26, rib * 0.084, true, 0.001),
      ),
      0.0039,
      9,
    );
  }
  const segment = blade.make();
  const flexible = segment.children
    .filter((child): child is T.Mesh => child instanceof T.Mesh)
    .map((child) => {
      const position = child.geometry.attributes.position as T.BufferAttribute;
      const normal = child.geometry.attributes.normal as T.BufferAttribute;
      position.setUsage(T.DynamicDrawUsage);
      normal.setUsage(T.DynamicDrawUsage);
      child.frustumCulled = false;
      return {
        position,
        normal,
        restPosition: Float32Array.from(position.array),
        restNormal: Float32Array.from(normal.array),
      };
    });
  const group = boot.make();
  group.add(segment);
  function flex(amount: number) {
    for (const { position, normal, restPosition, restNormal } of flexible) {
      for (let i = 0; i < position.count; i++) {
        const index = i * 3;
        const span = Math.max(0, restPosition[index + 2] - 0.16);
        const tilt = amount * span * 2.6;
        position.setY(i, restPosition[index + 1] + amount * span * span * 1.3);
        normal.setXYZ(
          i,
          restNormal[index],
          restNormal[index + 1] - restNormal[index + 2] * tilt,
          restNormal[index + 2] + restNormal[index + 1] * tilt,
        );
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
    }
  }
  return { group, flex };
}

function createLeg(side: number) {
  const hip = new T.Group(),
    knee = new T.Group();
  const fin = createFin();
  hip.position.set(side * 0.105, -0.002, 0.298);
  knee.position.set(side * 0.01, 0.002, 0.407);
  fin.group.position.set(0, -0.01, 0.371);
  const thigh: Ring[] = [
    [-0.071, 0, 0.016, 0.067, 0.075],
    [-0.029, side * 0.009, 0.009, 0.106, 0.113],
    [0.033, side * 0.017, 0.015, 0.112, 0.111],
    [0.126, side * 0.019, 0.009, 0.101, 0.099],
    [0.224, side * 0.019, 0.006, 0.088, 0.086],
    [0.332, side * 0.016, -0.004, 0.066, 0.063],
    [0.401, side * 0.01, -0.01, 0.064, 0.06],
    [0.446, side * 0.01, -0.009, 0.039, 0.034],
  ];
  const shin: Ring[] = [
    [-0.04, 0, -0.004, 0.037, 0.034],
    [0.007, 0, -0.005, 0.063, 0.058],
    [0.072, 0, 0.003, 0.068, 0.065],
    [0.135, 0, 0.012, 0.067, 0.071],
    [0.222, -side * 0.005, 0.008, 0.051, 0.058],
    [0.306, -side * 0.001, -0.004, 0.039, 0.041],
    [0.373, 0, -0.01, 0.038, 0.038],
    [0.401, 0, -0.008, 0.028, 0.029],
  ];
  const upper = new Assembly(),
    lower = new Assembly();
  loft(upper, suit, thigh);
  loft(upper, suitInset, thigh, [0.44, 2.75], [-0.025, 0.295], 0.0018);
  seam(upper, thigh, -0.024, 0.362, side === 1 ? 0.43 : pi - 0.43, side * 0.19);
  loft(lower, suit, shin);
  loft(lower, ['rubber', 0x242e30], shin, [3.4, 5.94], [-0.024, 0.144], 0.0032);
  loft(lower, tape, shin, [0, pi * 2], [0.337, 0.37], 0.0019);
  seam(lower, shin, 0.037, 0.328, side === 1 ? 0.27 : pi - 0.27, -0.08 * side);
  for (let ridge = 0; ridge < 6; ridge++) {
    const z = -0.012 + ridge * 0.022;
    const ring = profileAt(shin, z);
    lower.tube(
      elastomer,
      Array.from({ length: 9 }, (_, i) => pointOn(ring, 3.65 + (i / 8) * 2.02, 0.0041)),
      0.002,
      12,
    );
  }
  hip.add(upper.make(), knee);
  knee.add(lower.make(), fin.group);
  return { hip, knee, fin };
}

export class Diver {
  readonly root = new T.Group();
  readonly rig = new T.Group();
  readonly lamp = new T.SpotLight(0xc8f1f4, 61, 12, 0.44, 0.65, 1.55);
  private readonly arms = [-1, 1].map(createArm);
  private readonly legs = [-1, 1].map(createLeg);
  private phase = 0;
  private speed = 0;
  private previousYaw = 0;
  private roll = 0;

  constructor() {
    this.rig.add(
      createBody(),
      ...this.arms.map((arm) => arm.shoulder),
      ...this.legs.map((leg) => leg.hip),
    );
    this.root.add(this.rig, this.lamp, this.lamp.target);
    this.lamp.position.set(0.31, 0.13, -0.62);
    this.lamp.target.position.set(0.06, -0.12, -9);
  }

  hand(out: T.Vector3) {
    return this.arms[1].wrist.localToWorld(out.set(0, 0, 0.075));
  }
  update(player: PlayerState, dt: number, range: number, reach = 0) {
    const { velocity, pitch, yaw } = player;
    const dtBlend = 1 - Math.exp(-5 * dt);
    const effort = T.MathUtils.clamp(Math.hypot(velocity.x, velocity.y, velocity.z) / 4.8, 0, 1);
    this.speed = T.MathUtils.lerp(this.speed, effort, dtBlend);
    this.phase = (this.phase + dt * (2.3 + this.speed * 6.9)) % (pi * 2);
    const turn = Math.atan2(Math.sin(yaw - this.previousYaw), Math.cos(yaw - this.previousYaw));
    this.roll = T.MathUtils.lerp(this.roll, T.MathUtils.clamp(-turn * 2, -0.23, 0.23), dtBlend);
    this.previousYaw = yaw;
    this.root.position.copy(player.position);
    this.root.rotation.set(pitch, yaw, 0, 'YXZ');
    this.rig.position.y = Math.sin(this.phase * 2) * (0.012 - this.speed * 0.006);
    this.rig.rotation.x = 0.16 - this.speed * 0.15 + Math.sin(this.phase * 2 + 0.48) * 0.017;
    this.rig.rotation.z = this.roll + Math.sin(this.phase) * (0.026 + this.speed * 0.025);
    this.lamp.distance = range;

    for (let i = 0; i < 2; i++) {
      const side = 2 * i - 1,
        phase = this.phase + i * pi;
      const { hip, knee, fin } = this.legs[i];
      const { shoulder, elbow, wrist } = this.arms[i];
      const kick = Math.sin(phase);
      const drive = Math.max(0, Math.sin(phase + 0.83));
      hip.rotation.set(
        -0.047 + kick * (0.083 + this.speed * 0.24),
        side * (0.07 + drive * 0.027),
        side * 0.009,
      );
      knee.rotation.x = -0.14 - drive * (0.21 + this.speed * 0.29);
      fin.group.rotation.set(
        0.093 + Math.sin(phase - 0.28) * (0.1 + this.speed * 0.24),
        side * 0.031,
        side * (0.018 + 0.043 * kick),
      );
      fin.flex(Math.sin(phase - 0.63) * (0.15 + this.speed * 0.63));
      shoulder.rotation.set(
        0.63 + 0.052 * Math.sin(phase),
        side * (0.41 - this.speed * 0.12),
        side * -0.1,
      );
      elbow.rotation.set(
        2.19 - this.speed * 0.27 + Math.cos(phase + 0.3) * 0.083,
        side * -0.23,
        side * -0.11,
      );
      if (side === 1) {
        shoulder.rotation.x += 0.63 * reach;
        elbow.rotation.x -= 0.94 * reach;
        shoulder.rotation.y -= 0.25 * reach;
      }
      wrist.rotation.set(0.16 + kick * 0.068, side * 0.09, 0.06 * kick);
    }
  }
}
