// Engine tests for Ember Coast Kart Grand Prix (node tests/test-engine.mjs).
// Covers track building, physics, drift boost, items, AI, laps, draft,
// upgrades' effects, endless mode and determinism of the seeded sim.
import assert from 'node:assert';
import { ITEMS, RELICS, TRACKS, UPGRADES } from '../game/src/config.js';
import { buildTrack, lapDelta, segmentAt } from '../game/src/track.js';
import { createRace, draftRelics, playerPosition, raceRewards, rollItem, standings, stepRace, useItem } from '../game/src/sim.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
const DRIVE = { steer: 0, throttle: true, brake: false, drift: false, item: false };
function raceTicks(state, ticks, input = DRIVE) {
  if (state.phase === 'countdown') { state.phase = 'racing'; state.countdown = 0; }
  for (let i = 0; i < ticks; i++) stepRace(state, typeof input === 'function' ? input(i, state) : input, 1 / 60);
  return state;
}

check('six original tracks build with items, coins, pads, shortcuts, minimaps', () => {
  assert.equal(TRACKS.length, 6);
  for (const def of TRACKS) {
    const track = buildTrack(def);
    assert.ok(track.length > 1800 && track.length < 3400, def.name);
    assert.ok(track.itemRows.length >= 5);
    assert.ok(track.coinLines.length >= 40);
    assert.ok(track.boostPads.length >= 3);
    assert.ok(track.segments.some((s) => s.shortcut));
    assert.equal(track.minimap.length, track.segments.length);
    assert.ok(Math.abs(segmentAt(track, -5).index - (track.segments.length - 1)) <= 1);
    assert.ok(Math.abs(lapDelta(track, 10, track.length - 10) + 20) < 0.001);
  }
});

check('grid has 8 racers, boss Vex on pole, player starts 6th', () => {
  const state = createRace({ trackIndex: 0, mode: 'gp', seed: 3 });
  assert.equal(state.karts.length, 8);
  assert.equal(standings(state)[0].name, 'Captain Vex');
  assert.equal(playerPosition(state), 6);
});

check('countdown launch boost rewards a late rev', () => {
  const state = createRace({ trackIndex: 0, mode: 'single', seed: 3 });
  for (let i = 0; i < 60 * 5 && state.phase === 'countdown'; i++) {
    stepRace(state, { ...DRIVE, throttle: state.countdown < 1.0 }, 1 / 60);
  }
  assert.equal(state.phase, 'racing');
  assert.ok(state.player.boostUntil > state.time, 'launch boost active');
});

check('player accelerates, steers, and off-road bites', () => {
  const state = raceTicks(createRace({ trackIndex: 0, mode: 'single', seed: 5 }), 60 * 6);
  assert.ok(state.player.speed > 40, `speed ${state.player.speed}`);
  assert.ok(state.player.total > 150);
  state.player.x = 1.8;
  const before = state.player.speed;
  raceTicks(state, 60);
  assert.ok(state.player.speed < before, 'off-road slows the kart');
});

check('drift charges and pays out a boost on release', () => {
  const state = raceTicks(createRace({ trackIndex: 1, mode: 'single', seed: 5 }), 60 * 5);
  raceTicks(state, 70, { steer: 1, throttle: true, brake: false, drift: true, item: false });
  assert.ok(state.player.driftCharge > 0.7, `charge ${state.player.driftCharge}`);
  raceTicks(state, 3, DRIVE);
  assert.ok(state.player.boostUntil > state.time, 'drift boost fired');
});

check('item boxes grant a roulette item; boost/shield/comet/peel work', () => {
  const state = raceTicks(createRace({ trackIndex: 0, mode: 'single', seed: 9 }), 60 * 14);
  assert.ok(state.player.item || state.player.pendingItem || state.coins > 0, 'pickup happened');
  state.player.item = 'boost';
  assert.ok(useItem(state, state.player));
  assert.ok(state.player.boostUntil > state.time);
  state.player.item = 'shield';
  useItem(state, state.player);
  assert.ok(state.player.shieldUntil > state.time);
  state.player.item = 'peel';
  useItem(state, state.player);
  assert.equal(state.peels.length, 1);
  state.player.item = 'comet';
  useItem(state, state.player);
  assert.ok(state.comets.length === 1 || state.player.boostUntil > state.time);
  assert.ok(ITEMS.length === 6);
});

check('roulette favours comebacks at the back of the field', () => {
  const state = createRace({ trackIndex: 0, mode: 'single', seed: 42 });
  state.phase = 'racing';
  const counts = {};
  for (let i = 0; i < 600; i++) {
    const id = rollItem(state, state.karts[state.karts.length - 1]);
    counts[id] = (counts[id] || 0) + 1;
  }
  assert.ok((counts.surge || 0) > 40, JSON.stringify(counts));
});

check('AI field races, laps advance, race can finish with rewards', () => {
  const state = createRace({ trackIndex: 0, mode: 'single', seed: 11, laps: 1 });
  raceTicks(state, 60 * 150, (i, s) => ({
    steer: Math.sin(i / 40) * 0.5, throttle: true, brake: false, drift: i % 300 > 260, item: false,
  }));
  assert.ok(state.karts.every((k) => k.total > state.track.length * 0.8), 'field progressed');
  state.player.total = state.track.length + 1;
  raceTicks(state, 60 * 4);
  assert.equal(state.phase, 'finished');
  const rewards = raceRewards(state);
  assert.ok(rewards.coins >= 10 && rewards.place >= 1 && rewards.place <= 8);
});

check('relic draft offers 3 distinct unowned relics from 9', () => {
  assert.equal(RELICS.length, 9);
  const picks = draftRelics(123, ['drift-crown']);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks.map((p) => p.id)).size, 3);
  assert.ok(!picks.some((p) => p.id === 'drift-crown'));
});

check('garage upgrades raise top speed; 3 branches x 5 levels priced', () => {
  assert.equal(UPGRADES.length, 3);
  for (const u of UPGRADES) assert.equal(u.costs.length, 5);
  const stock = createRace({ trackIndex: 0, mode: 'single', seed: 1 });
  const tuned = createRace({ trackIndex: 0, mode: 'single', seed: 1, upgrades: { engine: 5, tires: 5, luck: 5 } });
  assert.ok(tuned.player.topSpeed > stock.player.topSpeed * 1.1);
});

check('endless rush clock ends the run and scores distance', () => {
  const state = createRace({ trackIndex: 2, mode: 'endless', seed: 7 });
  state.endlessClock = 6;
  raceTicks(state, 60 * 8);
  assert.equal(state.phase, 'finished');
  assert.ok(state.endlessScore > 0);
});

check('time trial is solo with lap timing', () => {
  const state = createRace({ trackIndex: 3, mode: 'timetrial', seed: 7, laps: 2 });
  assert.equal(state.karts.length, 1);
  state.phase = 'racing';
  state.player.total = state.track.length + 5;
  raceTicks(state, 10);
  assert.equal(state.lapTimes.length, 1);
});

check('seeded sim is deterministic across identical runs', () => {
  const run = () => {
    const state = createRace({ trackIndex: 4, mode: 'single', seed: 99 });
    raceTicks(state, 60 * 30, (i) => ({ steer: Math.sin(i / 33), throttle: true, brake: false, drift: i % 240 > 200, item: false }));
    return state.karts.map((k) => `${k.name}:${k.total.toFixed(3)}:${k.x.toFixed(3)}`).join('|') + `#${state.coins}`;
  };
  assert.equal(run(), run());
});

console.log(`\n${passed} engine tests passed`);
