// Captures the screenshots used in README.md and docs/ (docs/images) and
// the arcade cover (deploy/arcade/minimotors.jpg). Needs a running server
// (make dev) and Playwright:  node tools/screenshots.cjs [http://127.0.0.1:8080]
const { chromium, devices } = require('playwright');
const path = require('path');
const base = process.argv[2] || 'http://127.0.0.1:8080';
const root = path.join(__dirname, '..');
const img = (n) => path.join(root, 'docs/images', n);

// autopilot: computer drivers steer the human cars too, so the pictures
// show real racing
async function autopilot(p, pace = 1.05) {
  await p.evaluate(async (pace) => {
    const { Driver } = await import('/js/ai.js');
    const r = window.minimotors.state.race;
    r.humans.forEach((c, k) => r.drivers.push(new Driver(c, r.track, { ...r.diff, ai: pace - k * 0.02, mistakes: 0, rubber: 0 }, 40 + k)));
  }, pace);
}

async function race(p, q, wait, file, opts = {}) {
  await p.goto(`${base}/?unlock=all&${q}`);
  await p.waitForTimeout(600);
  await autopilot(p, opts.pace);
  await p.waitForTimeout(wait);
  if (opts.before) await opts.before(p);
  await p.screenshot({ path: img(file), type: 'jpeg', quality: 86 });
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.error('page error:', e.message));
  await p.goto(base + '/?track=11');
  await p.evaluate(() => localStorage.clear());
  await p.goto(base + '/?track=11');
  await p.waitForTimeout(5000);
  await p.screenshot({ path: img('menu.jpg'), type: 'jpeg', quality: 86 });
  await race(p, 'play=0&humans=1', 9000, 'race-meadow.jpg');
  await race(p, 'play=11&humans=4', 7000, 'race-4players.jpg');
  await race(p, 'play=5&humans=2', 12000, 'race-neon.jpg');
  await race(p, 'play=6&humans=1', 14500, 'race-volcano.jpg');
  await race(p, 'play=2&humans=1', 9500, 'race-harbor.jpg');
  await race(p, 'play=3&humans=1', 8000, 'race-glacier.jpg');
  // setup and results
  await p.goto(base + '/?unlock=all');
  await p.waitForTimeout(1500);
  await p.click('[data-mode=race]');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: img('setup.jpg'), type: 'jpeg', quality: 86 });
  await p.goto(base + '/?unlock=all');
  await p.evaluate(() => window.minimotors.settings.set({ laps: 1, humans: 1 }));
  await p.goto(base + '/?unlock=all&play=8');
  await p.waitForTimeout(600);
  await autopilot(p, 1.12);
  for (let k = 0; k < 60; k++) { if (await p.evaluate(() => window.minimotors.state.screen) === 'results') break; await p.waitForTimeout(1000); }
  await p.waitForTimeout(1500);
  await p.screenshot({ path: img('results.jpg'), type: 'jpeg', quality: 86 });
  await p.evaluate(() => window.minimotors.settings.set({ laps: 3 }));
  await p.goto(base + '/');
  await p.waitForTimeout(1200);
  await p.click('[data-action=settings]');
  await p.waitForTimeout(600);
  await p.screenshot({ path: img('settings.jpg'), type: 'jpeg', quality: 86 });
  await p.click('[data-tab=players]');
  await p.waitForTimeout(500);
  await p.screenshot({ path: img('settings-cars.jpg'), type: 'jpeg', quality: 86 });
  // phone
  const ph = await b.newContext({ ...devices['iPhone 13 landscape'] });
  const q = await ph.newPage();
  await q.goto(base + '/?unlock=all&play=7');
  await q.waitForTimeout(600);
  await autopilot(q);
  await q.waitForTimeout(8000);
  await q.screenshot({ path: img('phone.jpg'), type: 'jpeg', quality: 86 });
  // arcade cover: the demo race with the logo, no menu
  const cc = await b.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const c = await cc.newPage();
  await c.goto(base + '/?track=11');
  await c.waitForTimeout(4500);
  await c.evaluate(() => {
    for (const s of document.querySelectorAll('.screen')) s.classList.remove('active');
    document.body.classList.remove('in-menu');
    const logo = document.querySelector('.logo').cloneNode(true);
    const wrap = document.createElement('section');
    wrap.className = 'screen active'; wrap.append(logo);
    document.getElementById('app').append(wrap);
  });
  await c.waitForTimeout(600);
  await c.screenshot({ path: path.join(root, 'deploy/arcade/minimotors.jpg'), type: 'jpeg', quality: 88 });
  await b.close();
})();
