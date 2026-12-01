// Emberkeep — procedural sound. Every effect is synthesized with the
// WebAudio API at play time: no audio files, no network. The context
// is created lazily on the first user gesture (browsers demand that),
// and every call is safe before it exists.

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol || 0.5, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(dur, vol, filterFreq, type) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const flt = ctx.createBiquadFilter();
  flt.type = type || 'lowpass';
  flt.frequency.value = filterFreq || 1200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol || 0.4, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(flt);
  flt.connect(g);
  g.connect(master);
  src.start(t0);
}

// One named effect. Unknown names are ignored on purpose.
export function playSfx(name) {
  if (!ctx) return;
  switch (name) {
    case 'chop':
      noise(0.09, 0.5, 900);
      tone(180, 0.08, 'triangle', 0.35, 90);
      break;
    case 'fell':
      noise(0.35, 0.45, 500);
      tone(120, 0.3, 'sine', 0.4, 45);
      break;
    case 'pickup':
      tone(660, 0.09, 'sine', 0.4, 990);
      break;
    case 'swing':
      noise(0.12, 0.25, 2400, 'bandpass');
      break;
    case 'hit':
      noise(0.08, 0.5, 1600);
      tone(220, 0.1, 'square', 0.25, 110);
      break;
    case 'kill':
      tone(320, 0.16, 'sawtooth', 0.3, 60);
      noise(0.18, 0.3, 800);
      break;
    case 'hurt':
      tone(140, 0.22, 'sawtooth', 0.5, 70);
      break;
    case 'build':
      tone(240, 0.08, 'triangle', 0.4, 180);
      setTimeout(() => tone(320, 0.1, 'triangle', 0.4, 240), 90);
      break;
    case 'break':
      noise(0.25, 0.5, 700);
      break;
    case 'cook':
      tone(520, 0.12, 'sine', 0.35, 780);
      setTimeout(() => tone(780, 0.14, 'sine', 0.3, 1040), 110);
      break;
    case 'eat':
      tone(440, 0.08, 'sine', 0.35, 620);
      break;
    case 'night':
      tone(98, 0.9, 'sine', 0.45, 65);
      tone(147, 0.9, 'sine', 0.25, 98);
      break;
    case 'dawn':
      tone(262, 0.25, 'sine', 0.35, 392);
      setTimeout(() => tone(392, 0.3, 'sine', 0.35, 523), 180);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.4), i * 140));
      break;
    case 'lose':
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.4), i * 200));
      break;
    case 'slam':
      noise(0.3, 0.6, 300);
      tone(70, 0.35, 'sine', 0.55, 35);
      break;
    default:
      break;
  }
}
