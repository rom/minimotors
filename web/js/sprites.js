// Everything drawn once and reused: ground and road textures, the
// scenery painters and the car sprites. All art is drawn in code.
import { rng } from './rng.js';
import { N_ } from './i18n.js';

export function canvas(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' && !globalThis.document
    ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

// --- colour helpers ------------------------------------------------------------

export function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shade(hex, f) { // f > 0 lighter, f < 0 darker
  const [r, g, b] = hexRgb(hex);
  const t = f < 0 ? 0 : 255, p = Math.abs(f);
  return `rgb(${Math.round(r + (t - r) * p)},${Math.round(g + (t - g) * p)},${Math.round(b + (t - b) * p)})`;
}

export function rgba(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// --- textures ----------------------------------------------------------------------

const TEX = 256;

// wrap draws fn at the 9 wrapped positions so the texture tiles seamlessly.
function wrapDraw(fn, x, y, m = 40) {
  for (const dx of [-TEX, 0, TEX]) for (const dy of [-TEX, 0, TEX]) {
    const X = x + dx, Y = y + dy;
    if (X > -m && X < TEX + m && Y > -m && Y < TEX + m) fn(X, Y);
  }
}

export function texture(kind, base, alt, seed = 1) {
  const c = canvas(TEX, TEX), g = c.getContext('2d'), r = rng(seed * 977 + kind.length);
  g.fillStyle = base; g.fillRect(0, 0, TEX, TEX);
  const dots = (n, size, cols, alpha) => {
    for (let i = 0; i < n; i++) {
      const x = r() * TEX, y = r() * TEX, s = size * (0.5 + r());
      g.globalAlpha = alpha * (0.4 + r() * 0.6);
      g.fillStyle = cols[r.int(cols.length)];
      wrapDraw((X, Y) => { g.beginPath(); g.arc(X, Y, s, 0, 7); g.fill(); }, x, y, 8);
    }
    g.globalAlpha = 1;
  };
  switch (kind) {
    case 'grass':
    case 'stripes': {
      if (kind === 'stripes') {
        g.fillStyle = alt; g.globalAlpha = 0.6; g.fillRect(0, 0, TEX, TEX / 2); g.globalAlpha = 1;
      }
      dots(90, 9, [alt, base], 0.35);
      for (let i = 0; i < 900; i++) {
        const x = r() * TEX, y = r() * TEX, l = 2 + r() * 4, a = -Math.PI / 2 + (r() - 0.5) * 1.2;
        g.strokeStyle = r() < 0.5 ? shade(base, 0.18) : shade(base, -0.18);
        g.globalAlpha = 0.55; g.lineWidth = 1;
        wrapDraw((X, Y) => { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }, x, y, 6);
      }
      g.globalAlpha = 1;
      break;
    }
    case 'sand': {
      dots(1400, 0.8, [shade(base, 0.2), shade(base, -0.15)], 0.6);
      g.strokeStyle = shade(base, -0.08); g.lineWidth = 2; g.globalAlpha = 0.5;
      for (let k = 0; k < 7; k++) {
        const y0 = (k / 7) * TEX + r() * 10, amp = 4 + r() * 5, ph = r() * 6;
        g.beginPath();
        for (let x = 0; x <= TEX; x += 4) g.lineTo(x, y0 + Math.sin((x / TEX) * Math.PI * 4 + ph) * amp);
        g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'concrete':
    case 'blocks': {
      dots(1600, 0.7, [shade(base, 0.12), shade(base, -0.12)], 0.6);
      const step = kind === 'blocks' ? 64 : 128;
      g.strokeStyle = shade(base, -0.25); g.lineWidth = kind === 'blocks' ? 2 : 1.5;
      for (let v = 0; v <= TEX; v += step) {
        g.beginPath(); g.moveTo(v, 0); g.lineTo(v, TEX); g.stroke();
        g.beginPath(); g.moveTo(0, v); g.lineTo(TEX, v); g.stroke();
      }
      g.strokeStyle = shade(base, 0.12); g.lineWidth = 1;
      for (let v = 1; v <= TEX; v += step) { g.beginPath(); g.moveTo(v + 1, 0); g.lineTo(v + 1, TEX); g.stroke(); }
      for (let i = 0; i < 5; i++) { // cracks
        let x = r() * TEX, y = r() * TEX;
        g.strokeStyle = shade(base, -0.3); g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); }
        g.stroke(); g.globalAlpha = 1;
      }
      break;
    }
    case 'snow': {
      dots(60, 14, ['#ffffff', alt], 0.35);
      dots(500, 0.8, ['#ffffff', '#cfe0f5'], 0.9);
      dots(40, 0.9, ['#aee4ff'], 1);
      break;
    }
    case 'dirt':
    case 'gravel': {
      dots(80, 10, [alt, shade(base, 0.08)], 0.35);
      dots(kind === 'gravel' ? 1200 : 500, kind === 'gravel' ? 1.3 : 1.1, [shade(base, 0.3), shade(base, -0.3), '#999'], 0.7);
      break;
    }
    case 'basalt': {
      dots(100, 10, [alt, shade(base, 0.1)], 0.4);
      dots(700, 1, [shade(base, 0.2), '#120c0b'], 0.6);
      for (let i = 0; i < 9; i++) {
        let x = r() * TEX, y = r() * TEX;
        const pts = [[x, y]];
        for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 34; y += (r() - 0.5) * 34; pts.push([x, y]); }
        for (const [col, w, a] of [['#ff5a1f', 3, 0.25], ['#ffb347', 1, 0.8]]) {
          g.strokeStyle = col; g.lineWidth = w; g.globalAlpha = a;
          g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
        }
        g.globalAlpha = 1;
      }
      break;
    }
    case 'wood': {
      const ph = 64;
      for (let y = 0; y < TEX; y += ph) {
        const tone = shade(base, (r() - 0.5) * 0.18);
        g.fillStyle = tone; g.fillRect(0, y, TEX, ph);
        g.strokeStyle = shade(base, -0.2); g.lineWidth = 1; g.globalAlpha = 0.6;
        for (let k = 0; k < 9; k++) {
          const yy = y + 4 + r() * (ph - 8), amp = 1 + r() * 3, f = 1 + r() * 3, p0 = r() * 7;
          g.beginPath();
          for (let x = 0; x <= TEX; x += 4) g.lineTo(x, yy + Math.sin((x / TEX) * Math.PI * 2 * f + p0) * amp);
          g.stroke();
        }
        g.globalAlpha = 1;
        g.fillStyle = shade(base, -0.4); g.fillRect(0, y, TEX, 2);
        g.fillStyle = shade(base, 0.15); g.fillRect(0, y + 2, TEX, 1);
        const seam = r() * TEX; g.fillStyle = shade(base, -0.4); g.fillRect(seam, y, 2, ph);
      }
      break;
    }
    case 'regolith': {
      dots(70, 12, [alt, shade(base, 0.08)], 0.4);
      dots(900, 0.8, [shade(base, 0.25), shade(base, -0.25)], 0.7);
      for (let i = 0; i < 14; i++) {
        const x = r() * TEX, y = r() * TEX, s = 3 + r() * 7;
        wrapDraw((X, Y) => {
          g.fillStyle = shade(base, -0.18); g.beginPath(); g.arc(X, Y, s, 0, 7); g.fill();
          g.strokeStyle = shade(base, 0.25); g.lineWidth = 1.2; g.beginPath(); g.arc(X, Y, s, Math.PI * 0.9, Math.PI * 1.9); g.stroke();
        }, x, y, 12);
      }
      break;
    }
    case 'sprinkles': {
      const cols = ['#ff3b6b', '#ffe14d', '#3bd1ff', '#7ee06a', '#b07bff', '#ffffff'];
      for (let i = 0; i < 160; i++) {
        const x = r() * TEX, y = r() * TEX, a = r() * Math.PI;
        g.strokeStyle = cols[r.int(cols.length)]; g.lineWidth = 2.4; g.lineCap = 'round';
        wrapDraw((X, Y) => { g.beginPath(); g.moveTo(X - Math.cos(a) * 3, Y - Math.sin(a) * 3); g.lineTo(X + Math.cos(a) * 3, Y + Math.sin(a) * 3); g.stroke(); }, x, y, 6);
      }
      break;
    }
    case 'paper': {
      dots(400, 0.6, [shade(base, -0.08)], 0.5);
      g.strokeStyle = 'rgba(80,120,200,0.25)'; g.lineWidth = 1;
      for (let v = 0; v < TEX; v += 32) { g.beginPath(); g.moveTo(0, v + 0.5); g.lineTo(TEX, v + 0.5); g.stroke(); }
      break;
    }
    case 'asphalt':
    case 'felt':
    case 'packed':
    case 'candy': {
      dots(2600, 0.6, [shade(base, 0.2), shade(base, -0.25)], 0.55);
      dots(40, 14, [shade(base, 0.05), shade(base, -0.06)], 0.25);
      if (kind === 'packed') {
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
        for (let k = 0; k < 6; k++) { const y = r() * TEX; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 10, 160, y - 10, 256, y); g.stroke(); }
      }
      if (kind === 'candy') {
        g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 12;
        for (let v = -TEX; v < TEX * 2; v += 48) { g.beginPath(); g.moveTo(v, 0); g.lineTo(v + TEX, TEX); g.stroke(); }
      }
      break;
    }
  }
  return c;
}

