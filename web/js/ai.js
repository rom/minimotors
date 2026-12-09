// Computer drivers. Each one follows the track's racing line with a pure
// pursuit steering controller, keeps to a speed profile computed from the
// line's curvature (braking zones included), overtakes slower cars, uses
// its nitro on straights and gets itself out of trouble when it is stuck
// or facing the wrong way. The difficulty sets its pace, how often it
// makes mistakes and how much it pushes.
import { CAR } from './physics.js';
import { rng } from './rng.js';

// profile returns the target speed at each sample for a car with the
// given top speed on this track.
export function speedProfile(track, vmax, pace = 1) {
  const n = track.n, v = new Float64Array(n);
  const grip = track.def.grip ?? 1;
  const tr = CAR.turnRate * (0.5 + 0.5 * Math.min(1.1, grip)) * pace;
  for (let i = 0; i < n; i++) {
    const k = Math.abs(track.lineCurv[i]);
    v[i] = Math.min(vmax, (0.93 * tr) / (k + (0.3 * tr) / CAR.vmax));
    // Gaps must be jumped at speed.
    if (track.gap[track.wrap(i + 8)] || track.ramp[i]) v[i] = vmax;
  }
  const brake = CAR.brake * 0.62 * Math.min(1, 0.4 + 0.6 * grip);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + 1) % n, ds = track.s[i + 1] - track.s[i];
      v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * brake * ds));
    }
  }
  return v;
}

export class Driver {
  constructor(car, track, diff, seed) {
    this.car = car;
    this.track = track;
    this.diff = diff;
    this.r = rng(seed);
    // A personality: a little faster or slower, braver or more careful.
    this.skill = diff.ai * (1 + (this.r() - 0.5) * 2 * diff.spread);
    this.aggr = Math.min(1, Math.max(0, diff.aggression + (this.r() - 0.5) * 0.3));
    this.profile = speedProfile(track, CAR.vmax);
    this.side = 0; // lateral offset target (px) for overtaking
    this.stuckT = 0; this.reverseT = 0;
    this.mistakeT = 0; this.mistakeSteer = 0; this.mistakeBrake = 0;
    this.rubber = 1;
    car.vmaxMul = Math.max(0.6, this.skill);
    car.accelMul = 0.8 + 0.25 * this.skill;
  }

  // update sets car.ctl. `others` are all cars; `leadHuman` is the
  // progress of the best human (or null).
  update(dt, others, rubberRef) {
    const c = this.car, t = this.track, ctl = c.ctl, d = this.diff;
    ctl.drift = false; ctl.boost = false;
    if (c.fall > 0 || c.z > 0.5) { ctl.throttle = 1; ctl.brake = 0; ctl.steer = 0; return; }
    const v = c.speed, fwd = c.fwd;

    // Rubber band: slow down when far ahead of the humans, speed up when
    // far behind (by the difficulty's amount).
    if (rubberRef != null) {
      const gap = (rubberRef - c.progress) / t.length; // laps behind the best human (>0 = AI behind)
      const target = 1 + Math.max(-1, Math.min(1, gap * 2.5)) * d.rubber;
      this.rubber += (target - this.rubber) * Math.min(1, dt * 0.5);
    }
    let pace = this.skill * this.rubber;
    // A jump ahead must be taken at full speed, whatever the difficulty.
    let jump = false;
    for (let k = 0; k < 70; k += 3) if (t.gap[t.wrap(c.idx + k)]) { jump = true; break; }
    if (jump) pace = Math.max(pace, 1);
    c.vmaxMul = Math.max(0.55, pace);

    // Recovery: reversing out of a wall.
    if (this.reverseT > 0) {
      this.reverseT -= dt;
      ctl.throttle = 0; ctl.brake = 1;
      ctl.steer = -this.revSteer;
      return;
    }
    // Wrong way or stuck?
    const ta = t.angleAt(c.idx);
    let da = ta - c.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (fwd < 45 && Math.abs(c.lat) > c.hw * 0.6 + 10) this.stuckT += dt;
    else if (fwd < 25) this.stuckT += dt * 0.6;
    else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 1.1) {
      this.stuckT = 0;
      this.reverseT = 0.7 + this.r() * 0.4;
      this.revSteer = Math.sign(da) || 1;
      return;
    }

