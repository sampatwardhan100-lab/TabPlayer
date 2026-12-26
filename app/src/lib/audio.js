// Plucked-string synth (Karplus-Strong). Built into the app, no sample files needed.

let ctx = null;
const bufferCache = new Map();

export function getAudio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// One short plucked-string buffer per pitch, cached.
function pluckBuffer(c, midi) {
  if (bufferCache.has(midi)) return bufferCache.get(midi);
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const period = Math.max(2, Math.round(c.sampleRate / freq));
  const length = Math.round(c.sampleRate * 2.2);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const out = buffer.getChannelData(0);
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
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
  const c = getAudio();
  const source = c.createBufferSource();
  source.buffer = pluckBuffer(c, midi);
  const tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 5200;
  const gain = c.createGain();
  gain.gain.value = 0.28;
  source.connect(tone).connect(gain).connect(c.destination);
  source.start(when);
  source.stop(when + Math.max(duration, 1.8));
}
