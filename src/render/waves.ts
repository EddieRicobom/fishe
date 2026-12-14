// Directions in radians from +Z, lengths and amplitudes in metres.
// Neighbouring swells interfere in groups. Wind waves cross them near the shore.
const spectrum = [
  [0.52, 22.5, 0.106, 1.9],
  [0.34, 16.8, 0.074, 4.2],
  [0.73, 11.3, 0.055, 0.3],
  [-0.63, 8.23, 0.042, 1.3],
  [0.18, 6.64, 0.033, 2.6],
  [-0.38, 4.12, 0.024, 5.3],
  [1.24, 3.35, 0.017, 3.7],
  [0.65, 2.28, 0.014, 0.8],
  [-0.23, 1.52, 0.011, 2.2],
  [0.07, 1.07, 0.006, 1.61],
].map(([angle, length, amplitude, phase]) => {
  const k = (2 * Math.PI) / length;
  return { x: Math.sin(angle), z: Math.cos(angle), k, amplitude, phase, omega: Math.sqrt(9.81 * k) };
});

const chop = 0.54;
const stormGain = 0.64;

// Use the same Gerstner spectrum on the CPU and GPU. Invert the horizontal
// displacement to measure water level at a fixed world-space coordinate.
export function waterLevel(x: number, z: number, seconds: number, rain: number) {
  let px = x,
    pz = z,
    level = 0;
  const scale = 1 + rain * stormGain;
  for (let iteration = 0; iteration < 3; iteration++) {
    let dx = 0,
      dz = 0;
    level = 0;
    for (const wave of spectrum) {
      const a = wave.k * (wave.x * px + wave.z * pz) - wave.omega * seconds + wave.phase;
      const h = wave.amplitude * scale;
      const shift = h * chop * Math.cos(a);
      dx += wave.x * shift;
      dz += wave.z * shift;
      level += h * Math.sin(a);
    }
    px = x - dx;
    pz = z - dz;
  }
  return level;
}

export const waveShader = `
void wave(vec2 sampleAt,inout vec3 p,inout vec2 slope,inout vec2 squeeze,vec2 dir,float k,float amplitude,float omega,float phase){
 float a=k*dot(dir,sampleAt)-omega*time+phase;
 float h=amplitude*(1.+rain*${stormGain});
 float elevation=h*sin(a);
 float horizontal=h*cos(a);
 p.y+=elevation;
 p.xz+=dir*horizontal*${chop};
 slope+=dir*k*horizontal;
 // The trace of horizontal deformation at the crest and on its trailing face.
 squeeze+=k*${chop}*vec2(elevation,.72*elevation+.69*horizontal);
}
void displace(inout vec3 p,out vec2 slope,out vec2 squeeze){
 vec2 origin=p.xz;
 slope=vec2(0.);
 squeeze=vec2(0.);
 ${spectrum.map((w) => `wave(origin,p,slope,squeeze,vec2(${w.x},${w.z}),${w.k},${w.amplitude},${w.omega},${w.phase});`).join('\n')}
}
`;

// Average nine waterline samples, then damp each axis at its own time scale.
export class Buoyancy {
  y = 0;
  roll = 0;
  pitch = 0;
  private started = false;
  update(dt: number, height: (x: number, z: number) => number) {
    const span = 2.13,
      beam = 0.89;
    const a = height(-span, -beam),
      b = height(-span, 0),
      c = height(-span, beam);
    const d = height(0, -beam),
      e = height(0, 0),
      f = height(0, beam);
    const g = height(span, -beam),
      h = height(span, 0),
      i = height(span, beam);
    const bow = (a + 2 * b + c) / 4,
      stern = (g + 2 * h + i) / 4;
    const smooth = (rate: number) => (this.started ? 1 - Math.exp(-rate * dt) : 1);
    this.y += ((bow + stern + d + 2 * e + f) / 6 - this.y) * smooth(6.6);
    this.pitch += (Math.atan((stern - bow) / (2 * span)) - this.pitch) * smooth(3.3);
    this.roll +=
      (Math.atan((a + 2 * d + g - c - 2 * f - i) / (8 * beam)) * 0.78 - this.roll) * smooth(2.7);
    this.started = true;
  }
}
