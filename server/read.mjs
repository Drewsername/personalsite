// /read: a private e-reader with paragraph-level reading analytics.
//
// This repository is public, so nothing private lives in it. The book, the
// password and the list of names allowed in all sit on the data volume:
//
//   read/config.json     { password, allow: ["first name", …] }
//   read/book.json       the published chapters (written by the publish script)
//   read/readers.json    signed-in devices: sha256(token) → reader name
//   read/events.jsonl    every reading event, append-only
//   read/excluded.json   sessions left out of the numbers
//
// A "view" is one screen of text. The client re-sends a view every few seconds
// with running totals, so events are upserts: the largest total for a view id
// wins, and a duplicate or late delivery changes nothing.
import express from 'express';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir, readFile, stat } from 'node:fs/promises';
import { readJson, updateJson } from './store.mjs';

const COOKIE = 'read_session';
const COOKIE_DAYS = 365;
const MAX_LOG_BYTES = 200 * 1024 * 1024;

const sha = (value) => createHash('sha256').update(value).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
// Capitals, stray spaces and a typed surname do not matter: only the first name does.
export const firstName = (value) =>
  String(value || '').normalize('NFKC').trim().toLowerCase().split(/\s+/)[0].slice(0, 40);

function cookieValue(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return '';
}

const num = (value, max) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};
const unit = (value) => Math.round(num(value, 1) * 1000) / 1000;
const ID = /^[a-z0-9-]{1,48}$/i;
const NAVS = new Set(['open', 'resume', 'next', 'prev', 'jump', 'relayout']);
const DEVICES = new Set(['phone', 'tablet', 'computer']);

// Accept only the fields we know, at sane sizes. Returns null for anything else.
export function cleanView(raw, skew = 0) {
  if (!raw || !ID.test(raw.id) || !ID.test(raw.sid) || !NAVS.has(raw.nav)) return null;
  if (!Array.isArray(raw.segs) || raw.segs.length > 80) return null;
  const segs = [];
  for (const seg of raw.segs) {
    if (!Array.isArray(seg) || !ID.test(seg[0])) return null;
    segs.push([seg[0], unit(seg[1]), unit(seg[2])]);
  }
  const anchor = Array.isArray(raw.anchor) && ID.test(raw.anchor[0])
    ? [raw.anchor[0], unit(raw.anchor[1]), Math.round(num(raw.anchor[2], 100000))]
    : null;
  return {
    id: raw.id,
    sid: raw.sid,
    at: Math.round(Math.min(num(raw.at, 1e14) + skew, Date.now())),
    ms: Math.round(num(raw.ms, 3600000)),
    idle: Math.round(num(raw.idle, 86400000)),
    nav: raw.nav,
    words: Math.round(num(raw.words, 5000)),
    segs,
    anchor,
    device: DEVICES.has(raw.device) ? raw.device : 'computer',
  };
}

