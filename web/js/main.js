// Minimotors: boot, screens, the game loop and the glue between the
// simulation (race.js, physics.js, ai.js), the renderer, sound and the
// server (scores).
import { TRACKS, CUPS } from './tracks.js';
import { Track } from './track.js';
import { Race } from './race.js';
import { STEP, CAR } from './physics.js';
import { Renderer, Camera } from './render.js';
import { Effects } from './effects.js';
import { Hud, fmtTime, ordinal } from './hud.js';
import { Input } from './input.js';
import * as S from './settings.js';
import { DIFFICULTIES, difficulty } from './difficulty.js';
import { SCENERY } from './scenery.js';
import { carSprite, CAR_STYLES, shade } from './sprites.js';
import { audio } from './audio.js';
import { music } from './music.js';
import { api } from './api.js';
import { N_, liveText, locale, onLang, pickLang, setLang, t as tr } from './i18n.js';
import { mountFlags, showFlags } from './flags.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const NAME_RE = /^[\p{L}\p{N} ._-]{1,16}$/u;
const params = new URLSearchParams(location.search);

// Colour themes for the menus. 'auto' follows the scenery of the track.
const THEMES = {
  racing: { page1: '#140a26', page2: '#3b1a5c', page3: '#ff7a59', accent: '#ffd23f', accent2: '#2ef2ff' },
  ocean: { page1: '#04182b', page2: '#0b4870', page3: '#3fc1e0', accent: '#4ff0d0', accent2: '#8fd3ff' },
  sunset: { page1: '#2a0b1f', page2: '#7a2140', page3: '#ff8a3d', accent: '#ffb347', accent2: '#ff5f8f' },
  neon: { page1: '#07031a', page2: '#2a0a5e', page3: '#ff2fa0', accent: '#2ef2ff', accent2: '#ff2fa0' },
  forest: { page1: '#0b2016', page2: '#1d5a35', page3: '#8fd16a', accent: '#c8f560', accent2: '#ffd23f' },
  candy: { page1: '#3a0d35', page2: '#a3306f', page3: '#ff9ccd', accent: '#ffe066', accent2: '#8ff3ff' },
  mono: { page1: '#0d0d10', page2: '#2b2b33', page3: '#9a9aa8', accent: '#f0f0f0', accent2: '#c0c0c8' },
  contrast: { page1: '#000000', page2: '#000000', page3: '#ffffff', accent: '#ffff00', accent2: '#00ffff', glass: 'rgba(0,0,0,0.92)' },
};

const THEME_NAMES = {
  racing: N_('Racing'), ocean: N_('Ocean'), sunset: N_('Sunset'), neon: N_('Neon'), forest: N_('Forest'), candy: N_('Candy'), mono: N_('Mono'), contrast: N_('Contrast'),
};
const MODE_NAMES = { race: N_('Race'), championship: N_('Cup'), timetrial: N_('Time trial') };
const { shownName, storedName } = S;

// --- state ----------------------------------------------------------------------

const server = { online: false, unlockAll: false, version: '', laps: 3, cars: 6 };
const cv = $('#game');
const renderer = new Renderer(cv);
const camera = new Camera();
const fx = new Effects();
const hud = new Hud();
const input = new Input();
const trackCache = new Map();

const state = {
  screen: 'menu', // menu | setup | race | pause | results | scores | settings | help
  stack: [],
  race: null,
  demo: true, // the race running behind the menu
  trackIndex: 0,
  mode: 'race',
  cup: 0,
  champ: null,
  tokens: [],
  acc: 0,
  last: 0,
  overT: 0,
  resultsT: 0,
  quality: 1,
  frameAvg: 16,
  slowFrames: 0,
  fps: 0,
  fpsN: 0,
  fpsT: 0,
  offscreen: [0, 0, 0, 0],
  nitroPrev: new Map(),
  rw: new Map(),
  touch: false,
  safeTop: 0,
};

function track(i) {
  let t = trackCache.get(i);
  if (!t) { t = new Track(TRACKS[i]); trackCache.set(i, t); }
  return t;
}

// --- helpers -----------------------------------------------------------------------

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function btn(text, cls, onClick) {
  const b = el('button', 'btn ' + (cls || ''), text);
  b.type = 'button';
  b.addEventListener('click', (e) => { audio.play('click'); onClick(e); });
  return b;
}

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), ms);
}

const setC = (e, c) => { e.style.setProperty('--c', c); return e; };
const cfg = () => S.get();
const diff = () => difficulty(cfg().difficulty);
const isUnlocked = (i, d = cfg().difficulty) => server.unlockAll || i < S.unlocked(d);

// --- theme -----------------------------------------------------------------------

function applyTheme(sceneryId) {
  const s = cfg();
  let th = THEMES[s.theme];
  if (!th) {
    const ui = (SCENERY[sceneryId] || SCENERY.meadow).ui;
    th = { page1: ui.page1, page2: ui.page2, page3: ui.page3, accent: ui.accent, accent2: shade(ui.page3, 0.35) };
  }
  const r = document.documentElement.style;
  for (const k of ['page1', 'page2', 'page3', 'accent', 'accent2']) r.setProperty('--' + k, th[k]);
  r.setProperty('--glass', th.glass || 'rgba(10, 12, 28, 0.72)');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', th.page1);
  document.body.classList.toggle('reduced', !!s.reducedMotion);
}

// --- screens ------------------------------------------------------------------------

const MENU_SCREENS = new Set(['menu', 'setup', 'pause', 'results', 'scores', 'settings', 'help']);

function show(id, push = true) {
  if (push && state.screen !== id && state.screen !== 'race') state.stack.push(state.screen);
  state.screen = id;
  for (const s of $$('.screen')) s.classList.toggle('active', s.id === id);
  document.body.classList.toggle('in-menu', MENU_SCREENS.has(id));
  $('#race-bar').classList.toggle('hidden', id !== 'race');
  showFlags(id !== 'race');
  updateTouch();
  if (id !== 'race') input.release();
  const scr = $('#' + id);
  if (scr) {
    const f = scr.querySelector('.sel, .chip[aria-checked="true"], .btn.primary, .btn, .tab');
    if (f && !state.touch) setTimeout(() => f.focus({ preventScroll: true }), 30);
  }
}

function back() {
  audio.play('back');
  if (state.screen === 'pause') return resume();
  if (state.screen === 'race') return pause();
  if (state.screen === 'results') return;
  let prev = state.stack.pop() || 'menu';
  if (prev === 'race') prev = 'menu';
  if (prev === 'pause' && !(state.race && !state.demo)) prev = 'menu';
  if (prev === 'menu') { state.stack = []; if (!state.race || !state.demo) startDemo(); }
  show(prev, false);
  if (prev === 'menu') renderMenu();
  if (prev === 'setup') renderSetup();
}

// --- menu ----------------------------------------------------------------------------

function renderMenu() {
  const s = cfg();
  const dp = $('#diff-picker');
  dp.textContent = '';
  for (const d of DIFFICULTIES) {
    const c = setC(el('button', 'chip', tr(d.name)), d.color);
    c.type = 'button';
    c.setAttribute('role', 'radio');
    c.setAttribute('aria-checked', String(d.id === s.difficulty));
    c.addEventListener('click', () => { audio.play('select'); S.set({ difficulty: d.id }); renderMenu(); c.focus(); });
    dp.append(c);
  }
  $('#diff-blurb').textContent = tr(diff().blurb) + (diff().mult !== 1 ? '  ' + tr('Scores ×{n}.', { n: diff().mult.toLocaleString(locale()) }) : '');
  $('#menu-version').textContent = server.version ? 'v' + server.version : '';
  if (state.touch) $('#menu-hint').textContent = tr('Touch controls · tilt your phone sideways for the best view');
}

// --- setup ------------------------------------------------------------------------------

const thumbs = new Map();

function trackThumb(i, w = 320, h = 200) {
  const key = i + ':' + w;
  if (thumbs.has(key)) return thumbs.get(key);
  const t = track(i), sc = SCENERY[t.def.scenery];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, sc.ground); gr.addColorStop(1, shade(sc.ground, -0.25));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const k = Math.min((w - 30) / t.width, (h - 30) / t.height) * 1.12;
  g.translate(w / 2 - (t.minX + t.width / 2) * k, h / 2 - (t.minY + t.height / 2) * k);
  g.scale(k, k);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const path = (from = 0, to = t.n) => { g.beginPath(); for (let i = from; i <= to; i++) g.lineTo(t.x[i % t.n], t.y[i % t.n]); };
  g.strokeStyle = sc.verge; g.lineWidth = (t.def.width + 70); path(); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = t.def.width + 16; path(); g.stroke();
  g.strokeStyle = sc.road; g.lineWidth = t.def.width; path(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 10; g.setLineDash([40, 40]); path(); g.stroke(); g.setLineDash([]);
  // flyover on top
  for (let i = 0; i < t.n; i++) {
    if (!t.bridge[i]) continue;
    let j = i; while (j < t.n && t.bridge[j]) j++;
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = t.def.width + 30; path(i, j); g.stroke();
    g.strokeStyle = shade(sc.road, 0.1); g.lineWidth = t.def.width; path(i, j); g.stroke();
    i = j;
  }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(t.x[0], t.y[0], 30, 0, 7); g.fill();
  g.fillStyle = '#111'; g.beginPath(); g.arc(t.x[0], t.y[0], 18, 0, 7); g.fill();
  thumbs.set(key, c);
  return c;
}

function cloneCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

function openSetup(mode) {
  const s = cfg();
  state.mode = mode;
  S.set({ lastMode: mode });
  state.trackIndex = Math.min(s.lastTrack || 0, 11);
  if (!isUnlocked(state.trackIndex)) state.trackIndex = 0;
  state.cup = s.lastCup || 0;
  show('setup');
  renderSetup();
}

function renderSetup() {
  const s = cfg(), mode = state.mode;
  $('#setup-title').textContent = mode === 'championship' ? tr('Championship') : mode === 'timetrial' ? tr('Time Trial') : tr('Quick Race');
  // humans
  const hs = $('#humans-seg'); hs.textContent = '';
  for (let n = 1; n <= 4; n++) {
    const c = el('button', 'chip', `${n}P`); c.title = n === 1 ? tr('1 player') : tr('{n} players', { n });
    c.type = 'button'; c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', String(s.humans === n));
    c.addEventListener('click', () => { audio.play('select'); S.set({ humans: n, cars: Math.max(s.cars, n) }); renderSetup(); });
    hs.append(c);
  }
  // players
  const pl = $('#player-list'); pl.textContent = '';
  for (let p = 0; p < s.humans; p++) {
    const P = s.players[p];
    const row = setC(el('div', 'player-row'), P.color);
    const sw = setC(el('button', 'swatch'), P.color);
    sw.type = 'button'; sw.title = tr('Change colour');
    sw.addEventListener('click', () => {
      const i = S.PALETTE.indexOf(P.color);
      const used = s.players.slice(0, s.humans).map((x) => x.color);
      let j = i;
      for (let k = 1; k <= S.PALETTE.length; k++) { j = (i + k) % S.PALETTE.length; if (!used.includes(S.PALETTE[j])) break; }
      P.color = S.PALETTE[j]; S.save(); audio.play('select'); renderSetup();
    });
    const inp = el('input'); inp.value = shownName(P.name); inp.maxLength = 16; inp.setAttribute('aria-label', tr('Name of player {n}', { n: p + 1 }));
    inp.addEventListener('change', () => { const v = inp.value.trim(); if (NAME_RE.test(v)) { P.name = storedName(v); S.save(); } else inp.value = shownName(P.name); });
    const k = s.keys[p];
    const keys = el('span', 'keys', state.touch && p === 0 ? tr('touch') : [k.up[0], k.left[0], k.down[0], k.right[0]].map(S.keyLabel).join(' '));
    row.append(sw, inp, keys);
    pl.append(row);
  }
  // options
  const fill = (sel, items, val) => {
    sel.textContent = '';
    for (const [v, label] of items) { const o = el('option', '', label); o.value = v; if (String(v) === String(val)) o.selected = true; sel.append(o); }
  };
  const cars = $('#opt-cars'), laps = $('#opt-laps'), od = $('#opt-diff');
  fill(cars, [2, 3, 4, 5, 6, 7, 8].filter((n) => n >= s.humans).map((n) => [n, n]), Math.max(s.cars, s.humans));
  fill(laps, [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, n]), s.laps);
  fill(od, DIFFICULTIES.map((d) => [d.id, tr(d.name)]), s.difficulty);
  cars.disabled = mode === 'timetrial';
  cars.onchange = () => S.set({ cars: +cars.value });
  laps.onchange = () => S.set({ laps: +laps.value });
  od.onchange = () => { S.set({ difficulty: od.value }); renderSetup(); };
  // tracks or cups
  const grid = $('#track-grid'); grid.textContent = '';
  if (mode === 'championship') {
    $('#pick-title').textContent = tr('Cup');
    CUPS.forEach((cup, ci) => {
      const open = server.unlockAll || cup.tracks.every((i) => isUnlocked(i));
      const card = setC(el('button', 'track-card cup-card' + (open ? '' : ' locked') + (ci === state.cup ? ' sel' : '')), cup.color);
      card.type = 'button';
      card.append(el('span', 'cup-name', tr(cup.name)));
      card.append(el('span', 'cup-tracks', cup.tracks.map((i) => tr(TRACKS[i].name)).join(' · ')));
      const won = S.cupWon(s.difficulty, cup.id);
      if (won) card.append(el('span', 'cup-medal', ['', '🥇', '🥈', '🥉'][won] || '🏁'));
      card.addEventListener('click', () => {
        if (!open) { toast(tr('Finish on the podium of the previous cup to open this one.')); return; }
        audio.play('select'); state.cup = ci; S.set({ lastCup: ci }); renderSetup();
      });
      card.addEventListener('dblclick', () => open && startFromSetup());
      grid.append(card);
    });
    const cup = CUPS[state.cup];
    let bl = $('#setup .blurb'); if (!bl) { bl = el('p', 'blurb'); grid.after(bl); }
    bl.textContent = tr('{n} races. Points: 10, 8, 6, 5, 4, 3, 2, 1. Finish on the podium to open the next cup.', { n: cup.tracks.length });
  } else {
    $('#pick-title').textContent = tr('Track');
    TRACKS.forEach((t, i) => {
      const open = isUnlocked(i);
      const card = el('button', 'track-card' + (open ? '' : ' locked') + (i === state.trackIndex ? ' sel' : ''));
      card.type = 'button';
      card.setAttribute('aria-label', open ? tr(t.name) : tr('{track} (locked)', { track: tr(t.name) }));
      card.append(cloneCanvas(trackThumb(i)));
      card.append(el('span', 'tc-num', String(i + 1)));
      card.append(el('span', 'tc-name', tr(t.name)));
      const bl = S.bestLap(t.id);
      if (bl) card.append(el('span', 'tc-best', '⏱ ' + fmtTime(bl)));
      card.addEventListener('click', () => {
        if (!open) { toast(tr('Win the race on the track before this one (or a cup) to open it.')); return; }
        audio.play('select'); state.trackIndex = i; S.set({ lastTrack: i }); renderSetup();
        $$('#track-grid .track-card')[i].focus({ preventScroll: true });
      });
      card.addEventListener('dblclick', () => open && startFromSetup());
      grid.append(card);
    });
    let bl = $('#setup .blurb'); if (!bl) { bl = el('p', 'blurb'); grid.after(bl); }
    const t = TRACKS[state.trackIndex];
    bl.textContent = tr(t.blurb) + (mode === 'timetrial' ? '  ' + tr('Alone on the track: beat the clock.') : '');
    // the demo behind the menu shows the selected track
    if (state.demo && (!state.race || state.race.track.id !== t.id)) startDemo(state.trackIndex);
  }
}

function startFromSetup() {
  audio.unlock();
  if (state.mode === 'championship') startChampionship(state.cup);
  else startRace(state.trackIndex, state.mode);
}

// --- races -------------------------------------------------------------------------------

function humansOpts(n) {
  const s = cfg();
  return s.players.slice(0, n).map((p) => ({ name: p.name, color: p.color, color2: p.color2, style: p.style }));
}

function setupRace(race, demo) {
  state.race = race;
  state.demo = demo;
  state.acc = 0;
  state.overT = 0;
  state.offscreen = [0, 0, 0, 0];
  state.nitroPrev.clear();
  state.rw.clear();
  fx.clear();
  hud.msgs = [];
  audio.stopEngines();
  const s = cfg();
  renderer.setTrack(race.track, { light: s.lighting, weather: s.weather });
  camera.init = false;
  applyTheme(race.track.def.scenery);
  const cars = demo ? [race.cars[0]] : race.humans;
  camera.update(0, cars, race.track, renderer.w, renderer.h, s.camera, 1);
  renderer.prewarm(camera.x, camera.y, camera.zoom, demo ? 4 : 16);
}

function startDemo(i) {
  const idx = i ?? Math.floor(Math.random() * Math.min(TRACKS.length, server.unlockAll ? 12 : 12));
  const race = new Race({
    track: track(idx), laps: 99, humans: [], cars: 6, difficulty: difficulty('hard'), mode: 'demo',
    seed: 1 + Math.floor(Math.random() * 1e6), countdown: 0.01,
  });
  setupRace(race, true);
  music.play('menu', 3);
}

async function fetchTokens(n, level) {
  state.tokens = [];
  if (!server.online) return;
  try {
    const d = cfg().difficulty;
    for (let p = 0; p < n; p++) state.tokens[p] = (await api.round(d, level)).token;
  } catch { state.tokens = []; }
}

function startRace(i, mode, champ = null) {
  const s = cfg();
  const humans = s.humans;
  const race = new Race({
    track: track(i), laps: s.laps, humans: humansOpts(humans),
    cars: Math.max(humans, s.cars), difficulty: diff(), mode,
    seed: champ ? champ.seed : 1 + Math.floor(Math.random() * 1e6),
  });
  race.trackIndex = i;
  setupRace(race, false);
  state.stack = [];
  if (!champ) { state.champ = null; fetchTokens(humans, i + 1); }
  show('race', false);
  music.play(TRACKS[i].music, i + 7);
  for (const c of race.humans) audio.engine('car' + c.id, true);
}

