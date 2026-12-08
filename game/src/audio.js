// Striker's Cup — all sound is synthesised with WebAudio: no audio files, no network.
// The context is created lazily on the first user gesture, so browsers allow it.
let audioContext = null;
let masterGain = null;

function ensureAudio() {
  try {
    if (!audioContext) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      audioContext = new Ctor();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.45;
      masterGain.connect(audioContext.destination);
    }
    if (audioContext.state === 'suspended') void audioContext.resume();
    return audioContext;
  } catch {
    return null;
  }
}

/** A short oscillator tone that slides from `fromHz` to `toHz`. */
function tone(fromHz, toHz, seconds, type, volume, when = 0) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, fromHz), start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

/** Filtered noise for kicks, whistles and crowd swells. */
function noise(seconds, filterHz, volume, when = 0, type = 'bandpass') {
  const ctx = ensureAudio();
  if (!ctx) return;
  const start = ctx.currentTime + when;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterHz;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  source.start(start);
  source.stop(start + seconds);
}

export function unlockAudio() {
  ensureAudio();
}

export function playKick(power = 1) {
  tone(170, 55, 0.12, 'sine', 0.5 * power);
  noise(0.06, 900, 0.25 * power, 0, 'lowpass');
}

export function playPass() {
  tone(220, 110, 0.08, 'triangle', 0.22);
}

export function playClick() {
  tone(880, 660, 0.06, 'square', 0.12);
}

export function playBounce() {
  tone(120, 70, 0.07, 'sine', 0.18);
}

/** A referee whistle: a shrill tone with a fast wobble, `blasts` times. */
export function playWhistle(blasts = 1) {
  const ctx = ensureAudio();
  if (!ctx) return;
  for (let blast = 0; blast < blasts; blast += 1) {
    const start = ctx.currentTime + blast * 0.45;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    lfo.type = 'sine';
    lfo.frequency.value = 32;
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.16, start);
    gain.gain.setValueAtTime(0.16, start + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(start);
    lfo.start(start);
    osc.stop(start + 0.4);
    lfo.stop(start + 0.4);
  }
}

/** Crowd roar: a rising noise swell with a goal horn underneath. */
export function playCheer() {
  noise(2.0, 750, 0.5, 0, 'bandpass');
  noise(1.2, 1400, 0.25, 0.15, 'highpass');
  tone(196, 196, 0.9, 'sawtooth', 0.1);
  tone(247, 247, 0.9, 'sawtooth', 0.08, 0.05);
  tone(294, 294, 0.9, 'sawtooth', 0.08, 0.05);
}

/** A short groan when a shot is saved or hits the woodwork. */
export function playGroan() {
  noise(0.9, 420, 0.3, 0, 'bandpass');
  tone(160, 90, 0.5, 'sawtooth', 0.07);
}
