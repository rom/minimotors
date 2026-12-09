// Renders every track as an SVG contact sheet (tools/out/tracks.html) and
// a PNG of it with Playwright, for designing the circuits.
import { TRACKS } from '../web/js/tracks.js';
import { Track } from '../web/js/track.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const outDir = new URL('./out/', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const only = process.argv[2];
let html = '<html><body style="margin:0;background:#222;display:flex;flex-wrap:wrap;font:14px sans-serif;color:#fff">';
for (const def of TRACKS) {
  if (only && def.id !== only) continue;
  let t;
  try { t = new Track(def); } catch (e) { html += `<div style="width:420px;height:420px">${def.id}: ${e.message}</div>`; continue; }
  const pts = (xs, ys) => Array.from(xs, (x, i) => `${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ');
  const edge = (sgn, extra) => Array.from(t.x, (x, i) => `${(x + t.nx[i] * sgn * (t.hw[i] + extra)).toFixed(1)},${(t.y[i] + t.ny[i] * sgn * (t.hw[i] + extra)).toFixed(1)}`).join(' ');
  const marks = [];
  for (let f = 0; f < 1; f += 0.1) { const i = Math.round(f * t.n); marks.push(`<text x="${t.x[i]}" y="${t.y[i]}" fill="#ff0" font-size="60">${f.toFixed(1)}</text>`); }
  for (let i = 0; i < t.n; i++) {
    if (t.drop[i]) marks.push(`<circle cx="${t.x[i]}" cy="${t.y[i]}" r="30" fill="rgba(0,120,255,.5)"/>`);
    if (t.bridge[i]) marks.push(`<circle cx="${t.x[i]}" cy="${t.y[i]}" r="30" fill="rgba(255,0,255,.5)"/>`);
    if (t.ramp[i]) marks.push(`<circle cx="${t.x[i]}" cy="${t.y[i]}" r="40" fill="rgba(255,140,0,.9)"/>`);
  }
  for (const f of t.features) marks.push(`<circle cx="${f.x}" cy="${f.y}" r="${f.r}" fill="${f.type === 'boost' ? '#0f0' : f.type === 'oil' ? '#000' : '#8cf'}"/>`);
  const p = t.selfCheck();
  for (const q of p) marks.push(`<line x1="${t.x[q.i]}" y1="${t.y[q.i]}" x2="${t.x[q.j]}" y2="${t.y[q.j]}" stroke="red" stroke-width="6"/>`);
  html += `<div style="width:420px;height:440px"><div>${def.id} len=${t.length.toFixed(0)} problems=${p.length}</div>
<svg viewBox="${t.minX} ${t.minY} ${t.width} ${t.height}" width="420" height="420" style="background:#2a4">
<polyline points="${edge(1, t.shoulder)}" fill="none" stroke="#888" stroke-width="8"/>
<polyline points="${edge(-1, t.shoulder)}" fill="none" stroke="#888" stroke-width="8"/>
<polyline points="${pts(t.x, t.y)}" fill="none" stroke="#444" stroke-width="${t.hw[0] * 2}"/>
<polyline points="${pts(t.lx, t.ly)}" fill="none" stroke="#f44" stroke-width="6"/>
<circle cx="${t.x[0]}" cy="${t.y[0]}" r="40" fill="#fff"/>
${marks.join('')}
</svg></div>`;
}
html += '</body></html>';
writeFileSync(outDir + 'tracks.html', html);
const { chromium } = require('playwright');
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1700, height: 1350 } });
await pg.goto('file://' + outDir + 'tracks.html');
await pg.screenshot({ path: outDir + 'tracks.png', fullPage: true });
await b.close();
console.log(outDir + 'tracks.png');
