// Procedural background music. Every track has its own tune, composed at
// run time from the track's seed and a style (scale, tempo, groove and
// instruments), and played with a look-ahead scheduler on the Web Audio
// clock. The menu and the results screen have their own tunes.
import { audio } from './audio.js';
import { rng } from './rng.js';

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], phrygianDom: [0, 1, 4, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11], pentatonic: [0, 2, 4, 7, 9, 12, 14],
};

const PROGS = {
  happy: [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 4], [3, 4, 0, 5]],
  minor: [[0, 5, 2, 6], [0, 3, 6, 4], [0, 6, 5, 4], [0, 3, 4, 0]],
  heroic: [[0, 6, 5, 6], [0, 2, 3, 4], [5, 3, 0, 4]],
  dreamy: [[0, 3, 0, 4], [0, 2, 3, 3], [3, 0, 4, 1]],
};

const DRUMS = {
  rock: { kick: [0, 6, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  drive: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], open: true },
  breaks: { kick: [0, 3, 10], snare: [4, 12, 15], hat: [0, 2, 4, 6, 8, 10, 12, 14, 7] },
  shuffle: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 3, 4, 7, 8, 11, 12, 15] },
  march: { kick: [0, 8], snare: [4, 12, 14, 15], hat: [0, 4, 8, 12] },
  soft: { kick: [0, 10], snare: [8], hat: [4, 12] },
};

const BASS = {
  eighths: [[0, 0, 2], [2, 0, 2], [4, 12, 2], [6, 0, 2], [8, 0, 2], [10, 0, 2], [12, 12, 2], [14, 7, 2]],
  gallop: [[0, 0, 1], [1, 0, 1], [2, 0, 2], [4, 0, 1], [5, 0, 1], [6, 7, 2], [8, 0, 1], [9, 0, 1], [10, 0, 2], [12, 12, 1], [13, 12, 1], [14, 7, 2]],
  bounce: [[0, 0, 3], [3, 12, 1], [4, 7, 2], [8, 0, 3], [11, 12, 1], [12, 7, 2]],
  long: [[0, 0, 6], [8, 7, 6], [14, 12, 2]],
  synco: [[0, 0, 3], [3, 0, 3], [6, 7, 2], [8, 0, 3], [11, 10, 3], [14, 12, 2]],
};

