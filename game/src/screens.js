// Menu screens: title, mode + track select, garage upgrades, relic draft,
// Grand Prix branching map and results podium. Buttons register into
// ui.buttons each frame; main.js resolves clicks and keys.
import { CUP_POINTS, ITEMS, RACERS, TRACKS, UPGRADES } from './config.js';
import { buildTrack } from './track.js';
import { drawKart, formatTime, panel, roundRect, text } from './render.js';
import { standings } from './sim.js';

const trackCache = TRACKS.map((def) => buildTrack(def));

export function drawBackdrop(ctx, W, H, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1b0f3d');
  grad.addColorStop(0.55, '#5b2a6e');
  grad.addColorStop(0.8, '#c94f4f');
  grad.addColorStop(1, '#ff9a5a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(W * 0.82, H * 0.22, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 211.7) % W, (i * 83.3) % (H * 0.4), 2, 2);
  }
  // Distant ridge + a road sweeping to the horizon
  ctx.fillStyle = '#3c1f57';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.62);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * 0.62 - Math.abs(Math.sin(x * 0.008 + 2)) * 70);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();
  ctx.fillStyle = '#2c2c38';
  ctx.beginPath();
  ctx.moveTo(W * 0.44, H * 0.66);
  ctx.lineTo(W * 0.56, H * 0.66);
  ctx.lineTo(W * 0.86, H);
  ctx.lineTo(W * 0.14, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 30]);
  ctx.lineDashOffset = -time * 160;
  ctx.beginPath();
  ctx.moveTo(W * 0.50, H * 0.67);
  ctx.lineTo(W * 0.50, H);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function button(ctx, ui, id, x, y, w, h, label, opts = {}) {
  const hover = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
  ui.buttons.push({ id, x, y, w, h });
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = opts.disabled ? 'rgba(70,74,92,0.85)'
    : hover ? (opts.color || '#ffb35c') : (opts.fill || 'rgba(20,22,44,0.88)');
  ctx.fill();
  ctx.strokeStyle = hover && !opts.disabled ? '#ffffff' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = hover ? 3 : 1.6;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2, opts.size || 23,
    opts.disabled ? '#9aa0b4' : hover ? '#241436' : '#ffffff', 'center', 900);
  return hover;
}

export function drawTitle(ctx, W, H, ui, save) {
  drawBackdrop(ctx, W, H, ui.time);
  text(ctx, '🏎️ EMBER COAST', W / 2, 92, 76, '#ffd23f', 'center', 900);
  text(ctx, 'KART GRAND PRIX', W / 2, 162, 76, '#ffffff', 'center', 900);
  text(ctx, '6 tracks · 8 racers · drift boosts · item comebacks · boss final vs Captain Vex',
    W / 2, 216, 23, '#ffe9c9', 'center');
  // Kart lineup across the road
  RACERS.forEach((racer, i) => {
    const x = W * 0.16 + i * W * 0.097;
    const y = H * 0.86 - Math.abs(i - 3.5) * 10;
    drawKart(ctx, x, y, i === 0 ? 150 : 118, { ...racer, racerIndex: i, steerVisual: 0 }, ui.time, {
      boosting: i === 0, shielded: i === 1,
    });
  });
  button(ctx, ui, 'mode-gp', W / 2 - 330, 262, 310, 64, '🏆 GRAND PRIX', { color: '#ffd23f', size: 27 });
  button(ctx, ui, 'mode-single', W / 2 + 20, 262, 310, 64, '🏁 SINGLE RACE', { size: 27 });
  button(ctx, ui, 'mode-timetrial', W / 2 - 330, 342, 310, 58, '⏱️ TIME TRIAL');
  button(ctx, ui, 'mode-endless', W / 2 + 20, 342, 310, 58, '♾️ ENDLESS RUSH');
  button(ctx, ui, 'garage', W / 2 - 180, 416, 360, 58, `🔧 GARAGE · 🪙 ${save.coins}`);
  text(ctx, `Cups won: ${save.cupsWon} · Races: ${save.races} · Endless best: ${save.endlessBest}`,
    W / 2, 502, 20, '#ffffff', 'center');
  text(ctx, '↑/W drive · ←→/AD steer · Shift drift (release = boost) · Space item · mouse works in menus',
    W / 2, H - 26, 19, '#ffe9c9', 'center');
}

