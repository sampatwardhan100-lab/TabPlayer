// Sound for the player.
// Real recorded samples (Tone.js instrument samples, CC-BY 3.0) are loaded from this
// site on first use. Each instrument has a set of notes; any note in between is made
// by speeding up or slowing down the nearest recorded note.
// Until the samples are ready, or if they can't load, a plucked-string synth plays.

export const INSTRUMENTS = {
  ukulele: { label: 'Ukulele (nylon guitar samples)', dir: 'samples/guitar-nylon', files: ['A2', 'A3', 'A4', 'A5', 'As5', 'B1', 'B2', 'B3', 'B4', 'Cs3', 'Cs4', 'Cs5', 'D2', 'D3', 'D5', 'Ds4', 'E2', 'E3', 'E4', 'E5', 'Fs2', 'Fs3', 'Fs4', 'Fs5', 'G3', 'G5', 'Gs2', 'Gs4', 'Gs5'] },
  guitar: { label: 'Guitar (acoustic)', dir: 'samples/guitar-acoustic', files: ['A2', 'A3', 'A4', 'As2', 'As3', 'As4', 'B2', 'B3', 'B4', 'C3', 'C4', 'C5', 'Cs3', 'Cs4', 'Cs5', 'D2', 'D3', 'D4', 'D5', 'Ds2', 'Ds3', 'Ds4', 'E2', 'E3', 'E4', 'F2', 'F3', 'F4', 'Fs2', 'Fs3', 'Fs4', 'G2', 'G3', 'G4', 'Gs2', 'Gs3', 'Gs4'] },
  bass: { label: 'Bass (electric)', dir: 'samples/bass-electric', files: ['As1', 'As2', 'As3', 'As4', 'Cs1', 'Cs2', 'Cs3', 'Cs4', 'Cs5', 'E1', 'E2', 'E3', 'E4', 'G1', 'G2', 'G3', 'G4'] },
};

// Picks an instrument from the tab's tuning: 4 strings high = ukulele, 4-5 strings low = bass.
export function autoInstrument(tab) {
  const n = tab.tuning.length;
  const low = Math.min(...tab.tuning);
  if (n <= 5 && low < 40) return 'bass';
  if (n <= 4 && low >= 55) return 'ukulele';
  return 'guitar';
}

const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// Sample file names use "s" for sharp, e.g. "Cs3" = C#3, "As5" = A#5.
// Octave numbering: C4 = MIDI 60.
function fileNameToMidi(base) {
  const m = /^([A-G])(s?)(-?\d+)$/.exec(base);
  if (!m) return null;
  return (Number(m[3]) + 1) * 12 + PITCH[m[1]] + (m[2] ? 1 : 0);
}


let ctx = null;
let currentKey = 'ukulele';
const loaded = new Map(); // key -> Map(midi -> AudioBuffer)
const loading = new Map(); // key -> Promise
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

async function loadSet(key) {
  const c = getAudio();
  const dir = INSTRUMENTS[key].dir;
  const samples = new Map();
  await Promise.all(
    INSTRUMENTS[key].files.map(async (base) => {
      const midi = fileNameToMidi(base);
      const res = await fetch(`${dir}/${base}.mp3`);
      if (!res.ok) throw new Error(`Missing sample ${base}`);
      const data = await res.arrayBuffer();
      const buffer = await c.decodeAudioData(data);
      samples.set(midi, buffer);
    })
  );
  return samples;
}

// Loads one instrument's samples. onStatus receives 'loading', 'ready' or 'fallback'.
export function loadInstrument(key, onStatus) {
  if (loaded.has(key)) {
    if (onStatus) onStatus('ready');
    return Promise.resolve(loaded.get(key));
  }
  if (!loading.has(key)) {
    if (onStatus) onStatus('loading');
    const p = loadSet(key)
      .then((samples) => {
        loaded.set(key, samples);
        loading.delete(key);
        if (onStatus) onStatus('ready');
        return samples;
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

// Nearest recorded note, and how much to speed it up or slow it down.
function nearestSample(samples, midi) {
  let best = null;
  for (const [m, buffer] of samples) {
    if (best === null || Math.abs(m - midi) < Math.abs(best.midi - midi)) best = { midi: m, buffer };
  }
  return best;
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
  const samples = loaded.get(currentKey);

  if (samples && samples.size) {
    const near = nearestSample(samples, midi);
    const source = c.createBufferSource();
    source.buffer = near.buffer;
    source.playbackRate.value = Math.pow(2, (midi - near.midi) / 12);
    const gain = c.createGain();
    gain.gain.value = 0.9;
    source.connect(gain).connect(c.destination);
    source.start(when);
    source.stop(when + Math.max(duration, 0.4) + 2.5);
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