// Styles by track music id.
const STYLES = {
  sunny: { scales: ['major', 'mixolydian'], prog: 'happy', bpm: [132, 140], drums: 'rock', bass: 'eighths', lead: 'square', leadVol: 0.07, arp: 'triangle', pad: 'triangle', root: [55, 57, 60] },
  desert: { scales: ['phrygianDom', 'harmonicMinor'], prog: 'minor', bpm: [118, 126], drums: 'shuffle', bass: 'synco', lead: 'sawtooth', leadVol: 0.05, arp: 'triangle', pad: 'sawtooth', root: [52, 53] },
  harbor: { scales: ['dorian', 'minor'], prog: 'minor', bpm: [124, 130], drums: 'breaks', bass: 'synco', lead: 'square', leadVol: 0.06, arp: 'sine', pad: 'triangle', root: [50, 52] },
  ice: { scales: ['lydian', 'major'], prog: 'dreamy', bpm: [120, 128], drums: 'drive', bass: 'long', lead: 'sine', leadVol: 0.11, arp: 'sine', pad: 'triangle', root: [57, 59] },
  forest: { scales: ['mixolydian', 'dorian'], prog: 'heroic', bpm: [126, 134], drums: 'shuffle', bass: 'bounce', lead: 'triangle', leadVol: 0.12, arp: 'square', pad: 'triangle', root: [53, 55] },
  neon: { scales: ['minor', 'dorian'], prog: 'minor', bpm: [128, 128], drums: 'drive', bass: 'eighths', lead: 'sawtooth', leadVol: 0.05, arp: 'square', pad: 'sawtooth', root: [45, 47] },
  volcano: { scales: ['harmonicMinor', 'minor'], prog: 'heroic', bpm: [146, 154], drums: 'rock', bass: 'gallop', lead: 'sawtooth', leadVol: 0.055, arp: 'sawtooth', pad: 'sawtooth', root: [40, 42] },
  beach: { scales: ['major', 'pentatonic'], prog: 'happy', bpm: [116, 122], drums: 'breaks', bass: 'bounce', lead: 'triangle', leadVol: 0.12, arp: 'sine', pad: 'triangle', root: [58, 60] },
  toy: { scales: ['major', 'lydian'], prog: 'happy', bpm: [138, 146], drums: 'march', bass: 'bounce', lead: 'square', leadVol: 0.065, arp: 'triangle', pad: 'sine', root: [60, 62] },
  space: { scales: ['lydian', 'dorian'], prog: 'dreamy', bpm: [110, 116], drums: 'soft', bass: 'long', lead: 'sine', leadVol: 0.1, arp: 'sine', pad: 'sawtooth', root: [48, 50] },
  candy: { scales: ['major', 'pentatonic'], prog: 'happy', bpm: [140, 150], drums: 'drive', bass: 'eighths', lead: 'square', leadVol: 0.06, arp: 'square', pad: 'triangle', root: [62, 64] },
  finale: { scales: ['minor', 'harmonicMinor'], prog: 'heroic', bpm: [150, 156], drums: 'rock', bass: 'gallop', lead: 'sawtooth', leadVol: 0.055, arp: 'square', pad: 'sawtooth', root: [43, 45] },
  menu: { scales: ['mixolydian'], prog: 'heroic', bpm: [112, 112], drums: 'breaks', bass: 'synco', lead: 'triangle', leadVol: 0.1, arp: 'square', pad: 'triangle', root: [50, 50] },
  results: { scales: ['major'], prog: 'happy', bpm: [100, 100], drums: 'soft', bass: 'long', lead: 'triangle', leadVol: 0.1, arp: 'sine', pad: 'triangle', root: [55, 55] },
};

const midi = (m) => 440 * 2 ** ((m - 69) / 12);

