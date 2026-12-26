import { useEffect, useRef } from 'react';
import { activeEvents, upcomingEvents, maxFret } from '../lib/timeline.js';
import { letterOf } from '../lib/notes.js';

// Geometry for the fretboard. Strings and frets are drawn in "slots":
// - fret direction runs from the nut outwards (d = pixels from the nut)
// - string slots run across the board
// Flip H mirrors left/right, Flip V mirrors top/bottom. In horizontal view the
// left/right flip controls the fret direction; in vertical view top/bottom does.
export function layoutFor(tab, orientation, flipH, flipV) {
  const portrait = orientation === 'portrait';
  const W = portrait ? 480 : 900;
  const H = portrait ? 820 : 420;
  const nS = tab.tuning.length;
  const nF = Math.max(12, maxFret(tab));
  const L = portrait
    ? { portrait, W, H, nS, nF, left: 70, right: W - 70, top: 70, bottom: H - 50 }
    : { portrait, W, H, nS, nF, left: 90, right: W - 40, top: 50, bottom: H - 70 };
  if (portrait) {
    L.fw = (L.bottom - L.top) / (nF + 0.5);
    L.sp = (L.right - L.left) / Math.max(1, nS - 1);
  } else {
    L.fw = (L.right - L.left) / (nF + 0.5);
    L.sp = (L.bottom - L.top) / Math.max(1, nS - 1);
  }
  L.fretRev = portrait ? flipV : flipH;
  L.strRev = portrait ? flipH : flipV;
  L.dir = L.fretRev ? -1 : 1;
  return L;
}

// Coordinate along the fret direction; d is distance from the nut in pixels.
function axis(d, L) {
  if (L.portrait) return (L.fretRev ? L.bottom : L.top) + L.dir * d;
  return (L.fretRev ? L.right : L.left) + L.dir * d;
}

// Coordinate across the strings for original string index s.
function cross(s, L) {
  const slot = L.strRev ? L.nS - 1 - s : s;
  return L.portrait ? L.left + slot * L.sp : L.top + slot * L.sp;
}

export function place(string, fret, L) {
  const d = fret === 0 ? -22 : (fret - 0.5) * L.fw;
  return L.portrait
    ? { x: cross(string, L), y: axis(d, L) }
    : { x: axis(d, L), y: cross(string, L) };
}

function draw(canvas, tab, beatPos, orientation, flipH, flipV, theme) {
  const L = layoutFor(tab, orientation, flipH, flipV);
  canvas.width = L.W;
  canvas.height = L.H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, L.W, L.H);

  const a0 = axis(-30, L);
  const a1 = axis(L.nF * L.fw, L);
  const aMin = Math.min(a0, a1);
  const aMax = Math.max(a0, a1);

  // Board
  ctx.fillStyle = theme.wood;
  if (L.portrait) ctx.fillRect(L.left - 14, aMin, L.right - L.left + 28, aMax - aMin);
  else ctx.fillRect(aMin, L.top - 14, aMax - aMin, L.bottom - L.top + 28);

  // Fret wires (k = 0 is the nut)
  for (let k = 0; k <= L.nF; k++) {
    const a = axis(k * L.fw, L);
    ctx.strokeStyle = k === 0 ? theme.nut : theme.fret;
    ctx.lineWidth = k === 0 ? 8 : 2;
    ctx.beginPath();
    if (L.portrait) {
      ctx.moveTo(L.left - 14, a);
      ctx.lineTo(L.right + 14, a);
    } else {
      ctx.moveTo(a, L.top - 14);
      ctx.lineTo(a, L.bottom + 14);
    }
    ctx.stroke();
  }

  // Strings and open-string letters
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let s = 0; s < L.nS; s++) {
    const c = cross(s, L);
    ctx.strokeStyle = theme.string;
    ctx.lineWidth = 1.5 + (L.nS - 1 - s) * 0.6;
    ctx.beginPath();
    if (L.portrait) {
      ctx.moveTo(c, a0);
      ctx.lineTo(c, a1);
    } else {
      ctx.moveTo(a0, c);
      ctx.lineTo(a1, c);
    }
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.font = '600 15px system-ui, sans-serif';
    const la = axis(-48, L);
    const label = letterOf(tab.tuning[s]);
    if (L.portrait) ctx.fillText(label, c, la);
    else ctx.fillText(label, la, c);
  }

  // Fret numbers
  ctx.fillStyle = theme.muted;
  ctx.font = '13px system-ui, sans-serif';
  for (let f = 1; f <= L.nF; f++) {
    const a = axis((f - 0.5) * L.fw, L);
    if (L.portrait) ctx.fillText(String(f), L.right + 28, a);
    else ctx.fillText(String(f), a, L.bottom + 34);
  }

  // Sounding notes
  for (const e of activeEvents(tab, beatPos)) {
    for (const n of e.notes) {
      const p = place(n.string, n.fret, L);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.fillStyle = theme.accent;
      ctx.fill();
      ctx.fillStyle = theme.onAccent;
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(String(n.fret), p.x, p.y);
    }
  }

  // Upcoming notes as outlines
  for (const e of upcomingEvents(tab, beatPos, 3)) {
    for (const n of e.notes) {
      const p = place(n.string, n.fret, L);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.strokeStyle = theme.accentSoft;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

// Returns the string and fret under a point (in canvas pixels), or null.
export function hitTest(tab, orientation, flipH, flipV, x, y) {
  const L = layoutFor(tab, orientation, flipH, flipV);
  let best = null;
  let bestDist = Infinity;
  for (let s = 0; s < L.nS; s++) {
    for (let f = 0; f <= L.nF; f++) {
      const p = place(s, f, L);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = { string: s, fret: f };
      }
    }
  }
  return bestDist <= 26 ? best : null;
}

export default function Fretboard({ tab, beatPos, orientation, flipH, flipV, theme, onTap }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) draw(ref.current, tab, beatPos, orientation, flipH, flipV, theme);
  }, [tab, beatPos, orientation, flipH, flipV, theme]);

  const handleClick = (e) => {
    const canvas = ref.current;
    if (!canvas || !onTap) return;
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) * canvas.width) / r.width;
    const y = ((e.clientY - r.top) * canvas.height) / r.height;
    const hit = hitTest(tab, orientation, flipH, flipV, x, y);
    if (hit) onTap(hit);
  };

  return <canvas ref={ref} className="fretboard" aria-label="Fretboard. Tap a note to hear it" onClick={handleClick} />;
}
