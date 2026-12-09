// Track geometry: builds a closed circuit from a "turtle" description
// (straights and arcs), samples it every few pixels and answers the
// questions physics, AI and rendering ask: where is the nearest piece of
// road, how far off the centre line is a point, what surface is under it,
// where is the racing line and how fast can it be taken.
//
// Coordinates are screen-like: x grows right, y grows down, angles are
// clockwise. The normal of a sample points to the right of the driving
// direction.
import { rng } from './rng.js';

export const DS = 8; // distance between samples in world pixels

// Segment opcodes of a track description:
//   ['S', length, opts]          straight ('?' = solved to close the loop)
//   ['R', degrees, radius, opts] right (clockwise) turn
//   ['L', degrees, radius, opts] left turn
// opts: { w: road width, bridge: true, ramp: true, drop: 'L'|'R'|'B' }
export function trace(segs) {
  // First pass: directions and the closing straights.
  let h = 0, x = 0, y = 0;
  const unknown = [];
  for (const sg of segs) {
    if (sg[0] === 'S') {
      if (sg[1] === '?') unknown.push({ seg: sg, h });
      else { x += Math.cos(h) * sg[1]; y += Math.sin(h) * sg[1]; }
    } else {
      const sign = sg[0] === 'R' ? 1 : -1;
      const a = (sg[1] * Math.PI) / 180 * sign, r = sg[2];
      // chord of the arc
      const cx = x - Math.sin(h) * r * sign, cy = y + Math.cos(h) * r * sign;
      const h2 = h + a;
      x = cx + Math.sin(h2) * r * sign; y = cy - Math.cos(h2) * r * sign;
      h = h2;
    }
  }
  const turn = Math.round((h * 180) / Math.PI);
  const solved = [];
  if (unknown.length === 2) {
    const [u, v] = unknown;
    const ax = Math.cos(u.h), ay = Math.sin(u.h), bx = Math.cos(v.h), by = Math.sin(v.h);
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) throw new Error('closing straights are parallel');
    // L1*a + L2*b = -(x, y)
    const l1 = (-x * by + y * bx) / det, l2 = (-ax * y + ay * x) / det;
    solved.push(l1, l2);
  } else if (unknown.length !== 0) throw new Error('need 0 or 2 closing straights');
  return { turn, solved, gap: Math.hypot(x, y) };
}

// polySegs turns a rounded polygon, [[x, y, r], ...] in units of `unit`
// pixels, into turtle segments: straights between the corners and arcs of
// radius r at every corner. The loop always closes.
export function polySegs(poly, unit = 100) {
  const P = poly.map(([x, y, r, o]) => ({ x: x * unit, y: y * unit, r: (r || 2.5) * unit, o }));
  const n = P.length, segs = [], tan = [], turn = [];
  for (let k = 0; k < n; k++) {
    const a = P[(k - 1 + n) % n], b = P[k], c = P[(k + 1) % n];
    const h1 = Math.atan2(b.y - a.y, b.x - a.x), h2 = Math.atan2(c.y - b.y, c.x - b.x);
    let d = h2 - h1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    turn[k] = d;
    tan[k] = b.r * Math.tan(Math.abs(d) / 2);
  }
  for (let k = 0; k < n; k++) {
    const b = P[k], c = P[(k + 1) % n], k2 = (k + 1) % n;
    const L = Math.hypot(c.x - b.x, c.y - b.y) - tan[k] - tan[k2];
    if (L < 0) throw new Error(`edge ${k} too short for its corners (${L.toFixed(0)})`);
    segs.push(['S', L, b.o]);
    const deg = (Math.abs(turn[k2]) * 180) / Math.PI;
    if (deg > 0.01) segs.push([turn[k2] > 0 ? 'R' : 'L', deg, c.r, c.o]);
  }
  const h0 = Math.atan2(P[1].y - P[0].y, P[1].x - P[0].x);
  const start = { x: P[0].x + Math.cos(h0) * tan[0], y: P[0].y + Math.sin(h0) * tan[0] };
  return { segs, heading: h0, start };
}

