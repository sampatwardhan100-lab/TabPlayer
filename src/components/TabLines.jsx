import { useEffect, useRef } from 'react';
import { letterOf } from '../lib/notes.js';
import { barAt } from '../lib/timeline.js';

const BARS_PER_LINE = 4;

// Start and end beat of a bar, from the notes in the tab.
function barRange(tab, bar) {
  const first = tab.events.find((e) => e.bar === bar);
  if (!first) return null;
  const next = tab.events.find((e) => e.bar === bar + 1);
  return { start: first.start, end: next ? next.start : tab.total_beats };
}

// Horizontal: time runs left to right, strings are stacked (top line = highest string).
// Vertical: time runs top to bottom, strings are columns, to match the fretboard.
// Flips follow the fretboard: flip vertical changes string order in horizontal view,
// flip horizontal changes it in vertical view.
function draw(canvas, tab, beatPos, orientation, flipH, flipV, theme) {
  const portrait = orientation === 'portrait';
  const nS = tab.tuning.length;
  const strRev = portrait ? flipH : flipV;
  const slot = (s) => (strRev ? nS - 1 - s : s);

  const currentBar = barAt(tab, beatPos);
  const firstBar = Math.floor((currentBar - 1) / BARS_PER_LINE) * BARS_PER_LINE + 1;
  const bars = [];
  for (let b = firstBar; b < firstBar + BARS_PER_LINE; b++) {
    const r = barRange(tab, b);
    if (r) bars.push({ bar: b, ...r });
  }
  if (!bars.length) return;

  const W = portrait ? 480 : 900;
  const H = portrait ? 820 : 300;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Position of a beat, in pixels.
  let xFor;
  let yFor;
  let lineFor; // position of a string line, across the time axis
  let timeStart;
  let timeEnd;
  let stringLine;

  if (!portrait) {
    const left = 56;
    const right = W - 16;
    const top = 40;
    const bottom = H - 30;
    const barW = (right - left) / bars.length;
    const gap = nS > 1 ? (bottom - top) / (nS - 1) : 0;
    stringLine = (s) => top + slot(s) * gap;
    xFor = (beat) => {
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i];
        if (beat >= b.start - 1e-6 && beat < b.end) {
          return left + i * barW + ((beat - b.start) / (b.end - b.start)) * barW;
        }
      }
      return null;
    };
    yFor = stringLine;
    timeStart = left;
    timeEnd = left + bars.length * barW;
    lineFor = (s) => stringLine(s);
    // Bar lines and numbers
    ctx.strokeStyle = theme.muted;
    ctx.lineWidth = 1.5;
    bars.forEach((b, i) => {
      const x = left + i * barW;
      ctx.beginPath();
      ctx.moveTo(x, top - 16);
      ctx.lineTo(x, bottom + 16);
      ctx.stroke();
      ctx.fillStyle = theme.muted;
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(b.bar), x + 4, top - 22);
    });
    ctx.beginPath();
    ctx.moveTo(timeEnd, top - 16);
    ctx.lineTo(timeEnd, bottom + 16);
    ctx.stroke();

    // String lines and names
    for (let s = 0; s < nS; s++) {
      const y = stringLine(s);
      ctx.strokeStyle = theme.string;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.fillStyle = theme.text;
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(letterOf(tab.tuning[s]), left - 14, y);
    }
  } else {
    const top = 60;
    const bottom = H - 30;
    const left = 50;
    const right = W - 30;
    const rowH = (bottom - top) / bars.length;
    const colGap = nS > 1 ? (right - left) / (nS - 1) : 0;
    stringLine = (s) => left + slot(s) * colGap;
    yFor = (beat) => {
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i];
        if (beat >= b.start - 1e-6 && beat < b.end) {
          return top + i * rowH + ((beat - b.start) / (b.end - b.start)) * rowH;
        }
      }
      return null;
    };
    xFor = stringLine;
    timeStart = top;
    timeEnd = bottom;
    lineFor = (s) => stringLine(s);

    // Bar boundaries and numbers
    ctx.strokeStyle = theme.muted;
    ctx.lineWidth = 1.5;
    bars.forEach((b, i) => {
      const y = top + i * rowH;
      ctx.beginPath();
      ctx.moveTo(left - 16, y);
      ctx.lineTo(right + 16, y);
      ctx.stroke();
      ctx.fillStyle = theme.muted;
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.bar), left - 22, y + rowH / 2);
    });
    ctx.beginPath();
    ctx.moveTo(left - 16, bottom);
    ctx.lineTo(right + 16, bottom);
    ctx.stroke();

    // String columns and names
    for (let s = 0; s < nS; s++) {
      const x = stringLine(s);
      ctx.strokeStyle = theme.string;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.fillStyle = theme.text;
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(letterOf(tab.tuning[s]), x, top - 26);
    }
  }

  // Fret numbers on the string lines
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const e of tab.events) {
    if (!bars.some((b) => b.bar === e.bar)) continue;
    const isNow = beatPos >= e.start && beatPos < e.start + e.dur;
    const t = portrait ? yFor(e.start) : xFor(e.start);
    if (t === null || t === undefined) continue;
    for (const n of e.notes) {
      const label = String(n.fret);
      const w = Math.max(18, ctx.measureText(label).width + 8);
      const lx = portrait ? lineFor(n.string) : t;
      const ly = portrait ? t : lineFor(n.string);
      ctx.fillStyle = theme.wood;
      ctx.fillRect(lx - w / 2, ly - 10, w, 20);
      ctx.fillStyle = isNow ? theme.accent : theme.text;
      ctx.fillText(label, lx, ly);
    }
  }

  // Playhead
  const head = portrait ? yFor(beatPos) : xFor(beatPos);
  if (head !== null && head !== undefined) {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (portrait) {
      ctx.moveTo(lineFor(0) - 30, head);
      ctx.lineTo(lineFor(nS - 1) + 30, head);
    } else {
      ctx.moveTo(head, 24);
      ctx.lineTo(head, H - 14);
    }
    ctx.stroke();
  }
}

export default function TabLines({ tab, beatPos, orientation, flipH, flipV, theme }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) draw(ref.current, tab, beatPos, orientation, flipH, flipV, theme);
  }, [tab, beatPos, orientation, flipH, flipV, theme]);

  return <canvas ref={ref} className="tablines" aria-label="Tab lines, four bars at a time" />;
}
