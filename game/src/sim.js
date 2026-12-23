// Race simulation: kart physics, drift boost, items, AI rivals, laps and
// standings. Pure logic with a seeded RNG — no DOM — so the engine can be
// unit-tested in Node and screenshot scenes are deterministic.
import { ITEMS, RACERS, RELICS, SEGMENT_LENGTH, TRACKS } from './config.js';
import { buildTrack, lapDelta, segmentAt } from './track.js';

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const BASE_TOP_SPEED = 58; // m/s ≈ 209 km/h on the HUD

export function createRace(options) {
  const {
    trackIndex = 0, mode = 'single', seed = 1, upgrades = { engine: 0, tires: 0, luck: 0 },
    relics = [], bossFinal = false, laps = null,
  } = options;
  const def = TRACKS[trackIndex];
  const track = buildTrack(def);
  const rng = makeRng(seed);
  const has = (id) => relics.includes(id);

  // Grid: player starts 6th so the first lap is a comeback story; the boss
  // takes pole in the cup final. Slots stagger two-wide behind the line.
  const order = mode === 'timetrial' ? [0] : [1, 2, 3, 4, 5, 0, 6, 7];
  const karts = order.map((racerIndex, slot) => {
    const racer = RACERS[racerIndex];
    const isPlayer = racerIndex === 0;
    return {
      racerIndex, name: racer.name, color: racer.color, helmet: racer.helmet,
      boss: !!racer.boss, isPlayer,
      skill: racer.skill * (racer.boss && bossFinal ? 1.02 : 1),
      aggression: racer.aggression,
      total: -slot * 7 - 4, // metres of race progress; negative = behind line
      x: slot % 2 === 0 ? -0.42 : 0.42,
      speed: 0, steerVisual: 0, driftDir: 0, driftCharge: 0, drifting: false,
      boostUntil: 0, shieldUntil: isPlayer && has('tide-charm') ? 9999 : 0,
      surgeUntil: 0, spinUntil: 0, magnetUntil: 0,
      item: null, rouletteUntil: 0, finishedAt: null, lap: 1,
      laneSeed: rng() * 100, itemCooldown: 4 + rng() * 8, bumpCooldown: 0,
      topSpeed: BASE_TOP_SPEED * (isPlayer ? 1 + upgrades.engine * 0.022 : racer.skill),
    };
  });

  return {
    mode, trackIndex, def, track, rng, karts,
    player: karts.find((k) => k.isPlayer),
    laps: mode === 'endless' ? Infinity : (laps ?? def.laps),
    upgrades, relics, has,
    phase: 'countdown', countdown: 3.6, time: 0, raceTime: 0,
    coins: 0, peels: [], comets: [], events: [],
    endlessClock: 45, endlessScore: 0, checkpointsHit: 0,
    lapStartTime: 0, lapTimes: [], lastSplitDelta: null,
    launchCharge: 0, finishedOrder: [],
  };
}

export function standings(state) {
  return [...state.karts].sort((a, b) => {
    if (a.finishedAt !== null && b.finishedAt !== null) return a.finishedAt - b.finishedAt;
    if (a.finishedAt !== null) return -1;
    if (b.finishedAt !== null) return 1;
    return b.total - a.total;
  });
}

export function playerPosition(state) {
  return standings(state).indexOf(state.player) + 1;
}

function emit(state, type, data = {}) {
  state.events.push({ type, at: state.time, ...data });
}

export function rollItem(state, kart) {
  const position = standings(state).indexOf(kart) + 1;
  const band = position <= 2 ? 'front' : position <= 5 ? 'mid' : 'back';
  let weights = ITEMS.map((item) => item[band]);
  if (kart.isPlayer) {
    const luckBoost = 1 + state.upgrades.luck * 0.18 + (state.has('lucky-gear') ? 0.6 : 0);
    weights = weights.map((w, i) => (ITEMS[i].id === 'surge' || ITEMS[i].id === 'comet' ? w * luckBoost : w));
  }
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = state.rng() * total;
  for (let i = 0; i < ITEMS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return ITEMS[i].id;
  }
  return 'boost';
}

function spinKart(state, kart, byPlayer) {
  if (state.time < kart.surgeUntil) return false;
  if (state.time < kart.shieldUntil) {
    kart.shieldUntil = 0;
    emit(state, 'shield-block', { name: kart.name });
    return false;
  }
  kart.spinUntil = state.time + 1.15;
  const keep = kart.isPlayer && state.has('anchor-grip') ? 0.62 : 0.34;
  kart.speed *= keep;
  kart.driftCharge = 0;
  emit(state, 'spin', { name: kart.name, byPlayer: !!byPlayer, isPlayer: kart.isPlayer });
  return true;
}

