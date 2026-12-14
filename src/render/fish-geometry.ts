import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FishVisual } from '../data/species';
import type { FishMaterialRole } from './fish-material';

type Point = [number, number, number];

const profiles: Record<FishVisual['shape'], readonly number[]> = {
  fusiform: [0.13, 0.18, 0.44, 0.73, 0.94, 1, 0.94, 0.69, 0.29],
  deep: [0.16, 0.23, 0.66, 0.93, 1, 0.94, 0.83, 0.59, 0.15],
  flat: [0.13, 0.24, 0.63, 0.87, 1, 0.94, 0.77, 0.57, 0.25],
  ribbon: [0.045, 0.2, 0.38, 0.61, 0.82, 0.89, 0.96, 1, 0.34],
  eel: [0.045, 0.22, 0.42, 0.59, 0.74, 0.9, 1, 0.93, 0.59],
  ray: [0.075, 0.23, 0.55, 0.84, 1, 0.93, 0.76, 0.53, 0.19],
  angler: [0.115, 0.19, 0.38, 0.62, 0.86, 1, 0.98, 0.89, 0.53],
  shark: [0.12, 0.18, 0.35, 0.62, 0.87, 1, 0.92, 0.61, 0.18],
};

const carapace = [0.26, 0.74, 0.96, 1, 0.98, 0.94, 0.89, 0.77, 0.39];
const sunfish = [0.4, 0.76, 0.97, 1, 0.99, 0.9, 0.73, 0.49, 0.23];
const sharkWidth = [0.19, 0.23, 0.45, 0.76, 1, 1, 0.87, 0.59, 0.17];
const diskWidth = [0.18, 0.33, 0.72, 0.97, 1, 0.92, 0.85, 0.69, 0.32];
const snouts: Record<string, number> = {
  'agulha-de-halita': 0.098,
  'agulha-purpura': 0.13,
  'barracuda-ghost': 0.115,
  corcoroca: -0.023,
  'navalha-oceano': 0.061,
  'serra-cerulea': 0.055,
};

const bodyLength: Record<FishVisual['shape'], [number, number]> = {
  fusiform: [-0.35, 0.445],
  deep: [-0.3, 0.4],
  flat: [-0.36, 0.425],
  ribbon: [-0.49, 0.465],
  eel: [-0.51, 0.455],
  ray: [-0.294, 0.36],
  angler: [-0.34, 0.414],
  shark: [-0.345, 0.485],
};

function smoothProfile(samples: readonly number[], t: number): number {
  const pos = THREE.MathUtils.clamp(t, 0, 0.999999) * (samples.length - 1);
  const i = Math.floor(pos);
  const k = pos - i;
  const a = samples[Math.max(0, i - 1)];
  const b = samples[i];
  const c = samples[i + 1];
  const d = samples[Math.min(samples.length - 1, i + 2)];
  return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * b - a - 3 * c + d)));
}

function meshGeometry(positions: number[], uv: number[], indices: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function curve(points: Point[]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(points.map((row) => new THREE.Vector3(...row)));
}

function fin(
  root: Point[],
  edge: Point[],
  camber: number,
  horizontal = false,
  flex = 0,
  segments = 8,
  height = 2,
): THREE.BufferGeometry {
  const rootPath = curve(root);
  const edgePath = curve(edge);
  const positions: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  let previousSpan = false;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const base = rootPath.getPoint(u);
    const tip = edgePath.getPoint(u);
    const hasSpan = base.distanceToSquared(tip) > 1e-12;
    for (let j = 0; j <= height; j++) {
      const v = j / height;
      const bow = Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * camber;
      positions.push(
        THREE.MathUtils.lerp(base.x, tip.x, v),
        THREE.MathUtils.lerp(base.y, tip.y, v) + (horizontal ? bow : 0),
        THREE.MathUtils.lerp(base.z, tip.z, v) + (horizontal ? 0 : bow),
      );
      uv.push(u, v);
      const current = i * (height + 1) + j;
      if (i > 0 && j > 0) {
        const previous = current - height - 1;
        if (hasSpan) indices.push(current, current - 1, previous);
        if (previousSpan) indices.push(previous, current - 1, previous - 1);
      }
    }
    previousSpan = hasSpan;
  }
  const geometry = meshGeometry(positions, uv, indices);
  geometry.setAttribute(
    'finFlex',
    new THREE.BufferAttribute(new Float32Array(positions.length / 3).fill(flex), 1),
  );
  return geometry;
}

