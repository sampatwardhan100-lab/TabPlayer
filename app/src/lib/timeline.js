// Helpers that read the tab's timeline. All positions are quarter-note beats.

export function activeEvents(tab, pos) {
  return tab.events.filter((e) => pos >= e.start && pos < e.start + e.dur);
}

export function upcomingEvents(tab, pos, count = 3) {
  return tab.events.filter((e) => e.start > pos).slice(0, count);
}

export function barAt(tab, pos) {
  let bar = 1;
  for (const e of tab.events) {
    if (e.start <= pos + 1e-9) bar = e.bar;
    else break;
  }
  return bar;
}

export function totalBars(tab) {
  return tab.events.reduce((max, e) => Math.max(max, e.bar), 1);
}

// Loop region: the first four bars.
export function loopEndBeat(tab) {
  const fifthBar = tab.events.find((e) => e.bar === 5);
  return fifthBar ? fifthBar.start : tab.total_beats;
}

export function maxFret(tab) {
  let max = 0;
  for (const e of tab.events) for (const n of e.notes) if (n.fret > max) max = n.fret;
  return max;
}
