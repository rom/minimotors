// Prints the closure, length and self-intersection report of every track.
import { TRACKS } from '../web/js/tracks.js';
import { trace, Track } from '../web/js/track.js';
let bad = 0;
for (const def of TRACKS) {
  let line = `${def.id.padEnd(10)}`;
  try {
    const t = new Track(def);
    const t0 = trace(def.segs);
    line += ` turn=${t0.turn} gap=${t0.gap.toFixed(1)}`;
    const p = t.selfCheck();
    line += ` len=${t.length.toFixed(0)} n=${t.n} size=${t.width}x${t.height} problems=${p.length}`;
    if (p.length) { line += ' e.g. ' + JSON.stringify(p.slice(0, 3).map(q => ({ fi: (q.i / t.n).toFixed(2), fj: (q.j / t.n).toFixed(2), d: q.d, need: q.need }))); bad++; }
  } catch (e) { line += ' ERROR ' + e.message; bad++; }
  console.log(line);
}
process.exit(bad ? 1 : 0);
