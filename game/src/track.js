// Track building: turns a section list into road segments with eased curves,
// hills, item-box rows, coin lines, boost pads, shortcut dirt and a minimap.
import { SEGMENT_LENGTH } from './config.js';

const easeInOut = (a, b, t) => a + (b - a) * (t * t * (3 - 2 * t));

export function buildTrack(def) {
  const segments = [];
  let y = 0;
  def.sections.forEach(([count, curve, hill], sectionIndex) => {
    const startY = y;
    const endY = y + hill;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      // Curve eases in over the first third and out over the last third,
      // so a bend has an entry, an apex and an exit worth learning.
      const bend = t < 0.33 ? easeInOut(0, curve, t / 0.33)
        : t > 0.72 ? easeInOut(curve, 0, (t - 0.72) / 0.28) : curve;
      segments.push({
        index: segments.length,
        curve: bend,
        y: easeInOut(startY, endY, t),
        section: sectionIndex,
        shortcut: def.shortcuts.includes(sectionIndex),
        spriteSide: segments.length % 3 === 0 ? (segments.length % 6 === 0 ? -1 : 1) : 0,
        spriteKind: (segments.length / 3 | 0) % 4,
      });
    }
    y = endY;
  });
  // The lap must close: ease the final altitude back to the start line.
  const total = segments.length;
  for (let i = 0; i < total; i++) {
    const fade = Math.max(0, (i / total - 0.82) / 0.18);
    segments[i].y -= y * fade * fade;
  }

  const length = total * SEGMENT_LENGTH;
  const itemRows = [];
  const coinLines = [];
  const boostPads = [];
  for (let s = 30; s < total - 10; s += 34) itemRows.push({ segment: s, taken: [false, false, false], respawnAt: 0 });
  for (let s = 18; s < total - 6; s += 23) {
    const lane = [-0.62, 0, 0.62][(s / 23 | 0) % 3];
    for (let k = 0; k < 5; k++) coinLines.push({ segment: s + k, x: lane, taken: false });
  }
  for (const sectionIndex of def.shortcuts) {
    const first = segments.findIndex((seg) => seg.section === sectionIndex);
    if (first > 0) boostPads.push({ segment: first + 4, x: def.shortcutSide * 1.45 });
  }
  for (let s = 55; s < total - 10; s += 71) boostPads.push({ segment: s, x: 0 });

  return { def, segments, length, itemRows, coinLines, boostPads, minimap: buildMinimap(segments) };
}

// Integrate heading from segment curves to get a closed-ish top-down outline
// for the HUD minimap and the track-select cards.
export function buildMinimap(segments) {
  const points = [];
  let heading = -Math.PI / 2;
  let x = 0;
  let z = 0;
  for (const seg of segments) {
    heading += seg.curve * 0.011;
    x += Math.cos(heading);
    z += Math.sin(heading);
    points.push({ x, z });
  }
  // Pull the loop closed so the outline reads as one circuit.
  const driftX = x / points.length;
  const driftZ = z / points.length;
  points.forEach((p, i) => { p.x -= driftX * i; p.z -= driftZ * i; });
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const scale = 1 / Math.max(maxX - minX, maxZ - minZ, 1);
  return points.map((p) => ({ x: (p.x - minX) * scale, z: (p.z - minZ) * scale }));
}

export function segmentAt(track, distance) {
  const wrapped = ((distance % track.length) + track.length) % track.length;
  const index = Math.floor(wrapped / SEGMENT_LENGTH) % track.segments.length;
  return track.segments[index];
}

export function altitudeAt(track, distance) {
  const wrapped = ((distance % track.length) + track.length) % track.length;
  const pos = wrapped / SEGMENT_LENGTH;
  const a = track.segments[Math.floor(pos) % track.segments.length];
  const b = track.segments[(Math.floor(pos) + 1) % track.segments.length];
  return a.y + (b.y - a.y) * (pos - Math.floor(pos));
}

// Signed distance from `from` to `to` along the lap, in (-length/2, length/2].
export function lapDelta(track, from, to) {
  let d = (to - from) % track.length;
  if (d > track.length / 2) d -= track.length;
  if (d < -track.length / 2) d += track.length;
  return d;
}
