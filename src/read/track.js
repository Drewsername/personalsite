// Measures attention, one screen of text at a time.
//
// A view starts when a page of text appears and ends when it is replaced. Its
// clock runs only while the page is really in front of someone: it stops when
// the tab is hidden, the window loses focus, or nothing has been touched for
// far longer than the page takes to read. Running totals are sent every few
// seconds and again as the page is closed, so an abrupt exit loses nothing.
import { api } from './api.js';

const TICK = 1000;
const SEND_EVERY = 10000;
export const SESSION_GAP = 30 * 60000; // same half hour the analytics tools use
const SLOWEST_WPM = 65; // below this pace, assume they walked away
const MIN_IDLE = 90000;

const STORE = 'read-unsent-';
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('');

function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function writeStore(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch { /* private mode or full: tracking still works, just without the backup */ }
}

// Deliver whatever earlier visits left behind. Never blocks reading for long.
export async function flushLeftovers() {
  let keys = [];
  try { keys = Object.keys(localStorage).filter((k) => k.startsWith(STORE)); } catch { return; }
  await Promise.race([
    Promise.all(keys.map(async (key) => {
      const events = readStore(key);
      if (!Array.isArray(events) || !events.length) return writeStore(key, null);
      try {
        await api('/events', { events: events.slice(-500), sentAt: Date.now() });
        writeStore(key, null);
      } catch { /* kept for next time */ }
    })),
    new Promise((done) => setTimeout(done, 3000)),
  ]);
}

function sessionId() {
  const now = Date.now();
  const last = readStore('read-session');
  const id = last && now - last.at < SESSION_GAP ? last.id : uid();
  writeStore('read-session', { id, at: now });
  return id;
}

const device = () => {
  if (!matchMedia('(pointer: coarse)').matches) return 'computer';
  return Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
};

export function createTracker({ onSignedOut, onStale }) {
  const store = STORE + uid();
  const unsent = new Map();
  let view = null;
  let focused = true;
  let lastTick = performance.now();
  let lastInput = performance.now();
  let lastSend = performance.now();
  let hiddenAt = 0;
  let sending = false;

  const visible = () => document.visibilityState === 'visible';

  function tick() {
    const now = performance.now();
    // Timers stall while a laptop sleeps; never credit one tick with a long gap.
    const delta = Math.min(now - lastTick, TICK * 2.5);
    lastTick = now;
    if (!view || !visible() || !focused) return;
    if (now - lastInput > view.idleAfter) view.idle += delta;
    else view.ms += delta;
    if (now - lastSend > SEND_EVERY) { record(); send(); }
  }

  function record() {
    if (!view) return;
    const { idleAfter: _idleAfter, ...event } = view;
    unsent.set(view.id, { ...event, ms: Math.round(view.ms), idle: Math.round(view.idle) });
    writeStore('read-session', { id: view.sid, at: Date.now() });
    writeStore(store, [...unsent.values()]);
  }

  async function send() {
    if (sending || !unsent.size) return;
    sending = true;
    lastSend = performance.now();
    const batch = [...unsent.values()].slice(0, 500);
    try {
      await api('/events', { events: batch, sentAt: Date.now() });
      for (const event of batch) {
        const now = unsent.get(event.id);
        if (now && now.ms === event.ms && now.idle === event.idle) unsent.delete(event.id);
      }
      writeStore(store, unsent.size ? [...unsent.values()] : null);
    } catch (err) {
      if (err.status === 401) onSignedOut();
    } finally {
      sending = false;
    }
  }

  // The page may be about to vanish. The beacon has no reply, so the backup
  // stays put and is re-sent next visit; the server ignores repeats.
  function leave() {
    tick();
    record();
    if (!unsent.size) return;
    const body = JSON.stringify({ events: [...unsent.values()].slice(-150), sentAt: Date.now() });
    navigator.sendBeacon?.('/api/read/events', new Blob([body], { type: 'application/json' }));
  }

  const onVisibility = () => {
    if (visible()) {
      lastTick = lastInput = performance.now();
      focused = true;
      if (hiddenAt && Date.now() - hiddenAt > SESSION_GAP && navigator.onLine) onStale();
      hiddenAt = 0;
    } else {
      leave();
      hiddenAt = Date.now();
    }
  };
  const onBlur = () => { tick(); focused = false; };
  const onFocus = () => { lastTick = lastInput = performance.now(); focused = true; };
  const onInput = () => {
    if (!focused) onFocus();
    lastInput = performance.now();
  };

  const listeners = [
    [document, 'visibilitychange', onVisibility],
    [window, 'pagehide', leave],
    [window, 'blur', onBlur],
    [window, 'focus', onFocus],
    ...['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].map((type) => [window, type, onInput]),
  ];
  for (const [target, type, fn] of listeners) target.addEventListener(type, fn, { passive: true });
  const timer = setInterval(tick, TICK);

  return {
    show({ nav, segs, words, anchor }) {
      tick();
      record();
      lastInput = performance.now();
      view = {
        id: uid(), sid: sessionId(), at: Date.now(), ms: 0, idle: 0, nav, segs, words, anchor, device: device(),
        idleAfter: Math.max(MIN_IDLE, (words / SLOWEST_WPM) * 60000),
      };
      record();
      send();
    },
    stop() {
      leave();
      view = null;
      clearInterval(timer);
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
    },
  };
}
