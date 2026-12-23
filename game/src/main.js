// Ember Coast Kart Grand Prix — entry point and screen state machine.
// Screens: title, track select, garage, relic draft, cup branching,
// countdown/race, results. Grand Prix = 4 branching races with a relic
// draft between them and a boss final against Captain Vex.
import { SAVE_KEY, TRACKS, UPGRADES, defaultSave } from './config.js';
import { createRace, draftRelics, raceRewards, standings, stepRace, useItem } from './sim.js';
import { drawRace } from './render.js';
import { drawBranch, drawDraft, drawGarage, drawResults, drawTitle, drawTrackSelect } from './screens.js';
import { consumeClick, drivingInput, initInput, mouse, pressed } from './input.js';
import { initAudio, playEvent, playFanfare, setMuted, startMenuMusic, stopMenuMusic, updateEngine } from './audio.js';
import { makeShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280;
const H = 720;
canvas.width = W;
canvas.height = H;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || 7);

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { ...defaultSave(), ...JSON.parse(raw) };
  } catch { /* private mode: play unsaved */ }
  return defaultSave();
}
const save = loadSave();
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}

const ui = { buttons: [], mouse, time: 0, skyOffset: 0, banner: '', bannerUntil: 0 };
let screen = 'title';
let mode = 'single';
let race = null;
let rewards = null;
let cup = null;
let draftPicks = [];
let branchChoices = [];
let paused = false;
let muted = false;
let itemWasDown = false;
let lastCountdownSecond = 4;
let resultsAwarded = false;

function banner(text, ms = 2600) {
  ui.banner = text;
  ui.bannerUntil = performance.now() + ms;
}

function startCup() {
  cup = {
    raceNumber: 0, totalRaces: 4, points: new Array(8).fill(0),
    relics: [], visited: [0],
  };
  startRace(0, 'gp');
}

function startRace(trackIndex, raceMode) {
  mode = raceMode;
  race = createRace({
    trackIndex,
    mode: raceMode,
    seed: (Date.now() % 100000) + trackIndex * 131,
    upgrades: save.upgrades,
    relics: cup ? cup.relics : [],
    bossFinal: !!cup && cup.raceNumber + 1 === cup.totalRaces,
  });
  rewards = null;
  resultsAwarded = false;
  paused = false;
  lastCountdownSecond = 4;
  screen = 'race';
  stopMenuMusic();
  banner(raceMode === 'gp'
    ? `🏆 GRAND PRIX · RACE ${cup.raceNumber + 1}/${cup.totalRaces} — ${TRACKS[trackIndex].name.toUpperCase()}`
    : `${TRACKS[trackIndex].name.toUpperCase()} — ${TRACKS[trackIndex].tagline}`, 3400);
}

function finishRace() {
  rewards = raceRewards(race);
  if (!resultsAwarded) {
    resultsAwarded = true;
    save.coins += rewards.coins;
    save.races++;
    if (race.lapTimes.length) {
      const best = Math.min(...race.lapTimes);
      const id = race.def.id;
      if (!save.bestLap[id] || best < save.bestLap[id]) save.bestLap[id] = best;
    }
    if (mode === 'endless') save.endlessBest = Math.max(save.endlessBest, race.endlessScore);
    if (cup) {
      standings(race).forEach((kart, i) => {
        cup.points[kart.racerIndex] += [10, 8, 6, 5, 4, 3, 2, 1][i];
      });
      cup.raceNumber++;
      if (cup.raceNumber >= cup.totalRaces) {
        const won = cup.points[0] >= Math.max(...cup.points.slice(1));
        if (won) save.cupsWon++;
        playFanfare(won);
      } else {
        playFanfare(rewards.place === 1);
      }
    } else {
      playFanfare(rewards.place === 1);
    }
    persist();
  }
  screen = 'results';
  startMenuMusic();
}

function handleButton(id) {
  if (id === 'mode-gp') startCup();
  else if (id === 'mode-single') { mode = 'single'; cup = null; screen = 'tracks'; }
  else if (id === 'mode-timetrial') { mode = 'timetrial'; cup = null; screen = 'tracks'; }
  else if (id === 'mode-endless') { mode = 'endless'; cup = null; screen = 'tracks'; }
  else if (id === 'garage') screen = 'garage';
  else if (id === 'back-title') { screen = 'title'; cup = null; race = null; }
  else if (id.startsWith('track-')) startRace(Number(id.slice(6)), mode);
  else if (id.startsWith('upgrade-')) {
    const upgrade = UPGRADES.find((u) => u.id === id.slice(8));
    const level = save.upgrades[upgrade.id];
    if (level < 5 && save.coins >= upgrade.costs[level]) {
      save.coins -= upgrade.costs[level];
      save.upgrades[upgrade.id]++;
      persist();
      playEvent('item-pickup');
    }
  } else if (id === 'race-again') startRace(race.trackIndex, mode);
  else if (id === 'cup-next') {
    draftPicks = draftRelics(Date.now() % 100000, cup.relics);
    screen = 'draft';
  } else if (id.startsWith('relic-')) {
    cup.relics.push(id.slice(6));
    playEvent('item-pickup');
    // Branch: two unvisited tracks, or the Magma Foundry boss final.
    if (cup.raceNumber + 1 === cup.totalRaces) {
      branchChoices = [5, 5];
    } else {
      const pool = TRACKS.map((_, i) => i).filter((i) => !cup.visited.includes(i) && i !== 5);
      branchChoices = [pool[0] ?? 1, pool[1] ?? 2];
    }
    screen = 'branch';
  } else if (id.startsWith('branch-')) {
    const trackIndex = Number(id.slice(7));
    cup.visited.push(trackIndex);
    startRace(trackIndex, 'gp');
  }
}

