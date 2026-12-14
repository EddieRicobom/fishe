import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FishVisual } from '../data/species';

type Point = [number, number, number];
type Part = 'body' | 'fin' | 'iris' | 'pupil' | 'luminous' | 'detail';

const profiles: Record<FishVisual['shape'], readonly number[]> = {
  fusiform: [.12, .18, .47, .78, .96, 1, .91, .65, .11],
  deep: [.14, .22, .59, .85, .99, 1, .92, .72, .14],
  flat: [.10, .18, .55, .85, 1, .91, .81, .58, .09],
  ribbon: [.025, .24, .44, .63, .79, .88, .91, 1, .12],
  eel: [.035, .25, .47, .60, .76, .86, .91, 1, .39],
  ray: [.041, .14, .32, .72, 1, 1, .78, .58, .045],
  angler: [.095, .18, .40, .64, .82, 1, .99, .89, .24],
  shark: [.12, .19, .35, .61, .87, 1, .95, .65, .045],
};

const bodyLength: Record<FishVisual['shape'], [number, number]> = {
  fusiform: [-.35, .445], deep: [-.30, .40], flat: [-.36, .425], ribbon: [-.49, .465],
  eel: [-.51, .455], ray: [-.294, .36], angler: [-.34, .414], shark: [-.345, .485],
};

function smoothProfile(samples: readonly number[], t: number): number {
  const pos = THREE.MathUtils.clamp(t, 0, .999999) * (samples.length - 1);
  const i = Math.floor(pos);
  const k = pos - i;
  const a = samples[Math.max(0, i - 1)];
  const b = samples[i];
  const c = samples[i + 1];
  const d = samples[Math.min(samples.length - 1, i + 2)];
  return b + .5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * b - a - 3 * c + d)));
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
  return new THREE.CatmullRomCurve3(points.map(row => new THREE.Vector3(...row)));
}

function fin(root: Point[], edge: Point[], camber: number, horizontal = false): THREE.BufferGeometry {
  const rootPath = curve(root);
  const edgePath = curve(edge);
  const positions: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  const length = 18;
  const height = 5;
  for (let i = 0; i <= length; i++) {
    const u = i / length;
    const base = rootPath.getPoint(u);
    const tip = edgePath.getPoint(u);
    for (let j = 0; j <= height; j++) {
      const v = j / height;
      const bow = Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * camber;
      const p = base.clone().lerp(tip, v);
      positions.push(p.x, p.y + (horizontal ? bow : 0), p.z + (horizontal ? 0 : bow));
      uv.push(u, v);
      const current = i * (height + 1) + j;
      if (i > 0 && j > 0) indices.push(current, current - 1, current - height - 1, current - height - 1, current - 1, current - height - 2);
    }
  }
  return meshGeometry(positions, uv, indices);
}

function sphere(center: Point, scale: Point, detail = 12): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, detail, Math.ceil(detail * .65)).scale(...scale).translate(...center);
}

function stroke(points: Point[], radius: number): THREE.BufferGeometry {
  return new THREE.TubeGeometry(curve(points), 10, radius, 5, false);
}

