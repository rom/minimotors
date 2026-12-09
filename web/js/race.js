// A race: the grid, the countdown, laps and checkpoints, positions, the
// finish and the results with points and score.
import { World, Car, STEP, CAR } from './physics.js';
import { Driver } from './ai.js';
import { rng } from './rng.js';

export const AI_NAMES = ['Rosa', 'Turbo Ted', 'Mika', 'Lola', 'Viktor', 'Ines', 'Bruno', 'Kiki', 'Otto', 'Zara', 'Pip', 'Juno'];
export const AI_COLORS = ['#ff9f1c', '#2ec4b6', '#9b5de5', '#f15bb5', '#00bbf9', '#8ac926', '#ffca3a', '#c0c8d8', '#ff595e', '#6a4c93'];

// Points for the championship table and score points by finishing place.
export const CHAMP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const PLACE_SCORE = [1000, 760, 560, 420, 320, 220, 140, 80];

export class Race {
  // opts: { track, laps, humans: [{name, color, color2, style}], cars,
  //         difficulty, mode: 'race'|'championship'|'timetrial'|'demo', seed }
  constructor(opts) {
    this.opts = opts;
    this.track = opts.track;
    this.laps = opts.laps;
    this.diff = opts.difficulty;
    this.mode = opts.mode;
    this.world = new World(this.track);
    this.time = 0; // race clock (starts at GO)
    this.countdown = opts.countdown ?? 3.2;
    this.state = 'countdown'; // countdown | racing | finished
    this.finishOrder = [];
    this.drivers = [];
    this.events = [];
    this.leaderFinishedAt = 0;
    const r = rng(opts.seed || 1);
    const humans = opts.humans || [];
    const total = this.mode === 'timetrial' ? humans.length : Math.max(humans.length, opts.cars);
    // Humans start at the back in races, at the front in time trials.
    const order = [];
    const aiCount = total - humans.length;
    const names = AI_NAMES.slice().sort(() => r() - 0.5);
    const colors = AI_COLORS.filter((c) => !humans.some((h) => h.color === c)).sort(() => r() - 0.5);
    for (let k = 0; k < aiCount; k++) {
      order.push(new Car(k, { name: names[k % names.length], color: colors[k % colors.length], color2: '#f5f5f5', style: r.int(4) }));
    }
    humans.forEach((h, p) => {
      const c = new Car(aiCount + p, { name: h.name || `Player ${p + 1}`, color: h.color, color2: h.color2, style: h.style, human: true, player: p });
      c.gripMul = this.diff.playerGrip;
      order.push(c);
    });
    order.forEach((c, k) => {
      const g = this.track.gridSlot(k);
      c.place(g.x, g.y, g.a, g.i);
      c.lap = 0; c.dist = this.track.s[g.i] - this.track.length; c.progress = c.dist; c.started = false; c.sLast = null;
      c.lapStart = 0; c.lapTimes = []; c.best = 0; c.finished = false; c.finishTime = 0;
      c.position = k + 1; c.wrongT = 0; c.lastLapT = 0;
      this.world.add(c);
      if (!c.human) this.drivers.push(new Driver(c, this.track, this.diff, (opts.seed || 1) * 31 + k));
    });
    this.cars = this.world.cars;
    this.humans = this.cars.filter((c) => c.human);
    this.updatePositions();
  }

  emit(e) { this.events.push(e); }

