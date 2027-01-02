import type { Hit } from '../data/forms';
import type { Theme } from '../data/themes';
import { save } from './save';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Every sound is synthesised, so the app ships no audio files and each world has its own scale. */
class Sound {
  private ctx: AudioContext | null = null;
  private fx!: GainNode;
  private music!: GainNode;
  private echo!: DelayNode;
  private theme: Theme | null = null;
  private timer = 0;
  private nextBeat = 0;
  private beat = 0;
  private noise!: AudioBuffer;

  /** Browsers only allow audio after a touch, so this is called from the first one. */
  wake(): void {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      const c = this.ctx;
      const out = c.createDynamicsCompressor();
      out.connect(c.destination);
      this.fx = c.createGain();
      this.music = c.createGain();
      this.fx.connect(out);
      this.music.connect(out);
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.31;
      const back = c.createGain();
      back.gain.value = 0.34;
      const soft = c.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 2100;
      this.echo.connect(soft).connect(back).connect(this.echo);
      const wet = c.createGain();
      wet.gain.value = 0.4;
      soft.connect(wet).connect(out);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applySettings();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  applySettings(): void {
    if (!this.ctx) return;
    this.fx.gain.value = save.settings.sound ? 0.8 : 0;
    this.music.gain.setTargetAtTime(save.settings.music ? 0.34 : 0, this.ctx.currentTime, 0.3);
    clearInterval(this.timer);
    if (save.settings.music) {
      this.nextBeat = this.ctx.currentTime + 0.1;
      this.timer = window.setInterval(() => this.compose(), 120);
    }
  }
  setTheme(theme: Theme): void {
    this.theme = theme;
  }
  pause(): void {
    void this.ctx?.suspend();
  }
  resume(): void {
    if (this.ctx) void this.ctx.resume();
  }

  private degree(step: number): number {
    const scale = this.theme?.scale ?? [0, 2, 4, 7, 9];
    const n = scale.length;
    return (this.theme?.root ?? 60) + scale[((step % n) + n) % n] + 12 * Math.floor(step / n);
  }

  /** A plucked string: a bright attack that quickly mellows. */
  private pluck(midi: number, at: number, vol: number, len: number, bus: GainNode, wet = 0.5): void {
    const c = this.ctx!;
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(Math.min(9000, hz(midi) * 9), at);
    lp.frequency.exponentialRampToValueAtTime(hz(midi) * 1.6, at + len * 0.6);
    for (const [type, ratio, level] of [['triangle', 1, 1], ['sawtooth', 1.003, 0.22], ['sine', 2.001, 0.35]] as const) {
      const o = c.createOscillator();
      const og = c.createGain();
      o.type = type;
      o.frequency.value = hz(midi) * ratio;
      og.gain.value = level;
      o.connect(og).connect(lp);
      o.start(at);
      o.stop(at + len + 0.05);
    }
    lp.connect(g).connect(bus);
    if (wet && (bus !== this.fx || save.settings.sound)) {
      const send = c.createGain();
      send.gain.value = wet * (bus === this.music ? (save.settings.music ? 0.3 : 0) : 0.7);
      g.connect(send).connect(this.echo);
    }
  }

  private hiss(at: number, len: number, from: number, to: number, vol: number, q = 1.2): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + len);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + len * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f).connect(g).connect(this.fx);
    s.start(at, Math.random() * 0.4);
    s.stop(at + len + 0.02);
  }

  private get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running' && save.settings.sound;
  }

  /** Each escape in a combo plays the next note of the world's scale. */
  escape(combo: number): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.pluck(this.degree(Math.min(combo, 14)), t, 0.34, 0.7, this.fx);
    this.hiss(t + 0.02, 0.32, 700, 3800, 0.1);
  }
  bump(): void {
    if (!this.ready) return;
    const c = this.ctx!, t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + 0.26);
    this.hiss(t, 0.09, 1400, 300, 0.32, 0.7);
  }
  /** A sliding, buzzing tone: horns, growls and squeaks. */
  private growl(type: OscillatorType, from: number, to: number, at: number, len: number, vol: number, shake = 0): void {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + len);
    f.type = 'lowpass';
    f.frequency.value = 1500;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + len * 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    if (shake) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = shake;
      lg.gain.value = from * 0.18;
      l.connect(lg).connect(o.frequency);
      l.start(at);
      l.stop(at + len);
    }
    o.connect(f).connect(g).connect(this.fx);
    o.start(at);
    o.stop(at + len + 0.02);
  }
  /** What a wrong tap sounds like depends on what was tapped. */
  hit(hit: Hit): void {
    this.bump();
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    switch (hit) {
      case 'bump': break;
      case 'bite': // a long hiss around the snap
        this.hiss(t, 0.5, 7200, 5200, 0.3, 1.6);
        this.hiss(t, 0.04, 2400, 1500, 0.4, 4);
        break;
      case 'crash': // steam and a two-note horn
        for (const f of [311, 370]) this.growl('sawtooth', f, f * 0.97, t + 0.05, 0.5, 0.11);
        this.hiss(t, 0.6, 2600, 900, 0.2);
        break;
      case 'nibble': this.growl('square', 620, 980, t, 0.12, 0.1); this.growl('square', 700, 420, t + 0.13, 0.16, 0.1); break;
      case 'chomp':
        this.hiss(t, 0.05, 1900, 900, 0.5, 3);
        this.hiss(t + 0.09, 0.5, 900, 320, 0.28);
        break;
      case 'fire':
        this.growl('sawtooth', 130, 62, t, 0.7, 0.34, 27);
        this.hiss(t + 0.05, 0.7, 500, 1700, 0.34, 0.7);
        break;
      case 'blast':
        this.hiss(t, 0.7, 1900, 130, 0.6, 0.6);
        this.growl('triangle', 120, 34, t, 0.6, 0.5);
        break;
    }
  }
  /** Three low strokes before a danger level. */
  danger(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    [0, 0.34, 0.68].forEach((d, i) => this.growl('sawtooth', i === 2 ? 92 : 78, i === 2 ? 46 : 70, t + d, i === 2 ? 1.1 : 0.3, 0.4, i === 2 ? 9 : 0));
  }
  /** The string snaps and the kite flutters down. */
  snap(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.hiss(t, 0.05, 5200, 2200, 0.24, 3);
    for (let i = 0; i < 4; i++) this.hiss(t + 0.1 + i * 0.09, 0.08, 900 - i * 120, 500, 0.07);
  }
  tap(): void {
    if (this.ready) this.pluck(this.degree(5), this.ctx!.currentTime, 0.11, 0.12, this.fx, 0);
  }
  dull(): void {
    if (this.ready) this.pluck(this.degree(-5), this.ctx!.currentTime, 0.26, 0.16, this.fx, 0);
  }
  thaw(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.hiss(t, 0.2, 6000, 2600, 0.16, 4);
    [10, 12, 14].forEach((s, i) => this.pluck(this.degree(s), t + i * 0.05, 0.13, 0.4, this.fx));
  }
  unlock(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.hiss(t, 0.04, 2600, 1800, 0.3, 5);
    [5, 9].forEach((s, i) => this.pluck(this.degree(s), t + 0.08 + i * 0.09, 0.24, 0.6, this.fx));
  }
  coin(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.pluck(this.degree(12), t, 0.14, 0.25, this.fx, 0.2);
    this.pluck(this.degree(14), t + 0.07, 0.16, 0.4, this.fx, 0.2);
  }
  win(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    [0, 2, 4, 5, 7, 9, 10].forEach((s, i) => this.pluck(this.degree(s), t + i * 0.085, 0.28, 1.1, this.fx));
    [5, 7, 10].forEach((s) => this.pluck(this.degree(s), t + 0.72, 0.22, 1.8, this.fx));
  }
  lose(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    [5, 3, 1, 0].forEach((s, i) => this.pluck(this.degree(s), t + i * 0.17, 0.26, 0.9, this.fx));
  }

  /** Slow background music: a drone, and sparse notes wandering the scale. */
  private compose(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const step = 0.42;
    if (this.nextBeat < c.currentTime - 1) this.nextBeat = c.currentTime + 0.05;
    while (this.nextBeat < c.currentTime + 0.35) {
      const t = this.nextBeat;
      const bar = Math.floor(this.beat / 16);
      if (this.beat % 16 === 0) {
        for (const s of bar % 2 ? [-10, -7] : [-10, -5]) this.drone(this.degree(s), t, step * 16);
      }
      const strong = this.beat % 4 === 0;
      if (Math.random() < (strong ? 0.72 : 0.24)) {
        const walk = [0, 2, 4, 3, 5, 7, 4, 2][(Math.floor(this.beat / 2) + bar * 3) % 8];
        this.pluck(this.degree(walk + (Math.random() < 0.2 ? 5 : 0)), t + Math.random() * 0.02, strong ? 0.2 : 0.11, 1.5, this.music, 0.8);
      }
      this.beat++;
      this.nextBeat += step;
    }
  }
  private drone(midi: number, at: number, len: number): void {
    const c = this.ctx!;
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.13, at + len * 0.3);
    g.gain.linearRampToValueAtTime(0, at + len * 1.15);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 620;
    for (const k of [0.998, 1.002]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(midi) * k;
      o.connect(f);
      o.start(at);
      o.stop(at + len * 1.2);
    }
    f.connect(g).connect(this.music);
  }
}

export const audio = new Sound();
