import type { GameEvent, RodState } from '../core/types';
const tunes: Partial<Record<GameEvent['type'] | 'ui', number[]>> = {
  ui: [460, 610],
  cast: [320, 185],
  hook: [500, 955],
  catch: [523, 659, 784, 1047],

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
  private water?: AudioBuffer;
  private next = 0;
  private nextReel = 0;
  private strained = false;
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
      this.water = buffer;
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
  play(type: GameEvent['type'] | 'ui', tool?: GameEvent['weapon'] | 'rod') {
    const c = this.ctx;
    if (type === 'bite') {
      this.note(560, 0, 0.16, 0.13, 1060);
      this.note(830, 0.1, 0.15, 0.16, 1380);
      this.note(1130, 0.21, 0.13, 0.3, 870);
      return;
    }
    if (type === 'shot' && c && this.master && this.water) {
      const net = tool === 'net',
        t = c.currentTime,
        duration = net ? 0.47 : 0.19;
      const src = c.createBufferSource(),
        band = c.createBiquadFilter(),
        env = c.createGain();
      src.buffer = this.water;
      band.type = 'bandpass';
      band.frequency.setValueAtTime(net ? 370 : 2400, t);
      band.frequency.exponentialRampToValueAtTime(net ? 1360 : 310, t + duration);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.24, t + (net ? 0.13 : 0.018));
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      src.connect(band).connect(env).connect(this.master);
      src.start(t);
      src.stop(t + duration);
      this.note(net ? 156 : 430, 0, 0.1, net ? 0.34 : 0.17, net ? 288 : 94);
      this.note(net ? 320 : 760, net ? 0.37 : 0.17, 0.062, 0.15, net ? 170 : 1050);
      return;
    }
    const impact = type === 'catch' ? (tool === 'net' ? 0.39 : tool === 'harpoon' ? 0.18 : 0) : 0;
    tunes[type]?.forEach((f, i) =>
      this.note(f, impact + i * 0.084, type === 'ui' ? 0.048 : 0.14, type === 'ui' ? 0.13 : 0.44),
    );
  }
  tick(wet: boolean, rod: RodState | undefined, reel: boolean) {
    const c = this.ctx;
    if (!c) return;
    if (this.wet !== wet) {
      this.wet = wet;
      this.filter?.frequency.setTargetAtTime(wet ? 215 : 690, c.currentTime, 0.31);
    }
    if (wet && c.currentTime > this.next) {
      this.next = c.currentTime + 2.2 + Math.random();
      for (let i = 0; i < 4; i++)
        this.note(320 + Math.random() * 190, i * 0.124, 0.025, 0.146, 820);
    }
    const reeling = rod?.phase === 'reeling';
    const strain = reeling && rod.tension > rod.targetMax;
    if (strain !== this.strained || !reeling || (!reel && !strain)) this.nextReel = 0;
    this.strained = strain;
    if (!reeling || (!reel && !strain) || c.currentTime < this.nextReel) return;
    if (strain) {
      this.nextReel = c.currentTime + 0.23;
      this.note(460 + 220 * rod.tension, 0, 0.045, 0.14, 375);
    } else {
      const inRange = rod.tension >= rod.targetMin;
      this.nextReel = c.currentTime + (inRange ? 0.15 : 0.25);
      this.note(inRange ? 350 : 250, 0, 0.025, 0.045, 150);
    }
  }
}
