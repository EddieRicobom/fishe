import * as T from 'three';
import type { Vec3 } from '../core/types';
import { random } from './shapes';

// Bell, oral arms and trailing filaments share one indexed, instanced surface.
function medusa() {
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function strip(cols: number, rows: number, point: (u: number, v: number) => void) {
    const start = xyz.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        point(i / cols, j / rows);
        if (i && j) {
          const k = start + j * (cols + 1) + i;
          indices.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
        }
      }
  }
  strip(24, 8, (u, v) => {
    const a = 2 * Math.PI * u,
      b = v * 1.86;
    const r = 0.34 * Math.sin(b) * (1 + 0.045 * Math.sin(a * 8) * v);
    xyz.push(
      r * Math.cos(a),
      0.31 * Math.cos(b) + 0.022 * Math.cos(a * 8) * v * v,
      r * Math.sin(a),
    );
    uv.push(u, v);
  });
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4,
      arm = i < 4;
    strip(1, 10, (u, v) => {
      const phase = v * 11 + i;
      const width =
        (arm ? 0.049 * (1 + 0.4 * Math.sin(phase)) : 0.009) * (1 - v * 0.9) * (2 * u - 1);
      const r = (arm ? 0.09 : 0.305) + 0.028 * Math.sin(phase);
      xyz.push(
        r * Math.cos(a) + width * Math.sin(a + v * 4),
        -0.058 - v * ((arm ? 0.55 : 0.83) + 0.32 * Math.sin(i * 4)),
        r * Math.sin(a) + width * Math.cos(a + v * 4),
      );
      uv.push(u, v + 2);
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  return g;
}
const shader = new T.ShaderMaterial({
  transparent: true,
  side: T.DoubleSide,
  depthWrite: false,
  forceSinglePass: true,
  uniforms: { clock: { value: 0 } },
  vertexShader: `uniform float clock;
    varying vec2 st;
    varying float beat,variant,d;
    void main(){
      st=uv;
      variant=fract(instanceMatrix[3].x*3.71);
      float phase=clock*(1.8+variant)+variant*37.;
      beat=.5+.5*sin(phase);
      vec3 p=position;
      float drag=max(0.,-p.y);
      p.xz*=1.-.18*beat*beat;
      p.y*=1.+.16*beat;
      p.x+=drag*(.13*sin(phase-drag*4.)-.14);
      p.z+=drag*.12*cos(phase+drag*5.);
      vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
      d=-mv.z;
      gl_Position=projectionMatrix*mv;
    }`,
  fragmentShader: `varying vec2 st;
    varying float beat,variant,d;
    void main(){
      vec3 tint=mix(vec3(.05,.75,1.),vec3(.93,.24,.78),variant);
      float a;
      if(st.y>1.5){
        a=.54*(3.-st.y);
      }else{
        float ribs=pow(.5+.5*cos(st.x*50.265),10.)*st.y;
        float ring=smoothstep(.81,.98,st.y);
        float lobes=1.-smoothstep(.025,.13,abs(st.y-.33-.09*cos(st.x*25.133)));
        a=.16+.24*ribs+.44*ring+.48*lobes;
        tint+=vec3(.52,.45,.39)*(ring+lobes);
      }
      gl_FragColor=vec4(tint*(.86+.49*beat),a*smoothstep(1.,3.,d)*(1.-smoothstep(9.,21.,d)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export class Medusae {
  private readonly model = new T.Object3D();
  readonly root = new T.InstancedMesh(medusa(), shader.clone(), 40);
  private pods: { x: number; y: number; z: number; size: number; phase: number }[] = [];
  constructor() {
    const rand = random(16768);
    for (const [x, y, z] of [
      [-3, -5, -10],
      [4, -14, -7],
      [-6, -28, -8],
      [6, -36, 4],
      [1, -49, -10],
      [-8, -61, 1],
      [6, -69, -6],
      [-4, -80, -6],
      [2, -92, 8],
      [7, -97, -5],
    ]) {
      for (let j = 0; j < 6; j++) {
        this.pods.push({
          x: x + rand() * 4 - 2,
          y: y + rand() * 5 - 2.5,
          z: z + rand() * 4 - 2,
          size: (0.48 + rand() * 0.76) * (y < -35 ? 1.4 : 0.85),
          phase: rand() * 19,
        });
      }
    }
    this.root.frustumCulled = false;
    this.root.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  update(t: number, p: Vec3, level: number) {
    this.root.material.uniforms.clock.value = t;
    let n = 0;
    const limit = level === 0 ? 10 : level === 1 ? 22 : 40;
    for (const j of this.pods) {
      if (n >= limit) break;
      if ((j.x - p.x) ** 2 + (j.y - p.y) ** 2 + (j.z - p.z) ** 2 > 22 * 22) continue;
      const a = t * 0.23 + j.phase;
      this.model.position.set(
        j.x + 1.35 * Math.sin(a),
        j.y + 0.85 * Math.sin(1.6 * a) - 0.082 * Math.cos(t * 2.2 + j.phase),
        j.z + Math.cos(a),
      );
      this.model.rotation.set(0.15 * Math.cos(a), a, 0.24 * Math.sin(a + 0.8));
      this.model.scale.setScalar(j.size);
      this.model.updateMatrix();
      this.root.setMatrixAt(n++, this.model.matrix);
    }
    this.root.count = n;
    this.root.instanceMatrix.needsUpdate = true;
  }
}
