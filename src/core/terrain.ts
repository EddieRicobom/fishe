import type { Vec3 } from './types';
import { Random, SHELTERS, clamp } from './world';

export interface Outcrop extends Vec3 {
  radius: number;
}
function mapReef() {
  const rng = new Random(218);
  const terrain: Outcrop[] = SHELTERS.map((s) => ({
    ...s.position,
    y: s.position.y - 1.46,
    radius: 3.2,
  }));
  const shelves = [
    [-6, -4.7, -3.3, 2.85],
    [6.4, -4, -4.6, 3.05],
    [11, -7, -10, 3.4],
    [-12, -3, -8, 3.2],
    [1, -8.7, -23, 4.1],
    [-13, -6.2, -18, 4.1],
    [5.8, -12.5, 5.4, 3.7],
    [-6.8, -17, 6.5, 3.9],
    [-1, -9, 14, 4.5],
    [-3, -23, -5.5, 2.4],
    [4, -26, -9, 2.1],
    [1, -37, -14, 3.1],
    [-4.7, -34, 1.4, 1.9],
  ];
  for (const [x, y, z, radius] of shelves) terrain.push({ x, y, z, radius });
  for (let i = 0; i < 180 && terrain.length < 62; i++) {
    const a = rng.range(0, Math.PI * 2),
      r = rng.range(17, 40),
      radius = rng.range(2, 4);
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    if (terrain.some((p) => Math.hypot(x - p.x, z - p.z) < radius + p.radius + 1.2)) continue;
    terrain.push({ x, y: rng.range(-44, -3), z, radius });
  }
  return terrain;
}
export const terrain = mapReef();

// A flat cap and a round footprint keep the playable area independent of the mesh LOD.
export function avoidReef(p: Vec3, padding = 0) {
  for (const rock of terrain) {
    const y = rock.y + 0.54 + padding;
    if (p.y >= y) continue;
    const dx = p.x - rock.x,
      dz = p.z - rock.z,
      r = rock.radius + padding;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    const d = Math.sqrt(d2);
    if (padding && y - p.y < r - d) {
      p.y = y;
      continue;
    }
    p.x = rock.x + (d ? dx / d : 1) * r;
    p.z = rock.z + (d ? dz / d : 0) * r;
  }
  return p;
}
export function blocksSight(start: Vec3, end: Vec3, rock: Outcrop, padding = 0) {
  const x = end.x - start.x,
    z = end.z - start.z,
    y = end.y - start.y;
  const top = rock.y + 0.4 + padding;
  if (Math.min(start.y, end.y) > top) return false;
  const cap = y === 0 ? 0 : clamp((top - start.y) / y, 0, 1);
  const k = clamp(
    ((rock.x - start.x) * x + (rock.z - start.z) * z) / (x * x + z * z || 1),
    y < 0 ? cap : 0,
    y > 0 ? cap : 1,
  );
  return (
    (start.x + x * k - rock.x) ** 2 + (start.z + z * k - rock.z) ** 2 < (rock.radius + padding) ** 2
  );
}
