import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FishVisual } from '../data/species';
import type { FishMaterialRole } from './fish-material';

type Point = [number, number, number];

const profiles: Record<FishVisual['shape'], readonly number[]> = {
  fusiform: [0.12, 0.18, 0.47, 0.78, 0.96, 1, 0.91, 0.65, 0.11],
  deep: [0.14, 0.22, 0.59, 0.85, 0.99, 1, 0.92, 0.72, 0.14],
  flat: [0.1, 0.18, 0.55, 0.85, 1, 0.91, 0.81, 0.58, 0.09],
  ribbon: [0.025, 0.24, 0.44, 0.63, 0.79, 0.88, 0.91, 1, 0.12],
  eel: [0.035, 0.25, 0.47, 0.6, 0.76, 0.86, 0.91, 1, 0.39],
  ray: [0.041, 0.14, 0.32, 0.72, 1, 1, 0.78, 0.58, 0.045],
  angler: [0.095, 0.18, 0.4, 0.64, 0.82, 1, 0.99, 0.89, 0.24],
  shark: [0.12, 0.19, 0.35, 0.61, 0.87, 1, 0.95, 0.65, 0.045],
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
  segments = 18,
): THREE.BufferGeometry {
  const rootPath = curve(root);
  const edgePath = curve(edge);
  const positions: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  const height = 5;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const base = rootPath.getPoint(u);
    const tip = edgePath.getPoint(u);
    for (let j = 0; j <= height; j++) {
      const v = j / height;
      const bow = Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * camber;
      const p = base.clone().lerp(tip, v);
      positions.push(p.x, p.y + (horizontal ? bow : 0), p.z + (horizontal ? 0 : bow));
      uv.push(u, v);
      const current = i * (height + 1) + j;
      if (i > 0 && j > 0)
        indices.push(
          current,
          current - 1,
          current - height - 1,
          current - height - 1,
          current - 1,
          current - height - 2,
        );
    }
  }
  const geometry = meshGeometry(positions, uv, indices);
  geometry.setAttribute(
    'finFlex',
    new THREE.BufferAttribute(new Float32Array(positions.length / 3).fill(flex), 1),
  );
  return geometry;
}

function sphere(center: Point, scale: Point, detail = 12): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.65))
    .scale(...scale)
    .translate(...center);
}