    // Mistakes now and then: a twitch of the wheel or braking too late.
    if (this.mistakeT > 0) this.mistakeT -= dt;
    else if (this.r() < d.mistakes * dt) {
      this.mistakeT = 0.35 + this.r() * 0.5;
      this.mistakeSteer = (this.r() - 0.5) * 1.2;
      this.mistakeBrake = this.r() < 0.5 ? 1 : 0;
    }

    // Overtaking: if a car is close ahead and slower, pick a side.
    let wantSide = 0;
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    for (const o of others) {
      if (o === c || o.layer !== c.layer || o.fall > 0) continue;
      const dx = o.x - c.x, dy = o.y - c.y;
      const ahead = dx * ca + dy * sa, side = -dx * sa + dy * ca;
      if (ahead > 0 && ahead < 110 + v * 0.12 && Math.abs(side) < 34) {
        const closing = v - o.speed;
        if (closing > -20) {
          // Aggressive drivers sometimes aim at the car instead.
          if (o.human && this.aggr > 0.6 && this.r() < this.aggr * 0.02) wantSide = 0;
          else wantSide = (o.lat > c.lat ? -1 : 1) * (c.hw * 0.55);
        }
      }
    }
    this.side += (wantSide - this.side) * Math.min(1, dt * 2.5);

    // Pure pursuit towards a point ahead on the racing line.
    const look = 70 + Math.max(0, fwd) * 0.3;
    const steps = Math.round(look / 8);
    const j = t.wrap(c.idx + steps);
    const sideMax = Math.max(0, t.hw[j] - 24);
    const off = Math.max(-sideMax, Math.min(sideMax, t.lineOff[j] + this.side));
    const px = t.x[j] + t.nx[j] * off, py = t.y[j] + t.ny[j] * off;
    const lx = (px - c.x) * ca + (py - c.y) * sa, ly = -(px - c.x) * sa + (py - c.y) * ca;
    const alpha = Math.atan2(ly, Math.max(1, lx));
    const L = Math.hypot(lx, ly);
    const wantW = (2 * Math.max(60, fwd) * Math.sin(alpha)) / Math.max(30, L);
    const speedFac = Math.min(1, Math.abs(fwd) / 130) * (1 - 0.3 * Math.min(1, Math.abs(fwd) / CAR.vmax));
    let steer = wantW / (CAR.turnRate * Math.max(0.25, speedFac));
    // Counter-steer the spin when sliding.
    steer -= c.w * 0.06 * (Math.abs(c.slip) > 0.35 ? 1 : 0);
    if (Math.abs(da) > 1.9) steer = Math.sign(da); // facing the wrong way: turn around
    if (this.mistakeT > 0) steer += this.mistakeSteer;
    ctl.steer = Math.max(-1, Math.min(1, steer * 1.15));

    // Speed: the profile a little ahead (braking needs a moment).
    const k = t.wrap(c.idx + Math.round((Math.max(0, fwd) * 0.12) / 8));
    let target = this.profile[k] * pace;
    if (Math.abs(da) > 1.2) target = 160;
    if (this.mistakeT > 0 && this.mistakeBrake) target *= 1.18;
    if (c.surface === 'off') target = Math.min(target, 300);
    if (fwd < target - 8) { ctl.throttle = 1; ctl.brake = 0; }
    else if (fwd > target + 30) { ctl.throttle = 0; ctl.brake = Math.min(1, (fwd - target) / 120); }
    else { ctl.throttle = 0.35; ctl.brake = 0; }

    // Nitro on a straight with a clear road.
    if (c.nitro >= 0.25 && c.boostT <= 0 && this.r() < d.nitro * dt * 2) {
      let straight = true;
      for (let s = 0; s < 50; s += 5) if (Math.abs(t.lineCurv[t.wrap(c.idx + s)]) > 0.0016) { straight = false; break; }
      if (straight && fwd > 250 && Math.abs(alpha) < 0.12) ctl.boost = true;
    }
  }
}
