// Particles, tyre marks and floating texts. Particles live in a fixed
// pool so that a busy race does not churn the garbage collector.
const MAX = 1400;

export class Effects {
  constructor() {
    this.p = [];
    for (let i = 0; i < MAX; i++) this.p.push({ on: false });
    this.next = 0;
    this.quality = 1; // 0 low, 1 high
    // tyre marks: a ring buffer of segments [x0, y0, x1, y1, alpha, width]
    this.marks = new Float32Array(6 * 5000);
    this.markN = 5000; this.markI = 0; this.markCount = 0;
    this.texts = [];
    this.shake = 0;
  }

  clear() {
    for (const q of this.p) q.on = false;
    this.markI = 0; this.markCount = 0; this.texts.length = 0; this.shake = 0;
  }

  spawn(o) {
    if (this.quality === 0 && o.optional) return null;
    let q = this.p[this.next];
    this.next = (this.next + 1) % MAX;
    q.on = true;
    q.x = o.x; q.y = o.y; q.z = o.z || 0;
    q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0;
    q.life = q.max = o.life || 1;
    q.size = o.size || 4; q.grow = o.grow || 0;
    q.color = o.color || '#fff';
    q.kind = o.kind || 'puff'; // puff | spark | drop | flame | confetti | leaf | ring
    q.drag = o.drag ?? 2;
    q.add = !!o.add;
    q.rot = o.rot || 0; q.vr = o.vr || 0;
    q.alpha = o.alpha ?? 1;
    q.g = o.g || 0;
    return q;
  }

  mark(x0, y0, x1, y1, a, w = 3.2) {
    const k = this.markI * 6, m = this.marks;
    m[k] = x0; m[k + 1] = y0; m[k + 2] = x1; m[k + 3] = y1; m[k + 4] = a; m[k + 5] = w;
    this.markI = (this.markI + 1) % this.markN;
    this.markCount = Math.min(this.markN, this.markCount + 1);
  }

  text(x, y, s, color = '#fff', size = 18) {
    this.texts.push({ x, y, s, color, size, t: 0, life: 1.3 });
  }

  update(dt) {
    for (const q of this.p) {
      if (!q.on) continue;
      q.life -= dt;
      if (q.life <= 0) { q.on = false; continue; }
      const d = Math.exp(-q.drag * dt);
      q.vx *= d; q.vy *= d;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.vz -= q.g * dt; q.z += q.vz * dt;
      if (q.z < 0 && q.g) { q.z = 0; q.vz *= -0.3; q.vx *= 0.6; q.vy *= 0.6; }
      q.size += q.grow * dt;
      q.rot += q.vr * dt;
    }
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter((t) => t.t < t.life);
    this.shake *= Math.exp(-6 * dt);
  }

  // drawMarks draws the tyre marks, older ones fainter.
  drawMarks(g, color) {
    const m = this.marks, n = this.markCount, N = this.markN;
    if (!n) return;
    g.lineCap = 'round';
    g.strokeStyle = color;
    // four age buckets, each one path
    const buckets = 4;
    for (let b = 0; b < buckets; b++) {
      g.beginPath();
      let any = false;
      const from = Math.floor((b / buckets) * n), to = Math.floor(((b + 1) / buckets) * n);
      let w = 3;
      for (let j = from; j < to; j++) {
        const k = (((this.markI - n + j) % N) + N) % N * 6;
        g.moveTo(m[k], m[k + 1]); g.lineTo(m[k + 2], m[k + 3]);
        w = m[k + 5];
        any = true;
      }
      if (!any) continue;
      g.lineWidth = w;
      g.globalAlpha = 0.12 + 0.3 * ((b + 1) / buckets);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // draw draws particles in world space. layer: 'ground' (marks level)
  // or 'air' (above cars).
  draw(g, layer) {
    for (const q of this.p) {
      if (!q.on) continue;
      const air = q.kind === 'spark' || q.kind === 'flame' || q.kind === 'confetti' || q.z > 2 || q.kind === 'puff';
      if ((layer === 'air') !== air) continue;
      const t = q.life / q.max;
      g.globalAlpha = q.alpha * Math.min(1, t * 2.2);
      if (q.add) g.globalCompositeOperation = 'lighter';
      const y = q.y - q.z;
      switch (q.kind) {
        case 'puff': {
          g.fillStyle = q.color;
          g.beginPath(); g.arc(q.x, y, q.size, 0, 7); g.fill();
          break;
        }
        case 'flame': {
          g.fillStyle = t > 0.6 ? '#fff6c0' : t > 0.3 ? '#ffb347' : '#ff4d1f';
          g.beginPath(); g.arc(q.x, y, q.size * (0.4 + t * 0.6), 0, 7); g.fill();
          break;
        }
        case 'spark': {
          g.strokeStyle = q.color; g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(q.x, y); g.lineTo(q.x - q.vx * 0.03, y - q.vy * 0.03); g.stroke();
          break;
        }
        case 'drop': {
          g.fillStyle = q.color;
          g.beginPath(); g.arc(q.x, y, q.size, 0, 7); g.fill();
          break;
        }
        case 'ring': {
          g.strokeStyle = q.color; g.lineWidth = 2.5 * t;
          g.beginPath(); g.arc(q.x, y, q.size, 0, 7); g.stroke();
          break;
        }
        case 'confetti':
        case 'leaf': {
          g.save(); g.translate(q.x, y); g.rotate(q.rot);
          g.fillStyle = q.color; g.fillRect(-q.size, -q.size * 0.5, q.size * 2, q.size);
          g.restore();
          break;
        }
      }
      if (q.add) g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
  }

  drawTexts(g, zoom) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const t of this.texts) {
      const k = t.t / t.life;
      g.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      const s = (t.size / Math.max(0.5, zoom)) * (k < 0.15 ? 0.6 + (k / 0.15) * 0.4 : 1);
      g.font = `900 ${s}px Orbitron, sans-serif`;
      g.lineWidth = s * 0.18; g.strokeStyle = 'rgba(0,0,0,0.65)';
      const y = t.y - k * 40 / Math.max(0.5, zoom);
      g.strokeText(t.s, t.x, y);
      g.fillStyle = t.color; g.fillText(t.s, t.x, y);
    }
    g.globalAlpha = 1;
  }
}
