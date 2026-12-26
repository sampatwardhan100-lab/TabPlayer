import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Fretboard from './components/Fretboard.jsx';
import TabLines from './components/TabLines.jsx';
import referenceTab from './data/referenceTab.json';
import { importGuitarPro, TabImportError } from './lib/gp.js';
import { activeEvents, upcomingEvents, barAt, totalBars, loopEndBeat } from './lib/timeline.js';
import { getAudio, loadInstrument, playNote, setInstrument, setReverb, isLoaded, INSTRUMENTS, autoInstrument } from './lib/audio.js';
import { nameOf, letterOf } from './lib/notes.js';



const BPM = 90;
const LOOKAHEAD_BEATS = 0.2; // seconds-equivalent of notes scheduled ahead of playback

// Studio dark palette. Change these in one place to restyle the board.
const THEME = {
  wood: '#3a2718',
  nut: '#d7d0bf',
  fret: '#9a9080',
  string: '#e8e0cf',
  text: '#e9ecf2',
  muted: '#8a90a0',
  accent: '#ffb347',
  onAccent: '#1a1a1a',
  accentSoft: 'rgba(255, 179, 71, 0.55)',
};

function formatTime(beats) {
  const secs = Math.max(0, Math.floor((beats * 60) / BPM));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

export default function App() {
  const [library, setLibrary] = useState([referenceTab]);
  const [tabIndex, setTabIndex] = useState(0);
  const tab = library[tabIndex];

  const [orientation, setOrientation] = useState('landscape');
  const [hand, setHand] = useState('right');
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [sound, setSound] = useState(true);
  const [beatPos, setBeatPos] = useState(0);
  const [message, setMessage] = useState('');
  const [soundStatus, setSoundStatus] = useState('idle');
  const [tapped, setTapped] = useState('');
  const [reverb, setReverbAmount] = useState(0.3);
  const [instrumentKey, setInstrumentKey] = useState(() => autoInstrument(referenceTab));

  // Refs read inside the playback loop, so the loop does not restart on every change.
  const beatRef = useRef(0);
  const speedRef = useRef(speed);
  const loopRef = useRef(loop);
  const soundRef = useRef(sound);
  const nextIdxRef = useRef(0);
  speedRef.current = speed;
  loopRef.current = loop;
  soundRef.current = sound;

  const fileRef = useRef(null);

  const jumpTo = useCallback(
    (pos) => {
      beatRef.current = pos;
      setBeatPos(pos);
      nextIdxRef.current = tab.events.findIndex((e) => e.start >= pos - 1e-9);
      if (nextIdxRef.current < 0) nextIdxRef.current = tab.events.length;
    },
    [tab]
  );

  // Switching tabs starts from the top.
  useEffect(() => {
    setPlaying(false);
    jumpTo(0);
    setInstrumentKey(autoInstrument(tab));
  }, [tabIndex, jumpTo]);

  useEffect(() => {
    setReverb(reverb);
  }, [reverb]);

  // Keep the audio module in step with the chosen instrument.
  useEffect(() => {
    setInstrument(instrumentKey);
    setSoundStatus(isLoaded(instrumentKey) ? 'ready' : 'idle');
  }, [instrumentKey]);

  // Playback loop: advances the position and schedules sound for upcoming notes.
  useEffect(() => {
    if (!playing) return undefined;
    let frame;
    let last = null;

    const step = (t) => {
      if (last !== null) {
        const dt = (t - last) / 1000;
        let next = beatRef.current + dt * (BPM / 60) * speedRef.current;

        if (loopRef.current && next >= loopEndBeat(tab)) {
          jumpTo(0);
          next = 0;
        }
        if (next >= tab.total_beats) {
          jumpTo(0);
          setPlaying(false);
          return;
        }

        beatRef.current = next;
        setBeatPos(next);

        if (soundRef.current) {
          const audio = getAudio();
          const secPerBeat = 60 / BPM / speedRef.current;
          const horizon = next + LOOKAHEAD_BEATS / secPerBeat;
          while (nextIdxRef.current < tab.events.length && tab.events[nextIdxRef.current].start < horizon) {
            const e = tab.events[nextIdxRef.current];
            if (e.start >= next - 1e-6) {
              const when = audio.currentTime + (e.start - next) * secPerBeat;
              for (const n of e.notes) playNote(n.midi, when, Math.max(0.1, e.dur * secPerBeat * 0.9));
            }
            nextIdxRef.current += 1;
          }
        }
      }
      last = t;
      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, tab, jumpTo]);

  const tapNote = (hit) => {
    const midi = tab.tuning[hit.string] + hit.fret;
    const audio = getAudio();
    loadInstrument(instrumentKey, setSoundStatus);
    playNote(midi, audio.currentTime, 1.0);
    setTapped(`${letterOf(tab.tuning[hit.string])} string, fret ${hit.fret}: ${nameOf(midi)}`);
  };

  const togglePlay = () => {
    if (!playing) {
      getAudio();
      if (sound) loadInstrument(instrumentKey, setSoundStatus);
      // Re-sync sound scheduling from the current position before starting.
      jumpTo(beatRef.current);
    }
    setPlaying(!playing);
  };

  const onHandChange = (value) => {
    setHand(value);
    setFlipH(value === 'left');
  };

  const onImport = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setMessage('');
    try {
      const imported = await importGuitarPro(file);
      setLibrary((prev) => [...prev, imported]);
      setTabIndex(library.length);
    } catch (err) {
      setMessage(err instanceof TabImportError ? err.message : 'Import failed. Please try another file.');
    }
  };

  const bar = barAt(tab, beatPos);
  const active = activeEvents(tab, beatPos);
  const upcoming = upcomingEvents(tab, beatPos, 3);
  const progress = tab.total_beats ? (beatPos / tab.total_beats) * 100 : 0;

  const noteChip = (n, key) => (
    <span className="chip" key={key}>
      {letterOf(tab.tuning[n.string])} string · fret {n.fret} · {nameOf(n.midi)}
    </span>
  );

  const totalBarCount = useMemo(() => totalBars(tab), [tab]);

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Tab Video</h1>
          <p className="subtitle">Interactive fretboard player · {tab.tuning.length}-string · {BPM} BPM</p>
        </div>
        <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()}>
          Import tab
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".gp,.gp7,.zip,application/octet-stream,*/*"
          onChange={onImport}
          hidden
        />
      </header>

      <section className="panel controls">
        <label className="field">
          <span>Tab</span>
          <select value={tabIndex} onChange={(e) => setTabIndex(Number(e.target.value))}>
            {library.map((t, i) => (
              <option key={i} value={i}>
                {t.name}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <span>View</span>
          <div className="segmented" role="group" aria-label="View">
            <button className={orientation === 'landscape' ? 'on' : ''} onClick={() => setOrientation('landscape')}>
              Horizontal
            </button>
            <button className={orientation === 'portrait' ? 'on' : ''} onClick={() => setOrientation('portrait')}>
              Vertical
            </button>
          </div>
        </div>

        <div className="field">
          <span>Hand</span>
          <div className="segmented" role="group" aria-label="Hand">
            <button className={hand === 'right' ? 'on' : ''} onClick={() => onHandChange('right')}>
              Right
            </button>
            <button className={hand === 'left' ? 'on' : ''} onClick={() => onHandChange('left')}>
              Left
            </button>
          </div>
        </div>

        <div className="field">
          <span>Flip</span>
          <div className="segmented" role="group" aria-label="Flip">
            <button
              className={flipH ? 'on' : ''}
              aria-pressed={flipH}
              onClick={() => {
                const next = !flipH;
                setFlipH(next);
                setHand(next ? 'left' : 'right');
              }}
            >
              Horizontal
            </button>
            <button className={flipV ? 'on' : ''} aria-pressed={flipV} onClick={() => setFlipV(!flipV)}>
              Vertical
            </button>
          </div>
        </div>
      </section>

      <section className="panel stage">
        <Fretboard
          tab={tab}
          beatPos={beatPos}
          orientation={orientation}
          flipH={flipH}
          flipV={flipV}
          theme={THEME}
          onTap={tapNote}
        />
      </section>

      <section className="panel stage">
        <TabLines
          tab={tab}
          beatPos={beatPos}
          orientation={orientation}
          flipH={flipH}
          flipV={flipV}
          theme={THEME}
        />
      </section>

      <section className="panel transport">
        <div className="buttons">
          <button className="btn primary" onClick={togglePlay}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button className="btn ghost" onClick={() => jumpTo(0)}>
            Restart
          </button>
        </div>

        <label className="field range">
          <span>Speed {Math.round(speed * 100)}%</span>
          <input
            type="range"
            min="0.25"
            max="1.5"
            step="0.05"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          />
        </label>

        <label className="field">
          <span>Instrument</span>
          <select
            value={instrumentKey}
            onChange={(e) => setInstrumentKey(e.target.value)}
          >
            {Object.entries(INSTRUMENTS).map(([key, info]) => (
              <option key={key} value={key}>
                {info.label}
              </option>
            ))}
          </select>
        </label>

        <label className="check">
          <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
          Sound
        </label>
        <label className="field range">
          <span>Room {Math.round(reverb * 100)}%</span>
          <input
            type="range"
            min="0"
            max="0.8"
            step="0.02"
            value={reverb}
            onChange={(e) => setReverbAmount(Number(e.target.value))}
          />
        </label>

        <label className="check">
          <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
          Loop first 4 bars
        </label>

        <div className="seek">
          <input
            type="range"
            min="0"
            max={tab.total_beats}
            step="0.01"
            value={beatPos}
            onChange={(e) => jumpTo(Number(e.target.value))}
            aria-label="Seek"
          />
          <div className="bar" aria-hidden="true">
            <div style={{ width: `${progress}%` }} />
          </div>
          <div className="info">
            <span>
              Bar {bar} of {totalBarCount}
            </span>
            <span>{formatTime(beatPos)}</span>
          </div>
        </div>
      </section>

      <section className="panel notes">
        <div>
          <strong>Now</strong>
          <div className="chips">{active.length ? active.map((e) => e.notes.map((n, i) => noteChip(n, `${e.start}-${i}`))) : <span className="muted">Rest</span>}</div>
        </div>
        <div>
          <strong>Next</strong>
          <div className="chips">{upcoming.map((e) => e.notes.map((n, i) => noteChip(n, `u${e.start}-${i}`)))}</div>
        </div>
        <div>
          <strong>Tapped</strong>
          <div className="chips">{tapped ? <span className="chip">{tapped}</span> : <span className="muted">Tap a note on the fretboard</span>}</div>
        </div>
        <p className="muted small">
          {INSTRUMENTS[instrumentKey].label}:{' '}
          {soundStatus === 'loading' ? 'loading samples…' : soundStatus === 'ready' ? 'samples loaded' : soundStatus === 'fallback' ? 'basic synth (samples unavailable)' : 'samples load on first play or tap'}
        </p>
        {message && <p className="error">{message}</p>}
      </section>

      <footer className="footer">Prototype. Sample credits: piano VSO2 (CC0); acoustic guitar University of Iowa Electronic Music Studios via Tone.js instruments (CC-BY 3.0 / MIT); nylon guitar and electric bass via Tone.js instruments (CC-BY 3.0).</footer>
    </div>
  );
}