// sample turns a description into points every DS pixels.
function sample(def) {
  if (def.poly && !def.segs) {
    const ps = polySegs(def.poly, def.unit);
    def.segs = ps.segs; def.heading = ps.heading; def.origin = ps.start;
  }
  const segs = def.segs;
  const { solved } = trace(segs);
  let k = 0;
  const lens = segs.map((sg) => (sg[0] === 'S' && sg[1] === '?' ? solved[k++] : null));
  const out = [];
  let h = def.heading || 0, x = def.origin ? def.origin.x : 0, y = def.origin ? def.origin.y : 0;
  const baseW = def.width;
  segs.forEach((sg, si) => {
    const opts = (sg[0] === 'S' ? sg[2] : sg[3]) || {};
    const w = opts.w || baseW;
    if (sg[0] === 'S') {
      const L = lens[si] ?? sg[1];
      if (L < 0) throw new Error(`${def.id}: closing straight ${si} is negative (${L.toFixed(0)})`);
      const n = Math.max(1, Math.round(L / DS));
      for (let j = 0; j < n; j++) {
        const d = (L * j) / n;
        out.push({ x: x + Math.cos(h) * d, y: y + Math.sin(h) * d, w, o: opts, seg: si });
      }
      x += Math.cos(h) * L; y += Math.sin(h) * L;
    } else {
      const sign = sg[0] === 'R' ? 1 : -1;
      const a = (sg[1] * Math.PI) / 180, r = sg[2];
      const cx = x - Math.sin(h) * r * sign, cy = y + Math.cos(h) * r * sign;
      const n = Math.max(1, Math.round((a * r) / DS));
      for (let j = 0; j < n; j++) {
        const hh = h + (a * sign * j) / n;
        out.push({ x: cx + Math.sin(hh) * r * sign, y: cy - Math.cos(hh) * r * sign, w, o: opts, seg: si });
      }
      h += a * sign;
      x = cx + Math.sin(h) * r * sign; y = cy - Math.cos(h) * r * sign;
    }
  });
  // Put the start line in the middle of the first straight.
  const first = out.filter((p) => p.seg === 0).length;
  const shift = Math.floor(first * (def.start ?? 0.5));
  if (shift > 0) out.push(...out.splice(0, shift));
  // Rotate the whole track by def.rotate degrees (layout on screen).
  if (def.rotate) {
    const c = Math.cos((def.rotate * Math.PI) / 180), s = Math.sin((def.rotate * Math.PI) / 180);
    for (const p of out) { const px = p.x, py = p.y; p.x = px * c - py * s; p.y = px * s + py * c; }
  }
  return out;
}

function smoothArr(a, passes, closed = true) {
  const n = a.length;
  let cur = Float64Array.from(a);
  for (let p = 0; p < passes; p++) {
    const nx = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const l = closed ? cur[(i - 1 + n) % n] : cur[Math.max(0, i - 1)];
      const r = closed ? cur[(i + 1) % n] : cur[Math.min(n - 1, i + 1)];
      nx[i] = (l + 2 * cur[i] + r) / 4;
    }
    cur = nx;
  }
  return cur;
}

const DROP = { L: 1, R: 2, B: 3 };

