import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type XYZ = [number, number, number];
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Batch each rigid part into a vertex-coloured mesh. Dimensions in metres.
export class Part {
  private parts: T.BufferGeometry[] = [];
  put(geo: T.BufferGeometry, c: number, p: XYZ, r: XYZ = [0, 0, 0]) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute("uv");
    g.rotateX(r[0]);
    g.rotateY(r[1]);
    g.rotateZ(r[2]);
    g.translate(...p);
    const rgb = new T.Color(c),
      n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) rgb.toArray(colors, i * 3);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }
  box(c: number, p: XYZ, s: XYZ, r?: XYZ, round = 0) {
    return this.put(
      round ? new RoundedBoxGeometry(...s, 1, round) : new T.BoxGeometry(...s),
      c,
      p,
      r,
    );
  }
  oval(c: number, p: XYZ, s: XYZ, r?: XYZ) {
    return this.put(new T.SphereGeometry(1, 14, 10).scale(...s), c, p, r);
  }
  rock(c: number, p: XYZ, s: XYZ, r?: XYZ, detail = 0) {
    return this.put(new T.DodecahedronGeometry(1, detail).scale(...s), c, p, r);
  }
  pole(c: number, a: XYZ, b: XYZ, r: number, end = r, n = 10) {
    const dir = vec(...b).sub(vec(...a));
    const g = new T.CylinderGeometry(end, r, dir.length(), n);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(vec(0, 1), dir.normalize()),
    );
    return this.put(
      g,
      c,
      vec(...a)
        .lerp(vec(...b), 0.5)
        .toArray(),
    );
  }
  tube(c: number, points: XYZ[], r: number) {
    return this.put(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => vec(...p))),
        14,
        r,
        6,
      ),
      c,
      [0, 0, 0],
    );
  }
  build() {
    const mesh = new T.Mesh(
      mergeGeometries(this.parts),
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        side: T.DoubleSide,
      }),
    );
    this.parts.length = 0;
    return mesh;
  }
}
export function dispose(root: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material>();
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose();
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
      resources.add(o.geometry);
      for (const m of [o.material].flat()) resources.add(m);
    }
  });
  resources.forEach((r) => r.dispose());
  root.removeFromParent();
}
