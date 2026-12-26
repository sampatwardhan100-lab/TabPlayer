// Sound for the player.
// 1. A real nylon guitar (General MIDI samples, FluidR3_GM) is loaded on first use.
//    Nylon guitar is the closest standard instrument to a ukulele.
// 2. Until it loads, or if it can't load, a plucked-string synth plays instead.

import Soundfont from 'soundfont-player';

// Sample-based instruments (General MIDI, MusyngKite set). Ukulele has no
// standard sample set, so nylon guitar is used for it: closest in tone and range.
export const INSTRUMENTS = {
  ukulele: { label: 'Ukulele (nylon)', name: 'acoustic_guitar_nylon' },
  guitar: { label: 'Guitar (steel)', name: 'acoustic_guitar_steel' },
  bass: { label: 'Bass (finger)', name: 'electric_bass_finger' },
};

// Picks an instrument from the tab's tuning: 4 strings high = ukulele, 4-5 strings low = bass.
export function autoInstrument(tab) {
  const n = tab.tuning.length;
  const low = Math.min(...tab.tuning);
  if (n <= 5 && low < 40) return 'bass';
  if (n <= 4 && low >= 55) return 'ukulele';
  return 'guitar';
}

let ctx = null;
let currentKey = 'ukulele';
const loaded = new Map(); // key -> instrument
const loading = new Map(); // key -> promise
const bufferCache = new Map();

export function getAudio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setInstrument(key) {
  currentKey = key;
}

export function isLoaded(key) {
  return loaded.has(key);
}

// Loads one instrument's samples. onStatus receives 'loading', 'ready' or 'fallback'.
export function loadInstrument(key, onStatus) {
  if (loaded.has(key)) {
    if (onStatus) onStatus('ready');
    return Promise.resolve(loaded.get(key));
  }
  if (!loading.has(key)) {
    if (onStatus) onStatus('loading');
    const p = Soundfont.instrument(getAudio(), INSTRUMENTS[key].name, { soundfont: 'MusyngKite' })
      .then((inst) => {
        loaded.set(key, inst);
        loading.delete(key);
        if (onStatus) onStatus('ready');
        return inst;
      })
      .catch(() => {
        loading.delete(key);
        if (onStatus) onStatus('fallback');
        return null;
      });
    loading.set(key, p);
  }
  return loading.get(key);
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
  const inst = loaded.get(currentKey);
  if (inst) {
    inst.play(midi, when, { duration: Math.max(duration, 0.4), gain: 1.1 });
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
