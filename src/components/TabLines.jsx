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

function draw(canvas, tab, beatPos, theme) {
  const W = 900;
  const nS = tab.tuning.length;
  const top = 34;
  const lineGap = 28;
  const H = top * 2 + (nS - 1) * lineGap;
  const left = 56;
  const right = W - 16;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const currentBar = barAt(tab, beatPos);
  const firstBar = Math.floor((currentBar - 1) / BARS_PER_LINE) * BARS_PER_LINE + 1;
  const bars = [];
  for (let b = firstBar; b < firstBar + BARS_PER_LINE; b++) {
    const r = barRange(tab, b);
    if (r) bars.push({ bar: b, ...r });
  }
  if (!bars.length) return;

  const barW = (right - left) / bars.length;
  const xFor = (beat) => {
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (beat >= b.start - 1e-6 && beat < b.end) {
        return left + i * barW + ((beat - b.start) / (b.end - b.start)) * barW;
      }
    }
    return null;
  };

  // Staff lines: top line is the highest string, as in standard tab.
  const yFor = (s) => top + s * lineGap;
  ctx.strokeStyle = theme.string;
  ctx.lineWidth = 1.2;
  for (let s = 0; s < nS; s++) {
    ctx.beginPath();
    ctx.moveTo(left, yFor(s));
    ctx.lineTo(right, yFor(s));
    ctx.stroke();
  }

  // String names
  ctx.fillStyle = theme.text;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let s = 0; s < nS; s++) ctx.fillText(letterOf(tab.tuning[s]), left - 14, yFor(s));

  // Bar lines and bar numbers
  ctx.strokeStyle = theme.muted;
  ctx.lineWidth = 1.5;
  bars.forEach((b, i) => {
    const x = left + i * barW;
    ctx.beginPath();
    ctx.moveTo(x, top - 14);
    ctx.lineTo(x, yFor(nS - 1) + 14);
    ctx.stroke();
    ctx.fillStyle = theme.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(b.bar), x + 4, top - 18);
  });
  const endX = left + bars.length * barW;
  ctx.beginPath();
  ctx.moveTo(endX, top - 14);
  ctx.lineTo(endX, yFor(nS - 1) + 14);
  ctx.stroke();

  // Fret numbers on the lines, for the notes in these bars
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const e of tab.events) {
    if (!bars.some((b) => b.bar === e.bar)) continue;
    const x = xFor(e.start);
    if (x === null) continue;
    const isNow = beatPos >= e.start && beatPos < e.start + e.dur;
    for (const n of e.notes) {
      const y = yFor(n.string);
      const label = String(n.fret);
      const w = Math.max(18, ctx.measureText(label).width + 8);
      ctx.fillStyle = theme.wood;
      ctx.fillRect(x - w / 2, y - 10, w, 20);
      ctx.fillStyle = isNow ? theme.accent : theme.text;
      ctx.fillText(label, x, y);
    }
  }

  // Playhead
  const px = xFor(beatPos);
  if (px !== null) {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, top - 14);
    ctx.lineTo(px, yFor(nS - 1) + 14);
    ctx.stroke();
  }
}

export default function TabLines({ tab, beatPos, theme }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) draw(ref.current, tab, beatPos, theme);
  }, [tab, beatPos, theme]);

  return <canvas ref={ref} className="tablines" aria-label="Tab lines, four bars at a time" />;
}
