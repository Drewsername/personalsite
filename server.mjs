import express from 'express';
import familyStudio from './server/apartment/studio-server.cjs';
import compression from 'compression';
import http from 'node:http';
import { appendFile, mkdir } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuth } from './server/auth.mjs';
import { createMoveout } from './server/moveout.mjs';
import { createRead } from './server/read.mjs';
import { sendMail, CONTACT_TO } from './server/mail.mjs';

const PORT = process.env.PORT || 8080;

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const index = path.join(dist, 'index.html');
// Signups append here as JSONL. NOTE: without a mounted volume, Railway's disk
// is ephemeral — point DATA_DIR at a volume to keep signups across deploys.
const dataDir = process.env.DATA_DIR || path.join(root, 'data');

const app = express();

// Railway terminates TLS at its edge, so the client's real address and the
// https-ness of the request both arrive as X-Forwarded-* headers. Without this
// every request looks like it came from the proxy — which would collapse the
// per-IP rate limits into one shared bucket.
app.set('trust proxy', 1);

// One address, so there is one sign-in: www forwards to the bare domain. API
// calls are left alone so a page already open on www keeps working.
app.use((req, res, next) => {
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=2592000');
  const get = req.method === 'GET' || req.method === 'HEAD';
  if (get && req.hostname === 'www.drewbermudez.com' && !req.path.startsWith('/api/')) {
    return res.redirect(308, `https://drewbermudez.com${req.originalUrl}`);
  }
  next();
});

// Museum Mayhem web demo, unlisted: no link to it on the site. The build lives in its own
// Railway service (museum-mayhem-game) and is streamed through here so it sits at /game.
// node:http keeps the upstream's gzip bytes as-is (fetch would decompress them).
const GAME_UPSTREAM = new URL(process.env.GAME_UPSTREAM || 'http://museum-mayhem-game.railway.internal:8080');
// Museum Mayhem 3D test build (service museum-mayhem-3d), unlisted at /game3d.
const GAME3D_UPSTREAM = new URL(process.env.GAME3D_UPSTREAM || 'http://museum-mayhem-3d.railway.internal:8080');
const GAME_HEADERS = ['content-type', 'content-length', 'content-encoding', 'cache-control', 'vary', 'location', 'etag', 'last-modified', 'x-robots-tag'];
const proxyTo = (target) => (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  const upstream = http.request({
    host: target.hostname, port: target.port || 80, method: req.method, path: req.originalUrl,
    headers: { 'accept-encoding': req.headers['accept-encoding'] || '', 'if-none-match': req.headers['if-none-match'] || '' },
    timeout: 30000,
  }, (up) => {
    res.status(up.statusCode || 502);
    for (const h of GAME_HEADERS) if (up.headers[h] !== undefined) res.setHeader(h, up.headers[h]);
    up.pipe(res);
  });
  upstream.on('timeout', () => upstream.destroy(new Error('game upstream timeout')));
  upstream.on('error', (err) => {
    console.error('game proxy failed:', err.message);
    if (!res.headersSent) res.status(502).type('text/plain').send('The game is waking up. Try again in a moment.');
    else res.destroy();
  });
  req.on('close', () => { if (!res.writableEnded) upstream.destroy(); });
  upstream.end();
};
app.use('/game3d', proxyTo(GAME3D_UPSTREAM));
app.use('/assets3d', proxyTo(GAME3D_UPSTREAM)); // the 3D renderer fetches its models from the site root
app.use('/game', proxyTo(GAME_UPSTREAM));

// Anyheat now runs in its own Railway project at anyheat.nyc.
// Preserve saved-map URLs and API methods while removing the internal service dependency.
app.use(['/anyheatnyc', '/anyheat'], (req, res) => {
  const suffix = req.originalUrl.replace(/^\/anyheat(?:nyc)?(?=\/|\?|$)/, '');
  res.redirect(308, `https://anyheat.nyc${suffix.startsWith('/') ? suffix : '/' + suffix}`);
});