// --- scenery painters -----------------------------------------------------------
// Light comes from the upper left, shadows fall to the lower right.
const SH = { x: 0.45, y: 0.55 };

function shadowBlob(g, x, y, rx, ry, h, a = 0.28) {
  const sx = x + h * SH.x, sy = y + h * SH.y;
  const gr = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(rx, ry));
  gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.7, `rgba(0,0,0,${a * 0.7})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(sx, sy, rx * 1.1, ry * 1.1, 0, 0, 7); g.fill();
}

function ball(g, x, y, rad, col, hi = 0.35, lo = -0.35) {
  const gr = g.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad);
  gr.addColorStop(0, shade(col, hi)); gr.addColorStop(0.6, col); gr.addColorStop(1, shade(col, lo));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
}

function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }

function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export { rrect };

// Flat things drawn before the others (ponds, dunes, craters, pools).
export const FLAT = new Set(['pond', 'dune', 'crater', 'lavapool', 'chocpool', 'flowers', 'leaves', 'towel', 'shell']);

export function paintDecor(g, d, sc) {
  const r = rng(d.seed), s = d.size, x = d.x, y = d.y;
  g.save();
  switch (d.type) {
    case 'tree':
    case 'autumn':
    case 'bush': {
      const pal = d.type === 'autumn'
        ? [['#e8742a', '#f2a03c', '#c9472a', '#f7c548', '#9c3a1e'][r.int(5)]]
        : [['#3f8f2f', '#4aa33a', '#2f7d2c', '#5bb044'][r.int(4)]];
      const h = d.type === 'bush' ? s * 0.6 : s * 1.1;
      shadowBlob(g, x, y, s, s * 0.9, h, 0.32);
      const n = d.type === 'bush' ? 4 : 7;
      const blobs = [];
      for (let i = 0; i < n; i++) {
        const a = r() * 7, rr = s * (0.25 + r() * 0.35);
        blobs.push([x + Math.cos(a) * rr * 0.9, y + Math.sin(a) * rr * 0.9, s * (0.4 + r() * 0.25)]);
      }
      blobs.push([x, y, s * 0.62]);
      for (const [bx, by, br] of blobs) ball(g, bx + 2, by + 3, br, shade(pal[0], -0.35), 0, -0.2);
      for (const [bx, by, br] of blobs) ball(g, bx, by, br, pal[0], 0.32, -0.3);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x - s * 0.3 + r() * s * 0.4, y - s * 0.3 + r() * s * 0.4, s * 0.08, 0, 7); g.fill(); }
      break;
    }
    case 'pine': {
      shadowBlob(g, x, y, s * 0.9, s * 0.9, s * 1.3, 0.3);
      const snowy = sc.groundTex === 'snow';
      const layers = 3;
      for (let L = 0; L < layers; L++) {
        const rad = s * (1 - L * 0.28), pts = [], k = 9;
        for (let i = 0; i < k * 2; i++) {
          const a = (i / (k * 2)) * Math.PI * 2 + L * 0.3 + d.rot;
          const rr = i % 2 ? rad * 0.55 : rad;
          pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
        }
        const gr = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 0, x, y, rad);
        gr.addColorStop(0, snowy && L === layers - 1 ? '#ffffff' : '#4f9a52');
        gr.addColorStop(0.5, '#2c6e3a'); gr.addColorStop(1, '#1a4a2a');
        g.fillStyle = gr; poly(g, pts); g.fill();
        if (snowy) { g.fillStyle = 'rgba(255,255,255,0.75)'; poly(g, pts.map(([px, py]) => [px - (px - x) * 0.25 - 2, py - (py - y) * 0.25 - 2])); g.globalAlpha = 0.5; g.fill(); g.globalAlpha = 1; }
      }
      break;
    }
    case 'deadtree': {
      shadowBlob(g, x, y, s * 0.5, s * 0.5, s, 0.25);
      g.strokeStyle = '#1b1210'; g.lineCap = 'round';
      const branch = (bx, by, a, len, w, depth) => {
        if (depth === 0) return;
        const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
        g.lineWidth = w; g.beginPath(); g.moveTo(bx, by); g.lineTo(ex, ey); g.stroke();
        branch(ex, ey, a - 0.5 - r() * 0.3, len * 0.65, w * 0.6, depth - 1);
        branch(ex, ey, a + 0.5 + r() * 0.3, len * 0.65, w * 0.6, depth - 1);
      };
      for (let i = 0; i < 4; i++) branch(x, y, d.rot + i * 1.6, s * 0.45, 4, 3);
      g.fillStyle = '#2a1d1a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
      break;
    }
    case 'palm': {
      shadowBlob(g, x + s * 0.3, y + s * 0.3, s * 0.8, s * 0.8, s * 1.6, 0.25);
      const n = 7 + r.int(3);
      for (let i = 0; i < n; i++) {
        const a = d.rot + (i / n) * Math.PI * 2 + r() * 0.3, len = s * (0.8 + r() * 0.3);
        const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
        const nx = -Math.sin(a), ny = Math.cos(a), w = s * 0.16;
        const mx = x + Math.cos(a) * len * 0.55 + nx * s * 0.1, my = y + Math.sin(a) * len * 0.55 + ny * s * 0.1;
        g.fillStyle = i % 2 ? '#2e8b3d' : '#3fa34d';
        g.beginPath(); g.moveTo(x, y);
        g.quadraticCurveTo(mx + nx * w, my + ny * w, ex, ey);
        g.quadraticCurveTo(mx - nx * w, my - ny * w, x, y); g.fill();
        g.strokeStyle = '#1f6b2c'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      }
      ball(g, x, y, s * 0.14, '#8a5a2b', 0.3, -0.3);
      for (let i = 0; i < 3; i++) ball(g, x + Math.cos(i * 2.1) * s * 0.12, y + Math.sin(i * 2.1) * s * 0.12, s * 0.07, '#5a3a1b', 0.3, -0.3);
      break;
    }
    case 'flowers':
    case 'leaves': {
      const cols = d.type === 'flowers' ? ['#ffffff', '#ffe14d', '#ff6fa8', '#b07bff', '#ff8a3d'] : ['#e8742a', '#f2a03c', '#c9472a', '#f7c548', '#8a3a1e'];
      const n = Math.round(s * 1.4);
      for (let i = 0; i < n; i++) {
        const a = r() * 7, rr = Math.sqrt(r()) * s;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        g.fillStyle = cols[r.int(cols.length)];
        if (d.type === 'flowers') { g.beginPath(); g.arc(px, py, 1.8 + r() * 1.2, 0, 7); g.fill(); g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(px, py, 0.8, 0, 7); g.fill(); }
        else { g.save(); g.translate(px, py); g.rotate(r() * 7); g.beginPath(); g.ellipse(0, 0, 3.5, 1.8, 0, 0, 7); g.fill(); g.restore(); }
      }
      break;
    }
    case 'rock':
    case 'moonrock': {
      const n = 7, pts = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * 7 + d.rot, rr = s * (0.7 + r() * 0.35); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85]); }
      g.fillStyle = 'rgba(0,0,0,0.3)'; poly(g, pts.map(([px, py]) => [px + s * 0.3, py + s * 0.4])); g.fill();
      const base = d.type === 'moonrock' ? '#a4a6ae' : sc.groundTex === 'basalt' ? '#4a3b37' : sc.groundTex === 'sand' ? '#b0865a' : '#8c8c88';
      const gr = g.createLinearGradient(x - s, y - s, x + s, y + s);
      gr.addColorStop(0, shade(base, 0.35)); gr.addColorStop(0.5, base); gr.addColorStop(1, shade(base, -0.45));
      g.fillStyle = gr; poly(g, pts); g.fill();
      g.strokeStyle = shade(base, -0.5); g.lineWidth = 1; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.moveTo(pts[3][0], pts[3][1]); g.lineTo(pts[4][0], pts[4][1]); g.lineTo(pts[5][0], pts[5][1]); g.stroke();
      break;
    }
    case 'hay': {
      shadowBlob(g, x, y, s, s, s * 0.8);
      ball(g, x, y, s, '#e8c35a', 0.3, -0.35);
      g.strokeStyle = 'rgba(140,100,30,0.6)'; g.lineWidth = 1;
      for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(x, y, (s * k) / 4, 0, 7); g.stroke(); }
      break;
    }
    case 'pond':
    case 'lavapool':
    case 'chocpool': {
      const pts = [], n = 14;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rr = s * (0.75 + r() * 0.3); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8]); }
      const smooth = (scale) => {
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const p = pts[i % n], q = pts[(i + 1) % n];
          const px = x + (p[0] - x) * scale, py = y + (p[1] - y) * scale, qx = x + (q[0] - x) * scale, qy = y + (q[1] - y) * scale;
          if (i === 0) g.moveTo((px + qx) / 2, (py + qy) / 2); else g.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2);
        }
        g.closePath();
      };
      const cols = d.type === 'pond' ? (sc.groundTex === 'snow' ? ['#cfeaff', '#9fd3f5', '#7fbde8'] : ['#c9b98a', '#3f9fd8', '#1d6fb0'])
        : d.type === 'lavapool' ? ['#2a1a16', '#ff7a1f', '#d4290f'] : ['#ffffff', '#7a4425', '#4a2412'];
      g.fillStyle = cols[0]; smooth(1.12); g.fill();
      const gr = g.createRadialGradient(x - s * 0.2, y - s * 0.2, s * 0.1, x, y, s);
      gr.addColorStop(0, cols[1]); gr.addColorStop(1, cols[2]);
      g.fillStyle = gr; smooth(1); g.fill();
      if (d.type === 'lavapool') { g.fillStyle = 'rgba(255,220,80,0.5)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + (r() - 0.5) * s, y + (r() - 0.5) * s * 0.7, 2 + r() * 5, 0, 7); g.fill(); } }
      else { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { const yy = y - s * 0.4 + i * s * 0.22; g.beginPath(); g.moveTo(x - s * 0.3 + r() * 10, yy); g.lineTo(x + s * 0.1 + r() * 20, yy); g.stroke(); } }
      break;
    }
    case 'dune': {
      const gr = g.createRadialGradient(x - s * 0.3, y - s * 0.3, 0, x, y, s);
      gr.addColorStop(0, 'rgba(255,240,200,0.45)'); gr.addColorStop(0.6, 'rgba(230,190,120,0.2)'); gr.addColorStop(1, 'rgba(160,110,50,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, s, s * 0.6, d.rot, 0, 7); g.fill();
      g.strokeStyle = 'rgba(150,100,40,0.25)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + s * 0.1, y + s * 0.1, s * 0.7, s * 0.35, d.rot, 0.3, 2.6); g.stroke();
      break;
    }
    case 'crater': {
      const gr = g.createRadialGradient(x + s * 0.15, y + s * 0.15, s * 0.1, x, y, s);
      gr.addColorStop(0, 'rgba(60,62,72,0.55)'); gr.addColorStop(0.75, 'rgba(90,92,102,0.35)'); gr.addColorStop(1, 'rgba(90,92,102,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      g.strokeStyle = 'rgba(220,222,230,0.5)'; g.lineWidth = Math.max(2, s * 0.08);
      g.beginPath(); g.arc(x, y, s * 0.82, Math.PI * 0.15, Math.PI * 1.1); g.stroke();
      g.strokeStyle = 'rgba(40,42,50,0.45)'; g.beginPath(); g.arc(x, y, s * 0.82, Math.PI * 1.15, Math.PI * 2.1); g.stroke();
      break;
    }
    case 'cactus': {
      shadowBlob(g, x, y, s * 0.6, s * 0.6, s * 1.4, 0.25);
      g.save(); g.translate(x, y); g.rotate(d.rot);
      const arm = (ax, ay, w, l) => { g.fillStyle = '#2f8a3a'; rrect(g, ax - w / 2, ay - l / 2, w, l, w / 2); g.fill(); g.fillStyle = '#4fb050'; rrect(g, ax - w / 4, ay - l / 2 + 2, w / 3, l - 4, w / 6); g.fill(); };
      arm(0, 0, s * 0.5, s * 0.5);
      arm(-s * 0.45, 0, s * 0.3, s * 1.2);
      arm(s * 0.45, 0, s * 0.3, s * 0.9);
      ball(g, 0, 0, s * 0.28, '#3fa04a', 0.35, -0.3);
      g.fillStyle = '#ff6fa8'; g.beginPath(); g.arc(0, 0, s * 0.08, 0, 7); g.fill();
      g.restore();
      break;
    }
    case 'skull': {
      g.fillStyle = '#f3ead8'; g.beginPath(); g.ellipse(x, y, s, s * 0.8, d.rot, 0, 7); g.fill();
      g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(x - s * 0.35, y - s * 0.1, s * 0.22, 0, 7); g.arc(x + s * 0.35, y - s * 0.1, s * 0.22, 0, 7); g.fill();
      break;
    }
    case 'tumbleweed': {
      g.strokeStyle = '#9a7440'; g.lineWidth = 1;
      for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(x + (r() - 0.5) * s * 0.4, y + (r() - 0.5) * s * 0.4, s * (0.4 + r() * 0.5), r() * 7, r() * 7 + 2); g.stroke(); }
      break;
    }
    case 'container': {
      const w = s * 2.2, h = s * 0.85;
      g.translate(x, y); g.rotate(Math.round(d.rot / (Math.PI / 2)) * (Math.PI / 2));
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-w / 2 + 14, -h / 2 + 16, w, h);
      const col = ['#d64933', '#2a7ab0', '#3a9a5b', '#e0a32e', '#7a4ab0', '#c0c8d8'][r.int(6)];
      const gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
      gr.addColorStop(0, shade(col, 0.25)); gr.addColorStop(1, shade(col, -0.3));
      g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = shade(col, -0.35); g.lineWidth = 2;
      for (let k = -w / 2 + 8; k < w / 2; k += 8) { g.beginPath(); g.moveTo(k, -h / 2 + 3); g.lineTo(k, h / 2 - 3); g.stroke(); }
      g.strokeStyle = shade(col, -0.5); g.strokeRect(-w / 2, -h / 2, w, h);
      break;
    }
    case 'crate':
    case 'toyblock': {
      g.translate(x, y); g.rotate(d.rot);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-s + s * 0.5, -s + s * 0.6, s * 2, s * 2);
      const col = d.type === 'crate' ? '#b07a42' : ['#ff4d4d', '#3bd1ff', '#ffe14d', '#7ee06a', '#b07bff'][r.int(5)];
      const gr = g.createLinearGradient(-s, -s, s, s);
      gr.addColorStop(0, shade(col, 0.3)); gr.addColorStop(1, shade(col, -0.3));
      g.fillStyle = gr; g.fillRect(-s, -s, s * 2, s * 2);
      g.strokeStyle = shade(col, -0.45); g.lineWidth = 2; g.strokeRect(-s + 1, -s + 1, s * 2 - 2, s * 2 - 2);
      if (d.type === 'crate') { g.beginPath(); g.moveTo(-s, -s); g.lineTo(s, s); g.moveTo(s, -s); g.lineTo(-s, s); g.stroke(); }
      else { g.fillStyle = 'rgba(255,255,255,0.85)'; g.font = `bold ${s}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ABCXYZ'[r.int(6)], 0, 1); }
      break;
    }
    case 'barrel':
    case 'bollard': {
      shadowBlob(g, x, y, s, s, s * 1.2);
      ball(g, x, y, s, d.type === 'barrel' ? ['#2a7ab0', '#d64933', '#3a9a5b'][r.int(3)] : '#3a3d44', 0.35, -0.4);
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, s * 0.6, 0, 7); g.stroke();
      break;
    }
    case 'lamp': {
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x + 10, y + 12, 4, 0, 7); g.fill();
      ball(g, x, y, 5, '#5a5e68', 0.3, -0.3);
      ball(g, x, y, 3, '#fff6c8', 0.5, 0);
      break;
    }
    case 'building': {
      const w = s * (1.2 + r() * 0.8), h = s * (0.9 + r() * 0.6), ht = s * (0.6 + r() * 1.4);
      g.translate(x, y); g.rotate(Math.round(d.rot / (Math.PI / 2)) * (Math.PI / 2) + (r() - 0.5) * 0.1);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      poly(g, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2 + ht * SH.x, -h / 2 + ht * SH.y], [w / 2 + ht * SH.x, h / 2 + ht * SH.y], [-w / 2 + ht * SH.x, h / 2 + ht * SH.y], [-w / 2, h / 2]]); g.fill();
      const col = ['#3a3f52', '#4a3f5c', '#2f4a5c', '#52485a', '#3c4a46'][r.int(5)];
      const gr = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      gr.addColorStop(0, shade(col, 0.25)); gr.addColorStop(1, shade(col, -0.25));
      g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = shade(col, 0.35); g.lineWidth = 3; g.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
      // rooftop details: AC units, skylights, a helipad now and then
      for (let i = 0; i < 3 + r.int(4); i++) {
        const bx = (r() - 0.5) * (w - 24), by = (r() - 0.5) * (h - 24), bw = 6 + r() * 12, bh = 6 + r() * 10;
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(bx + 3, by + 4, bw, bh);
        g.fillStyle = shade(col, 0.4); g.fillRect(bx, by, bw, bh);
      }
      if (r() < 0.25 && w > 120) {
        g.strokeStyle = '#ffe14d'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, Math.min(w, h) * 0.25, 0, 7); g.stroke();
        g.fillStyle = '#ffe14d'; g.font = `bold ${Math.min(w, h) * 0.25}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 0, 1);
      }
      if (r() < 0.6) { // lit windows along the edges, glowing at night
        g.fillStyle = ['#ffe9a8', '#a8f0ff', '#ffb8e0'][r.int(3)];
        for (let k = -w / 2 + 8; k < w / 2 - 8; k += 10) if (r() < 0.5) g.fillRect(k, h / 2 - 5, 5, 3);
      }
      break;
    }
    case 'neon': {
      const w = s * 1.6, col = ['#ff2fa0', '#2ef2ff', '#ffe14d', '#7cff5f'][r.int(4)];
      g.translate(x, y); g.rotate(d.rot);
      g.fillStyle = '#15131f'; rrect(g, -w / 2, -s * 0.3, w, s * 0.6, 4); g.fill();
      g.shadowColor = col; g.shadowBlur = 14; g.strokeStyle = col; g.lineWidth = 3;
      rrect(g, -w / 2 + 4, -s * 0.3 + 4, w - 8, s * 0.6 - 8, 3); g.stroke();
      g.font = `bold ${s * 0.32}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col;
      g.fillText(['DINER', 'MOTEL', 'GARAGE', 'ARCADE', 'PIZZA', 'NITRO'][r.int(6)], 0, 1);
      break;
    }
    case 'planter': {
      g.fillStyle = '#5a5e68'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      ball(g, x, y, s * 0.8, '#3a8f3f', 0.3, -0.3);
      break;
    }
    case 'snowman': {
      shadowBlob(g, x, y, s, s, s);
      ball(g, x, y, s, '#ffffff', 0.1, -0.2); ball(g, x - 2, y - 2, s * 0.65, '#ffffff', 0.1, -0.2);
      g.fillStyle = '#ff7a1f'; poly(g, [[x - 3, y - 3], [x + s * 0.7, y + 1], [x - 3, y + 1]]); g.fill();
      g.fillStyle = '#222'; g.beginPath(); g.arc(x - 5, y - 6, 1.5, 0, 7); g.arc(x + 1, y - 7, 1.5, 0, 7); g.fill();
      break;
    }
    case 'iceblock': {
      g.translate(x, y); g.rotate(d.rot);
      g.fillStyle = 'rgba(0,30,80,0.2)'; g.fillRect(-s + 6, -s * 0.7 + 8, s * 2, s * 1.4);
      const gr = g.createLinearGradient(-s, -s, s, s); gr.addColorStop(0, '#f2fbff'); gr.addColorStop(1, '#8fd0f0');
      g.fillStyle = gr; g.fillRect(-s, -s * 0.7, s * 2, s * 1.4);
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.strokeRect(-s, -s * 0.7, s * 2, s * 1.4);
      break;
    }
    case 'mushroom': {
      shadowBlob(g, x, y, s, s, s * 0.6);
      ball(g, x, y, s, '#d6352b', 0.35, -0.3);
      g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + (r() - 0.5) * s, y + (r() - 0.5) * s, s * 0.15, 0, 7); g.fill(); }
      break;
    }
    case 'log': {
      g.translate(x, y); g.rotate(d.rot);
      g.fillStyle = 'rgba(0,0,0,0.3)'; rrect(g, -s + 6, -s * 0.25 + 8, s * 2, s * 0.5, s * 0.25); g.fill();
      const gr = g.createLinearGradient(0, -s * 0.25, 0, s * 0.25); gr.addColorStop(0, '#9a6a3a'); gr.addColorStop(1, '#4a2e16');
      g.fillStyle = gr; rrect(g, -s, -s * 0.25, s * 2, s * 0.5, s * 0.25); g.fill();
      g.fillStyle = '#d8b07a'; g.beginPath(); g.ellipse(s - 2, 0, s * 0.08, s * 0.22, 0, 0, 7); g.fill();
      break;
    }
    case 'vent': {
      ball(g, x, y, s, '#3a2c28', 0.25, -0.35);
      const gr = g.createRadialGradient(x, y, 0, x, y, s * 0.5); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(0.5, '#ff5a1f'); gr.addColorStop(1, 'rgba(120,20,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, s * 0.5, 0, 7); g.fill();
      break;
    }
    case 'umbrella': {
      shadowBlob(g, x + s * 0.3, y + s * 0.3, s, s, s * 1.4, 0.25);
      const cols = [['#ff4d4d', '#ffffff'], ['#3bd1ff', '#ffffff'], ['#ffe14d', '#ff7a1f']][r.int(3)];
      for (let i = 0; i < 8; i++) {
        g.fillStyle = cols[i % 2]; g.beginPath(); g.moveTo(x, y); g.arc(x, y, s, (i / 8) * Math.PI * 2 + d.rot, ((i + 1) / 8) * Math.PI * 2 + d.rot); g.closePath(); g.fill();
      }
      const gr = g.createRadialGradient(x - s * 0.4, y - s * 0.4, 0, x, y, s);
      gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0.2)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      break;
    }
    case 'towel': {
      g.translate(x, y); g.rotate(d.rot);
      const col = ['#ff6fa8', '#3bd1ff', '#7ee06a', '#ffe14d'][r.int(4)];
      g.fillStyle = col; g.fillRect(-s, -s * 1.8, s * 2, s * 3.6);
      g.fillStyle = 'rgba(255,255,255,0.7)'; for (let k = -s * 1.8 + 4; k < s * 1.8; k += 8) g.fillRect(-s, k, s * 2, 3);
      break;
    }
    case 'shell': {
      g.fillStyle = ['#fff1e0', '#ffc9b0', '#f7e0ff'][r.int(3)];
      g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      g.strokeStyle = 'rgba(160,100,80,0.5)'; g.lineWidth = 0.8;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x, y + s); g.lineTo(x + k * s * 0.4, y - s); g.stroke(); }
      break;
    }
    case 'pencil': {
      g.translate(x, y); g.rotate(d.rot);
      const L = s * 2, W = s * 0.16;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-L / 2 + 8, -W / 2 + 10, L, W);
      const col = ['#ffcc00', '#ff4d4d', '#3bd1ff', '#7ee06a'][r.int(4)];
      const gr = g.createLinearGradient(0, -W / 2, 0, W / 2); gr.addColorStop(0, shade(col, 0.3)); gr.addColorStop(1, shade(col, -0.3));
      g.fillStyle = gr; g.fillRect(-L / 2, -W / 2, L * 0.82, W);
      g.fillStyle = '#e8c79a'; poly(g, [[L * 0.32, -W / 2], [L / 2, 0], [L * 0.32, W / 2]]); g.fill();
      g.fillStyle = '#333'; poly(g, [[L * 0.45, -W * 0.15], [L / 2, 0], [L * 0.45, W * 0.15]]); g.fill();
      g.fillStyle = '#c0c0c0'; g.fillRect(-L / 2 - 4, -W / 2, 6, W); g.fillStyle = '#ff8fb0'; rrect(g, -L / 2 - 12, -W / 2, 9, W, 3); g.fill();
      break;
    }
    case 'ruler': {
      g.translate(x, y); g.rotate(d.rot);
      const L = s * 2, W = s * 0.3;
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-L / 2 + 5, -W / 2 + 6, L, W);
      g.fillStyle = 'rgba(240,240,250,0.92)'; g.fillRect(-L / 2, -W / 2, L, W);
      g.strokeStyle = '#333'; g.lineWidth = 1;
      for (let k = 0; k <= L; k += 8) { g.beginPath(); g.moveTo(-L / 2 + k, -W / 2); g.lineTo(-L / 2 + k, -W / 2 + (k % 40 ? 6 : 12)); g.stroke(); }
      break;
    }
    case 'dice': {
      g.translate(x, y); g.rotate(d.rot);
      g.fillStyle = 'rgba(0,0,0,0.3)'; rrect(g, -s + 8, -s + 10, s * 2, s * 2, s * 0.3); g.fill();
      const gr = g.createLinearGradient(-s, -s, s, s); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d8d8e0');
      g.fillStyle = gr; rrect(g, -s, -s, s * 2, s * 2, s * 0.3); g.fill();
      g.fillStyle = '#222'; const n = 1 + r.int(6), pip = s * 0.18;
      const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[n];
      for (const [px, py] of P) { g.beginPath(); g.arc(px * s * 0.5, py * s * 0.5, pip, 0, 7); g.fill(); }
      break;
    }
    case 'nut': {
      g.translate(x, y); g.rotate(d.rot);
      const pts = []; for (let i = 0; i < 6; i++) pts.push([Math.cos((i * Math.PI) / 3) * s, Math.sin((i * Math.PI) / 3) * s]);
      g.fillStyle = 'rgba(0,0,0,0.3)'; poly(g, pts.map(([a, b]) => [a + 4, b + 5])); g.fill();
      const gr = g.createLinearGradient(-s, -s, s, s); gr.addColorStop(0, '#f0f0f4'); gr.addColorStop(1, '#7a7d86');
      g.fillStyle = gr; poly(g, pts); g.fill();
      g.fillStyle = '#b98a5a'; g.beginPath(); g.arc(0, 0, s * 0.45, 0, 7); g.fill();
      break;
    }
    case 'clip': {
      g.translate(x, y); g.rotate(d.rot);
      g.strokeStyle = '#c8ccd6'; g.lineWidth = 2.2;
      rrect(g, -s, -s * 0.3, s * 2, s * 0.6, s * 0.3); g.stroke();
      rrect(g, -s * 0.7, -s * 0.15, s * 1.5, s * 0.3, s * 0.15); g.stroke();
      break;
    }
    case 'mug': {
      shadowBlob(g, x, y, s, s, s * 1.2, 0.35);
      g.fillStyle = '#e8e8f0'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      g.strokeStyle = '#e8e8f0'; g.lineWidth = s * 0.18; g.beginPath(); g.arc(x + s * 1.05, y, s * 0.35, -1.2, 1.2); g.stroke();
      const gr = g.createRadialGradient(x - s * 0.2, y - s * 0.2, 0, x, y, s * 0.85);
      gr.addColorStop(0, '#8a5a32'); gr.addColorStop(1, '#3a200e');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, s * 0.85, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, s * 0.55, 3.6, 4.6); g.stroke();
      break;
    }
    case 'dish': {
      shadowBlob(g, x, y, s, s, s, 0.3);
      ball(g, x, y, s, '#e8eaf0', 0.2, -0.35);
      g.strokeStyle = '#7a7d86'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.5, y - s * 0.5); g.stroke();
      ball(g, x + s * 0.5, y - s * 0.5, 3, '#ff4d4d', 0.5, 0);
      break;
    }
    case 'flag': {
      g.fillStyle = '#ccc'; g.fillRect(x - 1, y - 1, 3, 3);
      g.fillStyle = '#ff4d4d'; g.fillRect(x + 2, y - 10, 14, 9); g.fillStyle = '#fff'; g.fillRect(x + 2, y - 7, 14, 2);
      break;
    }
    case 'lollipop': {
      g.fillStyle = 'rgba(120,40,90,0.25)'; g.beginPath(); g.arc(x + s * 0.6, y + s * 0.7, s, 0, 7); g.fill();
      const cols = [['#ff3b6b', '#ffffff'], ['#3bd1ff', '#ffffff'], ['#ffe14d', '#ff7a1f'], ['#7ee06a', '#ffffff']][r.int(4)];
      g.fillStyle = cols[1]; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      g.strokeStyle = cols[0]; g.lineWidth = s * 0.22; g.beginPath();
      for (let a = 0; a < Math.PI * 6; a += 0.2) { const rr = (a / (Math.PI * 6)) * s * 0.9; g.lineTo(x + Math.cos(a + d.rot) * rr, y + Math.sin(a + d.rot) * rr); }
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x - s * 0.35, y - s * 0.4, s * 0.3, s * 0.15, -0.7, 0, 7); g.fill();
      break;
    }
    case 'gumdrop': {
      shadowBlob(g, x, y, s, s, s * 0.8, 0.25);
      ball(g, x, y, s, ['#ff3b6b', '#3bd1ff', '#ffe14d', '#7ee06a', '#b07bff', '#ff8a3d'][r.int(6)], 0.45, -0.3);
      g.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(x + (r() - 0.5) * s * 1.4, y + (r() - 0.5) * s * 1.4, 0.9, 0, 7); g.fill(); }
      break;
    }
    case 'donut': {
      shadowBlob(g, x, y, s, s, s * 0.6, 0.25);
      ball(g, x, y, s, '#d9a066', 0.3, -0.3);
      g.fillStyle = ['#ff8fb8', '#7a4425', '#ffffff', '#b07bff'][r.int(4)];
      g.beginPath(); g.arc(x, y, s * 0.85, 0, 7); g.fill();
      g.fillStyle = '#ffc9e3'; g.beginPath(); g.arc(x, y, s * 0.3, 0, 7); g.fill();
      const cols = ['#ff3b6b', '#ffe14d', '#3bd1ff', '#7ee06a'];
      for (let i = 0; i < 16; i++) { const a = r() * 7, rr = s * (0.4 + r() * 0.4); g.fillStyle = cols[i % 4]; g.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 3, 1.5); }
      break;
    }
    case 'cupcake': {
      shadowBlob(g, x, y, s, s, s, 0.25);
      g.fillStyle = '#c98a4a'; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9, s * 0.18, 0, 7); g.fill(); }
      for (let k = 0; k < 3; k++) ball(g, x - k, y - k, s * (0.85 - k * 0.22), ['#fff0f7', '#ffc9e3', '#ffffff'][k], 0.2, -0.2);
      ball(g, x - 3, y - 3, s * 0.15, '#ff2f4f', 0.5, -0.2);
      break;
    }
    case 'grandstand': {
      const w = s * 2.2, h = s * 0.55;
      g.translate(x, y); g.rotate(d.face ?? d.rot);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-w / 2 + 14, -h / 2 + 18, w, h);
      g.fillStyle = '#5a5e68'; g.fillRect(-w / 2, -h / 2, w, h);
      const cols = ['#ff4d4d', '#3bd1ff', '#ffe14d', '#ffffff', '#7ee06a', '#ff8fb8', '#b07bff', '#2b2b2b'];
      for (let row = 0; row < 5; row++) {
        g.fillStyle = shade('#5a5e68', row % 2 ? 0.1 : -0.1); g.fillRect(-w / 2, -h / 2 + (row * h) / 5, w, h / 5);
        for (let k = -w / 2 + 4; k < w / 2 - 3; k += 5) { g.fillStyle = cols[r.int(cols.length)]; g.beginPath(); g.arc(k, -h / 2 + (row + 0.5) * (h / 5), 2, 0, 7); g.fill(); }
      }
      g.fillStyle = '#e8e8f0'; g.fillRect(-w / 2, -h / 2 - 8, w, 8);
      g.fillStyle = '#d64933'; for (let k = -w / 2; k < w / 2; k += 20) g.fillRect(k, -h / 2 - 8, 10, 8);
      break;
    }
    case 'banner': {
      g.translate(x, y); g.rotate(d.face ?? d.rot);
      const w = s * 1.8;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-w / 2 + 4, 2, w, 10);
      g.fillStyle = ['#d64933', '#2a7ab0', '#1d1d1d'][r.int(3)]; g.fillRect(-w / 2, -6, w, 12);
      g.fillStyle = '#fff'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(['MINIMOTORS', 'TURBO OIL', 'GO FAST', 'NITRO GP', 'SPEED!'][r.int(5)], 0, 1);
      break;
    }
    case 'tires': {
      for (let i = 0; i < 3; i++) {
        const tx = x + (i - 1) * s * 0.9, ty = y;
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(tx + 5, ty + 6, s * 0.5, 0, 7); g.fill();
        g.fillStyle = '#1e1e22'; g.beginPath(); g.arc(tx, ty, s * 0.5, 0, 7); g.fill();
        g.fillStyle = '#3a3a40'; g.beginPath(); g.arc(tx, ty, s * 0.25, 0, 7); g.fill();
      }
      break;
    }
  }
  g.restore();
}

