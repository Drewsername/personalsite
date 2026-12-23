// Turns raw page views into reading measurements. Pure functions, no browser.
//
// A screen shows several paragraphs at once and nothing can see which one the
// eyes are on, so a page's time is shared between its paragraphs in proportion
// to the words of each that were visible. Everything per-paragraph is therefore
// an estimate; per-page times are exact.
const FLIP_WPM = 900; // faster than this is paging past, not reading
const MIN_READ_MS = 1500;
const LIVE_MS = 45000;

export const FAST = 0.67; // a third less time than usual for this reader
export const SLOW = 1.5; // half as long again

// Adds [a, b] to a sorted, disjoint list. Returns how much was already covered.
function cover(list, a, b) {
  let overlap = 0;
  let lo = a;
  let hi = b;
  const rest = [];
  for (const [x, y] of list) {
    overlap += Math.max(0, Math.min(b, y) - Math.max(a, x));
    if (y < lo || x > hi) rest.push([x, y]);
    else { lo = Math.min(lo, x); hi = Math.max(hi, y); }
  }
  list.splice(0, list.length, ...[...rest, [lo, hi]].sort((p, q) => p[0] - q[0]));
  return overlap;
}

function weightedMedian(pairs) {
  const sorted = pairs.filter(([, w]) => w > 0).sort((a, b) => a[0] - b[0]);
  const half = sorted.reduce((sum, [, w]) => sum + w, 0) / 2;
  let run = 0;
  for (const [value, weight] of sorted) {
    run += weight;
    if (run >= half) return value;
  }
  return null;
}

export function outline(book) {
  const paragraphs = [];
  let start = 0;
  for (const chapter of book.chapters) {
    for (const block of chapter.blocks) {
      if (block.t !== 'p') continue;
      paragraphs.push({ k: block.k, w: block.w, start, chapter: chapter.id });
      start += block.w;
    }
  }
  return { paragraphs, words: start, byKey: new Map(paragraphs.map((p) => [p.k, p])) };
}

export function analyze(book, reader, now = Date.now()) {
  const { paragraphs, words, byKey } = outline(book);
  const skip = new Set(reader.excluded);
  const rows = new Map(paragraphs.map((p) => [p.k, { ...p, ms: 0, readMs: 0, spans: [], again: 0, stops: [] }]));
  const sessions = new Map();

  for (const view of reader.views) {
    if (!sessions.has(view.sid)) {
      sessions.set(view.sid, { sid: view.sid, start: view.at, end: view.at, ms: 0, idle: 0, pages: 0, device: view.device, views: [], excluded: skip.has(view.sid) });
    }
    const session = sessions.get(view.sid);
    const read = view.words > 0 && view.ms >= Math.max(MIN_READ_MS, (view.words / FLIP_WPM) * 60000);
    session.end = Math.max(session.end, view.at + view.ms + view.idle);
    session.ms += view.ms;
    session.idle += view.idle;
    if (read) session.pages += 1;
    session.views.push({ ...view, read });
    if (session.excluded) continue;

    const segs = view.segs.filter(([k]) => rows.has(k)).map(([k, a, b]) => ({ row: rows.get(k), a, b, w: rows.get(k).w * (b - a) }));
    // Divide by the words that were on screen then, including any since edited.
    const onPage = Math.max(view.words, segs.reduce((sum, s) => sum + s.w, 0)) || 1;
    // Reopening a page, or changing the type size, is the same reading going on.
    const same = view.nav === 'resume' || view.nav === 'relayout';
    for (const { row, a, b, w } of segs) {
      const share = view.ms * (w / onPage);
      row.ms += share;
      if (!read) continue;
      row.readMs += share;
      const before = cover(row.spans, a, b);
      if (!same) row.again += before;
    }
  }

  const ordered = [...sessions.values()].sort((a, b) => a.start - b.start);
  const kept = ordered.filter((s) => !s.excluded);
  for (const session of ordered) {
    const at = (view) => {
      const p = view?.anchor && byKey.get(view.anchor[0]);
      return p ? p.start + p.w * view.anchor[1] : null;
    };
    session.from = at(session.views[0]);
    session.to = at(session.views.at(-1));
  }
  kept.forEach((session, i) => {
    const last = session.views.at(-1);
    const row = last?.anchor && rows.get(last.anchor[0]);
    if (row) row.stops.push({ at: session.end, back: kept[i + 1]?.start ?? null });
  });

  const list = [...rows.values()].map(({ spans, ...row }) => {
    const seen = spans.reduce((sum, [a, b]) => sum + b - a, 0);
    const read = row.w * (seen + row.again);
    return { ...row, seen, pace: read >= 1 ? row.readMs / read : null, readWords: read };
  });
  const usual = weightedMedian(list.filter((r) => r.pace).map((r) => [r.pace, r.readWords]));
  for (const row of list) row.ratio = row.pace && usual ? row.pace / usual : null;

  const readMs = list.reduce((sum, r) => sum + r.readMs, 0);
  const readWords = list.reduce((sum, r) => sum + r.readWords, 0);
  const covered = list.reduce((sum, r) => sum + r.w * r.seen, 0);
  const lastSeen = kept.at(-1)?.end ?? null;
  const got = Math.max(0, ...reader.views.filter((v) => !skip.has(v.sid)).map((v) => v.got || 0));
  return {
    name: reader.name,
    paragraphs: list,
    words,
    sessions: ordered,
    visits: kept.length,
    ms: kept.reduce((sum, s) => sum + s.ms, 0),
    progress: words ? covered / words : 0,
    finished: (list.at(-1)?.seen || 0) > 0.98,
    wpm: readMs ? readWords / (readMs / 60000) : null,
    usual,
    lastSeen,
    place: kept.at(-1)?.to ?? null,
    live: got > 0 && now - got < LIVE_MS,
  };
}
