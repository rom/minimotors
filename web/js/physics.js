// Car physics. A top-down arcade model with real rigid-body collisions:
//
//  * Driving: the engine pushes along the car's heading, the tyres kill
//    sideways velocity at a rate set by the grip of the surface. Turning
//    rotates the body; because the velocity follows the heading only as
//    fast as the grip allows, the car slides in fast corners, and pulling
//    the handbrake (drift) drops the rear grip so the tail swings out.
//  * Collisions: walls and other cars are hit at a definite contact point,
//    and the impulse there changes both the velocity and the spin
//    (restitution plus Coulomb friction, like a pinball off a post).
//
// Everything runs at a fixed step (STEP) so the results do not depend on
// the frame rate.
export const STEP = 1 / 120;

export const CAR = {
  length: 34,
  width: 19,
  mass: 1,
  vmax: 560, // px/s
  reverseMax: 170,
  accel: 640,
  brake: 980,
  drag: 60, // constant rolling drag, px/s²
  aero: 0.12, // speed-proportional drag, 1/s
  turnRate: 3.4, // rad/s at the best speed
  grip: 10.5, // 1/s: how fast sideways velocity dies on dry asphalt
  driftGrip: 0.2, // fraction of grip left with the handbrake
  boostSpeed: 1.42, // top speed multiplier while boosting
  boostAccel: 1.9,
};

const INERTIA = (CAR.mass * (CAR.length ** 2 + CAR.width ** 2)) / 12;
const WALL_E = 0.32, WALL_MU = 0.22;
const CAR_E = 0.5, CAR_MU = 0.15;
const R_CIRCLE = 10, C_OFF = 8; // two circles along the axis for car-car contacts

export class Car {
  constructor(id, opts = {}) {
    this.id = id;
    this.name = opts.name || 'Car';
    this.color = opts.color || '#e33';
    this.color2 = opts.color2 || '#fff';
    this.style = opts.style || 0;
    this.human = !!opts.human;
    this.player = opts.player ?? -1; // human player index 0-3
    this.x = 0; this.y = 0; this.a = 0; // position, heading
    this.vx = 0; this.vy = 0; this.w = 0; // velocity, angular velocity
    this.z = 0; this.vz = 0; // height while jumping
    this.ctl = { throttle: 0, brake: 0, steer: 0, drift: false, boost: false };
    this.vmaxMul = 1; this.accelMul = 1; this.gripMul = 1;
    this.idx = 0; this.lat = 0; this.hw = 70; this.layer = 0;
    this.surface = 'road';
    this.boostT = 0; this.nitro = 0.25; this.padT = 0;
    this.slip = 0; this.drifting = false; this.driftScore = 0; this.driftChain = 0;
    this.fall = 0; this.ghost = 0; this.spinT = 0;
    this.offT = 0; this.hitT = 0;
    this.events = []; // sound / effect events for this frame
    this.prevX = 0; this.prevY = 0; this.prevA = 0; this.prevZ = 0;
    this.lastFeature = null;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get fwd() { return this.vx * Math.cos(this.a) + this.vy * Math.sin(this.a); }

  place(x, y, a, idx) {
    this.x = this.prevX = x; this.y = this.prevY = y; this.a = this.prevA = a;
    this.vx = this.vy = this.w = this.z = this.vz = 0;
    this.idx = idx;
    this.sPos = null;
  }
}

// Surface properties at a car's position.
function surfaceAt(world, car, loc) {
  const t = world.track;
  const edge = Math.abs(loc.lat) - loc.hw;
  let s = { name: 'road', grip: t.def.grip ?? 1, vmax: 1, drag: 0 };
  if (edge > 0) {
    const off = t.def.off || { grip: 0.7, drag: 1 };
    s = { name: 'off', grip: off.grip, vmax: 0.62 / Math.sqrt(off.drag), drag: 160 * off.drag };
  } else if (edge > -7) s.name = 'kerb';
  // patches on the road
  for (const f of t.features) {
    const dx = car.x - f.x, dy = car.y - f.y;
    if (dx * dx + dy * dy > f.r * f.r) continue;
    switch (f.type) {
      case 'oil': s = { name: 'oil', grip: 0.12, vmax: 1, drag: 0 }; break;
      case 'ice': s = { name: 'ice', grip: s.grip * 0.28, vmax: 1, drag: 0 }; break;
      case 'puddle': s = { name: 'puddle', grip: s.grip * 0.7, vmax: 0.85, drag: 140 }; break;
      case 'sand': s = { name: 'sand', grip: s.grip * 0.7, vmax: 0.6, drag: 380 }; break;
      case 'boost': s = { ...s, name: 'boostpad' }; break;
    }
    if (car.lastFeature !== f) { car.lastFeature = f; car.events.push({ type: 'feature', f }); }
    return s;
  }
  car.lastFeature = null;
  return s;
}

// World holds the track and the cars and advances them.
export class World {
  constructor(track) {
    this.track = track;
    this.cars = [];
    this.time = 0;
    this.gravity = 1500 * (track.def.gravity ?? 1);
    this.loc = {};
  }

