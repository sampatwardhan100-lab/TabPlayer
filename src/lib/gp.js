// Guitar Pro 7+ import. A .gp file is a zip archive; the score lives in Content/score.gpif.
// Output is a plain "tab" object used by the rest of the app:
//   { name, tuning: [midi...] (index 0 = top string), events: [{bar, start, dur, notes:[{string, fret, midi}]}], total_beats }
// Times are in quarter-note beats.

import JSZip from 'jszip';

const NOTE_VALUE = {
  Whole: 4, Half: 2, Quarter: 1, Eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625,
};

export class TabImportError extends Error {}

export function parseGpif(xml, fallbackName = 'Untitled tab') {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) {
    throw new TabImportError('The score file could not be read.');
  }

  const byId = (tag) => {
    const map = {};
    for (const el of doc.getElementsByTagName(tag)) {
      const id = el.getAttribute('id');
      if (id !== null) map[id] = el;
    }
    return map;
  };
  const bars = byId('Bar');
  const voices = byId('Voice');
  const beats = byId('Beat');
  const notes = byId('Note');
  const rhythms = byId('Rhythm');

  const child = (el, tag) => {
    for (const c of el.children) if (c.tagName === tag) return c;
    return null;
  };
  const text = (el, tag) => {
    const c = child(el, tag);
    return c ? c.textContent : '';
  };

  const durationOf = (rhythmId) => {
    const r = rhythms[rhythmId];
    if (!r) return 1;
    const base = NOTE_VALUE[text(r, 'NoteValue')] ?? 1;
    const dotEl = child(r, 'AugmentationDot');
    const dots = dotEl ? parseInt(dotEl.getAttribute('count') || '0', 10) : 0;
    return dots ? base * (2 - Math.pow(0.5, dots)) : base;
  };

  const pitchOf = (noteEl) => {
    let string = null;
    let fret = null;
    for (const p of noteEl.getElementsByTagName('Property')) {
      const name = p.getAttribute('name');
      if (name === 'String') string = parseInt(text(p, 'String'), 10);
      if (name === 'Fret') fret = parseInt(text(p, 'Fret'), 10);
    }
    return [string, fret];
  };

  const pitchEl = doc.getElementsByTagName('Pitches')[0];
  if (!pitchEl) {
    throw new TabImportError('No tuning found. Only Guitar Pro 7+ files are supported right now.');
  }
  const tuning = pitchEl.textContent.trim().split(/\s+/).map(Number);

  const events = [];
  let pos = 0;
  Array.from(doc.getElementsByTagName('MasterBar')).forEach((masterBar, index) => {
    const barId = text(masterBar, 'Bars').split(/\s+/)[0];
    const bar = bars[barId];
    if (!bar) return;
    const voiceId = text(bar, 'Voices').split(/\s+/)[0];
    if (!voiceId || voiceId === '-1' || !voices[voiceId]) return;

    for (const beatId of text(voices[voiceId], 'Beats').split(/\s+/).filter(Boolean)) {
      const beat = beats[beatId];
      if (!beat) continue;
      const rhythmRef = child(beat, 'Rhythm');
      const dur = durationOf(rhythmRef ? rhythmRef.getAttribute('ref') : null);

      const pts = [];
      for (const noteId of text(beat, 'Notes').split(/\s+/).filter(Boolean)) {
        const note = notes[noteId];
        if (!note) continue;
        const [string, fret] = pitchOf(note);
        if (Number.isInteger(string) && Number.isInteger(fret) && tuning[string] !== undefined) {
          pts.push({ string, fret, midi: tuning[string] + fret });
        }
      }
      if (pts.length) events.push({ bar: index + 1, start: pos, dur, notes: pts });
      pos += dur;
    }
  });

  if (!events.length) throw new TabImportError('No notes were found in this file.');

  const titleEl = doc.getElementsByTagName('Title')[0];
  const name = (titleEl && titleEl.textContent.trim()) || fallbackName;
  return { name, tuning, events, total_beats: pos };
}

// Accepts a File/Blob from an <input type="file">.
export async function importGuitarPro(file) {
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new TabImportError('This file is not a Guitar Pro 7+ archive.');
  }
  const entry = zip.file('Content/score.gpif');
  if (!entry) {
    throw new TabImportError(
      'Older Guitar Pro (.gp3, .gp4, .gp5) and .gpx files are not supported yet. Save as Guitar Pro 7+ (.gp).'
    );
  }
  const xml = await entry.async('string');
  return parseGpif(xml, file.name.replace(/\.[^.]+$/, ''));
}
