// The race HUD, drawn on the canvas in screen space: a panel per human
// player (place, lap, times, nitro), the running order, the minimap, the
// start lights and the big messages.
import { rrect } from './sprites.js';
import { lang, t as tr } from './i18n.js';
import { shownName } from './settings.js';

export function ordinal(n) {
  if (lang() === 'sv') return n + (n % 10 >= 1 && n % 10 <= 2 && n % 100 !== 11 && n % 100 !== 12 ? ':a' : ':e');
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export class Hud {
  constructor() { this.msgs = []; this.flash = 0; }

  message(text, color = '#fff', dur = 1.8, size = 1) { this.msgs.push({ text, color, t: 0, dur, size }); if (this.msgs.length > 3) this.msgs.shift(); }

  update(dt) {
    for (const m of this.msgs) m.t += dt;
    this.msgs = this.msgs.filter((m) => m.t < m.dur);
    this.flash += dt;
  }

  draw(g, race, r, W, H, opts) {
    const humans = race.humans;
    const small = Math.min(W, H) < 560;
    const k = small ? 0.78 : Math.min(1.25, Math.max(0.9, Math.min(W, H) / 800));
    g.save();
    g.textBaseline = 'middle';
    // player panels
    const corners = humans.length <= 1 ? [[0, 0]] : humans.length === 2 ? [[0, 0], [1, 0]] : [[0, 0], [1, 0], [0, 1], [1, 1]];
    humans.forEach((c, i) => {
      const [cx, cy] = corners[i];
      this.panel(g, race, c, cx, cy, W, H, k, humans.length, opts);
    });
    // running order
    if (!small && race.mode !== 'timetrial' && W > 760) this.order(g, race, W, H, k, humans.length);
    // minimap
    if (opts.minimap && r.minimap) this.minimap(g, race, r, W, H, k, opts, humans.length);
    // timer
    const tt = race.state === 'countdown' ? 0 : race.time;
    g.font = `700 ${16 * k}px Orbitron, sans-serif`; g.textAlign = 'center';
    this.textShadow(g, fmtTime(tt), W / 2, 22 * k + (opts.safeTop || 0), '#fff');
    // start lights
    if (race.state === 'countdown' || (race.time < 1.2 && race.state === 'racing')) this.lights(g, race, W, H, k);
    // messages
    let y = H * 0.33;
    for (const m of this.msgs) {
      const p = m.t / m.dur;
      const sc = p < 0.12 ? 0.6 + (p / 0.12) * 0.5 : p < 0.2 ? 1.1 - ((p - 0.12) / 0.08) * 0.1 : 1;
      g.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
      g.font = `900 ${40 * k * m.size * sc}px Orbitron, sans-serif`; g.textAlign = 'center';
      g.lineWidth = 8 * k; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineJoin = 'round';
      g.strokeText(m.text, W / 2, y); g.fillStyle = m.color; g.fillText(m.text, W / 2, y);
      y += 52 * k * m.size;
    }
    g.globalAlpha = 1;
    g.restore();
  }

  textShadow(g, s, x, y, col) {
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(s, x + 1.5, y + 2);
    g.fillStyle = col; g.fillText(s, x, y);
  }

  panel(g, race, c, cx, cy, W, H, k, n, opts) {
    const pw = 210 * k, ph = 104 * k, m = 12 * k;
    const x = cx ? W - pw - m : m;
    let y = cy ? H - ph - m - (opts.safeBottom || 0) : m + (opts.safeTop || 0);
    if (cy && opts.touch) y -= 150 * k;
    if (cx && !cy && opts.flags) y += 38; // below the language flags
    g.fillStyle = 'rgba(8,12,26,0.55)'; rrect(g, x, y, pw, ph, 14 * k); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = c.color; rrect(g, x, y, 6 * k, ph, 3 * k); g.fill();
    const px = x + 16 * k;
    // place
    const place = c.finished ? race.finishOrder.indexOf(c) + 1 : c.position;
    g.textAlign = 'left';
    g.font = `900 ${38 * k}px Orbitron, sans-serif`;
    this.textShadow(g, String(place), px, y + 34 * k, place === 1 ? '#ffd23f' : '#fff');
    const pwid = g.measureText(String(place)).width;
    g.font = `700 ${14 * k}px Orbitron, sans-serif`;
    this.textShadow(g, ordinal(place).replace(/^\d+/, '') + '/' + race.cars.length, px + pwid + 3 * k, y + 24 * k, 'rgba(255,255,255,0.8)');
    // name
    g.font = `600 ${12 * k}px Inter, sans-serif`; g.textAlign = 'right';
    this.textShadow(g, shownName(c.name), x + pw - 10 * k, y + 16 * k, c.color);
    // lap
    g.font = `700 ${15 * k}px Orbitron, sans-serif`;
    const lap = Math.min(race.laps, c.lap + 1);
    this.textShadow(g, c.finished ? tr('FINISHED') : tr('LAP {n}/{laps}', { n: lap, laps: race.laps }), x + pw - 10 * k, y + 38 * k, '#fff');
    // times
    g.font = `500 ${12 * k}px Orbitron, sans-serif`; g.textAlign = 'left';
    const cur = c.started && !c.finished ? race.time - c.lapStart : 0;
    this.textShadow(g, fmtTime(cur), px, y + 62 * k, 'rgba(255,255,255,0.9)');
    g.textAlign = 'right';
    this.textShadow(g, tr('BEST {time}', { time: fmtTime(c.best) }), x + pw - 10 * k, y + 62 * k, '#9be7ff');
    // nitro: four cells
    const bx = px, by = y + 78 * k, bw = pw - 26 * k, bh = 12 * k;
    g.fillStyle = 'rgba(255,255,255,0.12)'; rrect(g, bx, by, bw, bh, 6 * k); g.fill();
    const fill = Math.min(1, c.nitro);
    if (fill > 0) {
      const gr = g.createLinearGradient(bx, 0, bx + bw, 0);
      gr.addColorStop(0, '#2ef2ff'); gr.addColorStop(1, c.boostT > 0 ? '#ffffff' : '#5b4bff');
      g.fillStyle = gr; rrect(g, bx, by, Math.max(bh, bw * fill), bh, 6 * k); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2 * k;
    for (let q = 1; q < 4; q++) { g.beginPath(); g.moveTo(bx + (bw * q) / 4, by); g.lineTo(bx + (bw * q) / 4, by + bh); g.stroke(); }
    g.font = `700 ${9 * k}px Orbitron, sans-serif`; g.textAlign = 'left'; g.fillStyle = '#fff';
    g.fillText(tr('NITRO'), bx + 6 * k, by + bh / 2 + 0.5);
    // wrong way
    if (c.wrongT > 1 && Math.floor(this.flash * 3) % 2 === 0) {
      g.font = `900 ${18 * k}px Orbitron, sans-serif`; g.textAlign = 'center';
      g.fillStyle = '#ff4f4f'; g.fillText(tr('WRONG WAY!'), x + pw / 2, y + ph + 16 * k * (cy ? -1 : 1) - (cy ? ph + 6 * k : 0));
    }
    void n;
  }

  order(g, race, W, H, k, n) {
    const x = 12 * k, y0 = (n >= 3 ? H / 2 - 100 * k : 128 * k);
    g.font = `600 ${12 * k}px Inter, sans-serif`; g.textAlign = 'left';
    race.order.slice(0, 8).forEach((c, i) => {
      const y = y0 + i * 20 * k;
      g.fillStyle = c.human ? 'rgba(255,255,255,0.22)' : 'rgba(8,12,26,0.45)';
      rrect(g, x, y, 128 * k, 18 * k, 9 * k); g.fill();
      g.fillStyle = c.color; g.beginPath(); g.arc(x + 10 * k, y + 9 * k, 5 * k, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.fillText(`${i + 1}  ${shownName(c.name)}`, x + 20 * k, y + 9.5 * k);
    });
  }

  minimap(g, race, r, W, H, k, opts, n) {
    const mm = r.minimap, s = Math.min(1, (opts.touch ? 0.7 : 0.9) * k);
    const w = mm.c.width * s, h = mm.c.height * s;
    let x = W - w - 12 * k, y = H - h - 12 * k - (opts.safeBottom || 0);
    if (n >= 2) { x = W / 2 - w / 2; y = H - h - 10 * k; }
    if (opts.touch) { x = W - w - 10; y = 50 * k + (opts.safeTop || 0); if (n >= 2) x = W / 2 - w / 2; }
    g.fillStyle = 'rgba(8,12,26,0.4)'; rrect(g, x - 4, y - 4, w + 8, h + 8, 12); g.fill();
    g.drawImage(mm.c, x, y, w, h);
    const order = race.cars.slice().sort((a, b) => a.human - b.human);
    for (const c of order) {
      const px = x + (c.x * mm.k + mm.ox) * s, py = y + (c.y * mm.k + mm.oy) * s;
      g.fillStyle = c.color; g.strokeStyle = c.human ? '#fff' : 'rgba(0,0,0,0.7)'; g.lineWidth = c.human ? 2 : 1;
      g.beginPath(); g.arc(px, py, (c.human ? 5 : 3.6) * Math.max(0.8, s), 0, 7); g.fill(); g.stroke();
    }
  }

  lights(g, race, W, H, k) {
    const n = 4, r = 18 * k, gap = 14 * k;
    const w = n * r * 2 + (n - 1) * gap + 30 * k, h = r * 2 + 26 * k;
    const x = W / 2 - w / 2, y = H * 0.16;
    let alpha = 1;
    if (race.state === 'racing') alpha = Math.max(0, 1 - race.time / 1.2);
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(10,10,16,0.85)'; rrect(g, x, y, w, h, 16 * k); g.fill();
    const cd = race.countdown;
    const lit = race.state === 'racing' ? n : Math.max(0, Math.min(3, Math.floor(3.2 - cd + 0.2)));
    for (let i = 0; i < n; i++) {
      const cx = x + 15 * k + r + i * (r * 2 + gap), cy = y + h / 2;
      let col = '#2a2a30';
      if (race.state === 'racing') col = '#3bff6a';
      else if (i < lit) col = i === 3 ? '#3bff6a' : '#ff3030';
      g.fillStyle = col;
      if (col !== '#2a2a30') { g.shadowColor = col; g.shadowBlur = 24 * k; }
      g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(cx - r * 0.3, cy - r * 0.3, r * 0.35, 0, 7); g.fill();
    }
    if (race.state === 'racing') {
      g.font = `900 ${64 * k}px Orbitron, sans-serif`; g.textAlign = 'center';
      g.lineWidth = 10 * k; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(tr('GO!'), W / 2, y + h + 50 * k);
      g.fillStyle = '#3bff6a'; g.fillText(tr('GO!'), W / 2, y + h + 50 * k);
    }
    g.globalAlpha = 1;
  }
}