export function useItem(state, kart) {
  if (!kart.item || state.phase !== 'racing') return false;
  const item = kart.item;
  kart.item = null;
  const boostScale = kart.isPlayer && state.has('ember-heart') ? 1.5 : 1;
  if (item === 'boost') {
    kart.boostUntil = state.time + 2.2 * boostScale;
    emit(state, 'item-boost', { name: kart.name, isPlayer: kart.isPlayer });
  } else if (item === 'shield') {
    kart.shieldUntil = state.time + 9;
    emit(state, 'item-shield', { name: kart.name, isPlayer: kart.isPlayer });
  } else if (item === 'surge') {
    kart.surgeUntil = state.time + 6 * boostScale;
    kart.boostUntil = Math.max(kart.boostUntil, state.time + 6 * boostScale);
    emit(state, 'item-surge', { name: kart.name, isPlayer: kart.isPlayer });
  } else if (item === 'magnet') {
    kart.magnetUntil = state.time + 8;
    emit(state, 'item-magnet', { name: kart.name, isPlayer: kart.isPlayer });
  } else if (item === 'peel') {
    state.peels.push({ total: kart.total - 6, x: kart.x, owner: kart.name, bornAt: state.time });
    emit(state, 'item-peel', { name: kart.name, isPlayer: kart.isPlayer });
  } else if (item === 'comet') {
    const ahead = standings(state).filter((k) => k !== kart && k.total > kart.total && k.finishedAt === null);
    const target = ahead[ahead.length - 1];
    if (target) {
      state.comets.push({ from: kart, target, t: 0, x: kart.x, total: kart.total + 4 });
      emit(state, 'item-comet', { name: kart.name, target: target.name, isPlayer: kart.isPlayer });
    } else {
      kart.boostUntil = state.time + 1.6 * boostScale; // leader: comet becomes a boost
    }
  }
  return true;
}

function stepPlayer(state, input, dt) {
  const kart = state.player;
  const seg = segmentAt(state.track, kart.total);
  const grip = 1 + state.upgrades.tires * 0.07;
  const spinning = state.time < kart.spinUntil;
  const boosting = state.time < kart.boostUntil;
  const topSpeed = kart.topSpeed * (boosting ? 1.34 : 1) * (state.mode === 'endless' ? 1 + state.checkpointsHit * 0.012 : 1);

  // Drift: hold drift while steering at speed; charge tiers pay out as boost.
  const wantDrift = input.drift && Math.abs(input.steer) > 0.1 && kart.speed > 24 && !spinning;
  if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(input.steer); }
  if (kart.drifting) {
    if (!input.drift || kart.speed < 16 || spinning) {
      const tier = kart.driftCharge >= 1.5 ? 2 : kart.driftCharge >= 0.75 ? 1 : 0;
      if (tier > 0) {
        kart.boostUntil = state.time + (tier === 2 ? 1.9 : 1.05) * (state.has('ember-heart') ? 1.5 : 1);
        emit(state, 'drift-boost', { tier });
      }
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      kart.driftCharge += dt * (state.has('drift-crown') ? 1.6 : 1);
    }
  }

  const steerRate = (kart.drifting ? 1.55 : 2.15) * grip;
  const steerInput = spinning ? 0 : kart.drifting
    ? kart.driftDir * (0.55 + 0.45 * Math.max(0, input.steer * kart.driftDir))
    : input.steer;
  kart.x += steerInput * steerRate * dt * clamp(kart.speed / 40, 0.25, 1.15);
  // Centrifugal push: fast corners throw you wide unless you drift the line.
  kart.x -= seg.curve * (kart.speed / BASE_TOP_SPEED) ** 2 * dt * (kart.drifting ? 0.10 : 0.20);
  kart.x = clamp(kart.x, -2.3, 2.3);
  kart.steerVisual += ((spinning ? Math.sin(state.time * 22) : steerInput) - kart.steerVisual) * Math.min(1, dt * 10);

  const onShortcut = seg.shortcut && Math.sign(kart.x) === state.def.shortcutSide && Math.abs(kart.x) > 1;
  const offRoad = Math.abs(kart.x) > 1 && !onShortcut;
  let accel = input.throttle ? 21 : 0;
  if (input.brake) accel = -34;
  if (boosting) accel = Math.max(accel, 30);
  kart.speed += accel * dt;
  kart.speed -= kart.speed * (input.throttle || boosting ? 0.055 : 0.32) * dt; // drag / coast
  if (offRoad && kart.speed > 26) {
    const bite = state.has('gravel-boots') ? 0.35 : 1;
    kart.speed -= (kart.speed - 26) * 1.7 * bite * dt;
  }
  if (spinning) kart.speed -= kart.speed * 1.4 * dt;
  kart.speed = clamp(kart.speed, input.brake ? -9 : 0, topSpeed * 1.02);
  kart.total += kart.speed * dt;
}

