// Plucked-string synth (Karplus-Strong). No sample files needed, and it sounds
// much closer to a real string than a plain oscillator.

let ctx = null;
const bufferCache = new Map();

export function getAudio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Builds a short plucked-string buffer for one pitch. Cached per MIDI note.
function pluckBuffer(c, midi) {
  if (bufferCache.has(midi)) return bufferCache.get(midi);

  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const period = Math.max(2, Math.round(c.sampleRate / freq));
  const length = Math.round(c.sampleRate * 2.2);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const out = buffer.getChannelData(0);

  // Delay line filled with noise: the "pluck".
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;

  // Averaging filter in the loop makes the string tone decay naturally.
  // The decay factor is a little lower for higher notes, as on real strings.
  const decay = 0.996 - Math.min(0.004, (midi - 60) * 0.00005);
  for (let i = 0; i < length; i++) {
    const idx = i % period;
    const v = ring[idx];
    out[i] = v;
    ring[idx] = 0.5 * (v + ring[(idx + 1) % period]) * decay;
  }

  bufferCache.set(midi, buffer);
  return buffer;
}

export function playNote(midi, when, duration) {
  if (!ctx) return;
  const source = ctx.createBufferSource();
  source.buffer = pluckBuffer(ctx, midi);

  // Soften the top end a little so chords don't sound harsh.
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 5200;

  const gain = ctx.createGain();
  gain.gain.value = 0.28;

  source.connect(tone).connect(gain).connect(ctx.destination);
  source.start(when);
  source.stop(when + Math.max(duration, 1.8));
}
