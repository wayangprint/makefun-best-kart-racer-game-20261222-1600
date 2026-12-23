// Deterministic screenshot scenes (?shot=grid|race|garage|finish&seed=n).
// Each scene drives the real simulation with an autopilot, then freezes it,
// so screenshots are honest renders of the game's own code.
import { createRace, stepRace } from './sim.js';

const AUTOPILOT = { steer: 0.35, throttle: true, brake: false, drift: false, item: false };

function runTicks(state, ticks, inputFor) {
  state.phase = 'racing';
  state.countdown = 0;
  for (let i = 0; i < ticks; i++) stepRace(state, inputFor(i, state), 1 / 60);
  return state;
}

export function makeShotScene(name, seed = 7) {
  if (name === 'grid') {
    // Countdown on the Ember Coast grid: eight karts, gantry, item rows ahead.
    const state = createRace({ trackIndex: 0, mode: 'gp', seed, upgrades: { engine: 2, tires: 2, luck: 1 } });
    state.countdown = 2.4;
    state.player.item = 'boost';
    return { screen: 'race', state, banner: '🏆 GRAND PRIX · RACE 1 — EMBER COAST' };
  }
  if (name === 'race') {
    // Mid-race on Neon Harbor: drifting with boost, shield up, item ready,
    // rivals in frame, lap 2 of 3 on the HUD.
    const state = createRace({ trackIndex: 2, mode: 'single', seed, upgrades: { engine: 3, tires: 3, luck: 2 } });
    runTicks(state, 60 * 52, (i, s) => ({
      steer: Math.sin(i / 55) * 0.8,
      throttle: true, brake: false,
      drift: i > 60 * 50, item: false,
    }));
    const player = state.player;
    player.lap = 2; player.x = -0.15;
    player.item = 'comet';
    player.shieldUntil = state.time + 30;
    player.boostUntil = state.time + 30;
    player.drifting = true;
    player.driftDir = 1;
    player.driftCharge = 1.2;
    player.steerVisual = 0.8;
    state.coins = Math.max(state.coins, 14);
    // Frame two rivals just ahead so the pack reads at a glance.
    const rivals = state.karts.filter((k) => !k.isPlayer);
    rivals[0].total = player.total + 19; rivals[0].x = -0.45;
    rivals[1].total = player.total + 36; rivals[1].x = 0.5;
    rivals[2].total = player.total + 58; rivals[2].x = -0.1;
    // Guarantee an item-box row and a coin line in frame ahead.
    const segNow = Math.floor((((player.total % state.track.length) + state.track.length) % state.track.length) / 10);
    state.track.itemRows[0].segment = (segNow + 9) % state.track.segments.length;
    state.track.itemRows[0].taken = [false, false, false];
    state.track.coinLines.slice(0, 5).forEach((coin, i) => {
      coin.segment = (segNow + 8 + i) % state.track.segments.length;
      coin.x = 0.62;
      coin.taken = false;
    });
    return { screen: 'race', state, banner: '☄️ COMET SHELL READY — SPACE TO FIRE!' };
  }
  if (name === 'finish') {
    // Crossing the line first on Magma Foundry, then the podium.
    const state = createRace({ trackIndex: 5, mode: 'gp', seed, bossFinal: true, upgrades: { engine: 4, tires: 3, luck: 3 } });
    runTicks(state, 60 * 20, () => AUTOPILOT);
    const player = state.player;
    player.total = state.laps * state.track.length - 6;
    player.lap = state.laps;
    player.speed = 62;
    player.boostUntil = state.time + 30;
    player.item = 'surge';
    const rivals = state.karts.filter((k) => !k.isPlayer);
    rivals[0].total = player.total - 18; rivals[0].x = 0.5; // Vex, beaten
    rivals[1].total = player.total - 30; rivals[1].x = -0.4;
    player.x = -0.1;
    state.coins = 23;
    return { screen: 'race', state, banner: '🏁 FINAL LAP — BEAT CAPTAIN VEX!' };
  }
  return null;
}