function stepAi(state, kart, dt) {
  const seg = segmentAt(state.track, kart.total);
  const ahead = segmentAt(state.track, kart.total + 90);
  const spinning = state.time < kart.spinUntil;
  const boosting = state.time < kart.boostUntil || state.time < kart.surgeUntil;
  // Rubber-banding is gentle and capped: comebacks come from items, not magic.
  const gap = state.player.total - kart.total;
  const rubber = clamp(1 + gap * 0.00016, 0.965, 1.035);
  const cornerLimit = 1 - Math.min(0.30, Math.abs(ahead.curve) * 0.045 * (2 - kart.skill));
  let target = kart.topSpeed * rubber * cornerLimit * (boosting ? 1.30 : 1);
  if (spinning) target = 6;
  if (kart.finishedAt !== null) target = kart.topSpeed * 0.55;
  kart.speed += clamp(target - kart.speed, -26 * dt, 15 * dt);

  // Racing line: lean into the bend, wander on a personal sine, dodge peels.
  const lineX = clamp(-ahead.curve * 0.13, -0.72, 0.72)
    + Math.sin(state.time * 0.35 + kart.laneSeed) * 0.22;
  kart.x += clamp(lineX - kart.x, -dt * 1.1, dt * 1.1);
  kart.steerVisual = clamp((lineX - kart.x) * 1.6, -1, 1);
  kart.drifting = Math.abs(seg.curve) > 3.4 && kart.speed > 34 && !spinning;
  kart.driftDir = Math.sign(seg.curve) || 1;
  kart.total += kart.speed * dt;

  // Boss behaviour: Vex surges when the player leads him late in the race.
  if (kart.boss && state.player.total > kart.total + 55 && state.time > kart.itemCooldown) {
    kart.boostUntil = state.time + 2.4;
    kart.itemCooldown = state.time + 14;
    emit(state, 'boss-surge', { name: kart.name });
  }
  // AI item use: pick up from rows, fire after a human-ish delay.
  if (kart.item && state.time > kart.itemCooldown) {
    useItem(state, kart);
    kart.itemCooldown = state.time + 5 + state.rng() * 7;
  }
}

function collectPickups(state, kart) {
  const segIndex = Math.floor((((kart.total % state.track.length) + state.track.length) % state.track.length) / SEGMENT_LENGTH);
  if (!kart.item && kart.rouletteUntil <= state.time && state.mode !== 'timetrial') {
    for (const row of state.track.itemRows) {
      if (Math.abs(row.segment - segIndex) <= 1) {
        const lanes = [-0.62, 0, 0.62];
        for (let i = 0; i < 3; i++) {
          if (!row.taken[i] && Math.abs(kart.x - lanes[i]) < 0.42) {
            row.taken[i] = true;
            kart.rouletteUntil = state.time + 0.75;
            kart.pendingItem = rollItem(state, kart);
            if (kart.isPlayer) emit(state, 'item-pickup', {});
            break;
          }
        }
      }
    }
  }
  if (kart.pendingItem && state.time >= kart.rouletteUntil) {
    kart.item = kart.pendingItem;
    kart.pendingItem = null;
    if (!kart.isPlayer) kart.itemCooldown = state.time + 1.2 + state.rng() * 3.5;
    if (kart.isPlayer) emit(state, 'item-ready', { item: kart.item });
  }
  if (kart.isPlayer) {
    const magnetRange = state.time < kart.magnetUntil ? 5 : state.has('coin-compass') ? 2.6 : 1.2;
    for (const coin of state.track.coinLines) {
      if (coin.taken) continue;
      const dSeg = Math.abs(coin.segment - segIndex);
      if (dSeg <= magnetRange && Math.abs(kart.x - coin.x) < (magnetRange > 2 ? 1.4 : 0.45)) {
        coin.taken = true;
        state.coins += state.has('golden-wrench') ? 2 : 1;
        emit(state, 'coin', { coins: state.coins });
      }
    }
    for (const pad of state.track.boostPads) {
      if (Math.abs(pad.segment - segIndex) <= 1 && Math.abs(kart.x - pad.x) < 0.55) {
        if (state.time >= kart.boostUntil) emit(state, 'boost-pad', {});
        kart.boostUntil = Math.max(kart.boostUntil, state.time + 1.5);
      }
    }
  }
}

