// Input: keyboard (up to four players on one keyboard), gamepads (one per
// player) and touch controls (player 1). Produces per-player driving
// controls and, for the menus, navigation events.
import * as settings from './settings.js';

const NAV_KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm', NumpadEnter: 'confirm', Escape: 'back', Backspace: 'back',
};

export class Input {
  constructor() {
    this.down = new Set();
    this.listeners = new Set();
    this.capture = null; // key binding capture callback
    this.touch = { steer: 0, gas: false, brake: false, drift: false, boost: false, active: false };
    this.steer = [0, 0, 0, 0];
    this.padPrev = [];
    this.lastPad = 0;
    window.addEventListener('keydown', (e) => this.key(e, true), { capture: true });
    window.addEventListener('keyup', (e) => this.key(e, false), { capture: true });
    window.addEventListener('blur', () => this.down.clear());
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(ev) { for (const fn of [...this.listeners]) fn(ev); }

  bound(code) {
    for (const pk of settings.get().keys) for (const a of Object.keys(pk)) if (pk[a].includes(code)) return true;
    return false;
  }

  key(e, isDown) {
    const t = e.target;
    if (t && t.closest && t.closest('#lang-flags')) return; // the language flags handle their own keys
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
    if (this.capture && isDown) {
      e.preventDefault(); e.stopPropagation();
      const cb = this.capture; this.capture = null;
      cb(e.code === 'Escape' ? null : e.code);
      return;
    }
    if (typing) { if (isDown && e.code === 'Escape') { t.blur(); this.emit({ type: 'nav', dir: 'back', source: 'key' }); } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isDown) {
      if (!e.repeat || !this.down.has(e.code)) this.emit({ type: 'key', code: e.code, repeat: e.repeat });
      this.down.add(e.code);
      const nav = NAV_KEYS[e.code];
      if (nav) this.emit({ type: 'nav', dir: nav, source: 'key', code: e.code, repeat: e.repeat });
    } else this.down.delete(e.code);
    if (this.bound(e.code) || NAV_KEYS[e.code] || e.code === 'KeyP' || e.code === 'Slash') e.preventDefault();
  }

  pressed(codes) { for (const c of codes) if (c && this.down.has(c)) return true; return false; }

  // pads returns the connected gamepads by index.
  pads() {
    if (!navigator.getGamepads) return [];
    return Array.from(navigator.getGamepads()).filter(Boolean);
  }

  // poll reads the gamepads (call once per frame) and turns their buttons
  // into navigation events.
  poll(now) {
    const pads = this.pads();
    pads.forEach((p) => {
      const prev = this.padPrev[p.index] || (this.padPrev[p.index] = {});
      const st = {
        up: p.buttons[12]?.pressed || p.axes[1] < -0.6, down: p.buttons[13]?.pressed || p.axes[1] > 0.6,
        left: p.buttons[14]?.pressed || p.axes[0] < -0.6, right: p.buttons[15]?.pressed || p.axes[0] > 0.6,
        confirm: p.buttons[0]?.pressed, back: p.buttons[1]?.pressed, start: p.buttons[9]?.pressed,
      };
      for (const dir of ['up', 'down', 'left', 'right', 'confirm', 'back']) {
        const rep = dir !== 'confirm' && dir !== 'back';
        if (st[dir] && !prev[dir]) { this.emit({ type: 'nav', dir, source: 'pad', pad: p.index }); prev['t' + dir] = now + 0.4; }
        else if (st[dir] && rep && now > (prev['t' + dir] || 0)) { this.emit({ type: 'nav', dir, source: 'pad', pad: p.index, repeat: true }); prev['t' + dir] = now + 0.12; }
        prev[dir] = !!st[dir];
      }
      if (st.start && !prev.start) this.emit({ type: 'pause', pad: p.index });
      prev.start = !!st.start;
      if (Object.values(st).some(Boolean)) this.lastPad = now;
    });
  }

  // controls returns the driving controls of player p (0-3).
  controls(p, dt, opts = {}) {
    const s = settings.get(), k = s.keys[p];
    let up = this.pressed(k.up), dn = this.pressed(k.down), lf = this.pressed(k.left), rt = this.pressed(k.right);
    let drift = this.pressed(k.drift), boost = this.pressed(k.boost);
    let analog = null, throttle = up ? 1 : 0, brake = dn ? 1 : 0;
    const padIndex = s.players[p].pad;
    if (padIndex >= 0) {
      const pad = this.pads().find((x) => x.index === padIndex);
      if (pad) {
        const b = (i) => pad.buttons[i] ? pad.buttons[i].value || (pad.buttons[i].pressed ? 1 : 0) : 0;
        const ax = pad.axes[0] || 0;
        if (Math.abs(ax) > 0.15) analog = Math.sign(ax) * ((Math.abs(ax) - 0.15) / 0.85);
        if (b(14) > 0.5) lf = true;
        if (b(15) > 0.5) rt = true;
        throttle = Math.max(throttle, b(7), b(0));
        brake = Math.max(brake, b(6), b(1));
        drift = drift || b(2) > 0.5 || b(5) > 0.5;
        boost = boost || b(3) > 0.5 || b(4) > 0.5;
        if (b(12) > 0.5) throttle = 1;
        if (b(13) > 0.5) brake = 1;
      }
    }
    if (p === 0 && this.touch.active) {
      const T = this.touch;
      if (T.steer) analog = T.steer;
      if (T.gas || (opts.autoAccel && !T.brake)) throttle = 1;
      if (T.brake) brake = 1;
      drift = drift || T.drift; boost = boost || T.boost;
    }
    // Digital steering ramps in (and snaps back faster), so taps give small
    // corrections and holding gives full lock.
    const target = (rt ? 1 : 0) - (lf ? 1 : 0);
    let st = this.steer[p];
    if (analog !== null && !target) st = analog;
    else {
      const rate = target === 0 ? 10 : Math.sign(target) !== Math.sign(st) ? 12 : 6;
      st += Math.max(-rate * dt, Math.min(rate * dt, target - st));
    }
    this.steer[p] = st;
    return { throttle, brake, steer: st, drift, boost };
  }

  release() { this.down.clear(); this.steer = [0, 0, 0, 0]; }
}
