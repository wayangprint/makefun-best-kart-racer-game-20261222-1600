// Pseudo-3D race renderer: segmented road with hills and bends, parallax
// themed skies, roadside sprites, vector karts, particles and the full HUD.
import { ITEMS, SEGMENT_LENGTH } from './config.js';
import { altitudeAt, lapDelta } from './track.js';
import { playerPosition, standings } from './sim.js';

const DRAW_SEGMENTS = 72;
const CAMERA_BACK = 15;
const CAMERA_HEIGHT = 6.1;
const CAMERA_DEPTH = 0.92;
const ROAD_HALF_METRES = 8.6;

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill = 'rgba(12,14,28,0.78)') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * factor) | 0;
  const g = Math.min(255, ((n >> 8) & 255) * factor) | 0;
  const b = Math.min(255, (n & 255) * factor) | 0;
  return `rgb(${r},${g},${b})`;
}

// One detailed rear-view kart: shadow, fat rear tyres, body, spoiler, seat,
// driver with helmet and visor, exhausts, number plate, optional shield
// bubble, boost flames and drift smoke. `s` is the kart width in pixels.
export function drawKart(ctx, x, y, s, kart, time, opts = {}) {
  const w = s;
  const h = s * 0.72;
  const tilt = (kart.steerVisual || 0) * 0.10 + (kart.drifting ? (kart.driftDir || 1) * 0.16 : 0);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.06, w * 0.52, h * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Boost flames
  if (opts.boosting) {
    for (const side of [-1, 1]) {
      const flicker = 0.75 + 0.45 * Math.sin(time * 47 + side * 2);
      const grad = ctx.createLinearGradient(side * w * 0.20, 0, side * w * 0.20, h * 0.62 * flicker);
      grad.addColorStop(0, '#fff3b0');
      grad.addColorStop(0.45, '#ff8c42');
      grad.addColorStop(1, 'rgba(230,57,70,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.20 - w * 0.07, -h * 0.04);
      ctx.lineTo(side * w * 0.20 + w * 0.07, -h * 0.04);
      ctx.lineTo(side * w * 0.20, h * 0.62 * flicker);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Drift smoke
  if (kart.drifting && s > 46) {
    ctx.fillStyle = 'rgba(240,240,245,0.5)';
    for (let i = 0; i < 5; i++) {
      const px = (kart.driftDir || 1) * w * (0.34 + i * 0.10);
      const py = -h * 0.02 - i * h * 0.045;
      ctx.beginPath();
      ctx.arc(px, py, w * (0.07 + i * 0.022), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Rear tyres
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#17181f';
    roundRect(ctx, side * w * 0.50 - w * 0.13, -h * 0.40, w * 0.26, h * 0.44, w * 0.07);
    ctx.fill();
    ctx.fillStyle = '#2c2e3a';
    roundRect(ctx, side * w * 0.50 - w * 0.085, -h * 0.35, w * 0.17, h * 0.34, w * 0.05);
    ctx.fill();
    ctx.fillStyle = '#c8ccd8';
    ctx.beginPath();
    ctx.arc(side * w * 0.50, -h * 0.18, w * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body shell
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.72, 0, 0);
  bodyGrad.addColorStop(0, shade(kart.color.startsWith('#') ? kart.color : '#888888', 1.25));
  bodyGrad.addColorStop(1, shade(kart.color.startsWith('#') ? kart.color : '#888888', 0.72));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, -h * 0.06);
  ctx.quadraticCurveTo(-w * 0.46, -h * 0.48, -w * 0.26, -h * 0.56);
  ctx.lineTo(w * 0.26, -h * 0.56);
  ctx.quadraticCurveTo(w * 0.46, -h * 0.48, w * 0.42, -h * 0.06);
  ctx.quadraticCurveTo(0, h * 0.05, -w * 0.42, -h * 0.06);
  ctx.fill();
  // Racing stripe + side pods
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.055, -h * 0.56, w * 0.11, h * 0.52);
  ctx.fillStyle = shade(kart.color.startsWith('#') ? kart.color : '#888888', 0.55);
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.40 - w * 0.09, -h * 0.34, w * 0.18, h * 0.24, w * 0.05);
    ctx.fill();
  }
  // Spoiler
  ctx.fillStyle = '#1d1f2a';
  ctx.fillRect(-w * 0.34, -h * 0.74, w * 0.07, h * 0.22);
  ctx.fillRect(w * 0.27, -h * 0.74, w * 0.07, h * 0.22);
  roundRect(ctx, -w * 0.52, -h * 0.86, w * 1.04, h * 0.14, w * 0.05);
  ctx.fillStyle = '#1d1f2a';
  ctx.fill();
  ctx.fillStyle = shade(kart.color.startsWith('#') ? kart.color : '#888888', 1.1);
  ctx.fillRect(-w * 0.52, -h * 0.86, w * 1.04, h * 0.035);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `900 ${Math.max(7, h * 0.11)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (s > 52) ctx.fillText(kart.boss ? 'VEX' : kart.name.split(' ')[0].toUpperCase(), 0, -h * 0.785);
  // Exhausts + number plate
  ctx.fillStyle = '#9aa0b4';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * w * 0.20, -h * 0.07, w * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3d4d';
    ctx.beginPath();
    ctx.arc(side * w * 0.20, -h * 0.07, w * 0.033, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa0b4';
  }
  ctx.fillStyle = '#f7f3e3';
  roundRect(ctx, -w * 0.11, -h * 0.30, w * 0.22, h * 0.20, w * 0.03);
  ctx.fill();
  ctx.fillStyle = '#1d1f2a';
  ctx.font = `900 ${Math.max(8, h * 0.16)}px "Trebuchet MS", sans-serif`;
  ctx.fillText(String((kart.racerIndex ?? 0) + 1), 0, -h * 0.195);
  // Driver: suit, arms to wheel, helmet with visor stripe
  ctx.fillStyle = shade(kart.helmet.startsWith('#') ? kart.helmet : '#333333', 0.8);
  roundRect(ctx, -w * 0.145, -h * 0.82, w * 0.29, h * 0.32, w * 0.09);
  ctx.fill();
  ctx.strokeStyle = shade(kart.helmet.startsWith('#') ? kart.helmet : '#333333', 0.65);
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.15, -h * 0.78);
    ctx.lineTo(side * w * 0.30, -h * 0.60);
    ctx.stroke();
  }
  const helmGrad = ctx.createRadialGradient(-w * 0.05, -h * 1.05, w * 0.03, 0, -h * 0.97, w * 0.19);
  helmGrad.addColorStop(0, shade(kart.helmet.startsWith('#') ? kart.helmet : '#333333', 1.45));
  helmGrad.addColorStop(1, shade(kart.helmet.startsWith('#') ? kart.helmet : '#333333', 0.75));
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.arc(0, -h * 0.97, w * 0.155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(-w * 0.035, -h * 1.125, w * 0.07, h * 0.31);
  ctx.fillStyle = 'rgba(20,24,40,0.85)';
  roundRect(ctx, -w * 0.145, -h * 1.00, w * 0.29, h * 0.09, w * 0.04);
  ctx.fill();
  // Shield bubble / surge aura
  if (opts.shielded || opts.surging) {
    ctx.strokeStyle = opts.surging ? 'rgba(255,220,90,0.95)' : 'rgba(90,200,255,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.025);
    ctx.fillStyle = opts.surging ? 'rgba(255,220,90,0.14)' : 'rgba(90,200,255,0.13)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.55, w * 0.66, h * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (opts.spinning) {
    text(ctx, '💫', 0, -h * 1.28, Math.max(14, w * 0.30), '#fff', 'center');
  }
  ctx.restore();
}

function drawSky(ctx, W, H, def, skyOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, def.sky[0]);
  grad.addColorStop(0.55, def.sky[1]);
  grad.addColorStop(1, def.sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Sun / moon with glow
  const sunX = W * 0.72 - (skyOffset * 0.35 % W);
  const sunY = H * 0.20;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  glow.addColorStop(0, def.sun);
  glow.addColorStop(0.25, 'rgba(255,230,170,0.55)');
  glow.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = def.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  // Stars on dark themes
  if (def.sprite === 'lamp' || def.sprite === 'foundry') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 70; i++) {
      const sx = ((i * 173.3 - skyOffset * 0.12) % W + W) % W;
      const sy = (i * 97.7) % (H * 0.34);
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
  // Two parallax silhouette ridges
  for (const [color, base, amp, speed, seed] of [
    [def.far, H * 0.46, 54, 0.45, 1.7],
    [def.near, H * 0.52, 40, 0.8, 4.3],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.60);
    for (let x = 0; x <= W; x += 16) {
      const p = (x + skyOffset * speed) * 0.006;
      const y = base - Math.abs(Math.sin(p * seed) * amp) - Math.sin(p * 2.3 + seed) * amp * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * 0.60);
    ctx.closePath();
    ctx.fill();
  }
  void time;
}

// Roadside sprite per theme, drawn as a flat vector silhouette with accents.
function drawRoadside(ctx, x, y, s, kind, variant, def) {
  if (s < 3) return;
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'palm' || kind === 'snowpine' || kind === 'pine') {
    const trunk = kind === 'palm' ? '#8a5a33' : '#5a4030';
    const leaf = kind === 'snowpine' ? '#dceeff' : kind === 'pine' ? '#1d6b43' : '#2e9e5b';
    ctx.fillStyle = trunk;
    ctx.fillRect(-s * 0.035, -s * 0.62, s * 0.07, s * 0.62);
    if (kind === 'palm') {
      ctx.strokeStyle = leaf;
      ctx.lineWidth = Math.max(1.5, s * 0.045);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.08 + i * 0.17);
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.62);
        ctx.quadraticCurveTo(Math.cos(a) * s * 0.34, -s * 0.62 - Math.sin(a) * s * 0.30,
          Math.cos(a) * s * 0.52, -s * 0.62 - Math.sin(a) * s * 0.16 + s * 0.14);
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4423';
      ctx.beginPath(); ctx.arc(-s * 0.06, -s * 0.58, s * 0.055, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.06, -s * 0.58, s * 0.055, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = leaf;
      for (let i = 0; i < 3; i++) {
        const wTier = s * (0.46 - i * 0.11);
        const yTier = -s * (0.34 + i * 0.26);
        ctx.beginPath();
        ctx.moveTo(-wTier / 2, yTier);
        ctx.lineTo(wTier / 2, yTier);
        ctx.lineTo(0, yTier - s * 0.34);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (kind === 'lamp') {
    ctx.fillStyle = '#232a42';
    ctx.fillRect(-s * 0.03, -s * 0.95, s * 0.06, s * 0.95);
    const neon = ['#37e0d4', '#ff4fa3', '#ffd23f', '#7a5cff'][variant % 4];
    ctx.fillStyle = neon;
    roundRect(ctx, -s * 0.30, -s * 1.08, s * 0.60, s * 0.20, s * 0.05);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `900 ${Math.max(5, s * 0.13)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (s > 40) ctx.fillText(['KART', 'NEON', 'HARBOR', 'GO!'][variant % 4], 0, -s * 0.975);
    const glow = ctx.createRadialGradient(0, -s * 0.98, 2, 0, -s * 0.98, s * 0.55);
    glow.addColorStop(0, 'rgba(255,255,255,0.35)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-s * 0.55, -s * 1.53, s * 1.1, s * 1.1);
  } else if (kind === 'cactus') {
    ctx.fillStyle = '#2e7d4f';
    roundRect(ctx, -s * 0.09, -s * 0.85, s * 0.18, s * 0.85, s * 0.09);
    ctx.fill();
    roundRect(ctx, -s * 0.34, -s * 0.62, s * 0.13, s * 0.34, s * 0.06);
    ctx.fill();
    roundRect(ctx, -s * 0.34, -s * 0.62, s * 0.28, s * 0.13, s * 0.06);
    ctx.fill();
    roundRect(ctx, s * 0.21, -s * 0.74, s * 0.13, s * 0.40, s * 0.06);
    ctx.fill();
    roundRect(ctx, s * 0.06, -s * 0.74, s * 0.28, s * 0.13, s * 0.06);
    ctx.fill();
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath(); ctx.arc(0, -s * 0.88, s * 0.06, 0, Math.PI * 2); ctx.fill();
  } else { // foundry: chimney stack with ember glow
    ctx.fillStyle = '#2a1d22';
    ctx.fillRect(-s * 0.16, -s * 1.0, s * 0.32, s * 1.0);
    ctx.fillStyle = '#3d272e';
    ctx.fillRect(-s * 0.22, -s * 1.06, s * 0.44, s * 0.12);
    ctx.fillStyle = '#ff7b2f';
    ctx.fillRect(-s * 0.13, -s * 0.52, s * 0.26, s * 0.10);
    ctx.fillStyle = 'rgba(200,200,210,0.5)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc((variant - 1.5) * s * 0.05 + i * s * 0.07, -s * (1.16 + i * 0.16), s * (0.10 + i * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void def;
  ctx.restore();
}

function drawItemBox(ctx, x, y, s, time, seed) {
  const bob = Math.sin(time * 3.2 + seed) * s * 0.08;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(Math.sin(time * 2.4 + seed) * 0.18);
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#7be7ff');
  grad.addColorStop(0.5, '#37b6e0');
  grad.addColorStop(1, '#7a5cff');
  ctx.fillStyle = grad;
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${s * 0.62}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, s * 0.03);
  ctx.restore();
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

export function drawRace(ctx, W, H, state, ui) {
  const { def, track, player } = state;
  const time = state.time;
  drawSky(ctx, W, H, def, ui.skyOffset, time);

  const cameraZ = player.total - CAMERA_BACK;
  const cameraY = altitudeAt(track, player.total) + CAMERA_HEIGHT;
  const cameraX = player.x * ROAD_HALF_METRES * 0.82;
  const baseIndex = Math.floor((((cameraZ % track.length) + track.length) % track.length) / SEGMENT_LENGTH);
  const basePercent = ((((cameraZ % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH) / SEGMENT_LENGTH);

  // Project the road ahead, accumulating lateral curve offset.
  const projected = [];
  let xOffset = 0;
  let dxOffset = -track.segments[baseIndex].curve * basePercent * 0.045;
  let maxY = H;
  for (let i = 0; i < DRAW_SEGMENTS; i++) {
    const seg = track.segments[(baseIndex + i) % track.segments.length];
    const dz = (i - basePercent) * SEGMENT_LENGTH + SEGMENT_LENGTH;
    const scale = CAMERA_DEPTH / Math.max(4, dz);
    const screenX = W / 2 + scale * (xOffset - cameraX) * (W / 2);
    const screenY = H * 0.54 - scale * (seg.y - cameraY) * (H / 2);
    const roadHalf = scale * ROAD_HALF_METRES * (W / 2);
    projected.push({ seg, i, dz, scale, x: screenX, y: screenY, w: roadHalf, clipY: maxY, worldX: xOffset });
    if (screenY < maxY) maxY = screenY;
    xOffset += dxOffset;
    dxOffset += seg.curve * 0.045;
  }

  // Ground + road, far to near.
  for (let i = projected.length - 2; i >= 0; i--) {
    const a = projected[i];
    const b = projected[i + 1];
    const alt = (a.seg.index % 2) === 0;
    ctx.fillStyle = alt ? def.groundA : def.groundB;
    ctx.fillRect(0, b.y, W, a.y - b.y + 1);
    const rumble = a.w * 0.14;
    polygon(ctx, a.x - a.w - rumble, a.y, a.x + a.w + rumble, a.y, b.x + b.w + b.w * 0.14, b.y, b.x - b.w - b.w * 0.14, b.y,
      alt ? def.rumbleA : def.rumbleB);
    // Shortcut dirt apron on the inside of flagged bends.
    if (a.seg.shortcut) {
      const side = def.shortcutSide;
      polygon(ctx,
        a.x + side * a.w, a.y, a.x + side * a.w * 2.05, a.y,
        b.x + side * b.w * 2.05, b.y, b.x + side * b.w, b.y,
        alt ? '#c9a06a' : '#bd955c');
    }
    polygon(ctx, a.x - a.w, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x - b.w, b.y, alt ? def.roadA : def.roadB);
    // Lane dashes
    if (alt) {
      for (const laneX of [-0.34, 0.34]) {
        const lw = Math.max(1, a.w * 0.018);
        polygon(ctx, a.x + laneX * a.w - lw, a.y, a.x + laneX * a.w + lw, a.y,
          b.x + laneX * b.w + lw * 0.7, b.y, b.x + laneX * b.w - lw * 0.7, b.y, def.lane);
      }
    }
    // Start/finish chequer band
    if (a.seg.index === 0) {
      const cells = 8;
      for (let c = 0; c < cells; c++) {
        const fx1 = a.x - a.w + (2 * a.w * c) / cells;
        const fx2 = a.x - a.w + (2 * a.w * (c + 1)) / cells;
        const gx1 = b.x - b.w + (2 * b.w * c) / cells;
        const gx2 = b.x - b.w + (2 * b.w * (c + 1)) / cells;
        polygon(ctx, fx1, a.y, fx2, a.y, gx2, b.y, gx1, b.y, c % 2 ? '#14141c' : '#f7f3e3');
      }
    }
  }

  const projectWorld = (total, lateral) => {
    const dz = total - cameraZ;
    if (dz < 3 || dz > DRAW_SEGMENTS * SEGMENT_LENGTH) return null;
    const segFloat = dz / SEGMENT_LENGTH + basePercent - 1;
    const i0 = clampInt(Math.floor(segFloat), 0, projected.length - 2);
    const frac = segFloat - i0;
    const a = projected[i0];
    const b = projected[i0 + 1];
    const scale = CAMERA_DEPTH / dz;
    const worldX = a.worldX + (b.worldX - a.worldX) * frac + lateral * ROAD_HALF_METRES;
    return {
      dz, scale,
      x: W / 2 + scale * (worldX - cameraX) * (W / 2),
      y: H * 0.54 - scale * (altitudeAt(track, total) - cameraY) * (H / 2),
      w: scale * ROAD_HALF_METRES * (W / 2),
    };
  };

  // Collect drawable entities, paint far-to-near.
  const entities = [];
  for (const p of projected) {
    if (p.seg.spriteSide !== 0 && p.i > 1) {
      entities.push({ dz: p.dz, draw: () => {
        const sx = p.x + p.seg.spriteSide * p.w * 1.85;
        drawRoadside(ctx, sx, p.y, p.w * 1.45, def.sprite, p.seg.spriteKind, def);
      } });
    }
    if (p.seg.index === 0 && p.i > 1) {
      entities.push({ dz: p.dz, draw: () => drawStartGantry(ctx, p, def, time) });
    }
  }
  for (const pad of track.boostPads) {
    const delta = lapDelta(track, player.total, pad.segment * SEGMENT_LENGTH);
    const proj = projectWorld(player.total + delta, pad.x);
    if (proj) entities.push({ dz: proj.dz, draw: () => drawBoostPad(ctx, proj, time) });
  }
  for (const row of track.itemRows) {
    const delta = lapDelta(track, player.total, row.segment * SEGMENT_LENGTH);
    [-0.62, 0, 0.62].forEach((lane, i) => {
      if (row.taken[i]) return;
      const proj = projectWorld(player.total + delta, lane);
      if (proj && proj.dz > 8) entities.push({ dz: proj.dz, draw: () => drawItemBox(ctx, proj.x, proj.y - proj.w * 0.34, Math.max(8, proj.w * 0.42), time, row.segment + i) });
    });
  }
  for (const coin of track.coinLines) {
    if (coin.taken) continue;
    const delta = lapDelta(track, player.total, coin.segment * SEGMENT_LENGTH);
    const proj = projectWorld(player.total + delta, coin.x);
    if (proj && proj.dz > 20 && proj.dz < 420) entities.push({ dz: proj.dz, draw: () => {
      const r = Math.min(24, Math.max(2.5, proj.w * 0.11));
      const squash = Math.abs(Math.cos(time * 4 + coin.segment));
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#c9930a';
      ctx.lineWidth = Math.max(1, r * 0.22);
      ctx.beginPath();
      ctx.ellipse(proj.x, proj.y - proj.w * 0.20, r * (0.25 + squash * 0.75), r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } });
  }
  for (const peel of state.peels) {
    const proj = projectWorld(peel.total, peel.x);
    if (proj) entities.push({ dz: proj.dz, draw: () => text(ctx, '🍌', proj.x, proj.y - proj.w * 0.10, Math.max(10, proj.w * 0.34), '#fff', 'center') });
  }
  for (const comet of state.comets) {
    const proj = projectWorld(comet.total, comet.x);
    if (proj) entities.push({ dz: proj.dz, draw: () => {
      text(ctx, '☄️', proj.x, proj.y - proj.w * 0.45, Math.max(14, proj.w * 0.5), '#fff', 'center');
    } });
  }
  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    if (kart.total < player.total - 4) continue; // behind the camera kart: don't block the view
    const proj = projectWorld(kart.total, kart.x);
    if (!proj) continue;
    entities.push({ dz: proj.dz, draw: () => {
      const size = clampNum(proj.w * 0.58, 10, 205);
      drawKart(ctx, proj.x, proj.y, size, kart, time, {
        boosting: time < kart.boostUntil || time < kart.surgeUntil,
        shielded: time < kart.shieldUntil, surging: time < kart.surgeUntil,
        spinning: time < kart.spinUntil,
      });
      if (proj.dz < 240 && size > 34) {
        text(ctx, kart.boss ? '👑 ' + kart.name : kart.name, proj.x, proj.y - size * 0.98, Math.min(19, Math.max(11, size * 0.15)),
          kart.boss ? '#e3b8ff' : '#ffffff', 'center');
      }
    } });
  }
  entities.sort((a, b) => b.dz - a.dz);
  for (const entity of entities) entity.draw();

  // Player kart, big at the bottom; speed lines + vignette while boosting.
  const boosting = time < player.boostUntil || time < player.surgeUntil;
  const playerScreenX = W / 2 + (player.x - player.x * 0.82) * 130 + player.steerVisual * 26;
  const bob = Math.sin(time * 26) * clampNum(player.speed / 58, 0, 1) * 2.2;
  drawKart(ctx, playerScreenX, H - 58 + bob, 215, player, time, {
    boosting, shielded: time < player.shieldUntil, surging: time < player.surgeUntil,
    spinning: time < player.spinUntil,
  });
  if (boosting) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + time * 2;
      const r1 = 300 + ((i * 67 + time * 900) % 180);
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * (r1 + 42), H / 2 + Math.sin(a) * (r1 + 42) * 0.62);
      ctx.stroke();
    }
  }

  drawHud(ctx, W, H, state, ui);
}

const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, v | 0));

function drawStartGantry(ctx, p, def, time) {
  const postH = p.w * 1.5;
  ctx.fillStyle = '#1d1f2a';
  ctx.fillRect(p.x - p.w * 1.12, p.y - postH, Math.max(3, p.w * 0.09), postH);
  ctx.fillRect(p.x + p.w * 1.03, p.y - postH, Math.max(3, p.w * 0.09), postH);
  const bannerW = p.w * 2.3;
  const bannerH = Math.max(12, p.w * 0.34);
  ctx.fillStyle = '#14141c';
  roundRect(ctx, p.x - bannerW / 2, p.y - postH - bannerH, bannerW, bannerH, 6);
  ctx.fill();
  // Chequer trim
  const cells = 16;
  for (let c = 0; c < cells; c++) {
    ctx.fillStyle = c % 2 ? '#f7f3e3' : '#14141c';
    ctx.fillRect(p.x - bannerW / 2 + (bannerW * c) / cells, p.y - postH - bannerH, bannerW / cells, bannerH * 0.22);
  }
  if (p.w > 60) {
    text(ctx, `🏁 ${def.name.toUpperCase()} 🏁`, p.x, p.y - postH - bannerH * 0.38,
      Math.min(30, bannerH * 0.52), '#ffd23f', 'center');
  }
  void time;
}

function drawBoostPad(ctx, proj, time) {
  const w = proj.w * 0.52;
  const h = Math.max(3, proj.w * 0.16);
  const pulse = 0.75 + 0.25 * Math.sin(time * 8);
  ctx.fillStyle = `rgba(255,140,40,${0.85 * pulse})`;
  ctx.beginPath();
  ctx.moveTo(proj.x - w, proj.y);
  ctx.lineTo(proj.x, proj.y - h);
  ctx.lineTo(proj.x + w, proj.y);
  ctx.lineTo(proj.x + w * 0.55, proj.y);
  ctx.lineTo(proj.x, proj.y - h * 0.45);
  ctx.lineTo(proj.x - w * 0.55, proj.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,230,150,0.95)';
  ctx.beginPath();
  ctx.moveTo(proj.x - w * 0.55, proj.y - h * 0.55);
  ctx.lineTo(proj.x, proj.y - h * 1.35);
  ctx.lineTo(proj.x + w * 0.55, proj.y - h * 0.55);
  ctx.lineTo(proj.x + w * 0.3, proj.y - h * 0.55);
  ctx.lineTo(proj.x, proj.y - h * 0.95);
  ctx.lineTo(proj.x - w * 0.3, proj.y - h * 0.55);
  ctx.closePath();
  ctx.fill();
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function drawHud(ctx, W, H, state, ui) {
  const { player, def } = state;
  const place = playerPosition(state);
  const lapShown = Math.min(player.lap, state.laps === Infinity ? player.lap : state.laps);

  // Top-left: position, lap, time
  panel(ctx, 18, 16, 252, 104);
  text(ctx, state.mode === 'timetrial' ? 'TIME TRIAL' : `${place}${['st', 'nd', 'rd'][place - 1] || 'th'} / ${state.karts.length}`,
    36, 46, 40, place === 1 ? '#ffd23f' : '#ffffff');
  text(ctx, state.mode === 'endless' ? `LAP ${lapShown} · ⏱ ${Math.max(0, state.endlessClock).toFixed(0)}s`
    : `LAP ${lapShown} / ${state.laps}`, 36, 84, 24, '#bfe8ff');
  text(ctx, `⏱ ${formatTime(state.raceTime)}`, 158, 84, 22, '#ffffff');
  text(ctx, def.name, 36, 108, 16, '#ffd9a0');

  // Top-right: minimap + live standings
  panel(ctx, W - 238, 16, 220, 196);
  drawMinimap(ctx, W - 228, 28, 104, 104, state);
  text(ctx, 'STANDINGS', W - 224, 162, 14, '#9be8ff');
  standings(state).slice(0, 8).forEach((kart, i) => {
    const y = 180 + i * 0; // compact single column under minimap is too tall; use right column instead
    void y;
    text(ctx, `${i + 1}. ${kart.isPlayer ? '⭐You' : kart.name.replace('Captain ', '👑')}`,
      W - 112, 44 + i * 21, 13.5, kart.isPlayer ? '#ffd23f' : kart.boss ? '#e3b8ff' : '#e8ecf5');
  });

  // Bottom-left: item slot + coins
  panel(ctx, 18, H - 128, 196, 110);
  const item = ITEMS.find((i) => i.id === player.item);
  const roulette = player.rouletteUntil > state.time;
  text(ctx, 'ITEM [Space]', 34, H - 106, 15, '#9be8ff');
  if (item) {
    text(ctx, item.icon, 58, H - 62, 44, '#fff', 'center');
    text(ctx, item.name, 92, H - 72, 19, item.color);
    text(ctx, item.blurb, 92, H - 48, 13, '#cfd6e8');
  } else if (roulette) {
    const spin = ITEMS[Math.floor(state.time * 14) % ITEMS.length];
    text(ctx, spin.icon, 58, H - 62, 44, '#fff', 'center');
    text(ctx, 'Rolling…', 92, H - 62, 19, '#ffffff');
  } else {
    text(ctx, '— empty —', 34, H - 62, 19, '#8a93ad');
    text(ctx, 'Grab a ? box!', 34, H - 38, 14, '#cfd6e8');
  }
  text(ctx, `🪙 ${state.coins}`, 204, H - 106, 19, '#ffd23f', 'right');

  // Bottom-right: speed + drift meter
  panel(ctx, W - 238, H - 128, 220, 110);
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  text(ctx, `${kmh}`, W - 120, H - 82, 52, state.time < player.boostUntil ? '#ffb35c' : '#ffffff', 'right');
  text(ctx, 'km/h', W - 42, H - 66, 18, '#9be8ff', 'right');
  text(ctx, 'DRIFT BOOST', W - 220, H - 40, 13, '#9be8ff');
  const charge = Math.min(1, player.driftCharge / 1.5);
  roundRect(ctx, W - 220, H - 32, 184, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  if (charge > 0) {
    roundRect(ctx, W - 220, H - 32, 184 * charge, 12, 6);
    ctx.fillStyle = charge >= 1 ? '#ff4fa3' : charge >= 0.5 ? '#37e0d4' : '#ffd23f';
    ctx.fill();
  }
  if (state.mode === 'endless') {
    text(ctx, `SCORE ${state.endlessScore}`, W / 2, 34, 26, '#ffd23f', 'center');
  }
  if (state.mode === 'timetrial' && state.lapTimes.length) {
    text(ctx, `Best lap ${formatTime(Math.min(...state.lapTimes))}`, W / 2, 34, 22, '#bfe8ff', 'center');
  }

  // Countdown / banners
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown - 0.6);
    const label = n >= 1 ? String(n) : 'GO!';
    text(ctx, label, W / 2, H * 0.34, 110, label === 'GO!' ? '#59c135' : '#ffd23f', 'center', 900);
    text(ctx, 'Hold ↑ in the last second for a launch boost!', W / 2, H * 0.34 + 78, 24, '#ffffff', 'center');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = state.countdown < 3.6 - i ? '#e23b3b' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(W / 2 - 52 + i * 52, H * 0.34 - 92, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14141c';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  if (ui.banner && ui.bannerUntil > performance.now()) {
    panel(ctx, W / 2 - 300, 64, 600, 58, 'rgba(20,16,40,0.82)');
    text(ctx, ui.banner, W / 2, 93, 30, '#ffd23f', 'center', 900);
  }
  if (player.finishedAt !== null && state.phase === 'racing') {
    text(ctx, `🏁 Finished ${place}${['st', 'nd', 'rd'][place - 1] || 'th'}!`, W / 2, H * 0.30, 64, '#ffd23f', 'center', 900);
  }
  text(ctx, '↑ drive · ←→ steer · Shift drift · Space item · P pause · M mute', W / 2, H - 14, 15, 'rgba(255,255,255,0.85)', 'center');
}

export function drawMinimap(ctx, x, y, w, h, state) {
  const points = state.track.minimap;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach((p, i) => {
    const px = x + p.x * w;
    const py = y + p.z * h;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,20,28,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (const kart of state.karts) {
    const wrapped = ((kart.total % state.track.length) + state.track.length) % state.track.length;
    const idx = Math.floor(wrapped / SEGMENT_LENGTH) % points.length;
    const p = points[idx];
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = kart.isPlayer ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.arc(x + p.x * w, y + p.z * h, kart.isPlayer ? 6 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