function stepHazards(state, dt) {
  for (const comet of state.comets) {
    comet.t += dt * 1.5;
    comet.total += (comet.target.total - comet.total) * Math.min(1, dt * 5);
    comet.x += (comet.target.x - comet.x) * Math.min(1, dt * 5);
    if (comet.t >= 1 || Math.abs(comet.target.total - comet.total) < 3) {
      spinKart(state, comet.target, comet.from.isPlayer);
      comet.done = true;
    }
  }
  state.comets = state.comets.filter((c) => !c.done);

  for (const peel of state.peels) {
    for (const kart of state.karts) {
      if (kart.name === peel.owner && state.time - peel.bornAt < 1.2) continue;
      if (Math.abs(kart.total - peel.total) < 3.2 && Math.abs(kart.x - peel.x) < 0.4 && kart.speed > 12) {
        if (spinKart(state, kart, false)) peel.done = true;
      }
    }
  }
  state.peels = state.peels.filter((p) => !p.done && state.time - p.bornAt < 45);

  // Kart-to-kart bumps: a nudge, a little speed, never a pile-up.
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      const a = state.karts[i];
      const b = state.karts[j];
      if (Math.abs(a.total - b.total) < 4.4 && Math.abs(a.x - b.x) < 0.46) {
        const push = a.x <= b.x ? -1 : 1;
        a.x = clamp(a.x + push * dt * 1.6, -2.3, 2.3);
        b.x = clamp(b.x - push * dt * 1.6, -2.3, 2.3);
        const faster = a.speed > b.speed ? a : b;
        const slower = faster === a ? b : a;
        if (state.time < faster.surgeUntil) spinKart(state, slower, faster.isPlayer);
        else faster.speed = Math.max(slower.speed, faster.speed - 14 * dt * 8);
        if ((a.isPlayer || b.isPlayer) && state.time > state.player.bumpCooldown) {
          state.player.bumpCooldown = state.time + 0.5;
          emit(state, 'bump', {});
        }
      }
    }
  }
}

function trackProgress(state, kart) {
  const lap = Math.floor(Math.max(0, kart.total) / state.track.length) + 1;
  if (kart.isPlayer && lap !== kart.lap && kart.total > 0) {
    const lapTime = state.raceTime - state.lapStartTime;
    state.lapTimes.push(lapTime);
    state.lapStartTime = state.raceTime;
    if (state.mode === 'endless') {
      state.endlessClock += 26;
      state.checkpointsHit++;
      state.endlessScore += 1000 + state.coins * 10;
      emit(state, 'checkpoint', { clock: state.endlessClock });
    } else if (lap <= state.laps) {
      emit(state, 'lap', { lap, lapTime });
    }
    // Item rows and coins refresh each lap so lap 3 still has comebacks.
    for (const row of state.track.itemRows) row.taken = [false, false, false];
    for (const coin of state.track.coinLines) coin.taken = false;
  }
  kart.lap = lap;
  if (state.mode !== 'endless' && kart.finishedAt === null && kart.total >= state.laps * state.track.length) {
    kart.finishedAt = state.raceTime;
    state.finishedOrder.push(kart);
    emit(state, 'finish-kart', { name: kart.name, isPlayer: kart.isPlayer, place: state.finishedOrder.length });
  }
}

export function stepRace(state, input, dt) {
  state.events = [];
  state.time += dt;
  if (state.phase === 'countdown') {
    // Launch boost: rev in the last second; a perfect rev window pays out.
    if (input.throttle && state.countdown < 1.1) state.launchCharge = Math.min(1, state.launchCharge + dt * 1.4);
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.lapStartTime = 0;
      const window = state.has('rocket-soles') ? 0.45 : 0.8;
      if (state.launchCharge > window) {
        state.player.boostUntil = state.time + 1.8;
        emit(state, 'launch-boost', {});
      }
      emit(state, 'go', {});
    }
    return state;
  }
  if (state.phase !== 'racing') return state;
  state.raceTime += dt;

  stepPlayer(state, input, dt);
  for (const kart of state.karts) if (!kart.isPlayer) stepAi(state, kart, dt);
  for (const kart of state.karts) {
    collectPickups(state, kart);
    trackProgress(state, kart);
  }
  stepHazards(state, dt);

  if (state.mode === 'endless') {
    state.endlessClock -= dt;
    state.endlessScore = Math.max(0, Math.floor(state.player.total) + state.coins * 25 + state.checkpointsHit * 1000);
    if (state.endlessClock <= 0) {
      state.phase = 'finished';
      emit(state, 'endless-over', { score: state.endlessScore });
    }
  } else if (state.player.finishedAt !== null) {
    // Let the field settle briefly, then close the race for results.
    state.settleUntil = state.settleUntil ?? state.time + 2.2;
    if (state.time >= state.settleUntil) state.phase = 'finished';
  }
  return state;
}

export function draftRelics(seed, owned = []) {
  const rng = makeRng(seed);
  const pool = RELICS.filter((r) => !owned.includes(r.id));
  const picks = [];
  while (picks.length < 3 && pool.length > 0) {
    picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return picks;
}

export function raceRewards(state) {
  const place = playerPosition(state);
  const placeCoins = [60, 45, 36, 28, 22, 17, 13, 10][place - 1] ?? 10;
  return { place, coins: placeCoins + state.coins, collected: state.coins };
}

export { lapDelta };
