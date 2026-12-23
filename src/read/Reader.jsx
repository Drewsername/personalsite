import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createTracker } from './track.js';

const WPM = 230; // for "min left"; the usual adult average for fiction
const SIZES = [15, 17, 19, 21, 24, 28];
const FONTS = { serif: 'Serif', sans: 'Sans' };
const THEMES = { paper: 'Paper', sepia: 'Sepia', night: 'Night' };
const THEME_COLOR = { paper: '#f5f3ee', sepia: '#efe3cb', night: '#161513' };

function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('read-settings')) || {}; } catch { /* first visit */ }
  return {
    size: SIZES.includes(saved.size) ? saved.size : 19,
    font: FONTS[saved.font] ? saved.font : 'serif',
    theme: THEMES[saved.theme] ? saved.theme : document.documentElement.dataset.theme || 'paper',
  };
}

const Run = ({ r }) => (typeof r === 'string' ? r : <em>{r.i}</em>);

// The text itself never re-renders; page turns only move it sideways.
const Text = memo(function Text({ book }) {
  const last = book.chapters.at(-1);
  return (
    <>
      {book.chapters.map((chapter) => (
        <section key={chapter.id} data-chapter={chapter.id}>
          <h2><span>{chapter.title}</span>{chapter.pov}</h2>
          {chapter.blocks.map((block, i) =>
            block.t === 'break'
              ? <div key={i} className="scene-break" role="separator">⁂</div>
              : <p key={block.k} data-k={block.k}>{block.r.map((r, j) => <Run key={j} r={r} />)}</p>
          )}
        </section>
      ))}
      <section className="fin"><p>End of {last.title}</p></section>
    </>
  );
});

// Where every paragraph landed: which page, and what slice of it is there.
function measure(flow, step, colStep, cols, info) {
  const left = flow.getBoundingClientRect().left;
  const pages = [];
  const at = (page) => (pages[page] ||= { segs: [], words: 0 });
  for (const p of flow.querySelectorAll('p[data-k]')) {
    const rects = [...p.getClientRects()].filter((r) => r.height > 1);
    const total = rects.reduce((sum, r) => sum + r.height, 0) || 1;
    let done = 0;
    for (const rect of rects) {
      const page = at(Math.floor(Math.round((rect.left - left) / colStep) / cols));
      const a = done / total;
      done += rect.height;
      const b = done / total;
      const prev = page.segs.at(-1);
      if (prev?.[0] === p.dataset.k) prev[2] = b; // continues in the second column of a spread
      else page.segs.push([p.dataset.k, a, b]);
      page.words += info.get(p.dataset.k).w * (b - a);
    }
  }
  const fin = flow.querySelector('.fin').getBoundingClientRect();
  at(Math.floor((fin.left - left + 1) / step));
  return Array.from(pages, (page) => page || { segs: [], words: 0 });
}

function pageOf(pages, anchor) {
  if (!anchor) return 0;
  const found = pages.findIndex((page) => page.segs.some(([k, a, b]) => k === anchor[0] && anchor[1] >= a - 0.001 && anchor[1] < b - 0.001));
  return Math.max(found, 0);
}