  add(car) { this.cars.push(car); return car; }

  step(dt = STEP) {
    this.time += dt;
    for (const c of this.cars) {
      c.prevX = c.x; c.prevY = c.y; c.prevA = c.a; c.prevZ = c.z;
      this.drive(c, dt);
    }
    this.carCollisions();
    for (const c of this.cars) this.walls(c);
  }

  drive(c, dt) {
    const t = this.track;
    if (c.fall > 0) { // falling into water, lava or the void
      c.fall -= dt;
      c.vx *= 0.94; c.vy *= 0.94;
      c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.w * dt; c.w *= 0.97;
      if (c.fall <= 0) this.respawn(c);
      return;
    }
    if (c.ghost > 0) c.ghost -= dt;
    if (c.hitT > 0) c.hitT -= dt;
    const loc = t.locate(c.x, c.y, c.idx, 24, this.loc);
    const oldIdx = c.idx;
    c.idx = loc.i; c.lat = loc.lat; c.hw = loc.hw; c.sPos = loc.s;
    c.layer = t.bridge[loc.i] ? 1 : 0;
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    let vF = c.vx * ca + c.vy * sa;
    let vR = -c.vx * sa + c.vy * ca;
    const air = c.z > 0.5;
    const ctl = c.ctl;

    // Ramps launch the car.
    if (!air && c.ramped !== loc.i && t.rampStart[loc.i] && vF > 120) {
      c.ramped = loc.i;
      c.vz = Math.min(620, vF * 0.75) * Math.sqrt(t.def.gravity ?? 1);
      c.z = 1;
      c.events.push({ type: 'jump' });
    }
    if (oldIdx !== loc.i && !t.ramp[loc.i]) c.ramped = -1;

    if (air) {
      c.z += c.vz * dt;
      c.vz -= this.gravity * dt;
      if (c.z <= 0) {
        c.z = 0;
        c.events.push({ type: 'land', v: -c.vz });
        c.vz = 0;
      }
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.a += c.w * dt;
      c.w *= 0.995;
      return;
    }

    const surf = surfaceAt(this, c, loc);
    c.surface = surf.name;
    // Falling off a drop edge or into a gap.
    const dropSide = t.drop[loc.i];
    if (dropSide && c.ghost <= 0) {
      const over = Math.abs(loc.lat) - loc.hw - 10;
      const side = loc.lat > 0 ? 2 : 1;
      if ((t.gap[loc.i]) || (over > 0 && (dropSide & side))) {
        c.fall = 1.1;
        c.events.push({ type: 'fall', gap: !!t.gap[loc.i] });
        return;
      }
    }

    // Boost.
    if (surf.name === 'boostpad' && c.padT <= 0) { c.boostT = Math.max(c.boostT, 0.9); c.padT = 0.5; c.events.push({ type: 'boost', pad: true }); }
    if (c.padT > 0) c.padT -= dt;
    if (ctl.boost && c.boostT <= 0 && c.nitro >= 0.25) {
      c.boostT = 1.25; c.nitro -= 0.25; c.events.push({ type: 'boost' });
    }
    const boosting = c.boostT > 0;
    if (boosting) c.boostT -= dt;

    const vmax = CAR.vmax * c.vmaxMul * surf.vmax * (boosting ? CAR.boostSpeed : 1);
    // Engine and brakes.
    let acc = 0;
    if (ctl.throttle > 0) {
      if (vF < vmax) acc += CAR.accel * c.accelMul * ctl.throttle * (boosting ? CAR.boostAccel : 1) * (1 - Math.max(0, vF) / vmax);
      else acc -= (vF - vmax) * 2.5; // above top speed (after a boost or off-road): slow down
    } else if (boosting) acc += CAR.accel * 0.8;
    if (ctl.brake > 0) {
      if (vF > 20) acc -= CAR.brake * ctl.brake;
      else if (vF > -CAR.reverseMax) acc -= CAR.accel * 0.6 * ctl.brake; // reverse
    }
    // Drag: constant + linear + surface.
    const sgn = Math.sign(vF);
    const drag = CAR.drag + surf.drag + CAR.aero * Math.abs(vF) + (ctl.drift ? 140 : 0);
    if (Math.abs(vF) > 1) acc -= sgn * drag;
    else if (ctl.throttle <= 0 && ctl.brake <= 0) vF = 0;
    vF += acc * dt;

    // Steering: angular velocity follows the wheel, scaled by speed.
    const spd = Math.max(Math.abs(vF), 0.5 * Math.hypot(vF, vR));
    const speedFac = Math.min(1, spd / 130) * (1 - 0.3 * Math.min(1, spd / CAR.vmax));
    const dir = vF >= -5 ? 1 : -1;
    let target = ctl.steer * CAR.turnRate * speedFac * dir;
    if (ctl.drift) target *= 1.45;
    const resp = (ctl.drift ? 7 : 11) * Math.min(1, surf.grip * c.gripMul + 0.25);
    c.w += (target - c.w) * Math.min(1, resp * dt);
    if (c.spinT > 0) { c.spinT -= dt; }

    // Tyres: kill sideways velocity.
    let grip = CAR.grip * surf.grip * c.gripMul;
    if (ctl.drift) grip *= CAR.driftGrip;
    const before = vR;
    vR *= Math.exp(-grip * dt);
    // Drifting keeps some of the momentum going forwards.
    if (ctl.drift || Math.abs(before) > 60) vF += Math.abs(before - vR) * 0.32 * Math.sign(vF || 1) * (vF > 0 ? 1 : 0);

    c.vx = vF * ca - vR * sa;
    c.vy = vF * sa + vR * ca;
    c.x += c.vx * dt; c.y += c.vy * dt;
    c.a += c.w * dt;

    // Drift scoring and nitro.
    const slip = Math.abs(Math.atan2(vR, Math.abs(vF) + 1));
    c.slip = slip;
    const drifting = spd > 180 && slip > 0.2 && surf.name !== 'off';
    if (drifting) {
      c.driftChain += dt;
      const pts = slip * spd * dt * 0.09 * Math.min(3, 1 + c.driftChain);
      c.driftScore += pts;
      c.nitro = Math.min(1, c.nitro + slip * dt * 0.22);
    } else if (c.drifting) {
      if (c.driftChain > 0.6) c.events.push({ type: 'driftEnd', t: c.driftChain });
      c.driftChain = 0;
    }
    c.drifting = drifting;
    c.offT = surf.name === 'off' ? c.offT + dt : 0;
  }