// --- cars ------------------------------------------------------------------------

export const CAR_STYLES = ['GT', N_('Formula'), N_('Buggy'), N_('Muscle')];

// carSprite draws a car facing east at `scale` pixels per world unit. The
// front wheels are left out: they are drawn every frame, steered.
export function carSprite(col, col2, style, scale = 3) {
  const L = 34, W = 19, pad = 8;
  const cw = (L + pad * 2) * scale, ch = (W + pad * 2) * scale;
  const body = canvas(cw, ch), g = body.getContext('2d');
  g.translate(cw / 2, ch / 2); g.scale(scale, scale);
  const wheel = (x, y, w = 8, h = 4.2) => { g.fillStyle = '#111'; rrect(g, x - w / 2, y - h / 2, w, h, 1.4); g.fill(); g.fillStyle = '#444'; g.fillRect(x - w / 2 + 1, y - h / 2 + 0.6, w - 2, 0.8); };
  const grad = (c, y0, y1) => {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, shade(c, -0.35)); gr.addColorStop(0.3, shade(c, 0.15)); gr.addColorStop(0.5, shade(c, 0.32));
    gr.addColorStop(0.7, shade(c, 0.1)); gr.addColorStop(1, shade(c, -0.45));
    return gr;
  };
  if (style === 1) { // formula
    wheel(-11, -9, 9, 5); wheel(-11, 9, 9, 5);
    g.fillStyle = grad(col, -3, 3);
    poly(g, [[-15, -3.5], [8, -2.6], [17, -1.4], [17, 1.4], [8, 2.6], [-15, 3.5]]); g.fill();
    g.fillStyle = grad(col, -6.5, 6.5); rrect(g, -12, -6.5, 14, 13, 3); g.fill(); // side pods
    g.fillStyle = col2; poly(g, [[13, -9], [17.5, -9], [17.5, 9], [13, 9]]); g.fill(); // front wing
    g.fillStyle = '#1b1b1f'; g.fillRect(-18, -8.5, 4, 17); // rear wing
    g.fillStyle = col2; g.fillRect(-18, -8.5, 1.5, 17);
    g.fillStyle = '#111'; g.beginPath(); g.ellipse(0, 0, 4.5, 2.6, 0, 0, 7); g.fill(); // cockpit
    ball(g, -0.5, 0, 2.1, col2, 0.5, -0.3); // helmet
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-8, -1, 20, 0.8);
  } else {
    // rear wheels peek out
    const bw = style === 2 ? 10 : 8, bh = style === 2 ? 5.4 : 4.2, wy = style === 2 ? 9.2 : 8.4;
    wheel(-10, -wy, bw, bh); wheel(-10, wy, bw, bh);
    const w2 = style === 3 ? W / 2 + 0.4 : W / 2;
    // shape
    g.beginPath();
    if (style === 2) { // buggy: boxy
      rrect(g, -15, -w2 + 1.5, 29, (w2 - 1.5) * 2, 3);
    } else {
      g.moveTo(-16, -w2 + 2.2);
      g.quadraticCurveTo(-17, -w2, -13, -w2);
      g.lineTo(7, -w2);
      g.quadraticCurveTo(15, -w2 + 0.5, 17, -w2 + 4.5);
      g.lineTo(17, w2 - 4.5);
      g.quadraticCurveTo(15, w2 - 0.5, 7, w2);
      g.lineTo(-13, w2);
      g.quadraticCurveTo(-17, w2, -16, w2 - 2.2);
      g.closePath();
    }
    g.fillStyle = grad(col, -w2, w2); g.fill();
    g.strokeStyle = shade(col, -0.55); g.lineWidth = 0.6; g.stroke();
    // stripes
    g.fillStyle = col2;
    if (style === 3) { g.fillRect(-16, -2.6, 33, 1.6); g.fillRect(-16, 1, 33, 1.6); }
    else if (style === 0) { g.globalAlpha = 0.95; g.fillRect(-16, -1, 33, 2); g.globalAlpha = 1; }
    else { g.fillRect(-14, -w2 + 2, 2, (w2 - 2) * 2); }
    // cabin
    const cx0 = style === 2 ? -9 : -8, cx1 = style === 2 ? 6 : 6.5, cy = style === 2 ? 6.2 : 6.3;
    const glass = g.createLinearGradient(cx1, 0, cx0, 0);
    glass.addColorStop(0, '#1d2a3a'); glass.addColorStop(0.5, '#3d5a7a'); glass.addColorStop(1, '#152030');
    g.fillStyle = glass;
    poly(g, [[cx0, -cy + 0.8], [cx1 - 2, -cy], [cx1 + 1.5, -cy + 1.6], [cx1 + 1.5, cy - 1.6], [cx1 - 2, cy], [cx0, cy - 0.8]]); g.fill();
    // roof
    g.fillStyle = grad(col, -cy + 1.5, cy - 1.5);
    rrect(g, cx0 + 3, -cy + 1.6, cx1 - cx0 - 6, (cy - 1.6) * 2, 2); g.fill();
    if (style !== 2) { g.fillStyle = col2; g.fillRect(cx0 + 3, -0.8, cx1 - cx0 - 6, 1.6); }
    else { g.strokeStyle = '#222'; g.lineWidth = 1; g.strokeRect(cx0 + 2.5, -cy + 1.5, cx1 - cx0 - 5, (cy - 1.5) * 2); } // roll cage
    // glass reflections
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(cx1 - 1, -cy + 2); g.lineTo(cx1 + 0.5, -cy + 3.5); g.stroke();
    // hood scoop / spoiler
    if (style === 3) { g.fillStyle = shade(col, -0.4); rrect(g, 9, -2, 4, 4, 1); g.fill(); }
    if (style === 0) { g.fillStyle = shade(col, -0.5); g.fillRect(-17.5, -w2 + 0.8, 2.4, (w2 - 0.8) * 2); g.fillStyle = col2; g.fillRect(-17.5, -w2 + 0.8, 0.8, (w2 - 0.8) * 2); }
    if (style === 2) { g.strokeStyle = '#333'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(16.5, -w2 + 2); g.lineTo(16.5, w2 - 2); g.stroke(); }
    // lights
    g.fillStyle = '#fff8d0'; rrect(g, 14.6, -w2 + 1.6, 2, 2.6, 0.8); g.fill(); rrect(g, 14.6, w2 - 4.2, 2, 2.6, 0.8); g.fill();
    g.fillStyle = '#c4121b'; g.fillRect(-16.4, -w2 + 1.8, 1.2, 2.6); g.fillRect(-16.4, w2 - 4.4, 1.2, 2.6);
    // highlight
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-12, -w2 + 0.9); g.lineTo(6, -w2 + 0.9); g.stroke();
  }
  // shadow: the silhouette, darkened and softened
  const sh = canvas(cw, ch), s2 = sh.getContext('2d');
  s2.translate(cw / 2, ch / 2); s2.scale(scale, scale);
  s2.fillStyle = 'rgba(0,0,0,1)';
  for (const [a, o] of [[0.12, 2.4], [0.22, 1.4], [0.45, 0.5]]) {
    s2.globalAlpha = a; rrect(s2, -L / 2 - o, -W / 2 - o, L + o * 2, W + o * 2, 5 + o); s2.fill();
  }
  return { body, shadow: sh, w: cw / scale, h: ch / scale, scale };
}