export class Track {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.shoulder = def.shoulder ?? 56;
    const raw = sample(def);
    const n = raw.length;
    this.n = n;
    // Smooth the centre line a little: arcs meeting straights then have
    // continuous curvature, which looks and drives better.
    const xs = smoothArr(raw.map((p) => p.x), 6);
    const ys = smoothArr(raw.map((p) => p.y), 6);
    const ws = smoothArr(raw.map((p) => p.w), 12);
    this.x = xs; this.y = ys;
    this.hw = ws.map((w) => w / 2);
    this.tx = new Float64Array(n); this.ty = new Float64Array(n);
    this.nx = new Float64Array(n); this.ny = new Float64Array(n);
    this.s = new Float64Array(n + 1);
    this.bridge = new Uint8Array(n);
    this.drop = new Uint8Array(n);
    this.ramp = new Uint8Array(n);
    this.gap = new Uint8Array(n);
    this.seg = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n, b = (i + 1) % n;
      let dx = xs[b] - xs[a], dy = ys[b] - ys[a];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      this.tx[i] = dx; this.ty[i] = dy;
      this.nx[i] = -dy; this.ny[i] = dx;
      const o = raw[i].o;
      this.bridge[i] = o.bridge ? 1 : 0;
      this.drop[i] = DROP[o.drop] || 0;
      this.ramp[i] = o.ramp ? 1 : 0;
      this.seg[i] = raw[i].seg;
      this.s[i + 1] = this.s[i] + Math.hypot(xs[b] - xs[i], ys[b] - ys[i]);
    }
    this.length = this.s[n];
    // Ranges given as fractions of the lap: def.bridges [[f0, f1]],
    // def.ramps [f], def.drops [[f0, f1, 'L'|'R'|'B']].
    this.length0 = n * DS;
    const span = (f0, f1, fn) => {
      const a = Math.round(f0 * n), b = Math.round(f1 * n);
      for (let k = a; k <= b; k++) fn(((k % n) + n) % n);
    };
    for (const [f0, f1] of def.bridges || []) span(f0, f1, (i) => { this.bridge[i] = 1; });
    // A ramp is [fraction] or [fraction, gap]: a gap of `gap` pixels in
    // the road right after it, to be jumped.
    for (const r of def.ramps || []) {
      const [f, gap] = Array.isArray(r) ? r : [r, 0];
      const rl = 36 / this.length0;
      span(f, f + rl, (i) => { this.ramp[i] = 1; });
      if (gap) {
        span(f + rl + 4 / this.length0, f + rl + gap / this.length0, (i) => { this.gap[i] = 1; this.drop[i] = 3; });
        span(f - 0.01, f + rl + (gap + 60) / this.length0, (i) => { this.drop[i] = 3; });
      }
    }
    for (const [f0, f1, side] of def.drops || []) span(f0, f1, (i) => { this.drop[i] = DROP[side] || 3; });
    // Gaps: the road itself is missing (jump it from the ramp before).
    for (const [f0, f1] of def.gaps || []) span(f0, f1, (i) => { this.gap[i] = 1; this.drop[i] = 3; });
    // Ramps: only the first sample of a ramp run launches.
    this.rampStart = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (this.ramp[i] && !this.ramp[(i - 1 + n) % n]) this.rampStart[i] = 1;
    this.curv = this.curvature(xs, ys, 3);
    this.bounds();
    this.buildGrid();
    this.buildRacingLine();
    this.features = this.placeFeatures(def.features || []);
  }

  // The start line is sample 0 and cars drive towards increasing indices.
  wrap(i) { const n = this.n; return ((i % n) + n) % n; }

  curvature(xs, ys, k) {
    const n = this.n, c = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.wrap(i - k), b = this.wrap(i + k);
      const ax = xs[i] - xs[a], ay = ys[i] - ys[a], bx = xs[b] - xs[i], by = ys[b] - ys[i];
      const cross = ax * by - ay * bx;
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by), lc = Math.hypot(xs[b] - xs[a], ys[b] - ys[a]);
      c[i] = (2 * cross) / (la * lb * lc || 1); // signed, >0 = turning right
    }
    return smoothArr(c, 4);
  }

  bounds() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < this.n; i++) {
      const m = this.hw[i] + this.shoulder + 40;
      x0 = Math.min(x0, this.x[i] - m); y0 = Math.min(y0, this.y[i] - m);
      x1 = Math.max(x1, this.x[i] + m); y1 = Math.max(y1, this.y[i] + m);
    }
    const pad = 420;
    this.minX = Math.floor(x0 - pad); this.minY = Math.floor(y0 - pad);
    this.maxX = Math.ceil(x1 + pad); this.maxY = Math.ceil(y1 + pad);
    this.width = this.maxX - this.minX; this.height = this.maxY - this.minY;
  }

  // Spatial hash of the samples, for "distance to any road" queries.
  buildGrid() {
    const C = 96;
    this.cell = C;
    this.gw = Math.ceil(this.width / C) + 1;
    this.gh = Math.ceil(this.height / C) + 1;
    this.grid = new Map();
    for (let i = 0; i < this.n; i++) {
      const k = this.key(this.x[i], this.y[i]);
      let l = this.grid.get(k);
      if (!l) this.grid.set(k, (l = []));
      l.push(i);
    }
  }

  key(x, y) {
    return Math.floor((y - this.minY) / this.cell) * this.gw + Math.floor((x - this.minX) / this.cell);
  }

  // nearestAny returns the closest sample to (x, y) anywhere on the track
  // within `radius` (or -1), and its distance.
  nearestAny(x, y, radius = 400) {
    const C = this.cell, r = Math.ceil(radius / C);
    const cx = Math.floor((x - this.minX) / C), cy = Math.floor((y - this.minY) / C);
    let best = -1, bd = radius * radius;
    for (let gy = cy - r; gy <= cy + r; gy++) {
      if (gy < 0 || gy >= this.gh) continue;
      for (let gx = cx - r; gx <= cx + r; gx++) {
        if (gx < 0 || gx >= this.gw) continue;
        const l = this.grid.get(gy * this.gw + gx);
        if (!l) continue;
        for (const i of l) {
          const d = (this.x[i] - x) ** 2 + (this.y[i] - y) ** 2;
          if (d < bd) { bd = d; best = i; }
        }
      }
    }
    return { i: best, d: Math.sqrt(bd) };
  }

  // edgeDist is how far (x, y) is from the edge of the nearest road
  // (negative on the road). Used to keep scenery off the track.
  edgeDist(x, y, radius = 600) {
    const { i, d } = this.nearestAny(x, y, radius);
    if (i < 0) return radius;
    return d - this.hw[i];
  }

  // locate finds the closest point of the centre line near sample `hint`
  // (searching `win` samples both ways) and returns the segment index, the
  // fraction along it, the signed lateral offset (positive = right of the
  // driving direction) and the distance along the track.
  locate(x, y, hint, win = 24, out = {}) {
    const n = this.n;
    let best = hint, bt = 0, bd = Infinity;
    for (let k = -win; k <= win; k++) {
      const i = (((hint + k) % n) + n) % n, j = i + 1 === n ? 0 : i + 1;
      const ax = this.x[i], ay = this.y[i];
      const sx = this.x[j] - ax, sy = this.y[j] - ay;
      const l2 = sx * sx + sy * sy || 1;
      let t = ((x - ax) * sx + (y - ay) * sy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + sx * t, py = ay + sy * t;
      const d = (x - px) ** 2 + (y - py) ** 2;
      if (d < bd) { bd = d; best = i; bt = t; }
    }
    const i = best, j = i + 1 === n ? 0 : i + 1;
    const nx = this.nx[i] + (this.nx[j] - this.nx[i]) * bt, ny = this.ny[i] + (this.ny[j] - this.ny[i]) * bt;
    const px = this.x[i] + (this.x[j] - this.x[i]) * bt, py = this.y[i] + (this.y[j] - this.y[i]) * bt;
    out.i = i;
    out.t = bt;
    out.lat = (x - px) * nx + (y - py) * ny;
    out.hw = this.hw[i] + (this.hw[j] - this.hw[i]) * bt;
    out.nx = nx; out.ny = ny;
    out.s = this.s[i] + (this.s[i + 1] - this.s[i]) * bt;
    return out;
  }

  // pointAt returns a point at sample i, `lat` pixels right of the centre.
  pointAt(i, lat = 0) {
    i = this.wrap(i);
    return { x: this.x[i] + this.nx[i] * lat, y: this.y[i] + this.ny[i] * lat };
  }

  angleAt(i) { i = this.wrap(Math.round(i)); return Math.atan2(this.ty[i], this.tx[i]); }

  // Racing line: lateral offsets that minimise curvature inside the road,
  // then the fastest speed at every sample for a given grip, with braking
  // zones computed backwards from the corners.
  buildRacingLine() {
    const n = this.n, off = new Float64Array(n);
    const lim = (i) => Math.max(0, this.hw[i] - 22);
    for (let it = 0; it < 360; it++) {
      for (let i = 0; i < n; i++) {
        const a = this.wrap(i - 4), b = this.wrap(i + 4);
        const ax = this.x[a] + this.nx[a] * off[a], ay = this.y[a] + this.ny[a] * off[a];
        const bx = this.x[b] + this.nx[b] * off[b], by = this.y[b] + this.ny[b] * off[b];
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        const px = this.x[i] + this.nx[i] * off[i], py = this.y[i] + this.ny[i] * off[i];
        let o = off[i] + 0.55 * ((mx - px) * this.nx[i] + (my - py) * this.ny[i]);
        if (this.bridge[i] || this.ramp[i] || this.gap[i]) o *= 0.3; // stay central on bridges, ramps and gaps
        const L = this.drop[i] ? lim(i) - 18 : lim(i);
        off[i] = Math.max(-L, Math.min(L, o));
      }
    }
    this.lineOff = smoothArr(off, 3);
    this.lx = new Float64Array(n); this.ly = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      this.lx[i] = this.x[i] + this.nx[i] * this.lineOff[i];
      this.ly[i] = this.y[i] + this.ny[i] * this.lineOff[i];
    }
    this.lineCurv = this.curvature(this.lx, this.ly, 4);
  }

  // speedProfile returns the target speed at every sample for a car with
  // top speed vmax, lateral grip latAcc and braking deceleration brake.
  speedProfile(vmax, latAcc, brake) {
    const n = this.n, v = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.abs(this.lineCurv[i]);
      v[i] = Math.min(vmax, k > 1e-5 ? Math.sqrt(latAcc / k) : vmax);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const j = (i + 1) % n;
        const ds = this.s[i + 1] - this.s[i];
        v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * brake * ds));
      }
    }
    return v;
  }

  // Features: oil slicks, boost pads, puddles, ice and sand patches,
  // placed by track fraction and lateral offset (fraction of half width).
  placeFeatures(list) {
    return list.map((f) => {
      const i = this.wrap(Math.round(f.at * this.n));
      const lat = (f.lat || 0) * this.hw[i];
      const p = this.pointAt(i, lat);
      return { type: f.type, i, lat, x: p.x, y: p.y, r: f.r || (f.type === 'boost' ? 34 : 38), a: this.angleAt(i) };
    });
  }

  // Start grid: two staggered columns behind the start line.
  gridSlot(k) {
    const row = Math.floor(k / 2), col = k % 2;
    const i = this.wrap(-6 - row * 6 - col * 3);
    const lat = (col === 0 ? -0.45 : 0.45) * this.hw[i];
    const p = this.pointAt(i, lat);
    return { x: p.x, y: p.y, a: this.angleAt(i), i };
  }

  // Checks used by the tests: the road must not touch itself except where
  // a bridge crosses it.
  selfCheck(minGap = 30) {
    const n = this.n, problems = [];
    const reach = (i) => this.hw[i] + this.shoulder;
    for (let i = 0; i < n; i += 2) {
      for (let j = i + 2; j < n; j += 2) {
        const along = Math.min(Math.abs(this.s[j] - this.s[i]), this.length - Math.abs(this.s[j] - this.s[i]));
        const need = reach(i) + reach(j) + minGap;
        if (along < need * 1.6) continue;
        if (this.bridge[i] || this.bridge[j]) continue;
        const d = Math.hypot(this.x[i] - this.x[j], this.y[i] - this.y[j]);
        if (d < need) problems.push({ i, j, d: Math.round(d), need: Math.round(need) });
      }
    }
    return problems;
  }
}