export function Reader({ book, reader, preview, resume, onSignedOut }) {
  const [settings, setSettings] = useState(loadSettings);
  const [layout, setLayout] = useState(null);
  const [page, setPage] = useState(0);
  const [bars, setBars] = useState(true);
  const [panel, setPanel] = useState(null);
  const [cameFrom, setCameFrom] = useState(null);
  const [drag, setDrag] = useState(null);
  const [slide, setSlide] = useState(false); // only real page turns move visibly

  const windowRef = useRef(null);
  const flowRef = useRef(null);
  const tracker = useRef(null);
  const nav = useRef(resume ? 'resume' : 'open');

  // paragraph key → position in the book, in words
  const { info, order, totalWords } = useMemo(() => {
    const map = new Map();
    const list = [];
    let start = 0;
    for (const chapter of book.chapters) {
      for (const block of chapter.blocks) {
        if (block.t !== 'p') continue;
        map.set(block.k, { start, w: block.w, chapter, index: list.length });
        list.push(block.k);
        start += block.w;
      }
    }
    return { info: map, order: list, totalWords: start };
  }, [book]);

  // The exact spot being read. Only turning a page moves it, so changing the
  // type size or rotating a phone never drifts away from it.
  const [startAt] = useState(() => {
    const saved = resume?.anchor;
    // If that paragraph has been edited since, fall back to the same place in the count.
    if (saved && info.has(saved[0])) return [saved[0], saved[1]];
    return [order[saved ? Math.min(saved[2], order.length - 1) : 0], 0];
  });
  const anchor = useRef(startAt);

  // ── layout ──────────────────────────────────────────────────────────────────
  const arrange = useCallback(() => {
    const box = windowRef.current?.parentElement;
    if (!box) return;
    const style = getComputedStyle(box);
    const width = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const cols = width >= settings.size * 50 && width > height * 1.15 ? 2 : 1;
    const gap = cols === 2 ? 72 : 48;
    const col = Math.floor(Math.min((width - (cols - 1) * gap) / cols, settings.size * (cols === 2 ? 30 : 34)));
    const line = Math.round(settings.size * 1.6);
    const tall = Math.max(Math.floor(Math.min(height, line * 34) / line), 4) * line;
    const flow = flowRef.current;
    Object.assign(flow.style, { columnWidth: `${col}px`, columnGap: `${gap}px`, height: `${tall}px`, lineHeight: `${line}px`, fontSize: `${settings.size}px` });
    flow.style.setProperty('--line', `${line}px`);
    // Justifying a narrow phone column opens rivers between the words.
    flow.dataset.narrow = col / settings.size < 24;
    windowRef.current.style.width = `${cols * col + (cols - 1) * gap}px`;
    const step = cols * (col + gap);
    const pages = measure(flow, step, col + gap, cols, info);
    const chapters = book.chapters.map((chapter) => {
      const first = chapter.blocks.find((b) => b.t === 'p').k;
      return { ...chapter, page: pageOf(pages, [first, 0]), start: info.get(first).start };
    });
    setSlide(false);
    setLayout({ pages, step, chapters });
    setPage(pageOf(pages, anchor.current));
  }, [settings.size, info, book]);

  const arranged = useRef(false);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name=theme-color]').content = THEME_COLOR[settings.theme];
    let live = true;
    let size = '';
    const again = () => {
      if (!live) return;
      if (arranged.current) nav.current = 'relayout';
      arranged.current = true;
      arrange();
    };
    // Measure with the real typeface, but do not wait forever for it.
    const family = settings.font === 'serif' ? 'Literata Variable' : 'Geist Variable';
    const fonts = Promise.all([document.fonts.load(`${settings.size}px "${family}"`), document.fonts.load(`italic ${settings.size}px "${family}"`)]);
    Promise.race([fonts, new Promise((done) => setTimeout(done, 2500))]).catch(() => {}).then(again);
    const observer = new ResizeObserver(([entry]) => {
      const now = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`;
      if (size && now !== size) again();
      size = now;
    });
    observer.observe(windowRef.current.parentElement);
    return () => { live = false; observer.disconnect(); };
  }, [settings, arrange]);

  // ── tracking ────────────────────────────────────────────────────────────────
  const signedOut = useRef(onSignedOut);
  useEffect(() => { signedOut.current = onSignedOut; });
  useEffect(() => {
    if (preview) return undefined;
    tracker.current = createTracker({
      onSignedOut: () => signedOut.current(),
      // Back after a long break: reload to pick up progress from another device.
      onStale: () => window.location.reload(),
    });
    return () => { tracker.current.stop(); tracker.current = null; };
  }, [preview]);

  useEffect(() => {
    if (!layout || !tracker.current) return;
    const { segs, words } = layout.pages[page];
    const round = (n) => Math.round(n * 1000) / 1000;
    tracker.current.show({
      nav: nav.current,
      segs: segs.map(([k, a, b]) => [k, round(a), round(b)]),
      words: Math.round(words),
      anchor: [anchor.current[0], round(anchor.current[1]), info.get(anchor.current[0]).index],
    });
  }, [layout, page, info]);

  // ── moving ──────────────────────────────────────────────────────────────────
  const count = layout?.pages.length || 1;
  const go = useCallback((to, how) => {
    if (!layout) return;
    const target = Math.min(Math.max(to, 0), layout.pages.length - 1);
    if (target === page) return;
    const first = layout.pages[target].segs[0];
    if (first) anchor.current = [first[0], first[1]];
    nav.current = how;
    setSlide(how !== 'jump');
    setPage(target);
    setPanel(null);
    if (how === 'jump') setCameFrom((from) => from ?? page);
    else { setCameFrom(null); setBars(false); }
  }, [layout, page]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { setPanel(null); return; }
      if (e.target.closest?.('input, [role=dialog]')) return;
      const onButton = e.target.closest?.('button');
      if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey && !onButton)) { e.preventDefault(); go(page + 1, 'next'); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey && !onButton)) { e.preventDefault(); go(page - 1, 'prev'); }
      else if (e.key === 'Home') go(0, 'jump');
      else if (e.key === 'End') go(count - 1, 'jump');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, page, count]);

  // One page per swipe of a trackpad or flick of a wheel, however long it coasts.
  const wheel = useRef({ sum: 0, locked: false, quiet: 0 });
  const onWheel = (e) => {
    if (panel || e.ctrlKey) return;
    const w = wheel.current;
    clearTimeout(w.quiet);
    w.quiet = setTimeout(() => { w.sum = 0; w.locked = false; }, 140);
    if (w.locked) return;
    w.sum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(w.sum) < 40) return;
    w.locked = true;
    go(page + Math.sign(w.sum), w.sum > 0 ? 'next' : 'prev');
  };

  const touch = useRef(null);
  const onPointerDown = (e) => {
    if (e.button || !e.isPrimary) { touch.current = null; return; }
    touch.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, swipe: false, type: e.pointerType, hadSelection: !getSelection().isCollapsed };
  };
  const onPointerMove = (e) => {
    const t = touch.current;
    if (!t || !e.isPrimary) return;
    const dx = e.clientX - t.x;
    if (t.type === 'mouse') return; // a mouse drag selects text
    if (!t.swipe && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - t.y) && getSelection().isCollapsed) {
      t.swipe = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (t.swipe) {
      const edge = (page === 0 && dx > 0) || (page === count - 1 && dx < 0);
      setDrag(edge ? dx / 4 : dx);
    }
  };
  const onPointerUp = (e) => {
    const t = touch.current;
    touch.current = null;
    setDrag(null);
    if (!t) return;
    const dx = e.clientX - t.x;
    if (t.swipe) {
      setSlide(true);
      const quick = e.timeStamp - t.at < 300 && Math.abs(dx) > 24;
      if (quick || Math.abs(dx) > window.innerWidth * 0.2) go(page - Math.sign(dx), dx < 0 ? 'next' : 'prev');
      return;
    }
    if (panel) { setPanel(null); return; }
    // Let people select and look up words without the page running away.
    if (Math.abs(dx) > 6 || Math.abs(e.clientY - t.y) > 6 || e.timeStamp - t.at > 450) return;
    if (t.hadSelection || !getSelection().isCollapsed) return;
    const x = e.clientX / window.innerWidth;
    if (x > 0.62) go(page + 1, 'next');
    else if (x < 0.3) go(page - 1, 'prev');
    else setBars((on) => !on);
  };
  const cancelTouch = () => { touch.current = null; setDrag(null); };

  // Find-in-page scrolls the hidden columns; turn that into a real page turn.
  const onScroll = (e) => {
    const box = e.currentTarget;
    if (!box.scrollLeft || !layout) return;
    const by = Math.round(box.scrollLeft / layout.step);
    box.scrollLeft = 0;
    if (by) go(page + by, 'jump');
  };

  // ── what the bars say ───────────────────────────────────────────────────────
  const shown = layout?.pages[page];
  const lastSeg = shown?.segs.at(-1);
  const end = lastSeg ? info.get(lastSeg[0]).start + info.get(lastSeg[0]).w * lastSeg[2] : totalWords;
  const chapter = layout?.chapters.findLast((c) => c.page <= page) || book.chapters[0];
  const chapterEnd = layout?.chapters.find((c) => c.start > (chapter.start || 0))?.start ?? totalWords;
  const minutes = Math.round(Math.max(chapterEnd - end, 0) / WPM);
  const left = end >= chapterEnd - 1 ? 'Last page of chapter' : minutes < 1 ? 'Under a minute left in chapter' : `${minutes} min left in chapter`;
  const percent = (p) => (count > 1 ? Math.round((p / (count - 1)) * 100) : 100);
  const set = (change) => {
    setSettings((s) => ({ ...s, ...change }));
    // Save only what was chosen, so the theme follows the device until it is.
    try {
      const saved = JSON.parse(localStorage.getItem('read-settings')) || {};
      localStorage.setItem('read-settings', JSON.stringify({ ...saved, ...change }));
    } catch { /* private mode */ }
  };
  const sizeAt = SIZES.indexOf(settings.size);
  const offset = layout ? -page * layout.step + (drag || 0) : 0;

  return (
    <div className={`reader font-${settings.font}${bars || panel ? ' show-bars' : ''}`}>
      <header className="bar bar-top">
        <button aria-expanded={panel === 'contents'} aria-label="Contents" onClick={() => setPanel(panel === 'contents' ? null : 'contents')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" /></svg>
        </button>
        <span className="bar-title">{book.title}{preview && ' · your preview, not tracked'}</span>
        <button aria-expanded={panel === 'type'} aria-label="Text size and theme" className="aa" onClick={() => setPanel(panel === 'type' ? null : 'type')}>
          <span>A</span>A
        </button>
      </header>

      <main className="stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={cancelTouch} onWheel={onWheel}>
        <div className="window" ref={windowRef} onScroll={onScroll} style={{ visibility: layout ? 'visible' : 'hidden' }}>
          <div className={`flow${slide && drag === null ? ' slide' : ''}`} ref={flowRef} style={{ transform: `translate3d(${offset}px, 0, 0)` }}>
            <Text book={book} />
          </div>
        </div>
      </main>

      <footer className="foot">
        <div className="scrub">
          {cameFrom !== null && cameFrom !== page && (
            <button className="back" onClick={() => { const to = cameFrom; go(to, 'jump'); setCameFrom(null); }}>Back to {percent(cameFrom)}%</button>
          )}
          <input type="range" min="0" max={count - 1} value={page} aria-label="Place in book" aria-valuetext={`${percent(page)}%, ${chapter.title}`}
            onChange={(e) => go(Number(e.target.value), 'jump')} />
        </div>
        <div className="status">
          <span>{chapter.title}</span>
          <span>{shown?.segs.length ? left : ''}</span>
          <span>{percent(page)}%</span>
        </div>
      </footer>

      {panel === 'contents' && (
        <div className="panel panel-left" role="dialog" aria-label="Contents">
          {(layout?.chapters || []).map((c) => (
            <button key={c.id} className="row" aria-current={c.id === chapter.id || undefined} onClick={() => { go(c.page, 'jump'); setPanel(null); }}>
              <span>{c.title}</span><span>{c.pov}</span>
            </button>
          ))}
          <p className="panel-note">Signed in as {reader.charAt(0).toUpperCase() + reader.slice(1)}</p>
        </div>
      )}
      {panel === 'type' && (
        <div className="panel panel-right" role="dialog" aria-label="Text size and theme">
          <div className="choices">
            <button aria-label="Smaller text" disabled={sizeAt === 0} onClick={() => set({ size: SIZES[sizeAt - 1] })} style={{ fontSize: 15 }}>A</button>
            <button aria-label="Larger text" disabled={sizeAt === SIZES.length - 1} onClick={() => set({ size: SIZES[sizeAt + 1] })} style={{ fontSize: 24 }}>A</button>
          </div>
          <div className="choices" role="group" aria-label="Typeface">
            {Object.entries(FONTS).map(([id, label]) => (
              <button key={id} className={`font-${id}`} aria-pressed={settings.font === id} onClick={() => set({ font: id })}>{label}</button>
            ))}
          </div>
          <div className="choices" role="group" aria-label="Theme">
            {Object.entries(THEMES).map(([id, label]) => (
              <button key={id} data-theme={id} className="swatch" aria-pressed={settings.theme === id} onClick={() => set({ theme: id })}>{label}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