function sphere(center: Point, scale: Point, detail = 8): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.65))
    .scale(...scale)
    .translate(...center);
}

function stroke(
  points: Point[],
  radius: number,
  segments = 5,
  sides = 4,
  taper = 0,
): THREE.BufferGeometry {
  const path = curve(points);
  const geometry = new THREE.TubeGeometry(path, segments, radius, sides, false);
  if (taper === 0) return geometry;
  const positions = geometry.getAttribute('position');
  const center = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    path.getPointAt(t, center);
    const scale = THREE.MathUtils.lerp(1, 0.045, Math.pow(t, taper));
    for (let j = 0; j <= sides; j++) {
      const vertex = i * (sides + 1) + j;
      positions.setXYZ(
        vertex,
        THREE.MathUtils.lerp(center.x, positions.getX(vertex), scale),
        THREE.MathUtils.lerp(center.y, positions.getY(vertex), scale),
        THREE.MathUtils.lerp(center.z, positions.getZ(vertex), scale),
      );
    }
  }
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  const seam = new THREE.Vector3();
  const adjacent = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const start = i * (sides + 1);
    seam.fromBufferAttribute(normals, start);
    adjacent.fromBufferAttribute(normals, start + sides);
    seam.add(adjacent).normalize();
    normals.setXYZ(start, seam.x, seam.y, seam.z);
    normals.setXYZ(start + sides, seam.x, seam.y, seam.z);
  }
  return geometry;
}