// scatter places scenery around the track: candidates from a seeded
// generator, kept when they are far enough from the road and from each
// other. kinds: [{ type, weight, r: [min, max], near: [d0, d1] }]
export function scatter(track, seed, count, kinds) {
  const r = rng(seed);
  const total = kinds.reduce((a, k) => a + (k.weight || 1), 0);
  const out = [];
  const tries = count * 14;
  for (let t = 0; t < tries && out.length < count; t++) {
    let w = r() * total, kind = kinds[0];
    for (const k of kinds) { w -= k.weight || 1; if (w <= 0) { kind = k; break; } }
    const x = track.minX + r() * track.width, y = track.minY + r() * track.height;
    const size = kind.r[0] + r() * (kind.r[1] - kind.r[0]);
    const near = kind.near || [track.shoulder + 30, 5000];
    const e = track.edgeDist(x, y, near[1] + size + 50);
    if (e < near[0] + size || e > near[1] + size) continue;
    let ok = true;
    for (const o of out) {
      const min = (o.size + size) * (kind.overlap ?? 0.85);
      if ((o.x - x) ** 2 + (o.y - y) ** 2 < min * min) { ok = false; break; }
    }
    if (!ok) continue;
    out.push({ type: kind.type, x, y, size, rot: r() * Math.PI * 2, seed: Math.floor(r() * 1e9), v: r() });
  }
  return out;
}