export function fishGeometry(visual: FishVisual, id: string, decorative = false): Partial<Record<Part, THREE.BufferGeometry>> {
  const parts: Partial<Record<Part, THREE.BufferGeometry>> = {};
  const { shape, tail: [spread, fork], fins: [dorsal, pectoral], height, width } = visual;
  const rigidBox = id === 'peixe-cofre';
  const [rear, nose] = bodyLength[shape];
  const back = rigidBox ? -.225 : rear;
  const cross = (x: number) => {
    const t = (x - back) / (nose - back);
    const envelope = id === 'eel'
      ? smoothProfile([.045, .24, .38, .52, .59, .72, .81, 1, .26], t)
      : smoothProfile(profiles[shape], t);
    const widthEnvelope = shape === 'shark'
      ? smoothProfile([.13, .21, .43, .73, .96, 1, .92, .69, .065], t) : envelope;
    return { h: height * envelope, w: width * widthEnvelope };
  };
  const midline = (x: number) => {
    const skew = shape === 'shark' ? -.055 : shape === 'angler' ? -.016 : .005;
    return skew * Math.pow(Math.max(0, x / nose), 2);
  };
  const surfaceZ = (x: number, y: number) => {
    const { h, w } = cross(x);
    const level = (y - midline(x)) / Math.max(h, .005);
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
    const pinch = i === 0 || i === segments ? .008 : 1;
    for (let j = 0; j < sides; j++) {
      const angle = j / sides * Math.PI * 2;
      let y = Math.cos(angle);
      let z = Math.sin(angle);
      if (rigidBox) {
        y = Math.sign(y) * Math.pow(Math.abs(y), .53);
        z = Math.sign(z) * Math.pow(Math.abs(z), .53) * (1 - y * .23);
      }
      bodyPositions.push(x, y * h * pinch + midline(x), z * w * pinch);
      bodyUV.push(t, j / sides);
      if (i > 0) {
        const previous = (i - 1) * sides + j;
        const next = (i - 1) * sides + (j + 1) % sides;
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

  if (shape === 'ray') {
    for (const side of [-1, 1]) {
      fins.push(fin(
        [[.31, .020, .10 * side], [.15, -.004, .14 * side], [-.10, .002, .16 * side], [-.29, .005, .02 * side]],
        id === 'mosaico'
          ? [[.31, .017, .10 * side], [.15, .021, width * .74 * side], [-.085, -.016, width * side], [-.29, .005, .02 * side]]
          : [[.31, .011, .10 * side], [.22, .022, width * .72 * side], [-.19, -.049, width * side], [-.312, .007, .02 * side]],
        .031, true,
      ));
    }
    details.push(stroke([[-.23, .005, 0], [-.41, .012, .014], [-.57, .021, .024], [-.66, .042, .019]], .011));
  } else {
    const topTail = shape === 'shark' ? 1.29 : 1;
    const tailReach = id === 'eel' ? .063 : shape === 'eel' || shape === 'ribbon' ? .115 : .24;
    fins.push(fin(
      [[back + .08, height * .14, 0], [back + .064, 0, 0], [back + .075, -height * .14, 0]],
      [[back - .09, spread * topTail * .62, 0], [back - tailReach, spread * topTail, 0],
        [back - tailReach * (1 - fork * .63), 0, 0],
        [back - tailReach * .99, -spread * (shape === 'shark' ? .74 : .96), 0],
        [back - .05, -spread * .24, 0]],
      .018,
    ));
    const flankTop = (x: number): Point => [x, cross(x).h * .9 + midline(x), 0];
    if (shape === 'flat') {
      for (const side of [-1, 1]) {
        fins.push(fin(
          [[-.33, .002, .04 * side], [-.07, .01, .16 * side], [.22, .004, .20 * side], [.38, -.001, .05 * side]],
          [[-.33, .002, .04 * side], [-.12, -.003, .27 * side], [.20, -.015, .265 * side], [.38, -.001, .05 * side]],
          .008, true,
        ));
      }
    } else if (shape === 'eel' || shape === 'ribbon') {
      const crest = [flankTop(-.48), flankTop(-.31), flankTop(-.125), flankTop(.085), flankTop(.297)];
      fins.push(fin(crest, crest.map(([x, y, z], i) => {
        const rise = id === 'constelacao' ? [0, .78, 1.14, .79, 0] : [0, .32, .63, .74, 0];
        return [x - (i % 2 ? .075 : .01), y + rise[i] * dorsal, z];
      }), .013));
      if (id === 'constelacao' || id === 'dragao-de-nevoa') {
        for (const x of [-.29, -.08, .125]) {
          const [a, b] = [flankTop(x - .107), flankTop(x + .072)];
          fins.push(fin([a, flankTop(x), b], [a, [x - .125, a[1] + dorsal * (id === 'constelacao' ? 1.16 : .92), 0], b], .017));
        }
      }
    } else {
      const start = flankTop(rigidBox ? -.145 : -.276);
      const end = flankTop(shape === 'shark' ? .105 : .229);
      const tip: Point = [shape === 'shark' ? -.098 : -.073, dorsal + cross(0).h * .82, 0];
      const shoulder: Point = [shape === 'shark' ? -.055 : .074, dorsal * .57 + cross(.1).h, 0];
      if (id === 'trilha') {
        const gap = flankTop(.012);
        fins.push(fin([start, flankTop(-.17), gap], [start, [-.188, tip[1] * .62, 0], gap], .015));
        fins.push(fin([gap, flankTop(.095), end], [gap, [.06, shoulder[1] * 1.25, 0], end], .011));
      } else {
        fins.push(fin([start, flankTop(-.07), end], [start, tip, shoulder, end], .016));
      }
      if (id === 'peixe-lua') {
        fins.push(fin([[-.29, -.102, 0], [-.15, -.239, 0], [.02, -.24, 0]],
          [[-.29, -.102, 0], [-.25, -.472, 0], [-.13, -.402, 0], [.02, -.24, 0]], -.013));
      }
    }
    for (const side of [-1, 1]) {
      const joint: Point = [.143, -.032, side * surfaceZ(.143, -.032) * .91];
      const hinge: Point = [.222, -.006, side * surfaceZ(.222, -.006) * .87];
      fins.push(fin([joint, hinge], [joint, [-.147, -.073 - pectoral * .43, side * (width * .75 + pectoral * .81)], hinge], .014, true));
      if (shape === 'shark') {
        fins.push(fin([[-.257, -.074, side * width * .43], [-.13, -.079, side * width * .59]],
          [[-.257, -.074, side * width * .43], [-.31, -.135, side * width * 1.13], [-.13, -.079, side * width * .59]], .012, true));
      }
    }
  }

  const eyeX = shape === 'shark' ? .305 : shape === 'ray' ? .208 : shape === 'eel' || shape === 'ribbon' ? .354 : .277;
  const eyeY = shape === 'ray' ? height * .77 : height * .37 + midline(eyeX);
  const radius = shape === 'shark' ? .023 : shape === 'angler' ? .032 : rigidBox ? .036 : shape === 'deep' ? .034 : .026;
  if (!decorative) {
    for (const side of [-1, 1]) {
      if (shape === 'flat' || shape === 'ray') {
        const x = shape === 'flat' ? eyeX + .032 * side : eyeX;
        const z = shape === 'flat' ? .051 + .034 * side : side * .091;
        const y = shape === 'flat' ? cross(x).h * .95 : eyeY;
        eyes.push(sphere([x, y, z], [radius, radius * .64, radius]));
        pupils.push(sphere([x + .004, y + radius * .52, z], [radius * .58, radius * .29, radius * .66]));
      } else {
        const z = surfaceZ(eyeX, eyeY) * side;
        eyes.push(sphere([eyeX, eyeY, z], [radius, radius, radius * .60]));
        pupils.push(sphere([eyeX + .004, eyeY + .003, z + radius * .52 * side], [radius * .59, radius * .64, radius * .25]));
        luminous.push(sphere([eyeX + radius * .29, eyeY + radius * .37, z + radius * .70 * side],
          [radius * .16, radius * .16, radius * .11], 8));
        if (shape !== 'eel' && shape !== 'ribbon') {
          const gillCount = shape === 'shark' ? 5 : 1;
          for (let i = 0; i < gillCount; i++) {
            const x = (shape === 'shark' ? .113 : .157) + i * .019;
            const points: Point[] = [height * .32, height * .03, -height * .32, -height * .57].map((y, j) => {
              const u = x - Math.sin(j / 3 * Math.PI) * .018;
              return [u, y, side * (surfaceZ(u, y) + .0023)];
            });
            details.push(stroke(points, gillCount > 1 ? .0031 : .0039));
          }
        }
        const edge = shape === 'shark' ? -.101 : shape === 'eel' ? -.027 : -.042;
        const mouth: Point[] = [nose - .012, nose - .061, nose - .128].map((x, i) => {
          const y = Math.max(-cross(x).h * .83 + midline(x), edge - i * .009);
          return [x, y, side * (surfaceZ(x, y) + .003)];
        });
        details.push(stroke(mouth, shape === 'angler' ? .010 : .0045));
        if (id === 'trilha') {
          details.push(stroke([[.36, -.052, .035 * side], [.30, -.118, .055 * side], [.21, -.181, .067 * side]], .005));
        }
      }
    }
    parts.iris = mergeGeometries(eyes);
    parts.pupil = mergeGeometries(pupils);
  }
  if (shape === 'angler') {
    details.push(stroke([[.16, .183, 0], [.207, .308, .003], [.322, .348, .004], [.421, .281, .005]], .011));
    luminous.push(sphere([.425, .277, .005], [.036, .032, .036]));
  }
  parts.fin = mergeGeometries(fins);
  if (details.length > 0) parts.detail = mergeGeometries(details);
  if (luminous.length > 0) parts.luminous = mergeGeometries(luminous);
  for (const geometry of [...fins, ...details, ...luminous, ...eyes, ...pupils]) geometry.dispose();
  return parts;
}