function startChampionship(ci) {
  const cup = CUPS[ci];
  state.champ = { cup: ci, idx: 0, seed: 1 + Math.floor(Math.random() * 1e6), points: new Map(), scores: [], best: [], races: [] };
  fetchTokens(cfg().humans, cup.tracks[cup.tracks.length - 1] + 1);
  startRace(cup.tracks[0], 'championship', state.champ);
}

function restart() {
  const r = state.race;
  if (!r || state.demo) return;
  if (state.champ) startRace(r.trackIndex, 'championship', state.champ);
  else startRace(r.trackIndex, r.mode);
}

function pause() {
  if (state.screen !== 'race' || !state.race || state.race.state === 'finished') return;
  audio.stopEngines();
  renderPause();
  show('pause', false);
  state.stack = ['race'];
}

function renderPause() {
  if (state.race && !state.demo) $('#pause-sub').textContent = `${tr(state.race.track.name)} · ${tr(diff().name)}`;
}

function resume() {
  if (!state.race || state.demo) return;
  state.stack = [];
  state.last = performance.now();
  show('race', false);
}

function quitToMenu() {
  state.champ = null;
  state.stack = [];
  startDemo();
  show('menu', false);
  renderMenu();
}

// --- per step: controls, events, catch-up ------------------------------------------------

function applyControls(race) {
  const s = cfg();
  for (const c of race.humans) {
    if (c.finished) continue;
    const ctl = input.controls(c.player, STEP, { autoAccel: s.autoAccel && state.touch });
    if (race.state !== 'racing') { c.ctl.throttle = 0; c.ctl.brake = 0; c.ctl.steer = ctl.steer; c.ctl.drift = false; c.ctl.boost = false; continue; }
    // steering help on the easy levels: pull gently towards the road
    const assist = s.assist === 'off' ? 0 : diff().assist;
    let steer = ctl.steer;
    if (assist > 0 && Math.abs(steer) < 0.5) {
      const t = race.track, i = t.wrap(c.idx + 10);
      let da = Math.atan2(t.y[i] - c.y, t.x[i] - c.x) - c.a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (c.fwd > 0) steer += Math.max(-1, Math.min(1, da * 2)) * assist * (1 - Math.abs(steer) * 2);
    }
    c.ctl.throttle = ctl.throttle; c.ctl.brake = ctl.brake; c.ctl.steer = Math.max(-1, Math.min(1, steer));
    c.ctl.drift = ctl.drift; c.ctl.boost = ctl.boost;
  }
}

// catchUp puts a human driver who has dropped off the shared screen back
// on the road just behind the leading human (only with two or more humans
// on one screen).
function catchUp(race, dt) {
  const s = cfg();
  if (state.demo || race.humans.length < 2 || !s.catchup || race.state !== 'racing') return;
  const active = race.humans.filter((c) => !c.finished);
  if (active.length < 2) return;
  const lead = active.reduce((a, b) => (b.progress > a.progress ? b : a));
  const t = race.track, L = t.length;
  for (const c of active) {
    if (c === lead || c.fall > 0) { state.offscreen[c.player] = 0; continue; }
    const vis = camera.visible(c.x, c.y, renderer.w, renderer.h, -40);
    state.offscreen[c.player] = vis ? 0 : state.offscreen[c.player] + dt;
    if (state.offscreen[c.player] < 1.2) continue;
    state.offscreen[c.player] = 0;
    c.idx = lead.idx;
    race.world.respawn(c);
    c.events.length = 0;
    let d = t.s[lead.idx] - t.s[c.idx]; if (d < 0) d += L;
    c.dist = Math.min(lead.dist - d, race.laps * L - 60);
    c.sPos = t.s[c.idx]; c.sLast = c.sPos;
    const lap = Math.max(c.lap, Math.floor(c.dist / L));
    if (lap !== c.lap) { c.lap = lap; c.lapStart = race.time; }
    c.started = true;
    c.progress = c.dist;
    fx.text(c.x, c.y - 30, tr('CATCH UP!'), c.color, 18);
    audio.play('respawn');
  }
}

function soundFor(c, base = 1) {
  if (!c) return base;
  const vis = camera.visible(c.x, c.y, renderer.w, renderer.h, -80);
  return base * (c.human ? 1 : vis ? 0.55 : 0.12);
}

function hazardKind(race) { return SCENERY[race.track.def.scenery].hazard || 'void'; }

function burst(x, y, n, o) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = (o.speed || 100) * (0.4 + Math.random() * 0.8);
    fx.spawn({ x, y, vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0), z: o.z || 0, vz: o.vz ? o.vz * (0.6 + Math.random() * 0.8) : 0, g: o.g || 0,
      life: (o.life || 0.6) * (0.6 + Math.random() * 0.6), size: (o.size || 4) * (0.6 + Math.random() * 0.8), grow: o.grow || 0,
      color: Array.isArray(o.color) ? o.color[i % o.color.length] : o.color, kind: o.kind || 'puff', drag: o.drag ?? 2, add: o.add, alpha: o.alpha ?? 1,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, optional: i > (o.keep ?? 2) });
  }
}

function handleEvents(race) {
  const s = cfg(), demo = state.demo;
  for (const e of race.events) {
    const c = e.car;
    const human = c && c.human && !demo;
    switch (e.type) {
      case 'count': if (!demo) { audio.play('count'); } break;
      case 'go':
        if (!demo) { audio.play('go'); for (const h of race.humans) { const p = h.player; input.steer[p] = 0; } }
        break;
      case 'lap': {
        if (demo || !c.human) break;
        const last = c.lap === race.laps - 1;
        if (c.lap < race.laps) {
          if (e.record && c.lap > 0) { hud.message(tr('LAP RECORD!'), '#9be7ff', 1.6, 0.8); audio.play('bestlap'); }
          else if (last) { hud.message(tr('FINAL LAP'), '#ffd23f', 1.8, 0.9); audio.play('finallap'); }
          else audio.play('lap');
          fx.text(c.x, c.y - 34, fmtTime(e.time), e.best ? '#9be7ff' : '#fff', 16);
        }
        if (S.recordLap(race.track.id, e.time) && race.mode !== 'demo') c.newLapRecord = true;
        break;
      }
      case 'finish':
        if (human) {
          const msg = race.mode === 'timetrial' ? tr('FINISH!') : e.place === 1 ? tr('YOU WIN!') : ordinal(e.place) + '!';
          hud.message(race.humans.length > 1 ? `${shownName(c.name)}: ${msg}` : msg, e.place <= 3 ? '#ffd23f' : '#fff', 2.6, race.humans.length > 1 ? 0.7 : 1.2);
          audio.play(e.place === 1 || race.mode === 'timetrial' ? 'win' : e.place <= 3 ? 'finish' : 'lose');
          burst(c.x, c.y, 60, { speed: 260, color: ['#ffd23f', '#ff4f6d', '#2ef2ff', '#7ee06a', '#fff'], kind: 'confetti', life: 1.6, size: 4, drag: 1.5, z: 10, vz: 260, g: 420, keep: 30 });
        }
        break;
      case 'overtake':
        if (human && race.time > 3) { state.overT = 0.4; audio.play('overtake', { vol: 0.6 }); }
        break;
      case 'raceOver':
        if (!demo) state.resultsT = 2.6;
        break;
      case 'wall': {
        const v = e.v || 0;
        if (v > 40) audio.play('wall', { vol: soundFor(c, Math.min(1, v / 380)) });
        if (v > 80) burst(e.x, e.y, Math.min(14, v / 30), { speed: v * 0.6, color: '#ffe8a0', kind: 'spark', life: 0.35, drag: 4, add: true });
        if (human && v > 180 && s.shake) fx.shake = Math.max(fx.shake, Math.min(14, v / 40));
        break;
      }
      case 'bump': {
        const v = e.v || 0;
        if (v > 30 && (c === undefined || c.id < (e.other?.id ?? 99))) audio.play('bump', { vol: soundFor(c, Math.min(1, v / 300)) });
        if (v > 60) burst(e.x, e.y, Math.min(10, v / 25), { speed: v * 0.5, color: '#fff6d0', kind: 'spark', life: 0.3, drag: 4, add: true });
        if (human && v > 160 && s.shake) fx.shake = Math.max(fx.shake, Math.min(10, v / 40));
        break;
      }
      case 'jump': audio.play('jump', { vol: soundFor(c) }); break;
      case 'land':
        audio.play('land', { vol: soundFor(c, Math.min(1, (e.v || 200) / 400)) });
        burst(c.x, c.y, 10, { speed: 120, color: rgbaOf(SCENERY[race.track.def.scenery].verge, 0.7), size: 7, grow: 14, life: 0.6 });
        if (human && s.shake) fx.shake = Math.max(fx.shake, 5);
        break;
      case 'fall': {
        const hz = hazardKind(race);
        if (hz === 'water') {
          audio.play('splash', { vol: soundFor(c) });
          burst(c.x, c.y, 26, { speed: 160, color: ['#d8f4ff', '#8fd3ff', '#ffffff'], kind: 'drop', life: 0.8, size: 3.5, z: 2, vz: 240, g: 600, keep: 10 });
          fx.spawn({ x: c.x, y: c.y, kind: 'ring', color: 'rgba(255,255,255,0.8)', size: 8, grow: 70, life: 0.8, drag: 0 });
        } else if (hz === 'lava') {
          audio.play('sizzle', { vol: soundFor(c) });
          burst(c.x, c.y, 24, { speed: 90, color: '#ff8a3d', kind: 'flame', life: 0.9, size: 9, vz: 80, g: -30, add: true, keep: 10 });
          burst(c.x, c.y, 10, { speed: 40, color: 'rgba(60,50,50,0.6)', size: 10, grow: 30, life: 1.4 });
        } else audio.play('fall', { vol: soundFor(c) });
        if (human) hud.message(race.humans.length > 1 ? `${shownName(c.name)}: ${tr('OOPS!')}` : tr('OOPS!'), '#ff8a8a', 1.2, 0.7);
        break;
      }
      case 'boost':
        audio.play('boost', { vol: soundFor(c, e.pad ? 0.7 : 1) });
        break;
      case 'feature': {
        const f = e.f;
        if (f.type === 'oil' && c.speed > 120) { audio.play('oil', { vol: soundFor(c) }); if (human) fx.text(c.x, c.y - 30, tr('OIL!'), '#c8a0ff', 16); }
        else if (f.type === 'puddle' && c.speed > 80) {
          audio.play('puddle', { vol: soundFor(c) });
          burst(c.x, c.y, 16, { speed: 140, vx: c.vx * 0.3, vy: c.vy * 0.3, color: ['#d8f4ff', '#a8d8ff'], kind: 'drop', life: 0.5, size: 3, z: 2, vz: 160, g: 600 });
        }
        break;
      }
      case 'driftEnd':
        if (human && e.t > 1) {
          const pts = Math.round(e.t * 10) * 10;
          fx.text(c.x, c.y - 30, tr('DRIFT {n}s', { n: e.t.toFixed(1) }), '#ffd23f', 14 + Math.min(8, e.t * 2));
          if (e.t > 1.6) audio.play('drift', { vol: 0.7 });
          void pts;
        }
        break;
      case 'respawn': if (human) audio.play('respawn'); break;
    }
  }
  race.events.length = 0;
  // nitro cells
  if (!demo) for (const c of race.humans) {
    const before = state.nitroPrev.get(c.id) ?? c.nitro;
    if (Math.floor(c.nitro * 4) > Math.floor(before * 4) && c.nitro >= 0.25) audio.play('nitroReady', { vol: 0.6 });
    state.nitroPrev.set(c.id, c.nitro);
  }
}

