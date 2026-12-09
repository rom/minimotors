// Runs all-AI races on every track and prints lap times, falls and
// stuck cars: a quick check of tracks, physics and the computer drivers.
import { TRACKS } from '../web/js/tracks.js';
import { Track } from '../web/js/track.js';
import { Race } from '../web/js/race.js';
import { difficulty } from '../web/js/difficulty.js';
const diffId = process.argv[2] || 'normal';
const only = process.argv[3];
for (const def of TRACKS) {
  if (only && def.id !== only) continue;
  const track = new Track(def);
  const race = new Race({ track, laps: 3, humans: [], cars: 6, difficulty: difficulty(diffId), mode: 'demo', seed: 7, countdown: 0.01 });
  let falls = 0, walls = 0, steps = 0;
  while (race.state !== 'finished' && steps < 120 * 400) {
    race.step(); steps++;
    for (const e of race.events) { if (e.type === 'fall') falls++; if (e.type === 'wall') walls++; }
    race.events.length = 0;
  }
  const r = race.results || [];
  const laps = r.map((x) => x.best ? x.best.toFixed(1) : '-').join(' ');
  console.log(`${def.id.padEnd(10)} t=${race.time.toFixed(1)}s state=${race.state} best laps: ${laps} falls=${falls} walls=${walls} dnf=${r.filter((x) => x.dnf).length} avg=${(track.length / Math.min(...r.map(x=>x.best||99))).toFixed(0)}px/s`);
}
