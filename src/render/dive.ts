import { strata } from './strata';
import * as T from 'three';
import { Part, random, vec, type XYZ } from './shapes';
import { terrain } from '../core/terrain';
import { stone, marineSurface } from './reef-material';
import type { Diver } from './diver';
export { Diver } from './diver';

function garden(deep: boolean, seed: number, tex: T.Texture, colonies: T.Texture) {
  const rand = random(seed),
    p = new Part();
  const palette = deep
    ? [0x9e4cff, 0x27fbea, 0x8269ff, 0xff5cdb]
    : [0xd94c26, 0xe8803d, 0xebaf51, 0xc33449];
  const coral = (point: XYZ, a: number, h: number, n: number, c: number) => {
    const end: XYZ = [
      point[0] + h * Math.sin(a),
      point[1] + h * Math.cos(a),
      point[2] + h * (rand() - 0.5),
    ];
    p.pole(c, point, end, h * 0.127, h * 0.073, 7);
    if (n > 0) {
      coral(end, a - 0.3 - rand() * 0.51, h * 0.72, n - 1, c);
      coral(end, a + 0.2 + rand() * 0.55, h * 0.8, n - 1, c);
    } else p.rock(deep ? 0x5ffaf2 : 0xffc389, end, [0.019, 0.027, 0.019]);
  };
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      x = Math.sin(a) * (1 + rand() * 1.5),
      z = Math.cos(a) * (1 + rand() * 1.5);
    const h = rand() * 0.76;
    stone(p, deep ? 0x31375d : 0x49716b, [x, h * 0.45, z], [1.15, 0.64 + h * 0.38, 0.92], a, 3);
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
    } else if (i % 3 === 1) coral([x, h + 0.38, z], rand() - 0.5, 0.27 + rand() * 0.26, 5, c);
    else
      for (let j = 0; j < 5; j++)
        p.rock(
          c,
          [x + 0.18 * j, h + 0.48 + 0.115 * j, z],
          [0.61 - 0.05 * j, 0.046 + rand() * 0.032, 0.32 + rand() * 0.24],
          [0.2, a * j, 0.1],
        );
    for (let j = 0; j < 15; j++) {
      const x0 = x + rand() * 0.95 - 0.48,
        z0 = z + rand() * 0.81,
        len = 0.22 + rand() ** 2 * 1.08;
      const lean = rand() - 0.34,
        side = (rand() - 0.5) * 0.45;
      const coords: number[] = [];
      const width = 0.026 + rand() * 0.045;
      for (let k = 0; k <= 7; k++) {
        const f = k / 7,
          blade = width * (1 - f ** 3);
        const xx = x0 + len * lean * f * f + 0.07 * Math.sin(f * 6 + a);
        const zz = z0 + side * f + 0.1 * Math.cos(f * 5 + a);
        const yy = h + 0.36 + f * len;
        for (const s of [-1, 1])
          coords.push(xx + s * blade * Math.cos(a + f), yy, zz + s * blade * Math.sin(a + f));
      }
      const geo = new T.PlaneGeometry(1, 1, 1, 7);
      geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
      geo.computeVertexNormals();
      p.put(geo, deep ? 0x225e72 : j % 2 ? 0x406c26 : 0x6b8a31, [0, 0, 0]);
    }
  }
  const patch = p.build();
  patch.castShadow = patch.receiveShadow = true;
  patch.material.dispose();
  patch.material = marineSurface(tex, colonies, true, deep);
  return patch;
}
export function reef(tex: T.Texture, colonies: T.Texture) {
  const root = new T.Group(),
    rand = random(1681);
  const base = new Part();
  base.box(0x416580, [0, -102, 0], [180, 2, 180]);
  for (let i = 0; i < 55; i++) {
    const a = i * 2.4,
      r = 49 + rand() * 5;
    base.rock(
      0x294e63,
      [Math.cos(a) * r, -67, Math.sin(a) * r],
      [6, 38 + rand() * 29, 9],
      [0.06, a, 0.1],
      1,
    );
  }
  const rockMaterial = marineSurface(tex, colonies);
  const bottom = base.build();
  bottom.material.dispose();
  bottom.material = rockMaterial;
  bottom.receiveShadow = true;
  root.add(bottom);
  const belts = [0, 1, 2].map((i) => strata(i, rockMaterial));
  const gardens = [
    garden(false, 33, tex, colonies),
    garden(false, 77, tex, colonies),
    garden(true, 88, tex, colonies),
    garden(true, 99, tex, colonies),
  ];
  for (let i = 0; i < terrain.length; i++) {
    const { x, y, z, radius } = terrain[i];
    const a = i * 2.4;
    const group = new T.Group(),
      rocks = new Part();
    const h = 45 + y;
    const color = (dy: number) =>
      y + dy < -19
        ? [0x26335a, 0x453c70, 0x1c4163][Math.floor(rand() * 3)]
        : [0x327074, 0x356164, 0x64867b, 0x467878][Math.floor(rand() * 4)];
    rocks.pole(color(-h / 2), [0, -h - 0.8, 0], [0, -1.15, 0], radius * 0.9, radius * 0.79, 9);
    for (let y0 = -0.7; y0 > -h - 2; y0 -= 1.47 + rand() * 1.4) {
      const r = radius * (0.82 + rand() * 0.22);
      stone(rocks, color(y0), [0, y0 - 0.53, 0], [r, 1.93, r], rand() * 6);
      for (let j = 0; j < 5; j++) {
        const angle = j * 1.25 + rand();
        const dx = Math.cos(angle) * r * 0.79,
          dz = Math.sin(angle) * r * 0.79;
        stone(
          rocks,
          color(y0),
          [dx, y0 - 1.3, dz],
          [0.53 + rand() * 0.52, 1.48 + rand(), 0.77],
          angle,
          1,
        );
        const colony = rand() * 0.56 + 0.27;
        if (rand() < 0.29)
          for (let shelf = 0; shelf < 3; shelf++) {
            const pale = y + y0 < -19;
            stone(
              rocks,
              pale ? (shelf % 2 ? 0x7159ba : 0x2acccf) : shelf % 2 ? 0xb15e33 : 0xdc8054,
              [dx * 1.29, y0 - shelf * 0.14, dz * 1.29],
              [colony - 0.08 * shelf, 0.057, colony * 0.82],
              angle + 0.11 * shelf,
            );
          }
      }
    }
    stone(
      rocks,
      y < -20 ? 0x32425d : 0x488075,
      [0, -0.81, 0],
      [radius * 1.02, 1.24, radius * 1.08],
      a,
      6,
    );
    const plants = gardens[(y < -20 ? 2 : 0) + (i % 2)].clone();
    plants.rotation.y = a;
    plants.scale.setScalar(radius / 3.1);
    const lod = new T.LOD();
    lod.addLevel(plants, 0);
    lod.addLevel(new T.Group(), 23);
    const mesh = rocks.build();
    mesh.material.dispose();
    mesh.material = rockMaterial;
    mesh.receiveShadow = mesh.castShadow = true;
    group.add(mesh, lod);
    for (const [index, layer] of belts.entries()) {
      const segment = layer.clone();
      segment.position.y = -53 - 19 * index - y;
      segment.rotation.y = a;
      segment.scale.set(radius, 1, radius);
      if (i % 3 === 1) segment.children[1].visible = false;
      group.add(segment);
    }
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
          vec(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(rain ? 23 : 39),
        ),
      );
      const m = new T.ShaderMaterial({
        uniforms: { t: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float t; void main(){
     vec3 p=position;
     p.y=mod(p.y+t*${rain ? '-11.' : '.18'},${rain ? '23.' : '39.'})-${rain ? '11.5' : '19.5'};
     ${
       rain
         ? ''
         : `p.x+=sin(t*.37+p.z*.62)*.63;
     p.z+=cos(t*.21+p.y*.53)*.41;`
     }
     vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
     gl_PointSize=clamp(${rain ? '76.' : '15.'}/-mv.z,1.,${rain ? '25.' : '4.'});}`,
        fragmentShader: `void main(){vec2 uv=gl_PointCoord-.5;${rain ? 'uv.x=uv.x*9.+uv.y;' : ''}
     gl_FragColor=vec4(.76,.98,1.,.54*(1.-smoothstep(.1,.5,length(uv))));}`,
      });
      return new T.Points(g, m);
    }
    this.rain = cloud(true);
    this.motes = cloud(false);
    const g = new T.BufferGeometry().setAttribute('position', this.pos);
    g.setAttribute(
      'radius',
      new T.Float32BufferAttribute(
        Array.from({ length: 160 }, () => 0.42 + rand() ** 2 * 1.26),
        1,
      ),
    );
    this.bubbles = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float radius;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
         gl_PointSize=clamp(31.*radius/max(.1,-mv.z),1.,28.);}`,
        fragmentShader: `void main(){
          vec2 p=(gl_PointCoord-.5)*vec2(2.,2.14);
          float r=length(p);
          float rim=smoothstep(.44,.94,r)*(1.-smoothstep(.88,1.,r));
          float glint=1.-smoothstep(.03,.26,length(p+vec2(.32,.47)));
          vec3 water=mix(vec3(.14,.61,.75),vec3(.9,1.,1.),.5-.5*p.y);
          gl_FragColor=vec4(water+glint,.58*rim+.86*glint+.08*(1.-smoothstep(.5,.95,r)));
        }`,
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
    cloud.geometry.setDrawRange(
      0,
      (rain && !under ? [1350, 1750, 2100] : [500, 1200, 2100])[quality],
    );
    (cloud.material as T.ShaderMaterial).uniforms.t.value = t;
    if (!diver.root.visible) return;
    this.timer -= dt;
    if (this.timer < 0) {
      this.timer = 0.18 + 0.38 * Math.max(0, Math.sin(t * 2.1));
      this.burst(diver.root.localToWorld(vec(-0.155, 0.15, -0.61)), 3);
    }
    for (let i = 0; i < 160; i++) {
      this.lives[i] -= dt;
      if (this.lives[i] <= 0 || this.pos.getY(i) > -0.06) this.pos.setY(i, -500);
      else {
        this.pos.setY(i, this.pos.getY(i) + dt * (0.74 + (i % 7) * 0.09));
        this.pos.setX(i, this.pos.getX(i) + (Math.sin(t * 3 + i) * 0.17 + 0.09) * dt);
        this.pos.setZ(i, this.pos.getZ(i) + Math.cos(t * 2 + i) * dt * 0.11);
      }
    }
    this.pos.needsUpdate = true;
  }
}