function rgbaOf(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// carEffects: tyre marks, smoke, dust, splashes and nitro flames (per frame).
function carEffects(race, dt) {
  const s = cfg(), sc = SCENERY[race.track.def.scenery];
  const parts = s.particles && !s.reducedMotion;
  const snow = sc.groundTex === 'snow';
  const dust = rgbaOf(snow ? '#ffffff' : sc.verge, snow ? 0.8 : 0.55);
  for (const c of race.cars) {
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    const rx = c.x - ca * 11, ry = c.y - sa * 11;
    const wl = [rx + sa * 7, ry - ca * 7, rx - sa * 7, ry + ca * 7];
    const prev = state.rw.get(c.id);
    state.rw.set(c.id, wl);
    if (!camera.visible(c.x, c.y, renderer.w, renderer.h, -120)) continue;
    const speed = Math.hypot(c.vx, c.vy);
    const grounded = c.z < 2 && c.fall <= 0;
    const sliding = grounded && speed > 90 && (c.slip > 0.22 || (c.ctl.brake > 0.5 && c.fwd > 200));
    if (prev && sliding && c.surface !== 'off') {
      const a = Math.min(1, (c.slip - 0.15) * 2.5);
      fx.mark(prev[0], prev[1], wl[0], wl[1], a, 3.4);
      fx.mark(prev[2], prev[3], wl[2], wl[3], a, 3.4);
    }
    if (!parts) continue;
    if (sliding && c.surface !== 'off' && Math.random() < 0.6) {
      fx.spawn({ x: wl[Math.random() < 0.5 ? 0 : 2], y: wl[Math.random() < 0.5 ? 1 : 3], vx: -c.vx * 0.1 + (Math.random() - 0.5) * 30, vy: -c.vy * 0.1 + (Math.random() - 0.5) * 30,
        life: 0.9, size: 5, grow: 22, color: snow ? 'rgba(255,255,255,0.55)' : 'rgba(225,225,230,0.38)', drag: 2.5, optional: true });
    }
    if (grounded && speed > 120 && (c.surface === 'off' || c.surface === 'sand') && Math.random() < 0.7) {
      fx.spawn({ x: rx, y: ry, vx: -c.vx * 0.2 + (Math.random() - 0.5) * 60, vy: -c.vy * 0.2 + (Math.random() - 0.5) * 60,
        life: 0.8, size: 6, grow: 20, color: c.surface === 'sand' ? 'rgba(230,200,140,0.6)' : dust, drag: 2.2, optional: true });
    }
    if (grounded && speed > 120 && c.surface === 'puddle' && Math.random() < 0.8) {
      fx.spawn({ x: rx, y: ry, vx: -sa * (Math.random() - 0.5) * 220, vy: ca * (Math.random() - 0.5) * 220, z: 1, vz: 120, g: 600, kind: 'drop', life: 0.5, size: 2.5, color: '#cfefff', optional: true });
    }
    if (c.boostT > 0 && Math.random() < 0.9) {
      fx.spawn({ x: c.x - ca * 20, y: c.y - sa * 20, z: c.z, vx: -ca * 160 + c.vx * 0.6, vy: -sa * 160 + c.vy * 0.6, life: 0.32, size: 6, kind: 'flame', drag: 5, add: true });
    }
    if (c.ghost > 0 && Math.random() < 0.15) {
      fx.spawn({ x: c.x + (Math.random() - 0.5) * 30, y: c.y + (Math.random() - 0.5) * 30, kind: 'spark', vx: 0, vy: -40, life: 0.4, color: '#fff', add: true, optional: true });
    }
  }
  void dt;
}

// engines: the human cars always, plus the three nearest computer cars.
function engines(race) {
  const s = cfg();
  if (!audio.ctx || !s.sounds || !s.engines || state.screen !== 'race') { audio.stopEngines(); return; }
  const W = renderer.w, zoom = camera.zoom;
  const ai = race.cars.filter((c) => !c.human && c.fall <= 0)
    .map((c) => ({ c, d: Math.hypot(c.x - camera.x, c.y - camera.y) }))
    .sort((a, b) => a.d - b.d).slice(0, race.humans.length > 1 ? 2 : 3);
  const want = new Set();
  const n = race.humans.length;
  for (const c of race.humans) {
    want.add('car' + c.id);
    const pan = ((c.x - camera.x) * zoom) / (W / 2);
    audio.updateEngine('car' + c.id, c.fwd ?? Math.hypot(c.vx, c.vy), c.ctl.throttle, c.slip, c.fall > 0 ? 0.2 : 1 / Math.sqrt(n), pan * 0.6, CAR.vmax);
  }
  for (const { c, d } of ai) {
    const vol = Math.max(0, 1 - d / (900 / zoom)) * 0.35;
    if (vol <= 0.01) continue;
    want.add('car' + c.id);
    audio.updateEngine('car' + c.id, Math.hypot(c.vx, c.vy), c.ctl.throttle, c.slip, vol, ((c.x - camera.x) * zoom) / (W / 2), CAR.vmax);
  }
  for (const id of [...audio.engines.keys()]) if (!want.has(id)) audio.engine(id, false);
}

// --- the loop ------------------------------------------------------------------------------

function frame(now) {
  requestAnimationFrame(frame);
  const dtRaw = state.last ? (now - state.last) / 1000 : 1 / 60;
  state.last = now;
  const dt = Math.min(0.1, dtRaw);
  input.poll(now / 1000);
  const race = state.race;
  const s = cfg();
  if (!race) return;
  const running = state.screen === 'race' || (state.demo && state.screen !== 'pause') || (state.screen === 'results' && !state.demo);
  if (running) {
    state.acc += dt;
    let n = 0;
    while (state.acc >= STEP && n < 14) {
      if (!state.demo) applyControls(race);
      race.step();
      handleEvents(race);
      state.acc -= STEP; n++;
    }
    if (n === 14) state.acc = 0;
    catchUp(race, dt);
    carEffects(race, dt);
    fx.update(dt);
    hud.update(dt);
    if (state.resultsT > 0) { state.resultsT -= dt; if (state.resultsT <= 0) showResults(); }
    if (state.demo && race.state === 'finished') startDemo();
  }
  const alpha = running ? state.acc / STEP : 1;
  // camera
  let follow;
  if (state.demo) follow = [race.order[0]];
  else follow = race.humans.filter((c) => !c.finished || race.state === 'finished');
  if (!follow.length) follow = race.humans;
  camera.update(running ? dt : 0, follow, race.track, renderer.w, renderer.h, state.demo ? 'follow' : s.camera, alpha);
  const markers = state.demo || s.markers === 'off' ? null : race.humans.length > 1 && s.markers === 'names' ? 'names' : 'arrows';
  renderer.draw(race, fx, camera, alpha, { dt: running ? dt : 0, shake: s.shake, markers, tileBudget: race.state === 'countdown' ? 6 : state.demo ? 1 : 2 });
  if (!state.demo && (state.screen === 'race' || state.screen === 'pause')) {
    const g = renderer.g;
    g.setTransform(renderer.dpr, 0, 0, renderer.dpr, 0, 0);
    hud.draw(g, race, renderer, renderer.w, renderer.h, { minimap: s.minimap, touch: state.touch && state.screen === 'race', safeTop: state.safeTop, safeBottom: 0, flags: state.screen !== 'race' });
  }
  if (!state.demo && running) engines(race); else if (audio.engines.size) audio.stopEngines();
  // frame timing: fps counter and automatic quality
  state.fpsN++; state.fpsT += dtRaw;
  if (state.fpsT >= 0.5) {
    state.fps = Math.round(state.fpsN / state.fpsT); state.fpsN = 0; state.fpsT = 0;
    if (s.showFps) $('#fps').textContent = `${state.fps} fps · ${renderer.quality ? 'high' : 'low'}`;
  }
  if (s.quality === 'auto' && running && document.visibilityState === 'visible') {
    state.frameAvg += (dtRaw * 1000 - state.frameAvg) * 0.05;
    if (state.frameAvg > 24 && state.quality === 1) { state.slowFrames += dtRaw; if (state.slowFrames > 3) setQuality(0); }
    else state.slowFrames = Math.max(0, state.slowFrames - dtRaw * 0.5);
  }
}

function setQuality(q) {
  state.quality = q;
  renderer.quality = q;
  fx.quality = q;
  renderer.tiles.clear();
  resize();
}

function applyQuality() {
  const s = cfg();
  const q = s.quality === 'low' ? 0 : s.quality === 'high' ? 1 : state.quality;
  state.quality = q; renderer.quality = q; fx.quality = q;
  $('#fps').classList.toggle('hidden', !s.showFps);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const cap = renderer.quality ? 2 : 1.25;
  renderer.resize(w, h, Math.min(cap, window.devicePixelRatio || 1));
  renderer.tiles.clear();
  const st = getComputedStyle(document.documentElement);
  state.safeTop = parseFloat(st.getPropertyValue('--safe-t')) || 0;
}

// --- touch ---------------------------------------------------------------------------------

function updateTouch() {
  const s = cfg();
  const on = s.touch === 'on' || (s.touch === 'auto' && state.touch);
  input.touch.active = on && state.screen === 'race';
  $('#touch').classList.toggle('hidden', !(on && state.screen === 'race'));
}

function setupTouch() {
  const pad = $('#touch');
  const active = new Map(); // pointerId -> button
  const apply = () => {
    const T = input.touch;
    const held = new Set(active.values());
    T.steer = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    T.gas = held.has('gas'); T.brake = held.has('brake'); T.drift = held.has('drift'); T.boost = held.has('boost');
    for (const b of $$('.t-btn', pad)) b.classList.toggle('on', held.has(b.dataset.t));
  };
  const at = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.dataset && e.dataset.t ? e.dataset.t : null; };
  pad.addEventListener('pointerdown', (e) => {
    const t = at(e.clientX, e.clientY); if (!t) return;
    e.preventDefault(); active.set(e.pointerId, t); apply();
    try { e.target.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
  });
  pad.addEventListener('pointermove', (e) => {
    if (!active.has(e.pointerId)) return;
    const t = at(e.clientX, e.clientY);
    // slide between the steering buttons, keep others held
    if (t && t !== active.get(e.pointerId) && (['left', 'right'].includes(t) === ['left', 'right'].includes(active.get(e.pointerId)))) { active.set(e.pointerId, t); apply(); }
  });
  const up = (e) => { if (active.delete(e.pointerId)) apply(); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); pad.addEventListener('lostpointercapture', up);
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('touchstart', () => {
    if (!state.touch) { state.touch = true; document.body.classList.add('touch'); updateTouch(); if (state.screen === 'menu') renderMenu(); }
  }, { passive: true, once: true });
}

// --- results ---------------------------------------------------------------------------------

function showResults() {
  const race = state.race;
  if (!race || state.demo || state.screen === 'results') return;
  audio.stopEngines();
  const res = race.results || race.score();
  const champ = state.champ;
  const d = cfg().difficulty;
  const i = race.trackIndex;
  // championship points
  if (champ) {
    for (const r of res) {
      const key = r.car.name;
      const e = champ.points.get(key) || { name: r.car.name, color: r.car.color, human: r.car.human, player: r.car.player, pts: 0, score: 0, best: 0 };
      e.pts += r.champ; e.score += r.score;
      if (r.best && (!e.best || r.best < e.best)) e.best = r.best;
      champ.points.set(key, e);
    }
    champ.races.push(i);
    champ.idx++;
  }
  const cup = champ ? CUPS[champ.cup] : null;
  const champOver = champ && champ.idx >= cup.tracks.length;
  // unlocks
  const humansRes = res.filter((r) => r.car.human);
  const bestPlace = Math.min(...humansRes.map((r) => r.place));
  let unlockedMsg = () => '';
  if (!server.unlockAll && race.mode === 'race' && bestPlace === 1 && i + 1 < TRACKS.length && S.unlock(d, i + 2)) unlockedMsg = () => tr('New track unlocked: {track}!', { track: tr(TRACKS[i + 1].name) });
  let standings = null;
  if (champ) {
    standings = [...champ.points.values()].sort((a, b) => b.pts - a.pts || b.score - a.score);
    if (champOver) {
      const hp = Math.min(...standings.map((e, k) => (e.human ? k + 1 : 99)));
      if (hp <= 3) {
        S.recordCup(d, cup.id, hp);
        const last = Math.max(...cup.tracks);
        if (!server.unlockAll && last + 1 < TRACKS.length && S.unlock(d, last + 5)) unlockedMsg = () => tr('{cup} unlocked!', { cup: tr(CUPS[Math.min(2, champ.cup + 1)].name) });
      }
    }
  }
  // What the screen says, drawn again when the language changes. The score
  // entry is separate: it holds what the player has typed.
  const raceNo = champ ? champ.idx : 0;
  state.renderResults = () => {
    // title
    const title = champ ? (champOver ? tr('{cup}: final standings', { cup: tr(cup.name) }) : tr('{cup}: race {n} of {total}', { cup: tr(cup.name), n: raceNo, total: cup.tracks.length }))
      : race.mode === 'timetrial' ? tr('Time trial') : bestPlace === 1 ? tr('Victory!') : bestPlace <= 3 ? tr('Podium!') : tr('Race over');
    $('#results-title').textContent = title;
    $('#results-sub').textContent = [tr(race.track.name), tr(difficulty(d).name), race.laps === 1 ? tr('1 lap') : tr('{n} laps', { n: race.laps }), unlockedMsg()].filter(Boolean).join(' · ');
    // podium
    const pod = $('#podium'); pod.textContent = '';
    const top = champ && champOver ? standings.slice(0, 3).map((e) => ({ name: e.name, color: e.color, human: e.human }))
      : res.slice(0, 3).map((r) => ({ name: r.car.name, color: r.car.color, human: r.car.human, car: r.car }));
    for (const k of [1, 0, 2]) {
      const e = top[k]; if (!e) continue;
      const st = el('div', `step s${k + 1}`);
      const who = setC(el('span', 'who'), e.color); who.append(setC(el('span', 'dot'), e.color), document.createTextNode(shownName(e.name)));
      st.append(who, el('span', 'pl', String(k + 1)));
      const car = e.car || race.cars.find((c) => c.name === e.name);
      if (car) {
        const spr = carSprite(car.color, car.color2, car.style, 2);
        const cc = document.createElement('canvas'); cc.className = 'car'; cc.width = spr.body.width; cc.height = spr.body.height;
        cc.getContext('2d').drawImage(spr.body, 0, 0);
        st.append(cc);
      }
      pod.append(st);
    }
    // table
    const tb = $('#results-table'); tb.textContent = '';
    const head = el('tr');
    const cols = ['#', N_('Driver'), N_('Time'), N_('Best lap'), ...(champ ? [N_('Pts'), N_('Total')] : [N_('Drift'), N_('Score')])];
    for (const c of cols) { const th = el('th', /Pts|Total|Score|Drift/.test(c) ? 'num' : '', tr(c)); head.append(th); }
    tb.append(head);
    const winTime = res[0]?.time || 0;
    for (const r of res) {
      const line = el('tr', (r.car.human ? 'me ' : '') + (['gold', 'silver', 'bronze'][r.place - 1] || ''));
      line.append(el('td', '', String(r.place)));
      const nm = el('td'); nm.append(setC(el('span', 'dot'), r.car.color), document.createTextNode(shownName(r.car.name))); line.append(nm);
      line.append(el('td', '', r.dnf && r.car.human ? tr('DNF') : r.place === 1 || race.mode === 'timetrial' ? fmtTime(r.time) : (r.dnf ? '≈+' : '+') + (r.time - winTime).toFixed(2)));
      line.append(el('td', '', fmtTime(r.best) + (r.lapBonus ? ' ★' : '')));
      if (champ) {
        line.append(el('td', 'num', '+' + r.champ));
        line.append(el('td', 'num', String(champ.points.get(r.car.name)?.pts ?? 0)));
      } else {
        line.append(el('td', 'num', String(r.drift)));
        line.append(el('td', 'num', r.car.human ? String(r.score) : '—'));
      }
      tb.append(line);
    }
    if (champ) {
      const sep = el('tr'); const td = el('th', '', tr('Championship standings')); td.colSpan = cols.length; sep.append(td); tb.append(sep);
      standings.forEach((e, k) => {
        const line = el('tr', (e.human ? 'me ' : '') + (['gold', 'silver', 'bronze'][k] || ''));
        line.append(el('td', '', String(k + 1)));
        const nm = el('td'); nm.append(setC(el('span', 'dot'), e.color), document.createTextNode(shownName(e.name))); line.append(nm);
        line.append(el('td', '', ''), el('td', '', fmtTime(e.best)), el('td', 'num', ''), el('td', 'num', String(e.pts)));
        tb.append(line);
      });
    }
    // buttons
    const foot = $('#results-foot'); foot.textContent = '';
    if (champ && !champOver) {
      foot.append(btn(tr('Quit cup'), '', () => quitToMenu()));
      foot.append(btn(tr('Next race: {track} ▶', { track: tr(TRACKS[cup.tracks[champ.idx]].name) }), 'primary big', () => startRace(cup.tracks[champ.idx], 'championship', champ)));
    } else {
      foot.append(btn(tr('Menu'), '', () => quitToMenu()));
      foot.append(btn(tr('Change track'), '', () => { const m = race.mode === 'championship' ? 'championship' : race.mode; state.champ = null; startDemo(champ ? undefined : i); state.stack = ['menu']; openSetup(m); }));
      foot.append(btn(champ ? tr('Race the cup again ↻') : tr('Race again ↻'), 'primary big', () => (champ ? startChampionship(champ.cup) : startRace(i, race.mode))));
    }
  };
  state.renderResults();
  // score entry (end of a race, or end of a championship)
  const entry = $('#entry'); entry.textContent = '';
  if (!champ || champOver) {
    const subs = race.humans.map((c) => {
      const p = c.player;
      if (champ) {
        const e = champ.points.get(c.name);
        const place = standings.indexOf(e) + 1;
        return { p, car: c, score: e.score, position: place, races: champ.races.length, drift: 0, best: e.best, level: Math.max(...champ.races) + 1, mode: 'championship' };
      }
      const r = res.find((x) => x.car === c);
      return { p, car: c, score: r.score, position: r.place, races: 1, drift: r.drift, best: r.best, level: i + 1, mode: race.mode };
    });
    if (champ) subs.forEach((sb) => { sb.drift = Math.min(sb.score, Math.round(res.find((r) => r.car === sb.car)?.drift || 0)); });
    scoreEntry(entry, subs);
  }
  music.play('results', 5);
  state.stack = [];
  show('results', false);
}

async function scoreEntry(area, subs) {
  const d = cfg().difficulty;
  let table = null;
  if (server.online) { try { table = (await api.scores(d)).scores || []; } catch { table = null; } }
  const per = server.perTable || 10;
  const qualifies = (score) => score > 0 && (!table || table.length < per || score > table[table.length - 1].score);
  let focused = false;
  for (const sb of subs) {
    const tok = state.tokens[sb.p];
    const payload = (name) => ({ name, score: sb.score, level: Math.min(12, sb.level), difficulty: d, mode: sb.mode, position: sb.position, races: sb.races,
      drift: Math.min(sb.drift, sb.score), bestLapMs: Math.round((sb.best || 0) * 1000), token: tok });
    if (!server.online || !tok) {
      if (!server.online && sb.p === 0) { const p = el('p', 'sub'); area.append(p); liveText(p, () => tr('Offline: scores are not saved.')); }
      continue;
    }
    if (!qualifies(sb.score)) {
      // Not a top-10 score: still report the round (an arcade launcher
      // notices the end of a round by this request).
      submit(payload(sb.car.name), null);
      continue;
    }
    const row = setC(el('form', 'entry-row'), sb.car.color);
    const pts = el('span', 'pts');
    const inp = el('input'); inp.value = shownName(sb.car.name); inp.maxLength = 16; inp.setAttribute('aria-label', tr('Name for {name}', { name: inp.value }));
    const ok = el('button', 'btn primary'); ok.type = 'submit';
    const st = el('span', 'state');
    row.append(pts, inp, ok, st);
    liveText(pts, () => tr('{n} pts', { n: sb.score }));
    liveText(ok, () => tr('Save score'));
    liveText(st, () => tr('Top 10!'));
    row.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const name = inp.value.trim().replace(/\s+/g, ' ');
      if (!NAME_RE.test(name)) { toast(tr('Use 1–16 letters, digits, spaces, . - or _')); inp.focus(); return; }
      ok.disabled = true; inp.disabled = true;
      const P = cfg().players[sb.p]; if (P && P.name !== storedName(name)) { P.name = storedName(name); S.save(); }
      await submit(payload(storedName(name)), st);
    });
    area.append(row);
    if (!focused && !state.touch) { focused = true; setTimeout(() => { inp.focus(); inp.select(); }, 120); }
  }
}

