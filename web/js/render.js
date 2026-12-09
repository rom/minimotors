// The renderer. The static world (ground, verges, barriers, road,
// markings and scenery) is painted once into a low resolution overview
// and on demand into sharp tiles at the zoom level in use. Every frame
// then draws: tiles, tyre marks, cars and their shadows, particles, the
// flyover deck, lighting (night, sunset) and weather, and the camera
// follows the players with a look-ahead and a zoom that keeps everybody
// in view.
import { SCENERY, LIGHTING } from './scenery.js';
import { texture, paintDecor, FLAT, carSprite, canvas, shade, rgba, rrect } from './sprites.js';
import { scatter } from './track.js';
import { rng } from './rng.js';

const TILE = 512;
const MAX_TILES = 140;

export class Renderer {
  constructor(cv) {
    this.cv = cv;
    this.g = cv.getContext('2d', { alpha: false });
    this.w = 1; this.h = 1; this.dpr = 1;
    this.tiles = new Map();
    this.sprites = new Map();
    this.weather = [];
    this.lightCv = canvas(1, 1);
    this.quality = 1;
    this.time = 0;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    const ls = this.quality ? 0.5 : 0.33;
    this.lightCv.width = Math.max(1, Math.round(w * ls)); this.lightCv.height = Math.max(1, Math.round(h * ls));
    this.lightScale = ls;
  }

  // --- track preparation ------------------------------------------------------

