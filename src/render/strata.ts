import * as T from 'three';
import { Part, random, type XYZ } from './shapes';
import { stone } from './reef-material';

const current = { value: 0 };
export function tide(time: number) {
  current.value = time;
}

// Each belt is batched once and shared across the deep rock faces.
export function strata(belt: number, rock: T.MeshStandardMaterial) {
  const rand = random(683 + belt),
    p = new Part(),
    wall = new Part();
  for (let i = 0; i < 13; i++) {
    const y = 9 - i * 1.5;
    stone(
      wall,
      [0x365f47, 0x473332, 0x1a2044][belt],
      [0, y, 0],
      [0.92 + rand() * 0.14, 1.52, 1.02],
      rand() * 6,
      2,
    );
  }
  const group = new T.Group();
  const cliff = wall.build();
  cliff.material.dispose();
  cliff.material = rock;
  cliff.receiveShadow = true;
  group.add(cliff);
  for (let i = 0; i < (belt === 2 ? 9 : 14); i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      y = -8 + rand() * 10;
    if (belt === 0) {
      const height = 5 + rand() * 8;
      const point = (t: number): XYZ => [
        x * (1.04 + 0.13 * t) + 0.09 * Math.sin(7 * t + a),
        y + t * height,
        z * 1.08 + 0.13 * Math.cos(4 * t + a),
      ];
      p.tube(
        0x61652a,
        Array.from({ length: 8 }, (_, k) => point(k / 7)),
        0.012,
      );
      for (let k = 0; k < 16; k++) {
        const start = point(k / 16),
          side = k % 2 ? 1 : -1,
          coords: number[] = [];
        for (let j = 0; j <= 9; j++) {
          const u = j / 9,
            w = 0.052 * Math.sin(Math.PI * u) ** 0.64;
          for (const edge of [-1, 1])
            coords.push(
              start[0] + side * u * 0.34 * x + edge * w * z,
              start[1] + u * 1.28 + 0.09 * Math.sin(7 * u) + edge * w,
              start[2] + side * u * 0.34 * z + Math.sin(6 * u) * 0.052 - edge * w * x,
            );
        }
        const g = new T.PlaneGeometry(1, 1, 1, 9);
        g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
        g.computeVertexNormals();
        p.put(g, [0x5f9639, 0x999635, 0x2d7238][k % 3], [0, 0, 0]);
      }
    } else if (belt === 1) {
      const h = 1 + rand() * 5;
      for (let j = 0; j < 7; j++) {
        const t = j / 7,
          r = 0.185 - 0.108 * t;
        stone(p, j % 3 ? 0x45372f : 0x98623d, [x, y + h * t, z], [r, h * 0.146, r], a, 1);
      }
      p.pole(0xff7627, [x, y + h * 0.91, z], [x, y + h * 0.95, z], 0.08, 0.1);
      p.pole(0x201716, [x, y + h * 0.95, z], [x, y + h * 0.96, z], 0.064);
    } else {
      for (let j = 0; j < 4; j++) {
        const u = j / 4;
        const spread = 0.18 + rand() * 0.29;
        const tip: XYZ = [
          x * (1.04 + spread) - z * (u - 0.5) * 0.46,
          y + 0.18 + rand() * 1.45,
          z * (1.04 + spread) + x * (u - 0.5) * 0.46,
        ];
        p.pole(0x434797, [x, y, z], tip, 0.012, 0.007, 5);
        p.rock(j % 2 ? 0x67faff : 0x916bff, tip, [0.025, 0.07 + rand() * 0.12, 0.025]);
      }
    }
  }
  const m = p.build();
  m.material.side = T.DoubleSide;
  m.material.onBeforeCompile = (s) => {
    s.uniforms.tide = current;
    s.vertexShader =
      'uniform float tide;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' +
          (belt === 1 ? '' : 'transformed.x+=.075*sin(position.y*.68+tide*.84+position.z*1.3);'),
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n' +
        [
          'totalEmissiveRadiance+=diffuseColor.rgb*.088;',
          'totalEmissiveRadiance+=diffuseColor.rgb*step(.88,diffuseColor.r)*2.7;',
          'totalEmissiveRadiance+=diffuseColor.rgb*step(.86,diffuseColor.b)*.84;',
        ][belt],
    );
  };
  m.material.customProgramCacheKey = () => 'belt-' + belt;
  group.add(m);
  return group;
}