async function submit(sub, stateEl) {
  try {
    const r = await api.submit(sub);
    if (stateEl) liveText(stateEl, () => (r.rank ? tr('Saved: #{rank} on {difficulty}!', { rank: r.rank, difficulty: tr(difficulty(sub.difficulty).name) }) : tr('Saved.')));
    if (stateEl && r.rank) audio.play('bestlap');
  } catch (err) {
    if (stateEl) liveText(stateEl, () => tr('Could not save: {error}', { error: tr(err.message) }));
  }
}

// --- top 10 -------------------------------------------------------------------------------------

let scoresTab = '';

async function openScores(d = cfg().difficulty) {
  show('scores');
  await renderScores(d);
}

async function renderScores(d) {
  const tabs = $('#score-tabs'); tabs.textContent = '';
  for (const x of DIFFICULTIES) {
    const t = setC(el('button', 'tab' + (x.id === d ? ' on' : ''), tr(x.name)), x.color);
    t.type = 'button'; t.dataset.id = x.id; t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', String(x.id === d));
    t.addEventListener('click', () => { audio.play('select'); openScoresTab(x.id); });
    tabs.append(t);
  }
  await openScoresTab(d, true);
}

async function openScoresTab(d, first) {
  scoresTab = d;
  for (const t of $$('#score-tabs .tab')) { const on = t.dataset.id === d; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); }
  const tb = $('#score-table'); tb.textContent = '';
  if (!server.online) { tb.append(el('caption', 'empty', tr('The scores are kept by the server, which cannot be reached.'))); return; }
  let list = [];
  try { list = (await api.scores(d)).scores || []; } catch (err) { tb.append(el('caption', 'empty', tr('Could not load the scores: {error}', { error: tr(err.message) }))); return; }
  if (!list.length) { tb.append(el('caption', 'empty', tr('No scores on {difficulty} yet. Be the first!', { difficulty: tr(difficulty(d).name) }))); return; }
  const head = el('tr');
  for (const c of ['#', N_('Name'), N_('Score'), N_('Mode'), N_('Track'), N_('Place'), N_('Best lap'), N_('Date')]) head.append(el('th', c === 'Score' ? 'num' : '', tr(c)));
  tb.append(head);
  list.forEach((e, k) => {
    const line = el('tr', ['gold', 'silver', 'bronze'][k] || '');
    line.append(el('td', '', String(k + 1)), el('td', '', shownName(e.name)), el('td', 'num', e.score.toLocaleString(locale())));
    line.append(el('td', '', tr(MODE_NAMES[e.mode] || e.mode || '')));
    line.append(el('td', '', e.mode === 'championship' ? tr('{n} races', { n: e.races }) : tr(TRACKS[e.level - 1]?.name || '')));
    line.append(el('td', '', e.position ? ordinal(e.position) : ''));
    line.append(el('td', '', e.bestLapMs ? fmtTime(e.bestLapMs / 1000) : ''));
    line.append(el('td', '', e.date ? new Date(e.date).toLocaleDateString(locale()) : ''));
    tb.append(line);
  });
  void first;
}

