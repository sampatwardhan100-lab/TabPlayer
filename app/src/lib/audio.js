// Sound for the player.
// 1. A real nylon guitar (General MIDI samples, FluidR3_GM) is loaded on first use.
//    Nylon guitar is the closest standard instrument to a ukulele.
// 2. Until it loads, or if it can't load, a plucked-string synth plays instead.

import Soundfont from 'soundfont-player';

const INSTRUMENT = 'acoustic_guitar_nylon';

let ctx = null;
let instrument = null;
let loading = null;
const bufferCache = new Map();

export function getAudio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Starts loading the samples once. onStatus receives 'loading', 'ready' or 'fallback'.
export function loadInstrument(onStatus) {
  if (instrument) {
    if (onStatus) onStatus('ready');
    return Promise.resolve(instrument);
  }
  if (!loading) {
    if (onStatus) onStatus('loading');
    loading = Soundfont.instrument(getAudio(), INSTRUMENT, { soundfont: 'FluidR3_GM' })
      .then((inst) => {
        instrument = inst;
        if (onStatus) onStatus('ready');
        return inst;
      })
      .catch(() => {
        loading = null;
        if (onStatus) onStatus('fallback');
        return null;
      });
  }
  return loading;
}

// Plucked-string fallback (Karplus-Strong). Used only until the samples are ready.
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
  if (instrument) {
    instrument.play(midi, when, { duration: Math.max(duration, 0.4), gain: 1.1 });
    return;
  }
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
