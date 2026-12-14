import type { GameEvent } from '../core/types';
const tunes: Partial<Record<GameEvent['type'] | 'ui', number[]>> = {
  ui: [460, 610],
  cast: [320, 185],
  bite: [820, 1220, 820],
  hook: [500, 955],
  catch: [523, 659, 784, 1047],
  shot: [196, 92],
  damage: [145, 70],
  miss: [241, 162],
  lost: [390, 270, 192],
  warning: [300, 205, 300],
  rescue: [352, 264, 176],
  upgrade: [587, 784, 1175],
  sale: [740, 990],
  order: [587, 740, 880],
  unlock: [440, 554, 659, 880],
  dodge: [145, 240],
  repel: [233, 420],
  distract: [228, 367, 432],
  cook: [392, 523, 659],
  research: [523, 659, 880, 1175],
  boss: [110, 146.8, 196, 293.7, 392],
};
export class Sound {
  private ctx?: AudioContext;
  private master?: GainNode;
  private filter?: BiquadFilterNode;
  private next = 0;
  private wet = false;
  unlock(volume: number) {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext());
      const out = (this.master = c.createGain());
      out.connect(c.destination);
      const buffer = c.createBuffer(1, c.sampleRate * 5, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = c.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = (this.filter = c.createBiquadFilter());
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      const surf = c.createGain();
      surf.gain.value = 0.097;
      noise.connect(filter).connect(surf).connect(out);
      noise.start();
      const swell = c.createOscillator(),
        gain = c.createGain();
      swell.frequency.value = 0.124;
      gain.gain.value = 0.048;
      swell.connect(gain).connect(surf.gain);
      swell.start();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.level(volume);
  }
  level(value: number) {
    if (this.ctx) this.master?.gain.setTargetAtTime(value, this.ctx.currentTime, 0.04);
  }
  private note(hz: number, delay: number, vol: number, decay: number, end = hz) {
    const c = this.ctx;
    if (!c || !this.master) return;
    const src = c.createOscillator(),
      env = c.createGain();
    const t = c.currentTime + delay;
    src.frequency.setValueAtTime(hz, t);
    src.frequency.exponentialRampToValueAtTime(end, t + decay);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(env).connect(this.master);
    src.start(t);
    src.stop(t + decay + 0.01);
  }
  play(type: GameEvent['type'] | 'ui') {
    tunes[type]?.forEach((f, i) =>
      this.note(f, i * 0.084, type === 'ui' ? 0.048 : 0.14, type === 'ui' ? 0.13 : 0.44),
    );
  }
  tick(wet: boolean) {
    const c = this.ctx;
    if (!c) return;
    if (this.wet !== wet) {
      this.wet = wet;
      this.filter?.frequency.setTargetAtTime(wet ? 215 : 690, c.currentTime, 0.31);
    }
    if (wet && c.currentTime > this.next) {
      this.next = c.currentTime + 2.2 + Math.random();
      for (let i = 0; i < 4; i++) this.note(320 + Math.random() * 190, i * 0.124, 0.025, 0.146, 820);
    }
  }
}
