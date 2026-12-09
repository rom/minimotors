// Races between computer drivers: every track can be finished on every
// difficulty, laps are counted, and harder drivers are faster.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../../web/js/tracks.js';
import { Track } from '../../web/js/track.js';
import { Race } from '../../web/js/race.js';
import { DIFFICULTIES, difficulty } from '../../web/js/difficulty.js';

function run(track, diffId, laps = 2, extra = {}) {
  const race = new Race({ track, laps, humans: [], cars: 6, difficulty: difficulty(diffId), mode: 'demo', seed: 11, countdown: 0.01, ...extra });
  let steps = 0, falls = 0;
  while (race.state !== 'finished' && steps < 120 * 240) {
    race.step(); steps++;
    for (const e of race.events) if (e.type === 'fall') falls++;
    race.events.length = 0;
  }
  return { race, falls };
}

test('six difficulties with increasing score multipliers', () => {
  assert.equal(DIFFICULTIES.length, 6);
  for (let i = 1; i < 6; i++) assert.ok(DIFFICULTIES[i].mult > DIFFICULTIES[i - 1].mult);
});

for (const def of TRACKS) {
  test(`computer drivers finish ${def.id}`, () => {
    const { race } = run(new Track(def), 'normal');
    assert.equal(race.state, 'finished');
    const res = race.results;
    assert.equal(res.length, 6);
    assert.ok(res.filter((r) => !r.dnf).length >= 5, 'nearly everybody finished');
    for (const r of res) if (!r.dnf) assert.equal(r.car.lapTimes.length, 2);
  });
}

test('insane drivers are faster than super easy ones', () => {
  const t = new Track(TRACKS[0]);
  const slow = run(t, 'super-easy').race.results[0].time;
  const fast = run(t, 'insane').race.results[0].time;
  assert.ok(fast < slow * 0.85, `${fast} < ${slow}`);
});

test('a human who does nothing finishes last and scores little', () => {
  const t = new Track(TRACKS[0]);
  const race = new Race({ track: t, laps: 1, humans: [{ name: 'Idle', color: '#fff' }], cars: 4, difficulty: difficulty('normal'), mode: 'race', seed: 3, countdown: 0.01 });
  let steps = 0;
  while (race.state !== 'finished' && steps < 120 * 120) { race.step(); race.events.length = 0; steps++; }
  assert.equal(race.state, 'finished');
  const me = race.results.find((r) => r.car.human);
  assert.equal(me.place, 4);
  assert.ok(me.dnf);
  assert.ok(me.score < 200);
});

test('laps cannot be cut: driving backwards over the line counts nothing', () => {
  const t = new Track(TRACKS[0]);
  const race = new Race({ track: t, laps: 1, humans: [{ name: 'Cheat', color: '#fff' }], cars: 2, difficulty: difficulty('normal'), mode: 'race', seed: 3, countdown: 0.01 });
  const c = race.humans[0];
  race.step();
  c.ctl.brake = 1; // reverse
  for (let i = 0; i < 120 * 6; i++) { c.ctl.brake = 1; c.ctl.throttle = 0; race.step(); race.events.length = 0; }
  assert.equal(c.lap, 0);
  assert.ok(c.dist < 0);
});