// compose turns a seed and style into a song: chords, bass, drums, an
// arpeggio and a lead melody in an A A' B A form.
export function compose(seed, styleId) {
  const st = STYLES[styleId] || STYLES.sunny, r = rng(seed * 7919 + 3);
  const scale = SCALES[r.pick(st.scales)];
  const root = r.pick(st.root);
  const bpm = Math.round(st.bpm[0] + r() * (st.bpm[1] - st.bpm[0]));
  const progA = r.pick(PROGS[st.prog]), progB = r.pick(PROGS[st.prog]);
  const deg = (d, oct = 0) => root + scale[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
  // a two bar motif, then variations
  const rhythm = r.pick([[0, 3, 6, 8, 10, 12], [0, 2, 4, 6, 8, 11, 14], [0, 4, 6, 7, 8, 12], [0, 3, 4, 8, 11, 12, 14]]);
  const motif = [];
  for (let bar = 0; bar < 2; bar++) {
    let d = r.int(5);
    for (const s of rhythm) {
      d += r.pick([-2, -1, 1, 1, 2, 0, 3]);
      d = Math.max(0, Math.min(9, d));
      motif.push({ step: bar * 16 + s, d, len: r.pick([1, 2, 2, 3]) });
    }
  }
  const lead = [];
  const section = (bar0, prog, vary) => {
    for (const n of motif) {
      const bar = bar0 + Math.floor(n.step / 16);
      const chord = prog[(bar - bar0) % 4];
      let d = n.d + (vary ? chord : 0);
      if (vary && r() < 0.25) d += r.pick([-1, 1, 2]);
      lead.push({ step: (bar0 * 16) + n.step, m: deg(d, 1), len: n.len });
    }
    for (const n of motif) {
      const bar = bar0 + 2 + Math.floor(n.step / 16);
      const chord = prog[(bar - bar0) % 4];
      let d = n.d + (vary ? chord : 0) + (r() < 0.3 ? 2 : 0);
      lead.push({ step: (bar0 + 2) * 16 + n.step, m: deg(d, 1), len: n.len });
    }
  };
  section(0, progA, false); section(4, progA, true); section(8, progB, true); section(12, progA, false);
  const chords = [...progA, ...progA, ...progB, ...progA];
  return { bpm, root, scale, chords, lead, deg, drums: DRUMS[st.drums], bass: BASS[st.bass], st, bars: 16 };
}

export class Music {
  constructor() { this.song = null; this.timer = null; this.step = 0; this.next = 0; this.id = null; }

  play(styleId, seed = 1) {
    const key = styleId + ':' + seed;
    if (this.id === key && this.timer) return;
    this.stop();
    if (!audio.ctx) return;
    this.id = key;
    this.song = compose(seed, styleId);
    this.step = 0;
    this.next = audio.now + 0.1;
    this.timer = setInterval(() => this.tick(), 50);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null; this.id = null;
  }

  tick() {
    const s = this.song, ctx = audio.ctx;
    if (!s || !ctx) return;
    const dt = 60 / s.bpm / 4;
    while (this.next < ctx.currentTime + 0.25) {
      this.schedule(this.step, this.next, dt);
      this.next += dt;
      this.step = (this.step + 1) % (s.bars * 16);
    }
  }

  note(type, f, t, dur, vol, filter, echo = false) {
    const ctx = audio.ctx;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.setTargetAtTime(vol * 0.6, t + 0.02, dur * 0.4);
    g.gain.setTargetAtTime(0, t + dur, 0.03);
    let n = o;
    if (filter) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; n.connect(fl); n = fl; }
    n.connect(g); g.connect(audio.musicBus);
    if (echo) g.connect(audio.echo);
    o.start(t); o.stop(t + dur + 0.2);
  }

  drum(kind, t, vol = 1) {
    const ctx = audio.ctx;
    if (kind === 'kick') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.5 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g).connect(audio.musicBus); o.start(t); o.stop(t + 0.3);
      return;
    }
    const s = ctx.createBufferSource(); s.buffer = audio.noise;
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    const snare = kind === 'snare';
    f.type = snare ? 'bandpass' : 'highpass'; f.frequency.value = snare ? 1800 : kind === 'open' ? 7000 : 8000;
    const d = snare ? 0.16 : kind === 'open' ? 0.18 : 0.04;
    g.gain.setValueAtTime((snare ? 0.3 : 0.08) * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f).connect(g).connect(audio.musicBus); s.start(t, Math.random()); s.stop(t + d + 0.02);
    if (snare) { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 190; og.gain.setValueAtTime(0.12 * vol, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(og).connect(audio.musicBus); o.start(t); o.stop(t + 0.1); }
  }

  schedule(step, t, dt) {
    const s = this.song, st = s.st;
    const bar = Math.floor(step / 16), sb = step % 16;
    const chord = s.chords[bar % s.chords.length];
    const intro = bar < 1;
    // drums
    const D = s.drums;
    if (D.kick.includes(sb)) this.drum('kick', t);
    if (!intro && D.snare.includes(sb)) this.drum('snare', t);
    if (D.hat.includes(sb)) this.drum(D.open && sb % 4 === 2 ? 'open' : 'hat', t, 0.8);
    if (sb === 0 && bar % 4 === 0 && bar > 0) this.drum('open', t, 1.5);
    // bass
    for (const [bs, semi, len] of s.bass) if (bs === sb) this.note('sawtooth', midi(s.deg(chord, -1) - 12 + semi), t, dt * len * 0.95, 0.09, 600);
    // pad: the chord on the first step of the bar
    if (sb === 0) for (const k of [0, 2, 4]) this.note(st.pad, midi(s.deg(chord + k)), t, dt * 15, 0.025, 1400);
    // arpeggio
    if (!intro && sb % 2 === 0) this.note(st.arp, midi(s.deg(chord + [0, 2, 4, 7][(sb / 2) % 4], 1)), t, dt * 1.5, 0.03, 3000);
    // lead
    if (!intro) for (const n of s.lead) if (n.step === step) this.note(st.lead, midi(n.m), t, dt * n.len, st.leadVol, st.lead === 'sawtooth' ? 2600 : null, true);
  }
}

export const music = new Music();