export function drawTrackSelect(ctx, W, H, ui, mode) {
  drawBackdrop(ctx, W, H, ui.time);
  const titles = { single: '🏁 SINGLE RACE — pick a track', timetrial: '⏱️ TIME TRIAL — pick a track', endless: '♾️ ENDLESS RUSH — pick a track' };
  text(ctx, titles[mode] || 'Pick a track', W / 2, 58, 44, '#ffffff', 'center', 900);
  TRACKS.forEach((def, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 52 + col * 404;
    const y = 108 + row * 252;
    const hover = ui.mouse.x >= x && ui.mouse.x <= x + 380 && ui.mouse.y >= y && ui.mouse.y <= y + 228;
    ui.buttons.push({ id: `track-${i}`, x, y, w: 380, h: 228 });
    panel(ctx, x, y, 380, 228, hover ? 'rgba(46,32,84,0.94)' : 'rgba(14,16,36,0.88)');
    // Mini outline
    const points = trackCache[i].minimap;
    ctx.strokeStyle = def.rumbleB;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, k) => {
      const px = x + 26 + p.x * 150;
      const py = y + 34 + p.z * 140;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, def.name, x + 198, y + 46, 27, '#ffd23f', 'left', 900);
    text(ctx, def.tagline, x + 198, y + 80, 15.5, '#dfe6f5');
    text(ctx, `${def.laps} laps · ${(trackCache[i].length / 1000).toFixed(1)} km`, x + 198, y + 110, 17, '#bfe8ff');
    text(ctx, 'Difficulty ' + '●'.repeat(def.difficulty) + '○'.repeat(5 - def.difficulty), x + 198, y + 140, 17, '#ffb35c');
    text(ctx, '⚡ boost-pad shortcut inside', x + 26, y + 202, 16, '#9be8ff');
    if (i === 5) text(ctx, '👑 Boss circuit', x + 352, y + 202, 16, '#e3b8ff', 'right');
  });
  button(ctx, ui, 'back-title', W / 2 - 130, H - 72, 260, 52, '← BACK');
}

export function drawGarage(ctx, W, H, ui, save) {
  drawBackdrop(ctx, W, H, ui.time);
  text(ctx, '🔧 GARAGE', W / 2, 70, 52, '#ffffff', 'center', 900);
  text(ctx, `🪙 ${save.coins} coins — win races, grab coin lines, spend here. Upgrades are permanent.`,
    W / 2, 122, 23, '#ffe9c9', 'center');
  drawKart(ctx, W * 0.20, H * 0.80, 255, { ...RACERS[0], racerIndex: 0, steerVisual: 0.12 },
    ui.time, { boosting: true });
  UPGRADES.forEach((upgrade, i) => {
    const level = save.upgrades[upgrade.id];
    const x = W * 0.40;
    const y = 168 + i * 138;
    panel(ctx, x, y, 660, 118);
    text(ctx, `${upgrade.icon} ${upgrade.name}`, x + 28, y + 36, 30, '#ffd23f', 'left', 900);
    text(ctx, upgrade.blurb, x + 28, y + 72, 19, '#dfe6f5');
    for (let pip = 0; pip < 5; pip++) {
      roundRect(ctx, x + 28 + pip * 46, y + 88, 36, 14, 7);
      ctx.fillStyle = pip < level ? '#59c135' : 'rgba(255,255,255,0.18)';
      ctx.fill();
    }
    if (level >= 5) {
      text(ctx, 'MAX', x + 632, y + 59, 28, '#59c135', 'right', 900);
    } else {
      const cost = upgrade.costs[level];
      button(ctx, ui, `upgrade-${upgrade.id}`, x + 472, y + 30, 160, 58, `🪙 ${cost}`,
        { disabled: save.coins < cost, color: '#59c135' });
    }
  });
  text(ctx, 'Item pool: ' + ITEMS.map((i) => `${i.icon} ${i.name}`).join(' · '), W / 2, H - 96, 19, '#ffffff', 'center');
  button(ctx, ui, 'back-title', W / 2 - 130, H - 72, 260, 52, '← BACK');
}

