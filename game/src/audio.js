// Procedural WebAudio: engine hum, item jingles, drift screech, fanfares.
// No audio files; everything is synthesised after the first user gesture.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch { ctx = null; }
}

export function setMuted(value) {
  muted = value;
  if (engineGain) engineGain.gain.value = 0;
}

export function updateEngine(speedRatio, drifting, boosting) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165 + (boosting ? 35 : 0), t, 0.06);
  engineGain.gain.setTargetAtTime(0.015 + speedRatio * 0.035 + (drifting ? 0.012 : 0), t, 0.09);
}

function tone(freq, dur, type = 'square', vol = 0.06, when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playEvent(type) {
  if (!ctx || muted) return;
  if (type === 'coin') tone(1320, 0.09, 'square', 0.035);
  else if (type === 'item-pickup') { tone(660, 0.08); tone(880, 0.08, 'square', 0.05, 0.07); tone(1100, 0.12, 'square', 0.05, 0.14); }
  else if (type === 'item-boost' || type === 'drift-boost' || type === 'boost-pad' || type === 'launch-boost') tone(220, 0.35, 'sawtooth', 0.06, 0, 880);
  else if (type === 'spin') tone(520, 0.4, 'triangle', 0.07, 0, 130);
  else if (type === 'bump') tone(110, 0.12, 'triangle', 0.08);
  else if (type === 'lap' || type === 'checkpoint') { tone(784, 0.12); tone(1047, 0.18, 'square', 0.055, 0.11); }
  else if (type === 'go') tone(1047, 0.45, 'square', 0.07);
  else if (type === 'count') tone(523, 0.16, 'square', 0.06);
  else if (type === 'shield-block') tone(1568, 0.15, 'sine', 0.07);
  else if (type === 'boss-surge') tone(196, 0.4, 'sawtooth', 0.05, 0, 392);
}

export function playFanfare(won) {
  if (!ctx || muted) return;
  const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 370, 349, 311];
  notes.forEach((n, i) => tone(n, 0.24, 'square', 0.055, i * 0.16));
}

// A tiny original menu loop: pentatonic arpeggio over a soft bass pulse.
let musicTimer = null;
export function startMenuMusic() {
  if (!ctx || musicTimer) return;
  const scale = [262, 294, 330, 392, 440, 523, 587, 659];
  let step = 0;
  musicTimer = setInterval(() => {
    if (muted) return;
    tone(scale[(step * 3 + ((step / 8) | 0)) % scale.length], 0.16, 'triangle', 0.028);
    if (step % 4 === 0) tone(131, 0.3, 'sine', 0.05);
    step++;
  }, 210);
}

export function stopMenuMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