function handleEvents() {
  for (const event of race.events) {
    playEvent(event.type);
    if (event.type === 'lap') banner(`🏁 LAP ${event.lap} — last lap ${event.lapTime.toFixed(1)}s`);
    else if (event.type === 'item-ready') banner('🎁 Item ready — press Space!');
    else if (event.type === 'spin' && event.isPlayer) banner('💫 You spun out!');
    else if (event.type === 'spin' && event.byPlayer) banner(`☄️ ${event.name} spun out!`);
    else if (event.type === 'boss-surge') banner('👑 Captain Vex surges!');
    else if (event.type === 'checkpoint') banner(`♾️ Checkpoint! +26s (clock ${Math.ceil(event.clock)}s)`);
    else if (event.type === 'launch-boost') banner('🚀 Launch boost!');
    else if (event.type === 'drift-boost') banner(event.tier === 2 ? '🔥🔥 MAX DRIFT BOOST!' : '🔥 Drift boost!');
    else if (event.type === 'go') banner('🟢 GO!');
  }
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  ui.time += dt;
  ui.buttons = [];

  if (pressed('KeyM')) { muted = !muted; setMuted(muted); banner(muted ? '🔇 Muted' : '🔊 Sound on', 1200); }
  if (screen === 'race' && pressed('KeyP')) paused = !paused;
  if (pressed('Escape') && screen !== 'race') { screen = 'title'; cup = null; }

  if (screen === 'title') drawTitle(ctx, W, H, ui, save);
  else if (screen === 'tracks') drawTrackSelect(ctx, W, H, ui, mode);
  else if (screen === 'garage') drawGarage(ctx, W, H, ui, save);
  else if (screen === 'draft') drawDraft(ctx, W, H, ui, cup, draftPicks);
  else if (screen === 'branch') drawBranch(ctx, W, H, ui, cup, branchChoices);
  else if (screen === 'results') drawResults(ctx, W, H, ui, race, rewards, cup);
  else if (screen === 'race') {
    if (!paused && !shotName) {
      const input = drivingInput();
      if (input.item && !itemWasDown) useItem(race, race.player);
      itemWasDown = input.item;
      const second = Math.ceil(race.countdown - 0.6);
      if (race.phase === 'countdown' && second !== lastCountdownSecond && second >= 1) {
        lastCountdownSecond = second;
        playEvent('count');
      }
      // Fixed-step the sim for stable physics at any refresh rate.
      let remaining = dt;
      while (remaining > 0) {
        const step = Math.min(remaining, 1 / 60);
        stepRace(race, input, step);
        remaining -= step;
      }
      handleEvents();
      ui.skyOffset += race.player.speed * dt * (0.6 + Math.abs(race.player.steerVisual));
      updateEngine(Math.abs(race.player.speed) / 70, race.player.drifting,
        race.time < race.player.boostUntil);
      if (race.phase === 'finished') finishRace();
    }
    drawRace(ctx, W, H, race, ui);
    if (paused) {
      ctx.fillStyle = 'rgba(8,10,24,0.66)';
      ctx.fillRect(0, 0, W, H);
      ctx.font = '900 64px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('⏸ PAUSED', W / 2, H / 2 - 30);
      ctx.font = '700 24px "Trebuchet MS", sans-serif';
      ctx.fillText('P resume · Esc quit to title', W / 2, H / 2 + 30);
      if (pressed('Escape')) { screen = 'title'; cup = null; race = null; paused = false; startMenuMusic(); }
    }
  }

  if (consumeClick()) {
    const hit = ui.buttons.find((b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
    if (hit) handleButton(hit.id);
  }
  requestAnimationFrame(frame);
}

// Screenshot scenes freeze the sim but keep drawing the real frame.
if (shotName === 'garage') {
  save.coins = 340;
  save.upgrades = { engine: 3, tires: 2, luck: 4 };
  screen = 'garage';
} else if (shotName) {
  const scene = makeShotScene(shotName, shotSeed);
  if (scene) {
    race = scene.state;
    screen = scene.screen;
    if (scene.banner) banner(scene.banner, 60000);
    ui.skyOffset = 420;
  }
}

initInput(canvas, () => { initAudio(); if (screen !== 'race') startMenuMusic(); });
document.getElementById('status').textContent =
  'Ember Coast Kart Grand Prix: Grand Prix, Single Race, Time Trial and Endless Rush across six tracks.';
requestAnimationFrame(frame);