export function drawDraft(ctx, W, H, ui, cup, picks) {
  drawBackdrop(ctx, W, H, ui.time);
  text(ctx, `🏆 GRAND PRIX — race ${cup.raceNumber} of ${cup.totalRaces} done`, W / 2, 66, 40, '#ffffff', 'center', 900);
  text(ctx, 'Draft one relic for the rest of the cup:', W / 2, 116, 26, '#ffe9c9', 'center');
  picks.forEach((relic, i) => {
    const x = 92 + i * 392;
    const y = 168;
    const hover = ui.mouse.x >= x && ui.mouse.x <= x + 352 && ui.mouse.y >= y && ui.mouse.y <= y + 300;
    ui.buttons.push({ id: `relic-${relic.id}`, x, y, w: 352, h: 300 });
    panel(ctx, x, y, 352, 300, hover ? 'rgba(84,52,20,0.95)' : 'rgba(14,16,36,0.90)');
    text(ctx, relic.icon, x + 176, y + 86, 84, '#fff', 'center');
    text(ctx, relic.name, x + 176, y + 172, 32, '#ffd23f', 'center', 900);
    wrapText(ctx, relic.blurb, x + 176, y + 224, 292, 22, '#e8ecf5');
  });
  drawCupTable(ctx, W / 2 - 260, 510, 520, cup);
}

export function drawBranch(ctx, W, H, ui, cup, choices) {
  drawBackdrop(ctx, W, H, ui.time);
  const final = cup.raceNumber + 1 === cup.totalRaces;
  text(ctx, final ? '👑 FINAL RACE — Captain Vex awaits' : '🗺️ CHOOSE YOUR ROUTE', W / 2, 70, 44, '#ffffff', 'center', 900);
  text(ctx, final ? 'Win the cup: Vex is faster here, and he surges when you lead.'
    : 'The cup branches — pick the next circuit. Relics drafted: ' + (cup.relics.length || 0),
  W / 2, 120, 23, '#ffe9c9', 'center');
  choices.forEach((trackIndex, i) => {
    const def = TRACKS[trackIndex];
    const x = W / 2 - 470 + i * 500;
    const y = 168;
    const hover = ui.mouse.x >= x && ui.mouse.x <= x + 440 && ui.mouse.y >= y && ui.mouse.y <= y + 320;
    ui.buttons.push({ id: `branch-${trackIndex}`, x, y, w: 440, h: 320 });
    panel(ctx, x, y, 440, 320, hover ? 'rgba(46,32,84,0.95)' : 'rgba(14,16,36,0.90)');
    const points = trackCache[trackIndex].minimap;
    ctx.strokeStyle = def.rumbleB;
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, k) => {
      const px = x + 90 + p.x * 260;
      const py = y + 30 + p.z * 190;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    text(ctx, def.name, x + 220, y + 252, 34, '#ffd23f', 'center', 900);
    text(ctx, `${def.tagline} · ${'●'.repeat(def.difficulty)}`, x + 220, y + 290, 18, '#dfe6f5', 'center');
  });
  drawCupTable(ctx, W / 2 - 260, 522, 520, cup);
}

export function drawCupTable(ctx, x, y, w, cup) {
  panel(ctx, x, y, w, 150);
  text(ctx, 'CUP STANDINGS', x + 24, y + 26, 18, '#9be8ff');
  const rows = RACERS.map((racer, i) => ({ name: racer.name, points: cup.points[i] || 0, boss: racer.boss }))
    .sort((a, b) => b.points - a.points);
  rows.forEach((row, i) => {
    const col = i < 4 ? 0 : 1;
    const rx = x + 24 + col * (w / 2);
    const ry = y + 56 + (i % 4) * 24;
    text(ctx, `${i + 1}. ${row.boss ? '👑 ' : ''}${row.name}`, rx, ry, 18,
      row.name === 'You' ? '#ffd23f' : '#e8ecf5');
    text(ctx, `${row.points} pts`, rx + w / 2 - 44, ry, 18, '#ffffff', 'right');
  });
}