// --- settings --------------------------------------------------------------------------------------

let settingsTab = 'controls';
let settingsPlayer = 0;

function row(label, hint, control) {
  const r = el('div', 'set-row');
  const l = el('span', 'lbl', label);
  if (hint) l.append(el('span', 'hint', hint));
  r.append(l, control);
  return r;
}

function toggle(key, after) {
  const t = el('button', 'toggle'); t.type = 'button'; t.setAttribute('role', 'switch');
  t.setAttribute('aria-checked', String(!!cfg()[key]));
  t.addEventListener('click', () => { audio.play('select'); S.set({ [key]: !cfg()[key] }); t.setAttribute('aria-checked', String(!!cfg()[key])); after && after(); });
  return t;
}

function select(key, items, after) {
  const s = el('select');
  for (const [v, label] of items) { const o = el('option', '', label); o.value = v; if (String(cfg()[key]) === String(v)) o.selected = true; s.append(o); }
  s.addEventListener('change', () => { const v = typeof cfg()[key] === 'number' ? +s.value : s.value; S.set({ [key]: v }); after && after(); });
  return s;
}

function slider(key, after) {
  const s = el('input'); s.type = 'range'; s.min = 0; s.max = 1; s.step = 0.05; s.value = cfg()[key];
  s.addEventListener('input', () => { S.set({ [key]: +s.value }); after && after(); });
  return s;
}

function openSettings() { show('settings'); renderSettings(); }