  step() {
    const dt = STEP;
    if (this.state === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after > 0 && after <= 3) this.emit({ type: 'count', n: after });
      if (this.countdown <= 0) { this.state = 'racing'; this.emit({ type: 'go' }); }
      // engines rev, nobody moves
      for (const c of this.cars) { c.prevX = c.x; c.prevY = c.y; c.prevA = c.a; }
      return;
    }
    this.time += dt;
    let bestHuman = null;
    for (const h of this.humans) if (!h.finished && (bestHuman === null || h.progress > bestHuman)) bestHuman = h.progress;
    if (bestHuman === null && this.humans.length) bestHuman = Math.max(...this.humans.map((h) => h.progress));
    for (const d of this.drivers) {
      if (d.car.finished) this.cruise(d.car); else d.update(dt, this.cars, this.humans.length ? bestHuman : null);
    }
    for (const c of this.humans) if (c.finished) this.cruise(c);
    // Oil: a spin kick when you hit it.
    this.world.step(dt);
    for (const c of this.cars) {
      for (const e of c.events) {
        if (e.type === 'feature' && e.f.type === 'oil' && c.speed > 120) { c.w += (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 3); c.spinT = 0.6; }
        this.emit({ ...e, car: c });
      }
      c.events.length = 0;
      this.progress(c);
    }
    this.updatePositions();
    // End of race: every human finished (or all cars in a demo), or 25 s
    // after the winner if humans are still out there.
    const humansDone = this.humans.every((h) => h.finished);
    if (this.state === 'racing') {
      const allDone = this.cars.every((c) => c.finished);
      if (this.humans.length && humansDone && !this.humansDoneAt) this.humansDoneAt = this.time;
      // when every human is home, the others get a few seconds to finish
      if (allDone || (this.humansDoneAt && this.time - this.humansDoneAt > 8)) this.finish();
      else if (this.leaderFinishedAt && this.time - this.leaderFinishedAt > 25) this.finish();
    }
  }

  // A finished car drives on gently along the racing line.
  cruise(c) {
    const d = this.drivers.find((x) => x.car === c);
    if (d) { d.update(STEP, this.cars, null); c.ctl.throttle = Math.min(c.ctl.throttle, 0.45); c.ctl.boost = false; c.vmaxMul = 0.6; return; }
    // humans: a ghost autopilot
    c.ctl.throttle = 0; c.ctl.brake = c.speed > 30 ? 0.3 : 0; c.ctl.steer = 0; c.ctl.drift = false; c.ctl.boost = false;
  }

  // progress accumulates the distance driven along the track (backwards
  // counts negative), so laps cannot be cut short: the car's position on
  // the track is only ever searched near where it was a moment ago.
  progress(c) {
    const t = this.track, L = t.length;
    const sNow = c.sPos ?? t.s[c.idx];
    if (c.sLast == null) c.sLast = sNow;
    let ds = sNow - c.sLast;
    if (ds > L / 2) ds -= L; else if (ds < -L / 2) ds += L;
    c.sLast = sNow;
    c.dist += ds;
    if (!c.finished) {
      const laps = Math.floor(c.dist / L);
      if (c.dist >= 0 && !c.started) { c.started = true; c.lapStart = this.time; }
      if (laps > c.lap) this.lapDone(c, laps);
      c.progress = c.dist;
    } else c.progress = 1e9 - c.finishTime * 1000;
    // wrong way
    if (!c.finished && c.fall <= 0) {
      let da = t.angleAt(c.idx) - Math.atan2(c.vy, c.vx);
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (c.speed > 60 && Math.abs(da) > 2.2) c.wrongT += STEP; else c.wrongT = Math.max(0, c.wrongT - STEP * 2);
    }
  }

  lapDone(c, laps) {
    c.lap = laps;
    const lt = this.time - c.lapStart;
    c.lapStart = this.time;
    c.lapTimes.push(lt);
    const isBest = !c.best || lt < c.best;
    if (isBest) c.best = lt;
    const record = this.cars.every((o) => o === c || !o.best || lt <= o.best);
    this.emit({ type: 'lap', car: c, lap: c.lap, time: lt, best: isBest, record });
    if (c.lap >= this.laps) {
      c.finished = true;
      c.finishTime = this.time;
      this.finishOrder.push(c);
      if (!this.leaderFinishedAt) this.leaderFinishedAt = this.time;
      this.emit({ type: 'finish', car: c, place: this.finishOrder.length });
    }
  }

  updatePositions() {
    const sorted = this.cars.slice().sort((a, b) => b.progress - a.progress);
    sorted.forEach((c, i) => {
      if (c.position && c.position > i + 1 && this.state === 'racing' && c.human) this.emit({ type: 'overtake', car: c });
      c.position = i + 1;
    });
    this.order = sorted;
  }

  finish() {
    this.state = 'finished';
    // Cars still racing are placed by progress and given an estimated time.
    for (const c of this.order) {
      if (c.finished) continue;
      const left = this.laps * this.track.length - c.dist;
      c.finishTime = this.time + Math.max(0, left) / (CAR.vmax * 0.6);
      c.finished = true; c.dnf = true;
      this.finishOrder.push(c);
    }
    this.results = this.score();
    this.emit({ type: 'raceOver' });
  }

  // score works out points and the top-10 score of every car.
  score() {
    const best = Math.min(...this.cars.filter((c) => c.best).map((c) => c.best), Infinity);
    return this.finishOrder.map((c, i) => {
      let pts = 0;
      if (this.mode === 'timetrial') {
        const par = (this.track.length * this.laps) / 400;
        pts = Math.max(0, Math.round(((par * 1.7 - c.finishTime) / par) * 2500));
      } else {
        pts = PLACE_SCORE[i] ?? 50;
      }
      const drift = Math.round(c.driftScore);
      const lapBonus = c.best && c.best <= best ? 250 : 0;
      const raw = c.dnf && c.human ? Math.round(pts * 0.3) + drift : pts + drift + lapBonus;
      return {
        car: c, place: i + 1, time: c.finishTime, best: c.best, dnf: !!c.dnf,
        champ: this.mode === 'timetrial' ? 0 : CHAMP_POINTS[i] ?? 0,
        drift, lapBonus, score: Math.round(raw * this.diff.mult),
      };
    });
  }
}