export function drawResults(ctx, W, H, ui, state, rewards, cup) {
  drawBackdrop(ctx, W, H, ui.time);
  const place = rewards.place;
  const headline = state.mode === 'endless' ? `♾️ TIME UP — SCORE ${state.endlessScore}`
    : state.mode === 'timetrial' ? `⏱️ ${formatTime(state.raceTime)}`
      : place === 1 ? '🏆 YOU WIN!' : `🏁 FINISHED ${place}${['st', 'nd', 'rd'][place - 1] || 'th'}`;
  text(ctx, headline, W / 2, 64, 56, place === 1 ? '#ffd23f' : '#ffffff', 'center', 900);
  text(ctx, `${state.def.name} · race time ${formatTime(state.raceTime)} · 🪙 +${rewards.coins} coins (${rewards.collected} collected)`,
    W / 2, 116, 23, '#ffe9c9', 'center');

  // Podium: top three karts on blocks
  const order = standings(state);
  const podium = [order[1], order[0], order[2]].filter(Boolean);
  const heights = [86, 128, 62];
  podium.forEach((kart, i) => {
    const x = W * 0.30 + i * W * 0.20;
    const baseY = 430;
    ctx.fillStyle = ['#c0c6d4', '#ffd23f', '#d98a4b'][i];
    roundRect(ctx, x - 86, baseY - heights[i], 172, heights[i], 8);
    ctx.fill();
    text(ctx, String([2, 1, 3][i]), x, baseY - heights[i] / 2, 52, '#241436', 'center', 900);
    drawKart(ctx, x, baseY - heights[i] - 6, i === 1 ? 190 : 150,
      { ...kart, steerVisual: 0 }, ui.time, { boosting: i === 1, shielded: kart.boss });
    text(ctx, kart.boss ? '👑 ' + kart.name : kart.name, x, baseY - heights[i] - (i === 1 ? 176 : 142), 22,
      kart.isPlayer ? '#ffd23f' : '#ffffff', 'center', 900);
  });

  // Full classification
  panel(ctx, W / 2 - 330, 452, 660, 176);
  order.forEach((kart, i) => {
    const col = i < 4 ? 0 : 1;
    const x = W / 2 - 300 + col * 330;
    const y = 484 + (i % 4) * 36;
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(x + 10, y, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}. ${kart.name}`, x + 30, y, 21, kart.isPlayer ? '#ffd23f' : '#e8ecf5');
    const detail = state.mode === 'gp' || cup ? `+${CUP_POINTS[i]} pts`
      : kart.finishedAt !== null ? formatTime(kart.finishedAt) : '—';
    text(ctx, detail, x + 300, y, 19, '#bfe8ff', 'right');
  });
  if (state.lapTimes.length) {
    text(ctx, 'Your laps: ' + state.lapTimes.map(formatTime).join(' · '), W / 2, 648, 19, '#ffffff', 'center');
  }
  if (cup && cup.raceNumber < cup.totalRaces) {
    button(ctx, ui, 'cup-next', W / 2 - 220, H - 66, 440, 54, '🎴 DRAFT A RELIC →', { color: '#ffd23f', size: 25 });
  } else if (cup) {
    const won = (cup.points[0] || 0) >= Math.max(...cup.points.slice(1));
    text(ctx, won ? '🏆 CUP CHAMPION!' : 'Cup over — Vex keeps the crown… this time.', W / 2, H - 92, 30, '#ffd23f', 'center', 900);
    button(ctx, ui, 'back-title', W / 2 - 190, H - 66, 380, 54, '← TITLE', { size: 25 });
  } else {
    button(ctx, ui, 'race-again', W / 2 - 400, H - 66, 380, 54, '↻ RACE AGAIN', { color: '#ffd23f', size: 25 });
    button(ctx, ui, 'back-title', W / 2 + 20, H - 66, 380, 54, '← TITLE', { size: 25 });
  }
}

function wrapText(ctx, str, x, y, maxWidth, size, color) {
  ctx.font = `700 ${size}px "Trebuchet MS", sans-serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (ctx.measureText(line + ' ' + word).width > maxWidth && line) { lines.push(line); line = word; }
    else line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, x, y + i * (size + 6), size, color, 'center', 700));
}