  // Walls: the four corners of the car against the barriers on both sides
  // of the road (not where the edge is a drop).
  walls(c) {
    if (c.fall > 0) return;
    const t = this.track, L = CAR.length / 2, W = CAR.width / 2;
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    let hit = 0, hx = 0, hy = 0;
    for (let k = 0; k < 4; k++) {
      const lx = k < 2 ? L : -L, ly = k % 2 ? W : -W;
      const rx = lx * ca - ly * sa, ry = lx * sa + ly * ca;
      const px = c.x + rx, py = c.y + ry;
      const loc = t.locate(px, py, c.idx, 10, this.loc);
      const lim = loc.hw + t.shoulder;
      const over = Math.abs(loc.lat) - lim;
      if (over <= 0) continue;
      const side = loc.lat > 0 ? 2 : 1;
      if (t.drop[loc.i] & side) continue;
      // normal pointing back to the road
      const s = loc.lat > 0 ? -1 : 1;
      const nx = loc.nx * s, ny = loc.ny * s;
      c.x += nx * over; c.y += ny * over;
      const j = impulse(c, rx, ry, nx, ny, WALL_E, WALL_MU);
      if (j > hit) { hit = j; hx = px; hy = py; }
    }
    if (hit > 25) {
      c.hitT = 0.25;
      c.events.push({ type: 'wall', v: hit, x: hx, y: hy });
    }
  }

  carCollisions() {
    const cs = this.cars;
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i];
      if (a.fall > 0 || a.ghost > 0) continue;
      for (let j = i + 1; j < cs.length; j++) {
        const b = cs[j];
        if (b.fall > 0 || b.ghost > 0 || a.layer !== b.layer) continue;
        if (Math.abs(a.z - b.z) > 14) continue;
        const dx0 = b.x - a.x, dy0 = b.y - a.y;
        if (dx0 * dx0 + dy0 * dy0 > 44 * 44) continue;
        collidePair(a, b);
      }
    }
  }

  respawn(c) {
    const t = this.track;
    // back to the last safe sample: a few samples behind, away from drops
    let i = t.wrap(c.idx - 8);
    for (let k = 0; k < 80 && (t.gap[i] || t.ramp[i] || t.drop[i] === 3); k++) i = t.wrap(i - 2);
    // in front of a jump: go back far enough to take a run-up
    for (let k = 1; k < 50; k++) if (t.gap[t.wrap(i + k)]) { i = t.wrap(i - (50 - k)); break; }
    const p = t.pointAt(i, 0);
    c.place(p.x, p.y, t.angleAt(i), i);
    c.fall = 0; c.ghost = 1.6; c.boostT = 0;
    c.events.push({ type: 'respawn' });
  }
}