function renderSettings() {
  const s = cfg();
  for (const t of $$('#settings-tabs .tab')) { const on = t.dataset.tab === settingsTab; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); }
  const body = $('#settings-body'); body.textContent = '';
  const ptabs = () => {
    const w = el('div', 'ptabs');
    for (let p = 0; p < 4; p++) {
      const b = setC(el('button', 'chip' + (p === settingsPlayer ? ' on' : ''), tr('Player {n}', { n: p + 1 })), s.players[p].color);
      b.type = 'button'; b.addEventListener('click', () => { audio.play('select'); settingsPlayer = p; renderSettings(); });
      w.append(b);
    }
    return w;
  };
  const sound = () => { audio.configure(cfg()); if (!cfg().music) music.stop(); else if (state.race) music.play(state.demo ? 'menu' : TRACKS[state.race.trackIndex ?? 0].music, state.demo ? 3 : (state.race.trackIndex ?? 0) + 7); };
  if (settingsTab === 'controls') {
    body.append(ptabs());
    const p = settingsPlayer;
    const grid = el('div', 'key-grid');
    grid.append(el('span'), el('h3', '', tr('Key')), el('h3', '', tr('Alternative')));
    for (const a of S.ACTIONS) {
      grid.append(el('span', 'lbl', tr(a.label)));
      for (let slot = 0; slot < 2; slot++) {
        const k = el('button', 'keycap', S.keyLabel(s.keys[p][a.id][slot])); k.type = 'button';
        k.addEventListener('click', () => {
          k.textContent = tr('press a key…'); k.classList.add('listening');
          input.capture = (code) => {
            k.classList.remove('listening');
            if (code === 'Backspace' || code === 'Delete') S.bindKey(p, a.id, slot, '');
            else if (code && code !== 'KeyP') S.bindKey(p, a.id, slot, code);
            else if (code === 'KeyP') toast(tr('P is the pause key.'));
            audio.play('select'); renderSettings();
          };
        });
        grid.append(k);
      }
    }
    const kr = row(tr('Keys'), tr('Click a key, then press the new one (Esc cancels, Backspace clears). A key belongs to one player only.'), grid); kr.classList.add('stack'); body.append(kr);
    body.append(row(tr('Reset keys'), '', btn(tr('Default keys for player {n}', { n: p + 1 }), '', () => { S.resetKeys(p); renderSettings(); })));
    const padSel = el('select');
    for (const [v, l] of [[-1, tr('None')], ...[0, 1, 2, 3].map((n) => [n, tr('Gamepad {n}', { n: n + 1 })])]) { const o = el('option', '', l); o.value = v; if (s.players[p].pad === v) o.selected = true; padSel.append(o); }
    padSel.addEventListener('change', () => { s.players[p].pad = +padSel.value; S.save(); });
    const pads = input.pads().map((x) => `${x.index + 1}: ${x.id.slice(0, 32)}`).join(' · ') || tr('none connected (press a button)');
    body.append(row(tr('Gamepad'), tr('Right trigger or A: gas · left trigger or B: brake · X/RB: drift · Y/LB: nitro · Start: pause. Connected: {pads}', { pads }), padSel));
    body.append(row(tr('Touch controls'), tr('On phones and tablets: steering on the left, pedals on the right'), select('touch', [['auto', tr('Automatic')], ['on', tr('Always')], ['off', tr('Off')]], updateTouch)));
    body.append(row(tr('Automatic gas (touch)'), tr('The car accelerates unless you brake'), toggle('autoAccel')));
    body.append(row(tr('Pause'), '', el('span', 'hint', tr('Esc, P or gamepad Start'))));
  } else if (settingsTab === 'players') {
    body.append(ptabs());
    const p = settingsPlayer, P = s.players[p];
    const name = el('input'); name.value = shownName(P.name); name.maxLength = 16;
    name.addEventListener('change', () => { const v = name.value.trim(); if (NAME_RE.test(v)) { P.name = storedName(v); S.save(); } else name.value = shownName(P.name); });
    body.append(row(tr('Name'), tr('1–16 letters, digits, spaces, . - _'), name));
    const pal = (key) => {
      const w = el('div', 'palette');
      for (const c of S.PALETTE) {
        const b = setC(el('button', 'swatch'), c); b.type = 'button'; b.title = c;
        b.setAttribute('aria-checked', String(P[key] === c));
        b.addEventListener('click', () => { audio.play('select'); P[key] = c; S.save(); renderSettings(); });
        w.append(b);
      }
      return w;
    };
    body.append(row(tr('Body colour'), '', pal('color')));
    body.append(row(tr('Stripe colour'), '', pal('color2')));
    const styles = el('div', 'palette');
    CAR_STYLES.forEach((nm, k) => {
      const b = el('button', 'chip' + (P.style === k ? ' on' : '')); b.type = 'button';
      const spr = carSprite(P.color, P.color2, k, 2);
      const c = document.createElement('canvas'); c.className = 'car-preview'; c.width = 120; c.height = 66;
      const g = c.getContext('2d'), bw = spr.body.width, bh = spr.body.height, kk = Math.min(110 / bw, 60 / bh); g.drawImage(spr.body, 60 - (bw * kk) / 2, 33 - (bh * kk) / 2, bw * kk, bh * kk);
      b.append(c, el('div', '', tr(nm)));
      b.addEventListener('click', () => { audio.play('select'); P.style = k; S.save(); renderSettings(); });
      styles.append(b);
    });
    body.append(row(tr('Car'), '', styles));
  } else if (settingsTab === 'look') {
    const look = () => { applyTheme(state.race ? state.race.track.def.scenery : 'meadow'); };
    const redraw = () => { applyQuality(); resize(); if (state.race) renderer.setTrack(state.race.track, { light: cfg().lighting, weather: cfg().weather }); };
    body.append(row(tr('Theme'), tr('Menu colours. Automatic follows the scenery of the track.'), select('theme', [['auto', tr('Automatic')], ...Object.keys(THEMES).map((k) => [k, tr(THEME_NAMES[k])])], look)));
    body.append(row(tr('Lighting'), tr('Time of day on every track'), select('lighting', [['auto', tr('Track default')], ['day', tr('Day')], ['sunset', tr('Sunset')], ['dusk', tr('Dusk')], ['night', tr('Night')]], redraw)));
    body.append(row(tr('Camera'), tr('Follow the cars, or see the whole track'), select('camera', [['follow', tr('Follow')], ['overview', tr('Whole track')]])));
    body.append(row(tr('Quality'), tr('Automatic lowers the detail when the frame rate drops'), select('quality', [['auto', tr('Automatic')], ['high', tr('High')], ['low', tr('Low (faster)')]], redraw)));
    body.append(row(tr('Weather'), tr('Rain, snow, leaves…'), toggle('weather', redraw)));
    body.append(row(tr('Particles'), tr('Smoke, dust and splashes'), toggle('particles')));
    body.append(row(tr('Screen shake'), '', toggle('shake')));
    body.append(row(tr('Minimap'), '', toggle('minimap')));
    body.append(row(tr('Player markers'), tr('Arrows over the human cars'), select('markers', [['names', tr('With names')], ['arrows', tr('Arrows')], ['off', tr('Off')]])));
    body.append(row(tr('Reduced motion'), tr('Fewer animations and effects'), toggle('reducedMotion', look)));
    body.append(row(tr('Frame rate'), '', toggle('showFps', applyQuality)));
  } else if (settingsTab === 'sound') {
    body.append(row(tr('Music'), tr('A tune for every track'), toggle('music', sound)));
    body.append(row(tr('Music volume'), '', slider('musicVolume', sound)));
    body.append(row(tr('Sound effects'), '', toggle('sounds', sound)));
    body.append(row(tr('Effects volume'), '', slider('soundVolume', sound)));
    body.append(row(tr('Engine sounds'), '', toggle('engines', sound)));
  } else if (settingsTab === 'game') {
    body.append(row(tr('Difficulty'), tr(diff().blurb), select('difficulty', DIFFICULTIES.map((d) => [d.id, tr(d.name)]), renderSettings)));
    body.append(row(tr('Laps'), '', select('laps', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, n]))));
    body.append(row(tr('Cars on the grid'), tr('Computer drivers fill the grid'), select('cars', [2, 3, 4, 5, 6, 7, 8].map((n) => [n, n]))));
    body.append(row(tr('Steering help'), tr('On Super Easy and Easy the car is nudged towards the road'), select('assist', [['auto', tr('By difficulty')], ['off', tr('Off')]])));
    body.append(row(tr('Catch-up'), tr('With several players: a car that drops off the screen is put back next to the leader'), toggle('catchup')));
    body.append(row(tr('Progress'), tr('Unlocked tracks, cups and best laps'), btn(tr('Reset progress'), 'danger', () => { if (confirm(tr('Forget unlocked tracks, cups and best laps?'))) { S.resetProgress(); thumbs.clear(); toast(tr('Progress reset.')); } })));
    body.append(row(tr('Settings'), tr('Keys, players, look and sound'), btn(tr('Reset all settings'), 'danger', () => { if (confirm(tr('Reset all settings?'))) { S.reset(); applyAll(); renderSettings(); toast(tr('Settings reset.')); } })));
  }
}

// --- help ------------------------------------------------------------------------------------------

