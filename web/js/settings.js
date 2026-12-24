// Player settings and progress, kept in localStorage.
import { N_, t } from './i18n.js';

const KEY = 'minimotors.settings.v1';
const PROGRESS = 'minimotors.progress.v1';

export const ACTIONS = [
  { id: 'up', label: N_('Accelerate') },
  { id: 'down', label: N_('Brake / reverse') },
  { id: 'left', label: N_('Steer left') },
  { id: 'right', label: N_('Steer right') },
  { id: 'drift', label: N_('Handbrake / drift') },
  { id: 'boost', label: N_('Nitro') },
];

// Four players on one keyboard. Every action has two slots.
export const DEFAULT_KEYS = [
  { up: ['ArrowUp', ''], down: ['ArrowDown', ''], left: ['ArrowLeft', ''], right: ['ArrowRight', ''], drift: ['ShiftRight', 'Space'], boost: ['Slash', 'Enter'] },
  { up: ['KeyW', ''], down: ['KeyS', ''], left: ['KeyA', ''], right: ['KeyD', ''], drift: ['KeyQ', ''], boost: ['KeyE', ''] },
  { up: ['KeyT', ''], down: ['KeyG', ''], left: ['KeyF', ''], right: ['KeyH', ''], drift: ['KeyR', ''], boost: ['KeyY', ''] },
  { up: ['KeyI', 'Numpad8'], down: ['KeyK', 'Numpad5'], left: ['KeyJ', 'Numpad4'], right: ['KeyL', 'Numpad6'], drift: ['KeyU', 'Numpad0'], boost: ['KeyO', 'NumpadEnter'] },
];

export const PLAYER_COLORS = ['#e63946', '#1e88e5', '#43c463', '#ffc300'];
export const PALETTE = ['#e63946', '#ff7a1f', '#ffc300', '#43c463', '#1fd1b2', '#1e88e5', '#5b4bff', '#b04bff', '#ff4fa3', '#f5f5f5', '#2b2b33', '#8d6e63'];

const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function defaults(server = {}) {
  return {
    players: [0, 1, 2, 3].map((p) => ({
      name: `Player ${p + 1}`, color: PLAYER_COLORS[p], color2: '#ffffff', style: p % 4, pad: p,
    })),
    keys: structuredClone(DEFAULT_KEYS),
    difficulty: server.defaultDifficulty || 'normal',
    laps: server.laps || 3,
    cars: server.cars || 6,
    humans: 1,
    theme: server.defaultTheme || 'auto',
    lighting: 'auto',
    camera: 'follow',
    quality: 'auto',
    particles: true,
    weather: true,
    shake: !reduced,
    minimap: true,
    markers: 'names',
    showFps: false,
    reducedMotion: reduced,
    music: server.music !== false,
    musicVolume: 0.5,
    sounds: server.sounds !== false,
    soundVolume: 0.8,
    engines: true,
    assist: 'auto',
    touch: 'auto',
    autoAccel: true,
    catchup: true,
    lastTrack: 0,
    lastMode: 'race',
    lastCup: 0,
    lang: '', // en | sv | '' = as the browser
  };
}

function merge(base, saved) {
  if (saved === null || saved === undefined) return base;
  if (Array.isArray(base)) {
    if (!Array.isArray(saved)) return base;
    return base.map((b, i) => (i < saved.length ? merge(b, saved[i]) : b));
  }
  if (base && typeof base === 'object') {
    if (typeof saved !== 'object') return base;
    for (const k of Object.keys(base)) if (k in saved) base[k] = merge(base[k], saved[k]);
    return base;
  }
  return typeof base === typeof saved ? saved : base;
}

let server = {};
let current = defaults();
const listeners = new Set();

export function load(srv) {
  server = srv || {};
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* private mode */ }
  current = merge(defaults(server), saved);
  return current;
}

export function get() { return current; }

export function set(patch) {
  current = merge(current, patch);
  save();
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* ignore */ }
  for (const fn of listeners) fn(current);
}

export function reset() {
  current = { ...defaults(server), lang: current.lang };
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  for (const fn of listeners) fn(current);
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// bindKey gives `code` to player p's action, taking it away from wherever
// it was before (a key belongs to one action of one player only).
export function bindKey(p, action, slot, code) {
  const keys = current.keys;
  for (const pk of keys) for (const a of Object.keys(pk)) pk[a] = pk[a].map((c) => (c === code ? '' : c));
  keys[p][action][slot] = code;
  save();
}

// Players start out as "Player 1" and so on. That is the name that is
// stored; it is shown in the player's language.
export function shownName(name) {
  const m = /^Player ([1-4])$/.exec(name);
  return m ? t('Player {n}', { n: m[1] }) : name;
}

export function storedName(name) {
  for (const n of [1, 2, 3, 4]) if (name === t('Player {n}', { n })) return `Player ${n}`;
  return name;
}

export function resetKeys(p) {
  current.keys[p] = structuredClone(DEFAULT_KEYS[p]);
  save();
}

export function keyLabel(code) {
  if (!code) return '—';
  const names = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: t('Space'), Escape: 'Esc', Enter: 'Enter',
    ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt',
    Backspace: 'Bksp', Tab: 'Tab', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', NumpadEnter: 'Num Enter',
  };
  if (names[code]) return names[code];
  let m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
  m = /^Digit(\d)$/.exec(code); if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code); if (m) return 'Num ' + m[1];
  return code;
}

// --- progress: unlocked tracks per difficulty, best laps, cups won -----------

export function progress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS) || '{}') || {}; } catch { return {}; }
}

function saveProgress(p) { try { localStorage.setItem(PROGRESS, JSON.stringify(p)); } catch { /* ignore */ } }

// unlocked returns how many tracks are open on difficulty d (at least 4:
// the whole Bronze Cup).
export function unlocked(d) { return Math.max(4, (progress().unlocked || {})[d] || 4); }

export function unlock(d, count) {
  const p = progress();
  p.unlocked = p.unlocked || {};
  if ((p.unlocked[d] || 4) < count) { p.unlocked[d] = Math.min(12, count); saveProgress(p); return true; }
  return false;
}

export function bestLap(track) { return (progress().laps || {})[track] || 0; }

export function recordLap(track, t) {
  const p = progress();
  p.laps = p.laps || {};
  if (!p.laps[track] || t < p.laps[track]) { p.laps[track] = t; saveProgress(p); return true; }
  return false;
}

export function cupWon(d, cup) { return ((progress().cups || {})[d] || {})[cup] || 0; }

export function recordCup(d, cup, place) {
  const p = progress();
  p.cups = p.cups || {}; p.cups[d] = p.cups[d] || {};
  const old = p.cups[d][cup] || 0;
  if (!old || place < old) { p.cups[d][cup] = place; saveProgress(p); }
}

export function resetProgress() { saveProgress({}); }
