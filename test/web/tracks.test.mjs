// Track geometry: every circuit closes, the road never touches itself
// (except where a flyover crosses it) and the racing line stays on the road.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, CUPS } from '../../web/js/tracks.js';
import { Track, DS } from '../../web/js/track.js';
import { SCENERY } from '../../web/js/scenery.js';

test('there are at least ten tracks with unique ids', () => {
  assert.ok(TRACKS.length >= 10);
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, TRACKS.length);
});

for (const def of TRACKS) {
  test(`track ${def.id} is valid`, () => {
    const t = new Track(def);
    assert.ok(SCENERY[def.scenery], 'scenery exists');
    assert.ok(t.n > 200, 'enough samples');
    // closed: the last sample is next to the first
    const gap = Math.hypot(t.x[t.n - 1] - t.x[0], t.y[t.n - 1] - t.y[0]);
    assert.ok(gap < DS * 2, `closes (gap ${gap.toFixed(1)})`);
    assert.deepEqual(t.selfCheck(), [], 'no self overlap');
    for (let i = 0; i < t.n; i++) {
      assert.ok(Math.abs(t.lineOff[i]) <= t.hw[i], `racing line on the road at ${i}`);
    }
    // the grid is on the road, behind the start line
    for (let k = 0; k < 8; k++) {
      const g = t.gridSlot(k);
      const loc = t.locate(g.x, g.y, g.i, 10, {});
      assert.ok(Math.abs(loc.lat) < loc.hw, 'grid slot on the road');
      assert.ok(!t.gap[g.i] && !t.ramp[g.i], 'no jump on the grid');
    }
  });
}

test('cups cover every track', () => {
  const all = new Set(CUPS.flatMap((c) => c.tracks));
  assert.equal(all.size, TRACKS.length);
});