const auth = createAuth(dataDir);
const moveout = createMoveout(dataDir, { requireAuth: auth.requireAuth });
const read = createRead(dataDir, auth);

app.use(auth.session);
// These routers bring their own body parsers (the photo upload route needs
// megabytes), so they mount ahead of the 10kb parser the older routes use.
app.use('/api/auth', auth.router);
app.use('/api/moveout', moveout.router);
app.use('/api/read', compression(), read.router);
// Uploaded listing photos live on the data volume, outside the built bundle.
app.use('/moveout-media', express.static(moveout.mediaDir, { maxAge: '30d', fallthrough: true }));

app.use('/apartment/api/layouts', familyStudio.familyLayouts(path.join(dataDir, 'apartment-layouts')));
app.use(express.json({ limit: '10kb' }));

app.post('/api/notify', async (req, res) => {
  const email = String(req.body?.email || '').trim();
  const list = String(req.body?.list || 'book');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'invalid email' });
  }
  try {
    await mkdir(dataDir, { recursive: true });
    const line = JSON.stringify({ email, list, at: new Date().toISOString() });
    await appendFile(path.join(dataDir, 'signups.jsonl'), line + '\n');
    res.json({ ok: true });
  } catch (err) {
    console.error('signup write failed:', err);
    res.status(500).json({ error: 'write failed' });
  }
});

// Contact-form relay. The destination address lives only in server/mail.mjs
// (env-overridable), never in the client bundle. Messages always land in the
// JSONL log; email delivery additionally requires a transport to be configured.
app.post('/api/contact', async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 200);
  const email = String(req.body?.email || '').trim();
  const message = String(req.body?.message || '').trim().slice(0, 5000);
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'invalid input' });
  }
  try {
    await mkdir(dataDir, { recursive: true });
    const line = JSON.stringify({ name, email, message, at: new Date().toISOString() });
    await appendFile(path.join(dataDir, 'messages.jsonl'), line + '\n');
  } catch (err) {
    console.error('contact write failed:', err);
    return res.status(500).json({ error: 'write failed' });
  }
  // The message is already persisted, so a send failure never fails the request.
  await sendMail({
    fromName: `${name} via drewbermudez.com`,
    replyTo: `${name} <${email}>`,
    subject: `drewbermudez.com contact: ${name}`,
    text: `From: ${name} <${email}>\n\n${message}`,
  });
  res.json({ ok: true });
});

// Mounted at the root rather than under /api so it is a guessable, linkable
// address — the listing as one plain document. Ahead of the SPA catch-all,
// which would otherwise answer it with index.html.
app.get('/moveout.json', moveout.feed);

// The moveout page is unlisted: no link to it anywhere on the site, and no
// crawler should index it either.
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send('User-agent: *\nDisallow: /moveout\nDisallow: /read\nDisallow: /game\nDisallow: /game3d\nDisallow: /assets3d\n');
});

// Compress text assets; hashed Vite assets can be cached indefinitely.
app.use(compression());
app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '1y', immutable: true }));
app.get(/^\/booking\/30min\/?$/, (_req, res) => res.redirect(308, '/cal/30min'));
app.get(/^\/cal\/30min\/?$/, (_req, res) => res.sendFile(path.join(dist, 'cal', '30min.html')));
// The e-reader is its own small page (read/index.html), not part of the portfolio app.
app.get(/^\/read(\/stats)?\/?$/, (_req, res) => {
  res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-cache' });
  res.sendFile(path.join(dist, 'read', 'index.html'));
});
app.use(express.static(dist));

app.get(/.*/, (req, res, next) => {
  if (!existsSync(index)) return next();
  createReadStream(index).pipe(res.type('html'));
});

// Express identifies error handlers by their arity, so the fourth parameter
// has to stay even though nothing here calls it.
app.use((err, req, res, _next) => {
  console.error('request failed:', req.method, req.path, err);
  res.status(500).json({ error: 'something went wrong' });
});

app.listen(PORT, () => {
  console.log(`drewbermudez.com server listening on ${PORT} (contact → ${CONTACT_TO})`);
});