function renderHelp() {
  const s = cfg(), k = (p, a) => S.keyLabel(s.keys[p][a][0]);
  const b = $('#help-body'); b.textContent = '';
  const cols = el('div', 'cols');
  const card = (title, lines) => {
    const c = el('div', 'card'); c.append(el('h3', '', title));
    for (const l of lines) { const p = el('p'); if (Array.isArray(l)) { p.append(el('b', '', l[0] + ' ')); p.append(document.createTextNode(l[1])); } else p.textContent = l; c.append(p); }
    return c;
  };
  for (let p = 0; p < 4; p++) {
    cols.append(card(tr('Player {n}', { n: p + 1 }), [
      [tr('Drive'), `${k(p, 'up')} ${k(p, 'left')} ${k(p, 'down')} ${k(p, 'right')}`],
      [tr('Drift'), k(p, 'drift')], [tr('Nitro'), k(p, 'boost')],
    ]));
  }
  b.append(cols);
  b.append(card(tr('Racing'), [
    [tr('Drift'), tr('Hold the drift key in a corner: the tail slides out. Drifting fills your nitro bar and scores drift points.')],
    [tr('Nitro'), tr('Each quarter of the bar is one boost. Boost pads on the road give a free one.')],
    [tr('Hazards'), tr('Oil spins you, puddles and sand slow you down, ice has almost no grip. Fall into the water, lava or off a jump and you are put back on the road.')],
    [tr('Jumps'), tr('Hit the ramps at full speed to clear the gap.')],
  ]));
  b.append(card(tr('Modes'), [
    [tr('Quick race'), tr('One race. Win to unlock the next track.')],
    [tr('Championship'), tr('A cup of four races (or all twelve in the Grand Tour). Finish on the podium to open the next cup.')],
    [tr('Time trial'), tr('Alone on the track against the clock.')],
    [tr('Score'), tr('Finishing place, drift points and the fastest lap, multiplied by the difficulty (×0.5 on Super Easy to ×2 on Insane).')],
  ]));
  b.append(card(tr('Gamepads and touch'), [
    [tr('Gamepad'), tr('Right trigger: gas · left trigger: brake · stick or d-pad: steer · X or RB: drift · Y or LB: nitro · Start: pause.')],
    [tr('Touch'), tr('Left and right on the left side of the screen, pedals, drift and nitro on the right.')],
  ]));
}

// --- navigation with keys and gamepads (menus) -----------------------------------------------------

function focusables() {
  const scr = $('#' + state.screen);
  if (!scr) return [];
  return $$('button:not(:disabled), input, select', scr).filter((e) => e.offsetParent !== null);
}

function moveFocus(dir) {
  const list = focusables();
  if (!list.length) return;
  const cur = document.activeElement;
  let i = list.indexOf(cur);
  if (i < 0) { list[0].focus(); return; }
  // spatial: pick the nearest element in the direction
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bd = Infinity;
  for (const e of list) {
    if (e === cur) continue;
    const q = e.getBoundingClientRect();
    const x = q.left + q.width / 2, y = q.top + q.height / 2;
    const dx = x - cx, dy = y - cy;
    const ok = dir === 'up' ? dy < -4 : dir === 'down' ? dy > 4 : dir === 'left' ? dx < -4 : dx > 4;
    if (!ok) continue;
    const along = dir === 'up' || dir === 'down' ? Math.abs(dy) : Math.abs(dx);
    const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    const d = along + across * 2.2;
    if (d < bd) { bd = d; best = e; }
  }
  if (!best) best = list[(i + (dir === 'up' || dir === 'left' ? -1 : 1) + list.length) % list.length];
  best.focus();
  best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  audio.play('click', { vol: 0.5 });
}

function onNav(ev) {
  if (input.capture) return;
  if (ev.type === 'pause') {
    if (state.screen === 'race') pause(); else if (state.screen === 'pause') resume();
    return;
  }
  if (ev.type === 'key') {
    if (ev.code === 'KeyP' && !ev.repeat) {
      if (state.screen === 'race') pause(); else if (state.screen === 'pause') resume();
    }
    return;
  }
  if (ev.type !== 'nav') return;
  // Esc pauses the race (and resumes from the pause menu, through back())
  if (state.screen === 'race') { if (ev.code === 'Escape' && !ev.repeat) pause(); return; }
  audio.unlock();
  const a = document.activeElement;
  const typing = a && (a.tagName === 'INPUT' || a.tagName === 'SELECT');
  if (ev.dir === 'back') { if (!ev.repeat && !(typing && ev.source === 'key' && ev.code === 'Backspace')) back(); return; }
  if (ev.dir === 'confirm') {
    if (ev.source === 'pad') { if (a && a.click && a !== document.body) a.click(); else focusables()[0]?.focus(); }
    return; // keys: the browser clicks the focused button itself
  }
  if (typing && ev.source === 'key') return;
  if (ev.source === 'key' && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(ev.code)) return;
  // the difficulty chips in the menu: left/right changes difficulty
  if (state.screen === 'menu' && a && a.classList.contains('chip') && (ev.dir === 'left' || ev.dir === 'right')) {
    const i = DIFFICULTIES.findIndex((d) => d.id === cfg().difficulty);
    const j = Math.max(0, Math.min(DIFFICULTIES.length - 1, i + (ev.dir === 'left' ? -1 : 1)));
    if (j !== i) { S.set({ difficulty: DIFFICULTIES[j].id }); renderMenu(); $$('#diff-picker .chip')[j].focus(); audio.play('select'); }
    return;
  }
  moveFocus(ev.dir);
}

function fullscreen() {
  const d = document;
  if (d.fullscreenElement) d.exitFullscreen?.();
  else d.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
}

// --- wiring ------------------------------------------------------------------------------------------

function applyAll() {
  const s = cfg();
  audio.configure(s);
  applyQuality();
  applyTheme(state.race ? state.race.track.def.scenery : 'meadow');
  updateTouch();
}

function wire() {
  document.addEventListener('click', (e) => {
    audio.unlock();
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const act = b.dataset.action;
    if (act !== 'start') audio.play('click');
    switch (act) {
      case 'mode': openSetup(b.dataset.mode); break;
      case 'scores': openScores(); break;
      case 'settings': openSettings(); break;
      case 'help': renderHelp(); show('help'); break;
      case 'back': back(); break;
      case 'start': audio.play('go'); startFromSetup(); break;
      case 'resume': resume(); break;
      case 'restart': restart(); break;
      case 'quit': quitToMenu(); break;
      case 'fullscreen': fullscreen(); break;
    }
  });
  $('#btn-pause').addEventListener('click', () => pause());
  $('#settings-tabs').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (!t) return;
    audio.play('select'); settingsTab = t.dataset.tab; renderSettings();
  });
  input.on(onNav);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (state.screen === 'race') pause(); music.stop(); audio.stopEngines(); }
    else if (cfg().music) music.play(state.screen === 'race' && state.race ? TRACKS[state.race.trackIndex].music : state.screen === 'results' ? 'results' : 'menu', state.screen === 'race' && state.race ? state.race.trackIndex + 7 : state.screen === 'results' ? 5 : 3);
  });
  window.addEventListener('gamepadconnected', (e) => toast(tr('Gamepad {n} connected', { n: e.gamepad.index + 1 })));
  // the first touch or key wakes the audio (browsers need a gesture)
  const wake = () => { if (audio.unlock()) { audio.configure(cfg()); if (state.demo) music.play('menu', 3); } };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
  S.onChange(() => audio.configure(cfg()));
}

// relabel draws again what setLang() cannot translate by itself.
function relabel() {
  renderMenu();
  renderPause();
  if (state.screen === 'setup') renderSetup();
  if (state.screen === 'scores') renderScores(scoresTab);
  if (state.screen === 'settings') renderSettings();
  if (state.screen === 'help') renderHelp();
  if (state.screen === 'results') state.renderResults();
}

async function boot() {
  setLang(pickLang(S.load({}).lang)); // before the page is filled in
  let srv = {};
  try { srv = await api.config(); server.online = true; } catch { server.online = false; }
  Object.assign(server, srv || {});
  S.load(srv);
  mountFlags((code) => S.set({ lang: code }));
  onLang(relabel);
  if (params.get('unlock') === 'all') server.unlockAll = true;
  state.touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  if (state.touch) document.body.classList.add('touch');
  if (params.get('quality')) S.set({ quality: params.get('quality') });
  resize();
  applyAll();
  wire();
  setupTouch();
  renderMenu();
  const t = params.get('track');
  startDemo(t !== null && TRACKS[+t] ? +t : undefined);
  show('menu', false);
  $('#app').classList.remove('booting');
  requestAnimationFrame(frame);
  // ?play=<track index> starts a race at once (handy for testing and for kiosks)
  if (params.get('play') !== null) {
    const i = Math.max(0, Math.min(11, +params.get('play') || 0));
    if (params.get('humans')) S.set({ humans: Math.max(1, Math.min(4, +params.get('humans'))) });
    if (params.get('mode') === 'championship') startChampionship(Math.max(0, Math.min(3, +params.get('cup') || 0)));
    else startRace(i, params.get('mode') === 'timetrial' ? 'timetrial' : 'race');
  }
  if ('serviceWorker' in navigator) { /* no service worker: the game is served live */ }
}

// For tests and screenshots.
window.minimotors = { state, renderer, camera, settings: S, startRace, startDemo, showResults, track };

boot();