function stroke(points: Point[], radius: number): THREE.BufferGeometry {
  return new THREE.TubeGeometry(curve(points), 10, radius, 5, false);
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
  const [rear, nose] = bodyLength[shape];
  const back = rigidBox ? -0.225 : rear;
  const cross = (x: number) => {
    const t = (x - back) / (nose - back);
    const envelope =
      id === 'eel'
        ? smoothProfile([0.045, 0.24, 0.38, 0.52, 0.59, 0.72, 0.81, 1, 0.26], t)
        : smoothProfile(profiles[shape], t);
    let widthEnvelope =
      shape === 'shark'
        ? smoothProfile([0.13, 0.21, 0.43, 0.73, 0.96, 1, 0.92, 0.69, 0.065], t)
        : envelope;
    if (shape === 'ray') widthEnvelope *= 0.43;
    // Keep a thick shoulder and round the snout over the last few rings.
    const cap = Math.sqrt(Math.max(0.0001, 1 - Math.pow(THREE.MathUtils.clamp(t, 0, 1), 24)));
    return { h: height * envelope * cap, w: width * widthEnvelope * cap };
  };
  const midline = (x: number) => {
    const skew = shape === 'shark' ? -0.055 : shape === 'angler' ? -0.016 : 0.005;
    return skew * Math.pow(Math.max(0, x / nose), 2);
  };
  const surfaceZ = (x: number, y: number) => {
    const { h, w } = cross(x);
    const level = (y - midline(x)) / Math.max(h, 0.005);
    const exponent = rigidBox ? 3.7 : 2;
    return w * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(level), exponent)), 1 / exponent);
  };
  const bodyPositions: number[] = [];
  const bodyUV: number[] = [];
  const bodyIndices: number[] = [];
  const segments = decorative ? 18 : 42;
  const sides = decorative ? 10 : 24;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = THREE.MathUtils.lerp(back, nose, t);
    const { h, w } = cross(x);
    const pinch = i === 0 ? 0.012 : 1;
    for (let j = 0; j < sides; j++) {
      const angle = (j / sides) * Math.PI * 2;
      let y = Math.cos(angle);
      let z = Math.sin(angle);
      if (rigidBox) {
        y = Math.sign(y) * Math.pow(Math.abs(y), 0.53);
        z = Math.sign(z) * Math.pow(Math.abs(z), 0.53) * (1 - y * 0.23);
      }
      bodyPositions.push(x, y * h * pinch + midline(x), z * w * pinch);
      bodyUV.push(t, j / sides);
      if (i > 0) {
        const previous = (i - 1) * sides + j;
        const next = (i - 1) * sides + ((j + 1) % sides);
        bodyIndices.push(previous, next, previous + sides, previous + sides, next, next + sides);
      }
    }
  }
  parts.body = meshGeometry(bodyPositions, bodyUV, bodyIndices);
  const fins: THREE.BufferGeometry[] = [];
  const details: THREE.BufferGeometry[] = [];
  const luminous: THREE.BufferGeometry[] = [];
  const eyes: THREE.BufferGeometry[] = [];
  const pupils: THREE.BufferGeometry[] = [];
  const glints: THREE.BufferGeometry[] = [];
  const finSegments = decorative ? 9 : 18;

  if (shape === 'ray') {
    for (const side of [-1, 1]) {
      const root = [0.312, 0.156, -0.095, -0.282].map((x): Point => [
        x,
        midline(x) + cross(x).h * 0.21,
        cross(x).w * 0.59 * side,
      ]);
      fins.push(
        fin(
          root,
          id === 'mosaico'
            ? [root[0], [0.15, 0.021, width * 0.74 * side], [-0.085, -0.016, width * side], root[3]]
            : [root[0], [0.22, 0.022, width * 0.72 * side], [-0.19, -0.049, width * side], root[3]],
          0.031,
          true,
        ),
      );
    }
    const tail = curve([
      [-0.23, 0.005, 0],
      [-0.41, 0.012, 0.014],
      [-0.57, 0.021, 0.024],
      [-0.72, 0.043, 0.02],
    ]);
    const whip = new THREE.TubeGeometry(tail, 15, 0.017, 8);
    const points = whip.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const t = Math.floor(i / 9) / 15;
      const center = tail.getPointAt(t);
      const taper = Math.pow(1 - t, 1.55) * 0.98 + 0.02;
      points.setXYZ(
        i,
        THREE.MathUtils.lerp(center.x, points.getX(i), taper),
        THREE.MathUtils.lerp(center.y, points.getY(i), taper),
        THREE.MathUtils.lerp(center.z, points.getZ(i), taper),
      );
    }
    whip.computeVertexNormals();
    details.push(whip);
  } else {
    const topTail = shape === 'shark' ? 1.29 : 1;
    const tailReach =
      id === 'eel' || id === 'peixe-lua'
        ? 0.077
        : shape === 'eel' || shape === 'ribbon'
          ? 0.115
          : shape === 'deep'
            ? 0.188
            : 0.24;
    fins.push(
      fin(
        [
          [back + 0.08, height * 0.14, 0],
          [back + 0.064, 0, 0],
          [back + 0.075, -height * 0.14, 0],
        ],
        [
          [back - tailReach * 0.31, spread * topTail * 0.64, 0],
          [back - tailReach, spread * topTail, 0],
          [back - tailReach * (1 - fork * 0.63), 0, 0],
          [back - tailReach * 0.99, -spread * (shape === 'shark' ? 0.74 : 0.96), 0],
          [back - tailReach * 0.21, -spread * 0.24, 0],
        ],
        0.018,
        false,
        0,
        finSegments,
      ),
    );
    const flankTop = (x: number): Point => [x, cross(x).h * 0.9 + midline(x), 0];
    if (shape === 'flat') {
      for (const side of [-1, 1]) {
        fins.push(
          fin(
            [
              [-0.33, 0.002, 0.04 * side],
              [-0.07, 0.01, 0.16 * side],
              [0.22, 0.004, 0.2 * side],
              [0.38, -0.001, 0.05 * side],
            ],
            [
              [-0.33, 0.002, 0.04 * side],
              [-0.12, -0.003, 0.27 * side],
              [0.2, -0.015, 0.265 * side],
              [0.38, -0.001, 0.05 * side],
            ],
            0.008,
            true,
          ),
        );
      }
    } else if (shape === 'eel' || shape === 'ribbon') {
      const crest = [
        flankTop(-0.48),
        flankTop(-0.31),
        flankTop(-0.125),
        flankTop(0.085),
        flankTop(0.297),
      ];
      fins.push(
        fin(
          crest,
          crest.map(([x, y, z], i) => {
            const rise = id === 'constelacao' ? [0, 0.78, 1.14, 0.79, 0] : [0, 0.32, 0.63, 0.74, 0];
            return [x - (i % 2 ? 0.075 : 0.01), y + rise[i] * dorsal, z];
          }),
          0.013,
        ),
      );
      if (id === 'constelacao' || id === 'dragao-de-nevoa') {
        for (const x of [-0.29, -0.08, 0.125]) {
          const [a, b] = [flankTop(x - 0.107), flankTop(x + 0.072)];
          fins.push(
            fin(
              [a, flankTop(x), b],
              [a, [x - 0.125, a[1] + dorsal * (id === 'constelacao' ? 1.16 : 0.92), 0], b],
              0.017,
            ),
          );
        }
      }
    } else {
      const start = flankTop(rigidBox ? -0.145 : -0.276);
      const end = flankTop(shape === 'shark' ? 0.105 : 0.229);
      const tip: Point = [shape === 'shark' ? -0.098 : -0.073, dorsal + cross(0).h * 0.82, 0];
      const shoulder: Point = [shape === 'shark' ? -0.055 : 0.074, dorsal * 0.57 + cross(0.1).h, 0];
      if (id === 'trilha') {
        const gap = flankTop(0.012);
        fins.push(
          fin([start, flankTop(-0.17), gap], [start, [-0.188, tip[1] * 0.62, 0], gap], 0.015),
        );
        fins.push(
          fin([gap, flankTop(0.095), end], [gap, [0.06, shoulder[1] * 1.25, 0], end], 0.011),
        );
      } else {
        fins.push(
          fin(
            [start, flankTop(-0.07), end],
            [start, tip, shoulder, end],
            0.016,
            false,
            0,
            finSegments,
          ),
        );
      }
      if (id === 'peixe-lua') {
        fins.push(
          fin(
            [
              [-0.29, -0.102, 0],
              [-0.15, -0.239, 0],
              [0.02, -0.24, 0],
            ],
            [
              [-0.29, -0.102, 0],
              [-0.25, -0.472, 0],
              [-0.13, -0.402, 0],
              [0.02, -0.24, 0],
            ],
            -0.013,
          ),
        );
      } else if (!rigidBox) {
        const ventral = (x: number): Point => [x, -cross(x).h * 0.82 + midline(x), 0];
        const root = [ventral(-0.29), ventral(-0.14), ventral(0.022)];
        const tip: Point = [-0.235, root[1][1] - dorsal * (shape === 'shark' ? 0.21 : 0.37), 0];
        fins.push(fin(root, [root[0], tip, root[2]], -0.01, false, 0, finSegments));
      }
    }
    for (const side of [-1, 1]) {
      const joint: Point = [0.143, -0.032, side * surfaceZ(0.143, -0.032) * 0.91];
      const hinge: Point = [0.222, -0.006, side * surfaceZ(0.222, -0.006) * 0.87];
      fins.push(
        fin(
          [joint, hinge],
          [
            joint,
            [-0.147, -0.073 - pectoral * 0.43, side * (width * 0.75 + pectoral * 0.81)],
            hinge,
          ],
          0.014,
          true,
          shape === 'shark' ? 0.026 : 0.045,
          finSegments,
        ),
      );
      if (shape === 'shark') {
        fins.push(
          fin(
            [
              [-0.257, -0.074, side * width * 0.43],
              [-0.13, -0.079, side * width * 0.59],
            ],
            [
              [-0.257, -0.074, side * width * 0.43],
              [-0.31, -0.135, side * width * 1.13],
              [-0.13, -0.079, side * width * 0.59],
            ],
            0.012,
            true,
          ),
        );
      }
    }
  }

  const eyeX =
    shape === 'shark'
      ? 0.305
      : shape === 'ray'
        ? 0.208
        : shape === 'eel' || shape === 'ribbon'
          ? 0.354
          : 0.277;
  const eyeY = shape === 'ray' ? height * 0.77 : height * 0.37 + midline(eyeX);
  const radius =
    shape === 'shark'
      ? 0.023
      : shape === 'angler'
        ? 0.032
        : rigidBox
          ? 0.036
          : shape === 'deep'
            ? 0.034
            : 0.026;
  if (!decorative) {
    for (const side of [-1, 1]) {
      if (shape === 'flat' || shape === 'ray') {
        const x = shape === 'flat' ? eyeX + 0.032 * side : eyeX;
        const z = shape === 'flat' ? 0.051 + 0.034 * side : side * cross(x).w * 0.58;
        const y = midline(x) + cross(x).h * (shape === 'flat' ? 0.95 : 0.83);
        eyes.push(sphere([x, y, z], [radius, radius * 0.64, radius]));
        pupils.push(
          sphere([x + 0.004, y + radius * 0.52, z], [radius * 0.58, radius * 0.29, radius * 0.66]),
        );
      } else {
        const z = surfaceZ(eyeX, eyeY) * side;
        eyes.push(sphere([eyeX, eyeY, z], [radius, radius, radius * 0.6]));
        pupils.push(
          sphere(
            [eyeX + 0.004, eyeY + 0.003, z + radius * 0.52 * side],
            [radius * 0.59, radius * 0.64, radius * 0.25],
          ),
        );
        glints.push(
          sphere(
            [eyeX + radius * 0.29, eyeY + radius * 0.37, z + radius * 0.7 * side],
            [radius * 0.16, radius * 0.16, radius * 0.11],
            8,
          ),
        );
        if (shape !== 'eel' && shape !== 'ribbon') {
          const gillCount = shape === 'shark' ? 5 : 1;
          for (let i = 0; i < gillCount; i++) {
            const x = (shape === 'shark' ? 0.113 : 0.157) + i * 0.019;
            const points: Point[] = [
              height * 0.32,
              height * 0.03,
              -height * 0.32,
              -height * 0.57,
            ].map((y, j) => {
              const u = x - Math.sin((j / 3) * Math.PI) * 0.018;
              return [u, y, side * (surfaceZ(u, y) + 0.0023)];
            });
            details.push(stroke(points, gillCount > 1 ? 0.0021 : 0.0026));
          }
        }
        const edge = shape === 'shark' ? -0.101 : shape === 'eel' ? -0.027 : -0.042;
        const mouth: Point[] = [nose - 0.012, nose - 0.061, nose - 0.128].map((x, i) => {
          const y = Math.max(-cross(x).h * 0.83 + midline(x), edge - i * 0.009);
          return [x, y, side * (surfaceZ(x, y) + 0.003)];
        });
        details.push(stroke(mouth, shape === 'angler' ? 0.0075 : 0.0034));
        if (id === 'trilha') {
          details.push(
            stroke(
              [
                [0.36, -0.052, 0.035 * side],
                [0.3, -0.118, 0.055 * side],
                [0.21, -0.181, 0.067 * side],
              ],
              0.005,
            ),
          );
        }
      }
    }
    parts.iris = mergeGeometries(eyes);
    parts.pupil = mergeGeometries(pupils);
  }
  if (shape === 'angler') {
    details.push(
      stroke(
        [
          [0.16, 0.183, 0],
          [0.207, 0.308, 0.003],
          [0.322, 0.348, 0.004],
          [0.421, 0.281, 0.005],
        ],
        0.011,
      ),
    );
    luminous.push(sphere([0.425, 0.277, 0.005], [0.036, 0.032, 0.036]));
  }
  parts.fin = mergeGeometries(fins);
  if (details.length > 0) parts.detail = mergeGeometries(details);
  if (luminous.length > 0) parts.luminous = mergeGeometries(luminous);
  if (glints.length > 0) parts.glint = mergeGeometries(glints);
  for (const geometry of [...fins, ...details, ...luminous, ...eyes, ...pupils, ...glints])
    geometry.dispose();
  return parts;
}