// impulse applies a collision impulse at offset (rx, ry) from the centre
// of car c against an immovable surface with normal (nx, ny). Returns the
// normal impulse (0 when the corner was already moving away).
function impulse(c, rx, ry, nx, ny, e, mu) {
  const vx = c.vx - c.w * ry, vy = c.vy + c.w * rx;
  const vn = vx * nx + vy * ny;
  if (vn >= 0) return 0;
  const rn = rx * ny - ry * nx;
  const j = (-(1 + e) * vn) / (1 / CAR.mass + (rn * rn) / INERTIA);
  c.vx += (j * nx) / CAR.mass; c.vy += (j * ny) / CAR.mass;
  c.w += (rn * j) / INERTIA;
  // friction along the wall
  const tx = -ny, ty = nx;
  const vt = (c.vx - c.w * ry) * tx + (c.vy + c.w * rx) * ty;
  const rt = rx * ty - ry * tx;
  let jt = -vt / (1 / CAR.mass + (rt * rt) / INERTIA);
  jt = Math.max(-mu * j, Math.min(mu * j, jt));
  c.vx += (jt * tx) / CAR.mass; c.vy += (jt * ty) / CAR.mass;
  c.w += (rt * jt) / INERTIA;
  return j;
}

const tmpA = [0, 0, 0, 0], tmpB = [0, 0, 0, 0];

// collidePair resolves a contact between two cars, each modelled as two
// circles on its long axis.
function collidePair(a, b) {
  const ca = Math.cos(a.a), sa = Math.sin(a.a), cb = Math.cos(b.a), sb = Math.sin(b.a);
  tmpA[0] = a.x + ca * C_OFF; tmpA[1] = a.y + sa * C_OFF; tmpA[2] = a.x - ca * C_OFF; tmpA[3] = a.y - sa * C_OFF;
  tmpB[0] = b.x + cb * C_OFF; tmpB[1] = b.y + sb * C_OFF; tmpB[2] = b.x - cb * C_OFF; tmpB[3] = b.y - sb * C_OFF;
  let best = 0, bx = 0, by = 0, nx = 0, ny = 0;
  for (let i = 0; i < 4; i += 2) {
    for (let j = 0; j < 4; j += 2) {
      const dx = tmpB[j] - tmpA[i], dy = tmpB[j + 1] - tmpA[i + 1];
      const d2 = dx * dx + dy * dy, R = 2 * R_CIRCLE;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2) || 0.01, pen = R - d;
      if (pen > best) {
        best = pen; nx = dx / d; ny = dy / d;
        bx = tmpA[i] + nx * R_CIRCLE; by = tmpA[i + 1] + ny * R_CIRCLE;
      }
    }
  }
  if (best <= 0) return;
  // separate
  a.x -= nx * best * 0.5; a.y -= ny * best * 0.5;
  b.x += nx * best * 0.5; b.y += ny * best * 0.5;
  const rax = bx - a.x, ray = by - a.y, rbx = bx - b.x, rby = by - b.y;
  const vax = a.vx - a.w * ray, vay = a.vy + a.w * rax;
  const vbx = b.vx - b.w * rby, vby = b.vy + b.w * rbx;
  const rvx = vbx - vax, rvy = vby - vay;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return;
  const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
  const k = 2 / CAR.mass + (ran * ran) / INERTIA + (rbn * rbn) / INERTIA;
  const j = (-(1 + CAR_E) * vn) / k;
  a.vx -= (j * nx) / CAR.mass; a.vy -= (j * ny) / CAR.mass; a.w -= (ran * j) / INERTIA;
  b.vx += (j * nx) / CAR.mass; b.vy += (j * ny) / CAR.mass; b.w += (rbn * j) / INERTIA;
  // friction
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty;
  const rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
  let jt = -vt / (2 / CAR.mass + (rat * rat) / INERTIA + (rbt * rbt) / INERTIA);
  jt = Math.max(-CAR_MU * j, Math.min(CAR_MU * j, jt));
  a.vx -= (jt * tx) / CAR.mass; a.vy -= (jt * ty) / CAR.mass; a.w -= (rat * jt) / INERTIA;
  b.vx += (jt * tx) / CAR.mass; b.vy += (jt * ty) / CAR.mass; b.w += (rbt * jt) / INERTIA;
  if (j > 30) {
    const ev = { type: 'bump', v: j, x: bx, y: by };
    a.events.push(ev); b.events.push(ev);
    a.hitT = b.hitT = 0.2;
  }
}