export function fishGeometry(
  visual: FishVisual,
  id: string,
  decorative = false,
): Partial<Record<FishMaterialRole, THREE.BufferGeometry>> {
  const parts: Partial<Record<FishMaterialRole, THREE.BufferGeometry>> = {};
  const {
    shape,
    tail: [spread, fork],
    fins: [dorsal, pectoral],
    height,
    width,
  } = visual;
  const rigidBox = id === 'peixe-cofre';
  const isSunfish = id === 'peixe-lua';
  const hammerhead = id === 'martelo-azul';
  const [rear, muzzle] = bodyLength[shape];
  const nose = muzzle + (snouts[id] ?? 0);
  const back = rigidBox ? -0.25 : isSunfish ? -0.285 : rear;
  const roundDisk = isSunfish || (shape === 'deep' && height > 0.3);
  const radialPower = rigidBox ? 0.56 : shape === 'ray' || shape === 'flat' ? 0.82 : 1;
  const profile = rigidBox ? carapace : roundDisk ? sunfish : profiles[shape];
  const cross = (x: number) => {
    const t = THREE.MathUtils.clamp((x - back) / (nose - back), 0, 1);
    let envelope = smoothProfile(profile, t);
    let widthEnvelope = smoothProfile(
      shape === 'shark' ? sharkWidth : roundDisk ? diskWidth : profile,
      t,
    );
    if (shape === 'ray') widthEnvelope *= 0.41 + (0.29 - pectoral) * 1.65;
    if (hammerhead) {
      const lobe = Math.exp(-Math.pow((t - 0.88) / 0.083, 2));
      widthEnvelope += lobe * 1.57;
      envelope *= 1 - lobe * 0.4;
    }
    const cap = Math.sqrt(Math.max(0, 1 - Math.pow(t, rigidBox ? 34 : 19)));
    return { h: height * envelope * cap, w: width * widthEnvelope * cap };
  };
  const midline = (x: number) => {
    const skew = shape === 'shark' ? -height * 0.44 : shape === 'angler' ? -height * 0.16 : 0.005;
    return skew * Math.pow(Math.max(0, x / nose), 2);
  };
  const surfaceZ = (x: number, y: number) => {
    const { h, w } = cross(x);
    const level = (y - midline(x)) / Math.max(h, 0.005);
    const exponent = 2 / radialPower;
    const bevel = rigidBox ? 1 - level * 0.23 : 1;
    return w * bevel * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(level), exponent)), 1 / exponent);
  };
  const bodyPositions: number[] = [];
  const bodyUV: number[] = [];
  const bodyIndices: number[] = [];
  const longBody = shape === 'eel' || shape === 'ribbon';
  const segments = decorative ? 9 : longBody || hammerhead ? 20 : 16;
  const sides = decorative ? 8 : shape === 'ray' || shape === 'flat' ? 16 : 12;
  for (let i = 0; i < segments; i++) {
    const step = i / segments;
    const t = THREE.MathUtils.lerp(step, (1 - Math.cos(step * Math.PI)) * 0.5, 0.48);
    const x = THREE.MathUtils.lerp(back, nose, t);
    const { h, w } = cross(x);
    for (let j = 0; j < sides; j++) {
      const angle = (j / sides) * Math.PI * 2;
      const vertical = Math.cos(angle);
      const flank = Math.sin(angle);
      const y = Math.sign(vertical) * Math.pow(Math.abs(vertical), radialPower);
      const z = Math.sign(flank) * Math.pow(Math.abs(flank), radialPower);
      const bevel = rigidBox ? 1 - y * 0.23 : 1;
      bodyPositions.push(x, y * h + midline(x), z * w * bevel);
      bodyUV.push(t, j / sides);
      if (i > 0) {
        const previous = (i - 1) * sides + j;
        const next = (i - 1) * sides + ((j + 1) % sides);
        bodyIndices.push(previous, next, previous + sides, previous + sides, next, next + sides);
      }
    }
  }
  const capFront = bodyPositions.length / 3;
  const capRear = capFront + 1;
  bodyPositions.push(nose, midline(nose), 0, back - 0.012, midline(back), 0);
  bodyUV.push(1, 0.5, 0, 0.5);
  for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides;
    const lastRing = (segments - 1) * sides;
    bodyIndices.push(lastRing + j, lastRing + next, capFront, next, j, capRear);
  }
  parts.body = meshGeometry(bodyPositions, bodyUV, bodyIndices);
  const fins: THREE.BufferGeometry[] = [];
  const details: THREE.BufferGeometry[] = [];
  const luminous: THREE.BufferGeometry[] = [];
  const eyes: THREE.BufferGeometry[] = [];
  const pupils: THREE.BufferGeometry[] = [];
  const glints: THREE.BufferGeometry[] = [];
  const finSegments = decorative ? 5 : 9;
  const membrane = (
    root: Point[],
    edge: Point[],
    camber: number,
    horizontal = false,
    flex = 0,
    resolution = finSegments,
  ) => fin(root, edge, camber, horizontal, flex, resolution, decorative ? 1 : 2);

  if (shape === 'ray') {
    const swept = THREE.MathUtils.clamp((pectoral - 0.22) / 0.16, 0, 1);
    const pointed = fork * 0.2;
    for (const side of [-1, 1]) {
      const root = [0.312, 0.196, 0.035, -0.102, -0.265].map((x): Point => [
        x,
        midline(x) + cross(x).h * 0.18,
        cross(x).w * 0.77 * side,
      ]);
      fins.push(
        membrane(
          root,
          [
            root[0],
            [0.248 - swept * 0.051, 0.022, width * (0.52 + swept * 0.19) * side],
            [-0.065 - swept * 0.19 - pointed, -0.025, width * (0.94 + swept * 0.23) * side],
            [-0.172 - swept * 0.071, -0.022, width * (0.69 - pointed) * side],
            root[4],
          ],
          height * 0.27,
          true,
          0,
          decorative ? 6 : 12,
        ),
      );
      if (id === 'manta-sombria' || id === 'asa-dos-escombros') {
        const base: Point = [0.278, -0.012, width * 0.18 * side];
        const hinge: Point = [0.33, -0.015, width * 0.11 * side];
        fins.push(
          membrane(
            [base, hinge],
            [
              base,
              [0.435, -0.047, width * 0.26 * side],
              [0.412, -0.051, width * 0.13 * side],
              hinge,
            ],
            0.014,
            true,
          ),
        );
      }
    }
    const whipReach = 0.56 + spread * 2.6 + (id === 'costureira-da-tormenta' ? 0.12 : 0);
    details.push(
      stroke(
        [
          [-0.224, 0.003, 0],
          [-0.35, 0.009, 0.012],
          [-whipReach * 0.75, 0.023, 0.046],
          [-whipReach, 0.034 + spread * 0.4, -0.013],
        ],
        0.012 + height * 0.065,
        decorative ? 6 : 12,
        decorative ? 4 : 6,
        0.72,
      ),
    );
  } else {
    const topTail = id === 'mergulhao-cobalto' ? 1.42 : shape === 'shark' ? 1.19 : 1;
    const bottomTail = id === 'cometa-negro' ? 0.96 : shape === 'shark' ? 0.7 : 0.94;
    const tailReach = isSunfish
      ? 0.074
      : longBody
        ? 0.082 + fork * 0.066
        : 0.119 + fork * 0.095 + spread * 0.16 + (shape === 'shark' ? 0.032 : 0);
    const tailRoot = back + (isSunfish ? 0.075 : 0.056);
    const tailHeight = isSunfish ? spread * 0.8 : spread;
    fins.push(
      membrane(
        [
          [tailRoot, cross(tailRoot).h * 0.54, 0],
          [back + 0.027, 0, 0],
          [tailRoot, -cross(tailRoot).h * 0.54, 0],
        ],
        [
          [back - tailReach * 0.17, tailHeight * topTail * 0.52, 0],
          [back - tailReach * (0.79 + fork * 0.21), tailHeight * topTail, 0],
          [back - tailReach * (1.03 - fork * 0.78), 0, 0],
          [back - tailReach * (0.82 + fork * 0.16), -tailHeight * bottomTail, 0],
          [back - tailReach * 0.16, -tailHeight * 0.49, 0],
        ],
        spread * 0.075,
        false,
        0,
        decorative ? 4 : 12,
      ),
    );
    const flankTop = (x: number): Point => [x, cross(x).h * 0.9 + midline(x), 0];
    const ventral = (x: number): Point => [x, -cross(x).h * 0.85 + midline(x), 0];
    if (shape === 'flat') {
      for (const side of [-1, 1]) {
        const root = [-0.328, -0.115, 0.105, 0.243, 0.36].map((x): Point => [
          x,
          midline(x),
          cross(x).w * 0.94 * side,
        ]);
        const fringe = 0.026 + pectoral * 0.21;
        fins.push(
          membrane(
            root,
            root.map(([x, y, z], i): Point => [
              x - Math.sin((i * Math.PI) / 4) * 0.042,
              y - Math.sin((i * Math.PI) / 4) * 0.013,
              z + (i === 0 || i === 4 ? 0 : fringe * side * (i === 2 ? 1 : 0.63)),
            ]),
            height * 0.16,
            true,
            0.008,
          ),
        );
      }
    } else if (longBody) {
      const crest = [back + 0.018, -0.31, -0.13, 0.08, shape === 'eel' ? 0.239 : 0.332].map(
        flankTop,
      );
      const sail = shape === 'eel' ? [0.12, 0.35, 0.47, 0.27, 0] : [0.15, 0.4, 0.59, 0.76, 0];
      const splitVeil =
        id === 'constelacao' || id === 'heliografo-abisso' || id === 'dragao-de-nevoa';
      fins.push(
        membrane(
          crest,
          crest.map(([x, y, z], i) => {
            return [x - (i % 2 ? 0.05 : 0.01), y + sail[i] * dorsal, z];
          }),
          width * 0.24,
          false,
          dorsal * 0.022,
          decorative ? 6 : 12,
        ),
      );
      if (shape === 'eel') {
        const root = [back + 0.016, -0.29, -0.13, 0.047].map(ventral);
        fins.push(
          membrane(
            root,
            root.map(([x, y, z], i): Point => [x - 0.027, y - dorsal * [0.2, 0.34, 0.25, 0][i], z]),
            -0.009,
          ),
        );
      }
      if (splitVeil) {
        for (const x of [-0.29, -0.08, 0.125]) {
          const [a, b] = [flankTop(x - 0.107), flankTop(x + 0.072)];
          fins.push(
            membrane(
              [a, flankTop(x), b],
              [
                a,
                [x - 0.086, flankTop(x)[1] + dorsal * (id === 'constelacao' ? 1.05 : 0.88), 0],
                b,
              ],
              width * 0.25,
              false,
              dorsal * 0.052,
              decorative ? 4 : 6,
            ),
          );
        }
      }
    } else {
      const compact = rigidBox || isSunfish || shape === 'angler';
      const start = flankTop(compact ? -0.24 : -0.28);
      const end = flankTop(compact ? 0.022 : shape === 'shark' ? 0.18 : 0.23);
      const swept = shape === 'shark' && id !== 'serra-cerulea';
      const tipX = compact ? -0.18 : swept ? -0.055 : 0.085;
      const tip: Point = [tipX, flankTop(tipX)[1] + dorsal, 0];
      const shoulder: Point = [
        swept ? 0.074 : compact ? -0.077 : 0.157,
        flankTop(compact ? -0.077 : 0.074)[1] + dorsal * (swept ? 0.69 : 0.64),
        0,
      ];
      if (id === 'trilha' || id === 'barracuda-ghost' || id === 'carangideo' || shape === 'shark') {
        const gap = flankTop(-0.143);
        fins.push(
          membrane(
            [start, flankTop(-0.208), gap],
            [start, [-0.207, flankTop(-0.208)[1] + dorsal * 0.36, 0], gap],
            0.008,
            false,
            0,
            decorative ? 3 : 6,
          ),
        );
        fins.push(membrane([gap, flankTop(0.039), end], [gap, tip, shoulder, end], 0.016));
      } else {
        fins.push(
          membrane(
            [start, flankTop(-0.07), end],
            [start, tip, shoulder, end],
            0.016,
            false,
            isSunfish ? 0.055 : 0,
          ),
        );
      }
      if (isSunfish || id === 'sino-de-chumbo' || id === 'catedral-de-sal') {
        const root = [ventral(-0.25), ventral(-0.136), ventral(0.048)];
        const reach = dorsal * (id === 'sino-de-chumbo' ? 0.55 : 0.98);
        fins.push(
          membrane(
            root,
            [
              root[0],
              [-0.235, root[1][1] - reach, 0],
              [-0.117, root[1][1] - reach * 0.73, 0],
              root[2],
            ],
            -0.013,
            false,
            -0.05,
          ),
        );
      } else if (!rigidBox) {
        const root = [ventral(-0.29), ventral(-0.19), ventral(-0.052)];
        const tip: Point = [-0.223, root[1][1] - dorsal * (shape === 'shark' ? 0.27 : 0.42), 0];
        fins.push(membrane(root, [root[0], tip, root[2]], -0.01, false, 0, decorative ? 3 : 7));
      }
    }
    for (const side of [-1, 1]) {
      if (shape !== 'flat' && shape !== 'eel') {
        const jointY = -height * 0.34;
        const hingeY = -height * (shape === 'deep' ? 0.07 : 0.16);
        const joint: Point = [0.106, jointY, side * surfaceZ(0.106, jointY) * 0.94];
        const hinge: Point = [0.218, hingeY, side * surfaceZ(0.218, hingeY) * 0.94];
        const swept = shape === 'shark';
        const tipX = swept ? -0.16 : 0.089 - pectoral * 1.06;
        const tipY = jointY - pectoral * (swept ? 0.24 : 0.59);
        const tipZ = side * (width * 0.78 + pectoral * (swept ? 1.24 : 0.84));
        fins.push(
          membrane(
            [joint, hinge],
            [joint, [tipX, tipY, tipZ], [tipX + 0.063, tipY * 0.89, tipZ * 0.89], hinge],
            0.014,
            true,
            swept ? 0.026 : 0.043,
            decorative ? 4 : 8,
          ),
        );
      }
      const pelvic =
        shape === 'shark' ||
        (!decorative && !longBody && shape !== 'flat' && !rigidBox && !isSunfish);
      if (pelvic) {
        const pelvicY = -height * 0.65;
        const rearPelvic: Point = [-0.175, pelvicY, side * surfaceZ(-0.175, pelvicY)];
        const frontPelvic: Point = [-0.049, pelvicY, side * surfaceZ(-0.049, pelvicY)];
        fins.push(
          membrane(
            [rearPelvic, frontPelvic],
            [rearPelvic, [-0.213, pelvicY - pectoral * 0.26, side * width * 0.91], frontPelvic],
            0.012,
            true,
            0,
            decorative ? 3 : 6,
          ),
        );
      }
    }
  }

  const eyeX = hammerhead
    ? THREE.MathUtils.lerp(back, nose, 0.883)
    : shape === 'shark'
      ? 0.285
      : shape === 'ray'
        ? 0.208
        : longBody
          ? 0.365
          : 0.277;
  const eyeY =
    cross(eyeX).h * (shape === 'angler' ? 0.62 : shape === 'shark' ? 0.29 : 0.41) + midline(eyeX);
  const radius = THREE.MathUtils.clamp(
    0.013 + Math.sqrt(height * width) * (shape === 'shark' ? 0.061 : 0.109),
    0.018,
    0.041,
  );
  if (!decorative) {
    for (const side of [-1, 1]) {
      if (shape === 'flat' || shape === 'ray') {
        const x = shape === 'flat' ? eyeX + 0.036 * side : eyeX;
        const { h, w } = cross(x);
        const z = shape === 'flat' ? w * (0.22 + 0.21 * side) : side * w * 0.59;
        const y =
          midline(x) +
          h * Math.pow(1 - Math.pow(Math.abs(z / w), 2 / radialPower), radialPower / 2);
        eyes.push(sphere([x, y, z], [radius, radius * 0.64, radius]));
        pupils.push(
          sphere(
            [x + 0.004, y + radius * 0.52, z],
            [radius * 0.58, radius * 0.29, radius * 0.66],
            7,
          ),
        );
        glints.push(
          sphere(
            [x + radius * 0.27, y + radius * 0.8, z - radius * 0.19],
            [radius * 0.17, radius * 0.11, radius * 0.16],
            5,
          ),
        );
      } else {
        const z = surfaceZ(eyeX, eyeY) * side;
        eyes.push(sphere([eyeX, eyeY, z], [radius, radius, radius * 0.6]));
        pupils.push(
          sphere(
            [eyeX + 0.004, eyeY + 0.003, z + radius * 0.52 * side],
            [radius * 0.59, radius * 0.64, radius * 0.25],
            7,
          ),
        );
        glints.push(
          sphere(
            [eyeX + radius * 0.29, eyeY + radius * 0.37, z + radius * 0.7 * side],
            [radius * 0.16, radius * 0.16, radius * 0.11],
            5,
          ),
        );
        if (shape !== 'ribbon' && !rigidBox) {
          const gillCount = shape === 'shark' ? 5 : id === 'lampreia-de-vidro' ? 7 : 1;
          for (let i = 0; i < gillCount; i++) {
            const x =
              (longBody ? 0.181 : shape === 'shark' ? 0.098 : 0.146) +
              i * (longBody ? 0.014 : 0.019);
            const gillSize = longBody ? 0.115 : gillCount > 1 ? 0.72 + i * 0.065 : 1;
            const points: Point[] = [0.25, -0.15, -0.55].map((level, j) => {
              const u = x - (j === 1 ? 0.019 * gillSize : 0);
              const y = midline(u) + level * cross(u).h * gillSize;
              return [u, y, side * (surfaceZ(u, y) + 0.0023)];
            });
            details.push(
              stroke(points, gillCount > 1 ? 0.0021 : 0.0028, gillCount > 1 ? 3 : 6, 4, 1.8),
            );
          }
        }
        if (id !== 'lampreia-de-vidro') {
          const jaw =
            shape === 'angler'
              ? 0.21
              : longBody || shape === 'shark' || nose > 0.49
                ? 0.185
                : 0.115;
          const start = shape === 'shark' ? 0.078 : 0.009;
          const levels =
            shape === 'shark'
              ? [-0.69, -0.76, -0.83]
              : shape === 'angler'
                ? [0.2, -0.15, -0.44]
                : [-0.28, -0.38, -0.25];
          const mouth: Point[] = levels.map((level, i) => {
            const x = nose - start - i * jaw * 0.5;
            const y = midline(x) + cross(x).h * level;
            return [x, y, side * (surfaceZ(x, y) + 0.0035)];
          });
          details.push(stroke(mouth, shape === 'angler' ? 0.011 : 0.0045, 6, 5, 1.9));
          if (id === 'agulheiro-lunar' || id === 'trilha') {
            const tip: Point = [
              nose - 0.16,
              -height * (shape === 'angler' ? 0.98 : 1.24),
              width * 0.65 * side,
            ];
            details.push(
              stroke(
                [
                  [nose - 0.031, -height * 0.49, width * 0.3 * side],
                  [nose - 0.081, -height * 0.87, width * 0.38 * side],
                  tip,
                ],
                0.007,
                5,
                4,
                1.2,
              ),
            );
          }
        }
      }
    }
    if (id === 'lampreia-de-vidro') {
      details.push(
        new THREE.TorusGeometry(height * 0.35, height * 0.082, 5, 12)
          .scale(0.84, 1, 1)
          .rotateY(Math.PI / 2)
          .translate(nose - 0.005, midline(nose), 0),
      );
      pupils.push(sphere([nose - 0.014, midline(nose), 0], [0.016, height * 0.28, height * 0.24]));
    }
    parts.iris = mergeGeometries(eyes);
    parts.pupil = mergeGeometries(pupils);
  }
  if (shape === 'angler') {
    const post =
      id === 'gruta-rosada' ? 0.12 : id === 'antena-de-safira' ? 0.235 : 0.14 + dorsal * 0.43;
    const forward = id === 'gruta-rosada' ? nose - 0.019 : nose + 0.055 + dorsal * 0.12;
    const anchor = cross(0.18).h * 0.9 + midline(0.18);
    const lightY = anchor + post * (id === 'lamparina-lilas' ? 0.14 : 0.56);
    details.push(
      stroke(
        [
          [0.18, anchor, 0],
          [0.221, anchor + post * 0.78, 0.003],
          [0.348, anchor + post, 0.006],
          [forward, lightY, 0.009],
        ],
        0.011,
        decorative ? 5 : 8,
        5,
        1.5,
      ),
    );
    const bulb = 0.022 + (visual.glow ?? 0.5) * 0.012;
    luminous.push(sphere([forward, lightY, 0.009], [bulb, bulb * 0.88, bulb], decorative ? 6 : 9));
  }
  parts.fin = mergeGeometries(fins);
  if (details.length > 0) parts.detail = mergeGeometries(details);
  if (luminous.length > 0) parts.luminous = mergeGeometries(luminous);
  if (glints.length > 0) parts.glint = mergeGeometries(glints);
  for (const geometry of [...fins, ...details, ...luminous, ...eyes, ...pupils, ...glints])
    geometry.dispose();
  return parts;
}
