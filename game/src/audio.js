// Procedural WebAudio sound effects — no audio files, nothing fetched.
// The context is created on the first user gesture; until then every call is
// a no-op, so screenshot runs stay silent.
export function createAudio() {
  let ctx = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol || 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, lowpass) {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass || 1200;
    const gain = c.createGain();
    gain.gain.value = vol || 0.15;
    src.connect(filter).connect(gain).connect(c.destination);
    src.start();
  }

  return {
    unlock() { ensure(); },
    chop() { noise(0.09, 0.2, 900); tone(140, 0.08, 'triangle', 0.1, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.12, 990); },
    hit() { noise(0.07, 0.18, 2000); tone(220, 0.07, 'square', 0.07, 160); },
    hurt() { tone(160, 0.25, 'sawtooth', 0.14, 70); },
    build() { tone(320, 0.08, 'triangle', 0.14); tone(210, 0.1, 'triangle', 0.12, 180); },
    cook() { noise(0.4, 0.1, 3000); tone(520, 0.3, 'sine', 0.05, 700); },
    eat() { tone(440, 0.08, 'sine', 0.1, 560); },
    night() { tone(98, 0.9, 'sawtooth', 0.1, 65); tone(147, 0.9, 'sawtooth', 0.06, 98); },
    dawn() { tone(392, 0.25, 'sine', 0.1); tone(523, 0.3, 'sine', 0.1); tone(659, 0.4, 'sine', 0.1); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.12), i * 140)); },
    lose() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.12), i * 180)); },
  };
}