export function createRead(dataDir, { requireAuth, signIn, isOwner }) {
  const dir = path.join(dataDir, 'read');
  const file = (name) => path.join(dir, name);
  const log = file('events.jsonl');

  // ── book and config, re-read only when the file on disk changes ─────────────
  const cached = new Map();
  async function live(name) {
    let info;
    try {
      info = await stat(file(name));
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
    const tag = `${info.mtimeMs}-${info.size}`;
    if (cached.get(name)?.tag !== tag) {
      cached.set(name, { tag, value: JSON.parse(await readFile(file(name), 'utf8')) });
    }
    return cached.get(name).value;
  }

  // ── events ──────────────────────────────────────────────────────────────────
  // reader → view id → view, rebuilt from the log on first use.
  const views = new Map();
  let logBytes = 0;
  let loading = null;

  function apply(entry) {
    if (!views.has(entry.r)) views.set(entry.r, new Map());
    const mine = views.get(entry.r);
    const old = mine.get(entry.id);
    if (old && old.ms >= entry.ms && old.idle >= entry.idle) return false;
    mine.set(entry.id, {
      ...entry,
      at: old ? old.at : entry.at,
      ms: Math.max(entry.ms, old?.ms || 0),
      idle: Math.max(entry.idle, old?.idle || 0),
    });
    return true;
  }

  const ready = () =>
    (loading ||= (async () => {
      await mkdir(dir, { recursive: true });
      let text = '';
      try {
        text = await readFile(log, 'utf8');
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
      }
      logBytes = Buffer.byteLength(text);
      for (const line of text.split('\n')) {
        if (!line) continue;
        // A crash can cut the last line short; losing it beats losing the rest.
        try { apply(JSON.parse(line)); } catch { console.warn('read: skipped a damaged event line'); }
      }
      if (text && !text.endsWith('\n')) await appendFile(log, '\n');
    })().catch((err) => { loading = null; throw err; }));

  const excluded = async () => (await live('excluded.json')) || {};

  async function resumePoint(reader) {
    await ready();
    const skip = (await excluded())[reader] || [];
    let last = null;
    for (const view of views.get(reader)?.values() || []) {
      if (view.anchor && !skip.includes(view.sid) && (!last || view.at >= last.at)) last = view;
    }
    return last && { anchor: last.anchor, at: last.at };
  }

  // ── who is asking ───────────────────────────────────────────────────────────
  async function identify(req) {
    // The site owner can always read, and is never counted as a reader.
    if (req.session) return { reader: req.session.username, preview: true };
    const token = cookieValue(req, COOKIE);
    if (!token) return null;
    const reader = (await readJson(file('readers.json'), {}))[sha(token)]?.name;
    const config = await live('config.json');
    return reader && config?.allow.includes(reader) ? { reader, preview: false } : null;
  }

  const failures = new Map();
  const recentFailures = (ip) => {
    const recent = (failures.get(ip) || []).filter((t) => Date.now() - t < 15 * 60000);
    if (recent.length) failures.set(ip, recent);
    else failures.delete(ip);
    return recent;
  };

  // ── routes ──────────────────────────────────────────────────────────────────
  const router = express.Router();
  router.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    next();
  });
  // sendBeacon bodies arrive as JSON too, so one parser covers everything.
  router.use(express.json({ limit: '256kb' }));

  router.post('/enter', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (recentFailures(ip).length >= 20) {
      return res.status(429).json({ error: 'Too many tries. Wait a few minutes and try again.' });
    }
    const config = await live('config.json');
    if (!config) return res.status(503).json({ error: 'The book isn’t up yet.' });
    const name = firstName(req.body?.name);
    // Phones capitalise the first letter, so the password ignores case.
    const okPassword = same(String(req.body?.password || '').trim().toLowerCase(), config.password.toLowerCase());
    if (!okPassword || !config.allow.includes(name)) {
      // The owner's own site login opens the book too (as an untracked preview).
      if (!okPassword && (await isOwner(req.body?.name))) {
        const owner = await signIn(req, res, req.body.name);
        if (!owner.error) return res.json({ ok: true });
        if (owner.status === 429) return res.status(429).json({ error: owner.error });
      }
      failures.set(ip, [...recentFailures(ip), Date.now()]);
      return res.status(401).json({ error: 'That name and password don’t match.' });
    }
    failures.delete(ip);
    const token = randomBytes(32).toString('hex');
    await updateJson(file('readers.json'), {}, (all) => ({
      ...all,
      [sha(token)]: { name, at: new Date().toISOString() },
    }));
    const bits = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${COOKIE_DAYS * 86400}`];
    if (req.secure) bits.push('Secure');
    res.append('Set-Cookie', bits.join('; '));
    res.json({ ok: true });
  });

  router.get('/book', async (req, res) => {
    const who = await identify(req);
    if (!who) return res.status(401).json({ error: 'not signed in' });
    const book = await live('book.json');
    if (!book) return res.status(503).json({ error: 'The book isn’t up yet.' });
    res.json({ ...who, book, resume: who.preview ? null : await resumePoint(who.reader) });
  });

  router.post('/events', async (req, res) => {
    const who = await identify(req);
    if (!who) return res.status(401).json({ error: 'not signed in' });
    if (who.preview) return res.json({ ok: true });
    const sent = req.body?.events;
    if (!Array.isArray(sent) || sent.length > 500) return res.status(400).json({ error: 'bad events' });
    await ready();
    // Correct for a device clock that is off by more than a few seconds.
    const drift = Date.now() - Number(req.body.sentAt);
    const skew = Number.isFinite(drift) && Math.abs(drift) > 5000 ? drift : 0;
    let lines = '';
    for (const raw of sent) {
      const view = cleanView(raw, skew);
      if (!view) continue;
      const entry = { r: who.reader, got: Date.now(), ...view };
      if (apply(entry)) lines += JSON.stringify(entry) + '\n';
    }
    if (lines && logBytes < MAX_LOG_BYTES) {
      logBytes += Buffer.byteLength(lines);
      await appendFile(log, lines);
    }
    res.json({ ok: true });
  });

  // ── owner only ──────────────────────────────────────────────────────────────
  router.get('/stats', requireAuth, async (_req, res) => {
    await ready();
    const [book, config, skip] = await Promise.all([live('book.json'), live('config.json'), excluded()]);
    const names = new Set([...(config?.allow || []), ...views.keys()]);
    res.json({
      now: Date.now(),
      book,
      allow: config?.allow || [],
      readers: [...names].map((name) => ({
        name,
        excluded: skip[name] || [],
        views: [...(views.get(name)?.values() || [])].sort((a, b) => a.at - b.at),
      })),
    });
  });

  router.post('/exclude', requireAuth, async (req, res) => {
    const { reader, sid, on } = req.body || {};
    if (!views.has(reader) || !ID.test(sid)) return res.status(400).json({ error: 'unknown session' });
    await updateJson(file('excluded.json'), {}, (all) => {
      const list = (all[reader] || []).filter((s) => s !== sid);
      return { ...all, [reader]: on ? [...list, sid] : list };
    });
    res.json({ ok: true });
  });

  router.post('/access', requireAuth, async (req, res) => {
    const name = firstName(req.body?.name);
    if (!name) return res.status(400).json({ error: 'name needed' });
    const config = await live('config.json');
    if (!config) return res.status(503).json({ error: 'not set up' });
    const next = await updateJson(file('config.json'), config, (now) => {
      const allow = now.allow.filter((n) => n !== name);
      return { ...now, allow: req.body.on ? [...allow, name] : allow };
    });
    res.json({ allow: next.allow });
  });

  return { router };
}