  setTrack(track, opts = {}) {
    this.track = track;
    const def = track.def;
    this.sc = SCENERY[def.scenery];
    this.light = LIGHTING[opts.light && opts.light !== 'auto' ? opts.light : def.light] || LIGHTING.day;
    this.lightName = opts.light && opts.light !== 'auto' ? opts.light : def.light;
    this.weatherKind = opts.weather === false ? null : def.weather;
    this.tiles.clear();
    const sc = this.sc;
    const mk = (kind, a, b, seed) => this.g.createPattern(texture(kind, a, b, seed), 'repeat');
    this.pat = {
      ground: mk(sc.groundTex, sc.ground, sc.ground2, 1),
      verge: mk(sc.vergeTex, sc.verge, shade(sc.verge, -0.1), 2),
      road: mk(sc.roadTex, sc.road, shade(sc.road, -0.1), 3),
    };
    // runs of samples for culling: [i0, i1, bbox]
    this.runs = [];
    const n = track.n, R = 24;
    for (let i0 = 0; i0 < n; i0 += R) {
      const i1 = Math.min(n, i0 + R + 1);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = i0; i <= i1; i++) {
        const j = i % n, m = track.hw[j] + track.shoulder + 80;
        x0 = Math.min(x0, track.x[j] - m); y0 = Math.min(y0, track.y[j] - m);
        x1 = Math.max(x1, track.x[j] + m); y1 = Math.max(y1, track.y[j] + m);
      }
      this.runs.push({ i0, i1, x0, y0, x1, y1 });
    }
    this.kerbs = this.findKerbs();
    this.buildDecor();
    this.buildBridge();
    // low resolution overview, painted completely now
    const bs = Math.min(0.42, 1700 / Math.max(track.width, track.height));
    this.baseScale = bs;
    this.base = canvas(track.width * bs, track.height * bs);
    const bg = this.base.getContext('2d');
    bg.setTransform(bs, 0, 0, bs, -track.minX * bs, -track.minY * bs);
    this.paintWorld(bg, { x0: track.minX, y0: track.minY, x1: track.maxX, y1: track.maxY });
    this.minimap = this.buildMinimap();
    this.weather = [];
  }

  findKerbs() {
    const t = this.track, out = new Uint8Array(t.n);
    for (let i = 0; i < t.n; i++) if (Math.abs(t.curv[i]) > 0.0021) out[i] = t.curv[i] > 0 ? 2 : 1; // inside of a right turn is the right side
    // widen the kerbs a little
    const w = Uint8Array.from(out);
    for (let i = 0; i < t.n; i++) if (out[i]) for (let k = -4; k <= 4; k++) w[t.wrap(i + k)] = w[t.wrap(i + k)] || out[i];
    return w;
  }

  buildDecor() {
    const t = this.track, sc = this.sc, def = t.def;
    const area = t.width * t.height;
    const count = Math.min(900, Math.round((area / 26000) * sc.density));
    const kinds = sc.decor.map((k) => ({ ...k, near: k.near || [t.shoulder + 26, 2500] }));
    let list = scatter(t, def.id.length * 7919 + 13, count, kinds);
    // lamps along the road at night and in the city
    if (def.light === 'night' || def.light === 'dusk' || def.scenery === 'city' || def.scenery === 'stadium') {
      for (let i = 0; i < t.n; i += 38) {
        for (const side of [-1, 1]) {
          if (t.drop[i] & (side > 0 ? 2 : 1)) continue;
          const p = t.pointAt(i, side * (t.hw[i] + t.shoulder + 22));
          if (t.edgeDist(p.x, p.y, 300) < t.shoulder + 10) continue;
          list.push({ type: 'lamp', x: p.x, y: p.y, size: 8, rot: 0, seed: i, v: 0 });
        }
      }
    }
    // grandstands and banners face the road
    for (const d of list) {
      if (d.type === 'grandstand' || d.type === 'banner' || d.type === 'container') {
        const { i } = t.nearestAny(d.x, d.y, 800);
        if (i >= 0) d.face = t.angleAt(i);
        d.rot = d.face ?? d.rot;
      }
    }
    list.sort((a, b) => (FLAT.has(a.type) === FLAT.has(b.type) ? a.y - b.y : FLAT.has(a.type) ? -1 : 1));
    this.decor = list;
    this.lights = [];
    for (const d of list) {
      if (d.type === 'lamp') this.lights.push({ x: d.x, y: d.y, r: 170, color: '#ffe9a8', a: 0.9 });
      if (d.type === 'lavapool') this.lights.push({ x: d.x, y: d.y, r: d.size * 2.2, color: '#ff5a1f', a: 0.9 });
      if (d.type === 'vent') this.lights.push({ x: d.x, y: d.y, r: 80, color: '#ff7a1f', a: 0.7 });
      if (d.type === 'neon') this.lights.push({ x: d.x, y: d.y, r: 140, color: '#ff2fa0', a: 0.6 });
      if (d.type === 'building' && def.scenery === 'city') this.lights.push({ x: d.x, y: d.y, r: d.size, color: '#6a5cff', a: 0.25 });
    }
    for (const f of t.features) if (f.type === 'boost') this.lights.push({ x: f.x, y: f.y, r: 90, color: '#3bff8a', a: 0.7 });
    for (let i = 0; i < t.n; i += 6) {
      if (!t.drop[i] || this.sc.hazard !== 'lava') continue;
      for (const side of [-1, 1]) if (t.drop[i] & (side > 0 ? 2 : 1)) { const p = t.pointAt(i, side * (t.hw[i] + 60)); this.lights.push({ x: p.x, y: p.y, r: 110, color: '#ff5a1f', a: 0.55 }); }
    }
    // soft colour blotches on the ground
    const r = rng(def.id.length * 31);
    this.blotches = [];
    const nb = Math.round(area / 90000);
    for (let i = 0; i < nb; i++) this.blotches.push({ x: t.minX + r() * t.width, y: t.minY + r() * t.height, r: 80 + r() * 260, c: sc.blotch[r.int(sc.blotch.length)], a: 0.25 + r() * 0.3 });
  }

  // --- painting the static world ----------------------------------------------

  // ribbon traces the band between lateral offsets a(i) and b(i) along
  // samples i0..i1.
  ribbon(g, i0, i1, a, b) {
    const t = this.track, n = t.n;
    g.beginPath();
    for (let i = i0; i <= i1; i++) { const j = i % n, o = a(j); g.lineTo(t.x[j] + t.nx[j] * o, t.y[j] + t.ny[j] * o); }
    for (let i = i1; i >= i0; i--) { const j = i % n, o = b(j); g.lineTo(t.x[j] + t.nx[j] * o, t.y[j] + t.ny[j] * o); }
    g.closePath();
  }

  line(g, i0, i1, off) {
    const t = this.track, n = t.n;
    g.beginPath();
    for (let i = i0; i <= i1; i++) { const j = i % n, o = off(j); const x = t.x[j] + t.nx[j] * o, y = t.y[j] + t.ny[j] * o; i === i0 ? g.moveTo(x, y) : g.lineTo(x, y); }
  }

  // spans splits [i0, i1] into sub-runs where pred(i) holds.
  spans(i0, i1, pred) {
    const out = [], n = this.track.n;
    let s = -1;
    for (let i = i0; i <= i1; i++) {
      const ok = pred(i % n);
      if (ok && s < 0) s = i;
      if (!ok && s >= 0) { out.push([s, Math.min(i, i1)]); s = -1; }
    }
    if (s >= 0 && s < i1) out.push([s, i1]);
    return out;
  }

  paintWorld(g, rect, bridgeOnly = false) {
    const t = this.track, sc = this.sc;
    const runs = this.runs.filter((r) => r.x1 > rect.x0 && r.x0 < rect.x1 && r.y1 > rect.y0 && r.y0 < rect.y1);
    const keep = bridgeOnly ? (i) => t.bridge[i] : (i) => !t.bridge[i];
    const hw = (i) => t.hw[i], sh = t.shoulder;
    if (!bridgeOnly) {
      g.fillStyle = this.pat.ground; g.fillRect(rect.x0, rect.y0, rect.x1 - rect.x0, rect.y1 - rect.y0);
      for (const b of this.blotches) {
        if (b.x + b.r < rect.x0 || b.x - b.r > rect.x1 || b.y + b.r < rect.y0 || b.y - b.r > rect.y1) continue;
        const gr = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        gr.addColorStop(0, rgba(b.c, b.a)); gr.addColorStop(1, rgba(b.c, 0));
        g.fillStyle = gr; g.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      for (const d of this.decor) if (FLAT.has(d.type) && this.inRect(d, rect)) paintDecor(g, d, sc);
    }
    // hazards beside drop edges
    for (const r of runs) {
      for (const side of [1, 2]) {
        for (const [a, b] of this.spans(r.i0, r.i1, (i) => keep(i) && (t.drop[i] & side))) {
          const sg = side === 2 ? 1 : -1;
          this.hazardBand(g, a, b, (i) => sg * (hw(i) - 4), (i) => sg * (hw(i) + sh + 70));
        }
      }
    }
    // verge
    g.fillStyle = this.pat.verge;
    for (const r of runs) for (const [a, b] of this.spans(r.i0, r.i1, keep)) {
      this.ribbon(g, a, b, (i) => (t.drop[i] & 1 ? -hw(i) : -hw(i) - sh), (i) => (t.drop[i] & 2 ? hw(i) : hw(i) + sh));
      g.fill();
    }
    // barriers
    for (const r of runs) {
      for (const side of [1, 2]) {
        for (const [a, b] of this.spans(r.i0, r.i1, (i) => keep(i) && !(t.drop[i] & side))) {
          const sg = side === 2 ? 1 : -1;
          this.barrier(g, a, b, (i) => sg * (hw(i) + sh + 5), sg);
        }
      }
    }
    // road with a soft dark edge
    for (const r of runs) for (const [a, b] of this.spans(r.i0, r.i1, keep)) {
      g.fillStyle = 'rgba(0,0,0,0.28)'; this.ribbon(g, a, b, (i) => -hw(i) - 3, (i) => hw(i) + 3); g.fill();
      g.fillStyle = this.pat.road; this.ribbon(g, a, b, (i) => -hw(i), (i) => hw(i)); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.12)'; this.ribbon(g, a, b, (i) => -hw(i), (i) => -hw(i) + 16); g.fill();
      this.ribbon(g, a, b, (i) => hw(i) - 16, (i) => hw(i)); g.fill();
      // racing groove: rubbered-in racing line
      g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 26; this.line(g, a, b, (i) => t.lineOff[i]); g.stroke();
    }
    // markings
    for (const r of runs) for (const [a, b] of this.spans(r.i0, r.i1, keep)) {
      if (sc.edge) {
        g.strokeStyle = sc.edge; g.lineWidth = 3; g.globalAlpha = 0.85;
        for (const sg of [-1, 1]) for (const [p, q] of this.spans(a, b, (i) => !this.kerbs[i] && !t.gap[i])) { this.line(g, p, q, (i) => sg * (hw(i) - 9)); g.stroke(); }
        g.globalAlpha = 1;
      }
      if (sc.center === 'dash') {
        g.strokeStyle = sc.edge || '#fff'; g.globalAlpha = 0.55; g.lineWidth = 3; g.setLineDash([26, 30]);
        for (const [p, q] of this.spans(a, b, (i) => !t.gap[i] && !t.ramp[i])) { this.line(g, p, q, () => 0); g.stroke(); }
        g.setLineDash([]); g.globalAlpha = 1;
      }
      // kerbs: striped bands on the edges of corners
      for (const side of [1, 2]) {
        const sg = side === 2 ? 1 : -1;
        for (let i = a; i < b; i++) {
          const j = i % t.n;
          if (!this.kerbs[j] || t.gap[j]) continue;
          const k = (i + 1) % t.n;
          g.fillStyle = sc.kerb[Math.floor(i / 2) % 2];
          g.beginPath();
          const o0 = sg * (hw(j) - 11), o1 = sg * (hw(j) + 1);
          g.moveTo(t.x[j] + t.nx[j] * o0, t.y[j] + t.ny[j] * o0); g.lineTo(t.x[j] + t.nx[j] * o1, t.y[j] + t.ny[j] * o1);
          g.lineTo(t.x[k] + t.nx[k] * o1, t.y[k] + t.ny[k] * o1); g.lineTo(t.x[k] + t.nx[k] * o0, t.y[k] + t.ny[k] * o0);
          g.fill();
        }
      }
    }
    // start line and grid (never on the flyover)
    if (!bridgeOnly && this.near(0, rect)) this.startLine(g);
    // ramps and gaps
    for (const r of runs) {
      for (const [a, b] of this.spans(r.i0, r.i1, (i) => keep(i) && t.gap[i])) this.hazardBand(g, a, b, (i) => -hw(i) - sh - 70, (i) => hw(i) + sh + 70, true);
      for (const [a, b] of this.spans(r.i0, r.i1, (i) => keep(i) && t.ramp[i])) this.ramp(g, a, b);
    }
    // features
    for (const f of t.features) if (keep(f.i) && f.x + 80 > rect.x0 && f.x - 80 < rect.x1 && f.y + 80 > rect.y0 && f.y - 80 < rect.y1) this.feature(g, f);
    if (!bridgeOnly) for (const d of this.decor) if (!FLAT.has(d.type) && this.inRect(d, rect)) paintDecor(g, d, sc);
  }

  inRect(d, rect) {
    const m = d.size * 3 + 60;
    return d.x + m > rect.x0 && d.x - m < rect.x1 && d.y + m > rect.y0 && d.y - m < rect.y1;
  }

  near(i, rect) {
    const t = this.track, m = 300;
    return t.x[i] + m > rect.x0 && t.x[i] - m < rect.x1 && t.y[i] + m > rect.y0 && t.y[i] - m < rect.y1;
  }

  hazardBand(g, a, b, inner, outer, gap = false) {
    const kind = this.sc.hazard;
    const fill = kind === 'water' ? '#1f7fc4' : kind === 'lava' ? '#e0400f' : '#07070c';
    g.fillStyle = fill; this.ribbon(g, a, b, inner, outer); g.fill();
    // depth / glow towards the inside
    const t = this.track;
    const edge = (o) => (i) => inner(i) + Math.sign(outer(i) - inner(i)) * o;
    if (kind === 'water') {
      g.fillStyle = '#3aa6e8'; this.ribbon(g, a, b, inner, edge(26)); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.setLineDash([10, 8]); this.line(g, a, b, edge(5)); g.stroke(); g.setLineDash([]);
    } else if (kind === 'lava') {
      g.fillStyle = '#ff9a2a'; this.ribbon(g, a, b, inner, edge(30)); g.fill();
      g.fillStyle = '#ffe07a'; this.ribbon(g, a, b, inner, edge(8)); g.fill();
      g.fillStyle = 'rgba(40,10,0,0.55)';
      const r = rng(a * 13 + b);
      for (let i = a; i < b; i += 3) { const j = i % t.n, o = (inner(j) + outer(j)) / 2 + (r() - 0.5) * 60; g.beginPath(); g.arc(t.x[j] + t.nx[j] * o, t.y[j] + t.ny[j] * o, 6 + r() * 14, 0, 7); g.fill(); }
    } else {
      g.fillStyle = 'rgba(80,80,110,0.35)'; this.ribbon(g, a, b, inner, edge(10)); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.5)'; this.ribbon(g, a, b, edge(10), edge(40)); g.fill();
      if (gap) {
        g.strokeStyle = '#ffcc00'; g.lineWidth = 4; g.setLineDash([12, 12]);
        for (const p of [a, b]) { const j = p % t.n, hw = t.hw[j]; g.beginPath(); g.moveTo(t.x[j] - t.nx[j] * hw, t.y[j] - t.ny[j] * hw); g.lineTo(t.x[j] + t.nx[j] * hw, t.y[j] + t.ny[j] * hw); g.stroke(); }
        g.setLineDash([]);
      }
    }
  }

  barrier(g, a, b, off, sg) {
    const style = this.sc.wall, t = this.track;
    const sh = (o) => (i) => off(i) + sg * o;
    g.lineJoin = 'round'; g.lineCap = 'round';
    // shadow
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 12;
    g.save(); g.translate(4, 6); this.line(g, a, b, off); g.stroke(); g.restore();
    switch (style) {
      case 'tires': {
        g.strokeStyle = '#18181c'; g.lineWidth = 11; this.line(g, a, b, off); g.stroke();
        g.strokeStyle = '#3a3a42'; g.lineWidth = 5; g.setLineDash([2, 9]); this.line(g, a, b, off); g.stroke(); g.setLineDash([]);
        g.strokeStyle = this.sc.kerb[0]; g.lineWidth = 3; g.setLineDash([22, 22]); this.line(g, a, b, sh(-6)); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'concrete': {
        g.strokeStyle = '#8b8f98'; g.lineWidth = 10; this.line(g, a, b, off); g.stroke();
        g.strokeStyle = '#c9ccd3'; g.lineWidth = 4; this.line(g, a, b, sh(-2)); g.stroke();
        g.strokeStyle = this.sc.kerb[0]; g.lineWidth = 2; g.setLineDash([30, 50]); this.line(g, a, b, sh(-4)); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'stones': {
        g.strokeStyle = shade(this.sc.ground, -0.45); g.lineWidth = 12; g.setLineDash([9, 4]); this.line(g, a, b, off); g.stroke();
        g.strokeStyle = shade(this.sc.ground, -0.1); g.lineWidth = 6; this.line(g, a, b, sh(-2)); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'snowbank': {
        g.strokeStyle = '#c8d8ec'; g.lineWidth = 16; this.line(g, a, b, off); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 9; this.line(g, a, b, sh(-3)); g.stroke();
        g.strokeStyle = '#2f6fd6'; g.lineWidth = 3; g.setLineDash([3, 60]); this.line(g, a, b, sh(-9)); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'logs': {
        g.strokeStyle = '#4a2e16'; g.lineWidth = 10; this.line(g, a, b, off); g.stroke();
        g.strokeStyle = '#8a5a2b'; g.lineWidth = 5; this.line(g, a, b, sh(-1)); g.stroke();
        g.strokeStyle = '#d8b07a'; g.lineWidth = 9; g.setLineDash([2, 70]); this.line(g, a, b, off); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'fence': {
        g.strokeStyle = '#f5f0e6'; g.lineWidth = 4; this.line(g, a, b, off); g.stroke();
        g.strokeStyle = '#8a6a4a'; g.lineWidth = 8; g.setLineDash([3, 22]); this.line(g, a, b, off); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'blocks': {
        g.lineWidth = 12;
        const cols = ['#ff4d4d', '#3bd1ff', '#ffe14d', '#7ee06a'];
        for (let k = 0; k < 4; k++) { g.strokeStyle = cols[k]; g.setLineDash([18, 54]); g.lineDashOffset = -k * 18; this.line(g, a, b, off); g.stroke(); }
        g.setLineDash([]); g.lineDashOffset = 0;
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3; this.line(g, a, b, sh(-3)); g.stroke();
        break;
      }
      case 'pylons': {
        g.strokeStyle = '#2b2e38'; g.lineWidth = 8; this.line(g, a, b, off); g.stroke();
        g.strokeStyle = '#7ff7ff'; g.lineWidth = 2; this.line(g, a, b, sh(-3)); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.setLineDash([2, 48]); this.line(g, a, b, off); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'canes': {
        g.strokeStyle = '#ffffff'; g.lineWidth = 10; this.line(g, a, b, off); g.stroke();
        g.strokeStyle = '#ff3b6b'; g.lineWidth = 10; g.setLineDash([10, 10]); this.line(g, a, b, off); g.stroke(); g.setLineDash([]);
        g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 3; this.line(g, a, b, sh(-2)); g.stroke();
        break;
      }
    }
    void t;
  }

  startLine(g) {
    const t = this.track, i = 0, hw = t.hw[i];
    const sq = 9, rows = 3;
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k * sq < hw * 2; k++) {
        g.fillStyle = (k + row) % 2 ? '#111' : '#f5f5f5';
        const lat = -hw + k * sq, along = row * sq - sq;
        const x = t.x[i] + t.nx[i] * lat + t.tx[i] * along, y = t.y[i] + t.ny[i] * lat + t.ty[i] * along;
        g.save(); g.translate(x, y); g.rotate(Math.atan2(t.ty[i], t.tx[i]));
        g.fillRect(0, 0, sq, Math.min(sq, hw - lat)); g.restore();
      }
    }
    // grid boxes
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2.5;
    for (let k = 0; k < 8; k++) {
      const s = t.gridSlot(k);
      g.save(); g.translate(s.x, s.y); g.rotate(s.a);
      g.beginPath(); g.moveTo(14, -14); g.lineTo(22, -14); g.lineTo(22, 14); g.lineTo(14, 14); g.stroke();
      g.restore();
    }
  }

  ramp(g, a, b) {
    const t = this.track, hw = (i) => t.hw[i] - 6;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.save(); g.translate(5, 7); this.ribbon(g, a, b, (i) => -hw(i), (i) => hw(i)); g.fill(); g.restore();
    const j0 = a % t.n, j1 = b % t.n;
    const gr = g.createLinearGradient(t.x[j0], t.y[j0], t.x[j1], t.y[j1]);
    gr.addColorStop(0, '#6a5a3a'); gr.addColorStop(1, '#d8c08a');
    g.fillStyle = gr; this.ribbon(g, a, b, (i) => -hw(i), (i) => hw(i)); g.fill();
    g.strokeStyle = '#ffcc00'; g.lineWidth = 5; g.setLineDash([10, 10]);
    this.line(g, b, b, () => 0);
    for (const sg of [-1, 1]) { this.line(g, a, b, (i) => sg * hw(i)); g.stroke(); }
    g.setLineDash([]);
    // arrows
    g.fillStyle = 'rgba(255,255,255,0.8)';
    const m = Math.floor((a + b) / 2) % t.n, ang = Math.atan2(t.ty[m], t.tx[m]);
    for (const lat of [-t.hw[m] * 0.45, 0, t.hw[m] * 0.45]) {
      g.save(); g.translate(t.x[m] + t.nx[m] * lat, t.y[m] + t.ny[m] * lat); g.rotate(ang);
      g.beginPath(); g.moveTo(10, 0); g.lineTo(-6, -9); g.lineTo(-6, 9); g.closePath(); g.fill(); g.restore();
    }
  }

  feature(g, f) {
    g.save(); g.translate(f.x, f.y);
    switch (f.type) {
      case 'boost': {
        g.rotate(f.a);
        const w = f.r * 1.6, h = f.r * 1.1;
        g.fillStyle = 'rgba(0,0,0,0.35)'; rrect(g, -w / 2 + 2, -h / 2 + 3, w, h, 8); g.fill();
        const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); gr.addColorStop(0, '#0a5a32'); gr.addColorStop(1, '#13a85a');
        g.fillStyle = gr; rrect(g, -w / 2, -h / 2, w, h, 8); g.fill();
        g.strokeStyle = '#7dffb6'; g.lineWidth = 2; g.stroke();
        g.fillStyle = '#b8ffd8';
        for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(k * 16 + 9, 0); g.lineTo(k * 16 - 3, -h * 0.32); g.lineTo(k * 16 - 9, -h * 0.32); g.lineTo(k * 16 + 3, 0); g.lineTo(k * 16 - 9, h * 0.32); g.lineTo(k * 16 - 3, h * 0.32); g.closePath(); g.fill(); }
        break;
      }
      case 'oil': {
        const gr = g.createRadialGradient(-5, -5, 2, 0, 0, f.r);
        gr.addColorStop(0, '#2a2a3a'); gr.addColorStop(0.5, '#0c0c12'); gr.addColorStop(1, 'rgba(10,10,16,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, f.r, f.r * 0.75, f.a, 0, 7); g.fill();
        g.strokeStyle = 'rgba(140,80,255,0.35)'; g.lineWidth = 3; g.beginPath(); g.ellipse(-4, -3, f.r * 0.5, f.r * 0.32, f.a, 0, 4); g.stroke();
        g.strokeStyle = 'rgba(60,220,255,0.25)'; g.beginPath(); g.ellipse(3, 2, f.r * 0.62, f.r * 0.4, f.a, 2, 5.5); g.stroke();
        break;
      }
      case 'puddle': {
        const ice = this.sc.groundTex === 'sprinkles';
        const gr = g.createRadialGradient(-6, -6, 2, 0, 0, f.r);
        gr.addColorStop(0, ice ? '#a0602e' : 'rgba(170,210,240,0.8)'); gr.addColorStop(1, ice ? 'rgba(90,40,15,0.1)' : 'rgba(60,110,160,0.15)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, f.r, f.r * 0.7, f.a + 0.4, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2; g.beginPath(); g.ellipse(-6, -5, f.r * 0.4, f.r * 0.15, f.a, 0, 3); g.stroke();
        break;
      }
      case 'ice': {
        const gr = g.createRadialGradient(-8, -8, 2, 0, 0, f.r);
        gr.addColorStop(0, 'rgba(240,252,255,0.95)'); gr.addColorStop(0.7, 'rgba(170,225,255,0.7)'); gr.addColorStop(1, 'rgba(170,225,255,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, f.r, f.r * 0.7, f.a, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.5;
        for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(-f.r * 0.5 + k * 9, -10); g.lineTo(-f.r * 0.3 + k * 11, 12); g.stroke(); }
        break;
      }
      case 'sand': {
        const gr = g.createRadialGradient(0, 0, 2, 0, 0, f.r);
        gr.addColorStop(0, 'rgba(230,200,140,0.95)'); gr.addColorStop(0.7, 'rgba(220,185,120,0.75)'); gr.addColorStop(1, 'rgba(220,185,120,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, f.r, f.r * 0.8, f.a, 0, 7); g.fill();
        break;
      }
    }
    g.restore();
  }

  buildBridge() {
    const t = this.track;
    this.bridge = null;
    let any = false;
    for (let i = 0; i < t.n; i++) if (t.bridge[i]) { any = true; break; }
    if (!any) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < t.n; i++) {
      if (!t.bridge[i]) continue;
      const m = t.hw[i] + t.shoulder + 60;
      x0 = Math.min(x0, t.x[i] - m); y0 = Math.min(y0, t.y[i] - m); x1 = Math.max(x1, t.x[i] + m); y1 = Math.max(y1, t.y[i] + m);
    }
    const s = 1.5, c = canvas((x1 - x0) * s, (y1 - y0) * s), g = c.getContext('2d');
    g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
    const sh = t.shoulder;
    for (const r of this.runs) for (const [a, b] of this.spans(r.i0, r.i1, (i) => t.bridge[i])) {
      // shadow on the ground below and pillars
      g.save(); g.translate(26, 34); g.fillStyle = 'rgba(0,0,0,0.35)'; this.ribbon(g, a, b, (i) => -t.hw[i] - 22, (i) => t.hw[i] + 22); g.fill(); g.restore();
      g.fillStyle = '#6b6f7a'; this.ribbon(g, a, b, (i) => -t.hw[i] - 22, (i) => t.hw[i] + 22); g.fill();
      g.fillStyle = this.pat.road; this.ribbon(g, a, b, (i) => -t.hw[i], (i) => t.hw[i]); g.fill();
      for (const sg of [-1, 1]) {
        g.strokeStyle = '#c9ccd3'; g.lineWidth = 6; this.line(g, a, b, (i) => sg * (t.hw[i] + 16)); g.stroke();
        g.strokeStyle = this.sc.kerb[0]; g.lineWidth = 2; this.line(g, a, b, (i) => sg * (t.hw[i] + 12)); g.stroke();
        g.strokeStyle = this.sc.edge || '#fff'; g.lineWidth = 3; this.line(g, a, b, (i) => sg * (t.hw[i] - 9)); g.stroke();
      }
      if (this.sc.center === 'dash') { g.strokeStyle = '#fff'; g.globalAlpha = 0.55; g.lineWidth = 3; g.setLineDash([26, 30]); this.line(g, a, b, () => 0); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    }
    void sh;
    // the flyover is narrower than road + shoulder: its own walls sit at hw+16
    this.bridge = { c, x0, y0, w: x1 - x0, h: y1 - y0 };
    for (const f of t.features) if (t.bridge[f.i]) { g.save(); this.feature(g, f); g.restore(); }
  }

  buildMinimap() {
    const t = this.track, S = 200, k = S / Math.max(t.width, t.height);
    const c = canvas(t.width * k + 16, t.height * k + 16), g = c.getContext('2d');
    g.translate(8 - t.minX * k, 8 - t.minY * k); g.scale(k, k);
    g.lineJoin = 'round';
    const path = () => { g.beginPath(); for (let i = 0; i <= t.n; i++) g.lineTo(t.x[i % t.n], t.y[i % t.n]); };
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 7 / k; path(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 3.4 / k; path(); g.stroke();
    // flyover drawn on top
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 7 / k;
    for (const [a, b] of this.spans(0, t.n, (i) => t.bridge[i])) { this.line(g, a, b, () => 0); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3.4 / k; this.line(g, a, b, () => 0); g.stroke(); }
    g.fillStyle = '#ff4f6d'; g.beginPath(); g.arc(t.x[0], t.y[0], 5 / k, 0, 7); g.fill();
    return { c, k, ox: 8 - t.minX * k, oy: 8 - t.minY * k };
  }

  tile(lod, tx, ty) {
    const key = lod + ':' + tx + ':' + ty;
    let c = this.tiles.get(key);
    if (c) { this.tiles.delete(key); this.tiles.set(key, c); return c; }
    if (this.budget <= 0) return null;
    this.budget--;
    const px = Math.round(TILE * lod);
    c = canvas(px, px);
    const g = c.getContext('2d');
    const x0 = tx * TILE, y0 = ty * TILE;
    g.setTransform(lod, 0, 0, lod, -x0 * lod, -y0 * lod);
    g.beginPath(); g.rect(x0, y0, TILE, TILE); g.clip();
    this.paintWorld(g, { x0, y0, x1: x0 + TILE, y1: y0 + TILE });
    this.tiles.set(key, c);
    while (this.tiles.size > MAX_TILES) this.tiles.delete(this.tiles.keys().next().value);
    return c;
  }

  // prewarm paints the tiles around a point (during the countdown).
  prewarm(x, y, zoom, n = 12) {
    this.budget = n;
    const lod = this.lodFor(zoom);
    if (!lod) return;
    const span = Math.max(this.w, this.h) / zoom / 2;
    for (let ty = Math.floor((y - span) / TILE); ty <= Math.floor((y + span) / TILE); ty++)
      for (let tx = Math.floor((x - span) / TILE); tx <= Math.floor((x + span) / TILE); tx++) this.tile(lod, tx, ty);
  }

  lodFor(zoom) {
    const px = zoom * this.dpr * (this.quality ? 1 : 0.7);
    if (px <= this.baseScale * 1.25) return 0;
    return px > 1.25 ? 2 : px > 0.62 ? 1 : 0.5;
  }

  carSprite(c) {
    const key = c.color + c.color2 + c.style;
    let s = this.sprites.get(key);
    if (!s) { s = carSprite(c.color, c.color2, c.style, 3); this.sprites.set(key, s); }
    return s;
  }

  // --- per frame --------------------------------------------------------------------

  // draw renders the race. view: {x, y, zoom}; alpha: interpolation.
  draw(race, fx, view, alpha, opts = {}) {
    const g = this.g, t = this.track, dpr = this.dpr;
    this.time += opts.dt || 0;
    const W = this.w, H = this.h, z = view.zoom;
    let sx = 0, sy = 0;
    if (fx.shake > 0.3 && opts.shake !== false) { sx = (Math.random() - 0.5) * fx.shake; sy = (Math.random() - 0.5) * fx.shake; }
    const cx = view.x + sx / z, cy = view.y + sy / z;
    const x0 = cx - W / 2 / z, y0 = cy - H / 2 / z, x1 = cx + W / 2 / z, y1 = cy + H / 2 / z;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = this.sc.ground; g.fillRect(0, 0, this.cv.width, this.cv.height);
    const wt = (k) => g.setTransform(dpr * z * k, 0, 0, dpr * z * k, dpr * (W / 2 - cx * z), dpr * (H / 2 - cy * z));
    wt(1);
    g.imageSmoothingEnabled = true;
    // ground: tiles or the overview
    const lod = this.lodFor(z);
    this.budget = opts.tileBudget ?? 2;
    const bs = this.baseScale;
    if (!lod) {
      g.drawImage(this.base, (x0 - t.minX) * bs, (y0 - t.minY) * bs, (x1 - x0) * bs, (y1 - y0) * bs, x0, y0, x1 - x0, y1 - y0);
    } else {
      for (let ty = Math.floor(y0 / TILE); ty <= Math.floor(y1 / TILE); ty++) {
        for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++) {
          const c = this.tile(lod, tx, ty);
          const X = tx * TILE, Y = ty * TILE;
          if (c) g.drawImage(c, X, Y, TILE + 0.6 / z, TILE + 0.6 / z);
          else g.drawImage(this.base, (X - t.minX) * bs, (Y - t.minY) * bs, TILE * bs, TILE * bs, X, Y, TILE, TILE);
        }
      }
    }
    this.animatedGround(g, { x0, y0, x1, y1 });
    fx.drawMarks(g, this.sc.groundTex === 'snow' ? 'rgba(90,110,140,0.9)' : 'rgba(18,18,22,0.85)');
    fx.draw(g, 'ground');
    // cars below the flyover, the flyover, cars on it
    const cars = race ? race.cars : [];
    const lower = cars.filter((c) => c.layer === 0), upper = cars.filter((c) => c.layer === 1);
    for (const c of lower) this.carShadow(g, c, alpha);
    for (const c of lower) this.car(g, c, alpha, opts);
    if (this.bridge) {
      const b = this.bridge;
      if (b.x0 < x1 && b.x0 + b.w > x0 && b.y0 < y1 && b.y0 + b.h > y0) g.drawImage(b.c, b.x0, b.y0, b.w, b.h);
    }
    for (const c of upper) this.carShadow(g, c, alpha);
    for (const c of upper) this.car(g, c, alpha, opts);
    fx.draw(g, 'air');
    // lighting
    this.lighting(g, cars, alpha, view, { x0, y0, x1, y1 });
    wt(1);
    fx.drawTexts(g, z);
    // player markers
    if (race && opts.markers) for (const c of cars) if (c.human) this.marker(g, c, alpha, z, opts.markers);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawWeather(g, opts.dt || 0, view);
    if (this.light.tint) { g.fillStyle = this.light.tint; g.fillRect(0, 0, W, H); }
    if (this.light.vignette) {
      const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${this.light.vignette})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
  }

  // things on the ground that move: water shimmer, lava pulse, boost pad glow
  animatedGround(g, r) {
    const t = this.track, tm = this.time;
    for (const f of t.features) {
      if (f.type !== 'boost' || f.x + 80 < r.x0 || f.x - 80 > r.x1 || f.y + 80 < r.y0 || f.y - 80 > r.y1) continue;
      g.save(); g.translate(f.x, f.y); g.rotate(f.a);
      g.globalCompositeOperation = 'lighter';
      const k = (tm * 2.5) % 1;
      for (let j = 0; j < 3; j++) {
        const p = ((k + j / 3) % 1) * f.r * 1.6 - f.r * 0.8;
        g.fillStyle = `rgba(80,255,160,${0.35 * (1 - Math.abs(p) / (f.r * 0.8))})`;
        g.fillRect(p - 4, -f.r * 0.5, 8, f.r);
      }
      g.restore();
    }
    if (this.sc.hazard === 'lava' || this.sc.hazard === 'water') {
      const lava = this.sc.hazard === 'lava';
      g.globalCompositeOperation = lava ? 'lighter' : 'source-over';
      const n = t.n;
      for (let i = 0; i < n; i += 4) {
        if (!t.drop[i]) continue;
        for (const side of [1, 2]) {
          if (!(t.drop[i] & side) || t.bridge[i]) continue;
          const sg = side === 2 ? 1 : -1;
          const ph = Math.sin(tm * (lava ? 1.7 : 2.4) + i * 0.37);
          const o = sg * (t.hw[i] + 40 + ph * 14);
          const x = t.x[i] + t.nx[i] * o, y = t.y[i] + t.ny[i] * o;
          if (x < r.x0 - 40 || x > r.x1 + 40 || y < r.y0 - 40 || y > r.y1 + 40) continue;
          g.fillStyle = lava ? `rgba(255,${150 + ph * 60 | 0},40,${0.25 + 0.2 * ph})` : `rgba(255,255,255,${0.18 + 0.12 * ph})`;
          g.beginPath(); g.ellipse(x, y, lava ? 20 : 14, lava ? 12 : 3, Math.atan2(t.ty[i], t.tx[i]), 0, 7); g.fill();
        }
      }
      g.globalCompositeOperation = 'source-over';
    }
  }

  pose(c, alpha) {
    const x = c.prevX + (c.x - c.prevX) * alpha, y = c.prevY + (c.y - c.prevY) * alpha;
    let da = c.a - c.prevA; da = Math.atan2(Math.sin(da), Math.cos(da));
    const z = c.prevZ + (c.z - c.prevZ) * alpha;
    return { x, y, a: c.prevA + da * alpha, z };
  }

  carShadow(g, c, alpha) {
    const p = this.pose(c, alpha), s = this.carSprite(c);
    let k = 1, a = 0.55;
    if (c.fall > 0) { k = Math.max(0.05, c.fall / 1.1); a *= k; }
    g.save(); g.globalAlpha = a;
    g.translate(p.x + 3 + p.z * 0.55, p.y + 4 + p.z * 0.7); g.rotate(p.a); g.scale(k, k);
    g.drawImage(s.shadow, -s.w / 2, -s.h / 2, s.w, s.h);
    g.restore();
  }

  car(g, c, alpha, opts) {
    const p = this.pose(c, alpha), s = this.carSprite(c);
    let k = 1 + p.z * 0.0035;
    g.save();
    if (c.fall > 0) { const f = Math.max(0, c.fall / 1.1); k *= 0.2 + 0.8 * f; g.globalAlpha = Math.min(1, f * 1.5); }
    if (c.ghost > 0 && Math.floor(c.ghost * 10) % 2) g.globalAlpha = 0.45;
    g.translate(p.x, p.y); g.rotate(p.a); g.scale(k, k);
    // front wheels, steered
    const steer = (c.ctl.steer || 0) * 0.45;
    const fw = c.style === 1 ? [10.5, 9, 7, 4.5] : c.style === 2 ? [10, 9.2, 9, 5.2] : [10, 8.4, 7.5, 4];
    g.fillStyle = '#111';
    for (const sg of [-1, 1]) { g.save(); g.translate(fw[0], sg * fw[1]); g.rotate(steer); g.fillRect(-fw[2] / 2, -fw[3] / 2, fw[2], fw[3]); g.restore(); }
    g.drawImage(s.body, -s.w / 2, -s.h / 2, s.w, s.h);
    // brake lights, nitro glow
    g.globalCompositeOperation = 'lighter';
    if (c.ctl.brake > 0 && c.fwd > 20) {
      g.fillStyle = 'rgba(255,40,40,0.55)';
      for (const sg of [-1, 1]) { g.beginPath(); g.arc(-17, sg * 6, 4.5, 0, 7); g.fill(); }
    }
    if (c.boostT > 0) {
      const f = 0.6 + Math.random() * 0.4;
      const gr = g.createRadialGradient(-20, 0, 0, -20, 0, 18 * f);
      gr.addColorStop(0, 'rgba(255,255,220,0.9)'); gr.addColorStop(0.4, 'rgba(80,180,255,0.6)'); gr.addColorStop(1, 'rgba(40,80,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(-20, 0, 18 * f, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.restore();
    void opts;
  }

  marker(g, c, alpha, z, labels) {
    const p = this.pose(c, alpha), sz = 1 / Math.max(0.55, z);
    const y = p.y - p.z - 28 * sz;
    g.save(); g.translate(p.x, y); g.scale(sz, sz);
    g.fillStyle = c.color; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 8); g.lineTo(-7, -2); g.lineTo(7, -2); g.closePath(); g.fill(); g.stroke();
    if (labels === 'names') {
      g.font = '700 11px Orbitron, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.lineWidth = 3; g.strokeText('P' + (c.player + 1), 0, -4); g.fillStyle = '#fff'; g.fillText('P' + (c.player + 1), 0, -4);
    }
    g.restore();
  }

  lighting(g, cars, alpha, view, r) {
    const L = this.light;
    if (!L.dark) return;
    const lc = this.lightCv, lg = lc.getContext('2d'), ls = this.lightScale, z = view.zoom;
    const W = this.w, H = this.h;
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, lc.width, lc.height);
    lg.fillStyle = L.ambient; lg.globalAlpha = L.dark; lg.fillRect(0, 0, lc.width, lc.height); lg.globalAlpha = 1;
    lg.setTransform(ls * z, 0, 0, ls * z, ls * (W / 2 - view.x * z), ls * (H / 2 - view.y * z));
    lg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, rad, a) => {
      if (x + rad < r.x0 || x - rad > r.x1 || y + rad < r.y0 || y - rad > r.y1) return;
      const gr = lg.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = gr; lg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    for (const l of this.lights) hole(l.x, l.y, l.r, l.a);
    const heads = [];
    for (const c of cars) {
      if (c.fall > 0) continue;
      const p = this.pose(c, alpha), ca = Math.cos(p.a), sa = Math.sin(p.a);
      hole(p.x, p.y, 60, 0.7);
      // headlight cone
      const hx = p.x + ca * 16, hy = p.y + sa * 16;
      heads.push([hx, hy, p.a]);
      lg.save(); lg.translate(hx, hy); lg.rotate(p.a);
      const gr = lg.createRadialGradient(0, 0, 0, 0, 0, 230);
      gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = gr; lg.beginPath(); lg.moveTo(0, -6); lg.lineTo(230, -95); lg.lineTo(230, 95); lg.lineTo(0, 6); lg.closePath(); lg.fill();
      lg.restore();
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(lc, 0, 0, this.cv.width, this.cv.height);
    g.restore();
    // coloured glow on top
    g.globalCompositeOperation = 'lighter';
    for (const l of this.lights) {
      if (l.x + l.r < r.x0 || l.x - l.r > r.x1 || l.y + l.r < r.y0 || l.y - l.r > r.y1) continue;
      const gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r * 0.6);
      gr.addColorStop(0, rgba(l.color, 0.22 * L.dark)); gr.addColorStop(1, rgba(l.color, 0));
      g.fillStyle = gr; g.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    for (const [hx, hy, a] of heads) {
      g.save(); g.translate(hx, hy); g.rotate(a);
      const gr = g.createLinearGradient(0, 0, 200, 0);
      gr.addColorStop(0, `rgba(255,240,190,${0.22 * L.dark})`); gr.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, -5); g.lineTo(200, -80); g.lineTo(200, 80); g.lineTo(0, 5); g.closePath(); g.fill();
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
  }

  // Weather is drawn in screen space; flakes drift with the camera so it
  // feels attached to the world.
  drawWeather(g, dt, view) {
    const kind = this.weatherKind;
    if (!kind) return;
    const W = this.w, H = this.h;
    const want = Math.round((kind === 'rain' ? 220 : kind === 'stars' ? 0 : 90) * (this.quality ? 1 : 0.4) * Math.min(1.6, (W * H) / (1280 * 720)));
    const r = Math.random;
    while (this.weather.length < want) this.weather.push({ x: r() * W, y: r() * H, z: 0.5 + r() * 0.8, p: r() * 7, c: r() });
    if (this.weather.length > want) this.weather.length = want;
    const mvx = this.lastView ? (view.x - this.lastView.x) * view.zoom : 0, mvy = this.lastView ? (view.y - this.lastView.y) * view.zoom : 0;
    this.lastView = { x: view.x, y: view.y };
    const conf = ['#ff3b6b', '#ffe14d', '#3bd1ff', '#7ee06a', '#ffffff', '#b07bff'];
    for (const f of this.weather) {
      f.x -= mvx * f.z; f.y -= mvy * f.z; f.p += dt;
      switch (kind) {
        case 'rain': f.x -= 120 * dt * f.z; f.y += 900 * dt * f.z; break;
        case 'snow': f.x += Math.sin(f.p * 1.3) * 30 * dt; f.y += 60 * dt * f.z; break;
        case 'dust': f.x += 140 * dt * f.z; f.y += Math.sin(f.p) * 10 * dt; break;
        case 'embers': f.y -= 50 * dt * f.z; f.x += Math.sin(f.p * 2) * 20 * dt; break;
        case 'leaves': case 'petals': case 'confetti': f.x += (40 + Math.sin(f.p) * 30) * dt * f.z; f.y += 50 * dt * f.z; break;
        case 'sparkles': break;
      }
      if (f.x < -20) f.x += W + 40; else if (f.x > W + 20) f.x -= W + 40;
      if (f.y < -20) f.y += H + 40; else if (f.y > H + 20) f.y -= H + 40;
    }
    g.save();
    switch (kind) {
      case 'rain':
        g.strokeStyle = 'rgba(190,210,255,0.35)'; g.lineWidth = 1.2; g.beginPath();
        for (const f of this.weather) { g.moveTo(f.x, f.y); g.lineTo(f.x + 3 * f.z, f.y - 16 * f.z); }
        g.stroke();
        break;
      case 'snow':
        g.fillStyle = 'rgba(255,255,255,0.85)';
        for (const f of this.weather) { g.beginPath(); g.arc(f.x, f.y, 1.2 + f.z * 1.8, 0, 7); g.fill(); }
        break;
      case 'dust':
        g.fillStyle = 'rgba(255,230,180,0.25)';
        for (const f of this.weather) { g.beginPath(); g.arc(f.x, f.y, 1 + f.z * 2.5, 0, 7); g.fill(); }
        break;
      case 'embers':
        g.globalCompositeOperation = 'lighter';
        for (const f of this.weather) { g.fillStyle = `rgba(255,${120 + f.c * 100 | 0},40,${0.4 + 0.4 * Math.sin(f.p * 4)})`; g.beginPath(); g.arc(f.x, f.y, 1 + f.z * 1.5, 0, 7); g.fill(); }
        break;
      case 'sparkles':
        g.globalCompositeOperation = 'lighter';
        for (const f of this.weather) { const a = Math.max(0, Math.sin(f.p * 2.5)); g.fillStyle = `rgba(255,255,255,${0.6 * a})`; g.fillRect(f.x - 3 * a, f.y - 0.5, 6 * a, 1); g.fillRect(f.x - 0.5, f.y - 3 * a, 1, 6 * a); }
        break;
      default: { // leaves, petals, confetti
        const cols = kind === 'leaves' ? ['#e8742a', '#f2a03c', '#c9472a', '#f7c548'] : kind === 'petals' ? ['#ffffff', '#ffd1e8', '#fff5b0'] : conf;
        for (const f of this.weather) {
          g.save(); g.translate(f.x, f.y); g.rotate(f.p * 2 * f.z); g.scale(1, Math.cos(f.p * 3));
          g.fillStyle = cols[Math.floor(f.c * cols.length)]; g.globalAlpha = kind === 'confetti' ? 0.8 : 0.7;
          g.fillRect(-3 * f.z, -1.6 * f.z, 6 * f.z, 3.2 * f.z); g.restore();
        }
      }
    }
    g.restore();
  }
}

// Camera: follows one or more cars (zooming out to keep them all in
// view), or shows the whole track.
export class Camera {
  constructor() { this.x = 0; this.y = 0; this.zoom = 1; this.init = false; }

  baseZoom(w, h) {
    // Show about 900 world pixels across the smaller screen dimension,
    // a bit more on small phones so the road ahead is visible.
    const m = Math.min(w, h);
    return Math.max(0.42, Math.min(1.6, m / (m < 500 ? 540 : 860)));
  }

  update(dt, cars, track, w, h, mode = 'follow', alpha = 1) {
    let tx, ty, tz;
    const base = this.baseZoom(w, h);
    if (mode === 'overview' || !cars.length) {
      tx = (track.minX + track.maxX) / 2; ty = (track.minY + track.maxY) / 2;
      tz = Math.min(w / (track.width - 500), h / (track.height - 500));
    } else {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const c of cars) {
        const x = c.prevX + (c.x - c.prevX) * alpha, y = c.prevY + (c.y - c.prevY) * alpha;
        const la = cars.length === 1 ? 0.45 : 0.25;
        const lx = x + c.vx * la, ly = y + c.vy * la;
        x0 = Math.min(x0, x, lx); y0 = Math.min(y0, y, ly); x1 = Math.max(x1, x, lx); y1 = Math.max(y1, y, ly);
      }
      tx = (x0 + x1) / 2; ty = (y0 + y1) / 2;
      const pad = 260;
      tz = Math.min(base, w / (x1 - x0 + pad * 2), h / (y1 - y0 + pad * 2));
      if (cars.length === 1) {
        const sp = Math.hypot(cars[0].vx, cars[0].vy);
        tz = base * (1 - Math.min(0.18, sp / 4000));
      }
      tz = Math.max(base * 0.42, tz);
    }
    if (!this.init) { this.x = tx; this.y = ty; this.zoom = tz; this.init = true; }
    const k = 1 - Math.exp(-dt * 5), kz = 1 - Math.exp(-dt * 2.2);
    this.x += (tx - this.x) * k; this.y += (ty - this.y) * k; this.zoom += (tz - this.zoom) * kz;
    this.minZoom = base * 0.42;
    return this;
  }

  // visible reports whether a point is on screen (with a margin).
  visible(x, y, w, h, margin = 0) {
    const hw = w / 2 / this.zoom - margin, hh = h / 2 / this.zoom - margin;
    return Math.abs(x - this.x) < hw && Math.abs(y - this.y) < hh;
  }
}
