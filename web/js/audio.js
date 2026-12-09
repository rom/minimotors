// Sound engine: every sound is synthesised with the Web Audio API, so the
// game ships no audio files. Music (music.js) plays on its own bus.
//
//   engines, skids, sfx -> sfx bus  \
//                                     master -> compressor -> speakers
//   music               -> music bus /
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicOn = true; this.soundsOn = true; this.enginesOn = true;
    this.musicVolume = 0.5; this.soundVolume = 0.8;
    this.engines = new Map();
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -12; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    this.master.connect(this.comp).connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master); this.sfxBus.connect(this.master);
    this.echo = ctx.createDelay(1.5); this.echo.delayTime.value = 0.3;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    this.echo.connect(lp).connect(fb).connect(this.echo);
    this.echoOut = ctx.createGain(); this.echoOut.gain.value = 0.45;
    lp.connect(this.echoOut).connect(this.musicBus);
    this.noise = this.makeNoise();
    this.applyVolumes();
    return ctx;
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  configure(s) {
    this.musicOn = s.music; this.soundsOn = s.sounds; this.enginesOn = s.engines !== false;
    this.musicVolume = s.musicVolume; this.soundVolume = s.soundVolume;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.now;
    this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVolume * 0.55 : 0, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.soundsOn ? this.soundVolume : 0, t, 0.05);
  }

  makeNoise() {
    const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // --- building blocks ----------------------------------------------------------

  tone({ type = 'square', f = 440, f2 = null, dur = 0.15, vol = 0.2, at = 0, attack = 0.005, filter = null, bus = null, q = 1 }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    let node = o;
    if (filter) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; fl.Q.value = q; node.connect(fl); node = fl; }
    node.connect(g).connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  hiss({ dur = 0.3, vol = 0.2, at = 0, type = 'bandpass', f = 1200, f2 = null, q = 1 }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now + at;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(fl).connect(g).connect(this.sfxBus);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // --- effects ------------------------------------------------------------------------

  play(name, opt = {}) {
    if (!this.ctx || !this.soundsOn) return;
    const v = opt.vol ?? 1;
    switch (name) {
      case 'click': this.tone({ type: 'triangle', f: 900, f2: 1300, dur: 0.06, vol: 0.12 * v }); break;
      case 'select': this.tone({ type: 'square', f: 660, f2: 990, dur: 0.09, vol: 0.08 * v, filter: 3000 }); break;
      case 'back': this.tone({ type: 'square', f: 520, f2: 330, dur: 0.09, vol: 0.07 * v, filter: 2500 }); break;
      case 'count': this.tone({ type: 'square', f: 440, dur: 0.32, vol: 0.16, filter: 2800 }); this.tone({ type: 'sine', f: 880, dur: 0.3, vol: 0.08 }); break;
      case 'go':
        this.tone({ type: 'square', f: 880, dur: 0.7, vol: 0.18, filter: 3500 });
        this.tone({ type: 'sawtooth', f: 1320, dur: 0.6, vol: 0.06, filter: 3000 });
        break;
      case 'wall': {
        const k = Math.min(1, v);
        this.tone({ type: 'sine', f: 110, f2: 45, dur: 0.22, vol: 0.4 * k });
        this.hiss({ dur: 0.12, vol: 0.22 * k, f: 1800, q: 0.8 });
        if (k > 0.5) this.hiss({ dur: 0.25, vol: 0.1 * k, f: 5000, type: 'highpass' });
        break;
      }
      case 'bump': {
        const k = Math.min(1, v);
        this.tone({ type: 'triangle', f: 180, f2: 70, dur: 0.15, vol: 0.3 * k });
        this.tone({ type: 'square', f: 320, f2: 200, dur: 0.06, vol: 0.06 * k, filter: 1500 });
        break;
      }
      case 'boost':
        this.hiss({ dur: 0.9, vol: 0.28 * v, f: 500, f2: 3000, q: 1.5 });
        this.tone({ type: 'sawtooth', f: 160, f2: 420, dur: 0.6, vol: 0.08 * v, filter: 1500 });
        break;
      case 'jump': this.tone({ type: 'triangle', f: 300, f2: 700, dur: 0.25, vol: 0.12 * v }); break;
      case 'land': this.tone({ type: 'sine', f: 120, f2: 50, dur: 0.2, vol: 0.35 * v }); this.hiss({ dur: 0.15, vol: 0.12 * v, f: 900 }); break;
      case 'splash': this.hiss({ dur: 0.6, vol: 0.35 * v, f: 2200, f2: 500, q: 0.7 }); this.tone({ type: 'sine', f: 600, f2: 150, dur: 0.3, vol: 0.12 * v }); break;
      case 'fall': this.tone({ type: 'triangle', f: 700, f2: 90, dur: 0.9, vol: 0.18 * v }); break;
      case 'sizzle': this.hiss({ dur: 0.9, vol: 0.3 * v, f: 4000, type: 'highpass' }); this.tone({ type: 'sawtooth', f: 200, f2: 60, dur: 0.6, vol: 0.08 * v, filter: 800 }); break;
      case 'oil': this.tone({ type: 'sine', f: 420, f2: 180, dur: 0.35, vol: 0.12 * v }); break;
      case 'puddle': this.hiss({ dur: 0.35, vol: 0.22 * v, f: 1800, q: 0.6 }); break;
      case 'lap':
        [0, 4, 7, 12].forEach((s, i) => this.tone({ type: 'square', f: 523 * 2 ** (s / 12), dur: 0.14, vol: 0.08, at: i * 0.07, filter: 3200 }));
        break;
      case 'bestlap':
        [0, 4, 7, 12, 16].forEach((s, i) => this.tone({ type: 'triangle', f: 659 * 2 ** (s / 12), dur: 0.18, vol: 0.12, at: i * 0.07 }));
        break;
      case 'finallap':
        [0, 0, 7, 12].forEach((s, i) => this.tone({ type: 'square', f: 440 * 2 ** (s / 12), dur: 0.18, vol: 0.09, at: i * 0.12, filter: 3000 }));
        break;
      case 'overtake': this.tone({ type: 'triangle', f: 880, f2: 1320, dur: 0.1, vol: 0.07 }); break;
      case 'drift': this.tone({ type: 'triangle', f: 990, f2: 1480, dur: 0.15, vol: 0.08 * v }); break;
      case 'win': {
        const m = [0, 4, 7, 12, 7, 12, 16, 19, 24];
        m.forEach((s, i) => this.tone({ type: 'square', f: 392 * 2 ** (s / 12), dur: 0.22, vol: 0.09, at: i * 0.11, filter: 3500 }));
        m.forEach((s, i) => this.tone({ type: 'triangle', f: 196 * 2 ** (s / 12), dur: 0.22, vol: 0.12, at: i * 0.11 }));
        break;
      }
      case 'finish': {
        [0, 5, 9, 12].forEach((s, i) => this.tone({ type: 'triangle', f: 392 * 2 ** (s / 12), dur: 0.3, vol: 0.12, at: i * 0.12 }));
        break;
      }
      case 'lose': [7, 5, 3, 0].forEach((s, i) => this.tone({ type: 'triangle', f: 330 * 2 ** (s / 12), dur: 0.3, vol: 0.12, at: i * 0.18 })); break;
      case 'respawn': this.tone({ type: 'sine', f: 400, f2: 1200, dur: 0.3, vol: 0.1 }); break;
      case 'nitroReady': this.tone({ type: 'sine', f: 1200, dur: 0.08, vol: 0.06 }); this.tone({ type: 'sine', f: 1600, dur: 0.1, vol: 0.06, at: 0.08 }); break;
    }
  }

  // --- engines and skids --------------------------------------------------------------
  // Each audible car has two detuned sawtooth oscillators through a low
  // pass filter (the engine) and a band-passed noise (the tyres). Pitch
  // follows speed with simulated gear changes.

  engine(id, on) {
    if (!this.ctx) return null;
    let e = this.engines.get(id);
    if (!on) { if (e) { this.stopEngine(e); this.engines.delete(id); } return null; }
    if (e) return e;
    const ctx = this.ctx;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), sub = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; sub.type = 'square';
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 3;
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const sg = ctx.createGain(); sg.gain.value = 0.25;
    o1.connect(f); o2.connect(f); sub.connect(sg).connect(f);
    f.connect(g);
    if (pan) { g.connect(pan); pan.connect(this.sfxBus); } else g.connect(this.sfxBus);
    const ns = ctx.createBufferSource(); ns.buffer = this.noise; ns.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1100; nf.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0;
    ns.connect(nf).connect(ng).connect(pan || this.sfxBus);
    const t = this.now;
    o1.start(t); o2.start(t); sub.start(t); ns.start(t, Math.random());
    e = { o1, o2, sub, f, g, ns, nf, ng, pan };
    this.engines.set(id, e);
    return e;
  }

  updateEngine(id, speed, throttle, slip, vol, pan, vmax = 560) {
    const e = this.engine(id, this.enginesOn && this.soundsOn);
    if (!e) return;
    const t = this.now;
    const s = Math.min(1.4, Math.abs(speed) / vmax);
    // five gears
    const gears = [0.22, 0.42, 0.62, 0.82, 1.4];
    let gi = 0; while (gi < 4 && s > gears[gi]) gi++;
    const lo = gi ? gears[gi - 1] : 0, hi = gears[gi];
    const rpm = 0.25 + 0.75 * ((s - lo) / (hi - lo));
    const base = 48 + rpm * 70 + gi * 6;
    e.o1.frequency.setTargetAtTime(base, t, 0.04);
    e.o2.frequency.setTargetAtTime(base * 1.505, t, 0.04);
    e.sub.frequency.setTargetAtTime(base / 2, t, 0.04);
    e.f.frequency.setTargetAtTime(350 + rpm * 900 + throttle * 700, t, 0.05);
    e.g.gain.setTargetAtTime(vol * (0.05 + 0.05 * throttle + 0.03 * rpm), t, 0.06);
    const sk = Math.max(0, Math.min(1, (slip - 0.18) * 2.5)) * Math.min(1, Math.abs(speed) / 200);
    e.ng.gain.setTargetAtTime(vol * sk * 0.22, t, 0.05);
    e.nf.frequency.setTargetAtTime(900 + sk * 900, t, 0.05);
    if (e.pan) e.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.05);
  }

  stopEngine(e) {
    const t = this.now;
    e.g.gain.setTargetAtTime(0, t, 0.05); e.ng.gain.setTargetAtTime(0, t, 0.05);
    for (const o of [e.o1, e.o2, e.sub, e.ns]) { try { o.stop(t + 0.3); } catch { /* already stopped */ } }
  }

  stopEngines() { for (const e of this.engines.values()) this.stopEngine(e); this.engines.clear(); }
}

export const audio = new AudioEngine();
