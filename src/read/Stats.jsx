import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { analyze, FAST, SLOW } from './metrics.js';
import './stats.css';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const text = (block) => block.r.map((r) => (typeof r === 'string' ? r : r.i)).join('');
const pct = (n) => `${Math.round(n * 100)}%`;
const when = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function span(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return m < 10 && s % 60 ? `${m}m ${s % 60}s` : `${m}m`;
  if (m < 48 * 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${Math.round(m / 1440)} days`;
}
const kind = (ratio) => (ratio === null ? 'none' : ratio >= SLOW ? 'slow' : ratio <= FAST ? 'fast' : 'usual');
const KIND = { slow: 'Slower than usual', usual: 'Usual pace', fast: 'Faster than usual' };

function SignIn({ onDone }) {
  const [form, setForm] = useState({ username: 'drew', password: '' });
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/login', form, '/api/auth');
      onDone();
    } catch (err) { setError(err.message); }
  };
  return (
    <main className="gate">
      <div className="gate-body">
        <h1 className="signin-title">Reading stats</h1>
        <p className="gate-author">Your site login, not the book password.</p>
        <form onSubmit={submit}>
          <label>Username<input autoComplete="username" autoCapitalize="none" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
          <label>Password<input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <p className="gate-error" role="alert">{error}</p>
          <button className="solid">Log in</button>
        </form>
      </div>
    </main>
  );
}

export default function Stats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState(null);

  const load = useCallback(() => api('/stats').then((d) => { setData(d); setError(null); }, setError), []);
  useEffect(() => {
    document.title = 'Reading stats · The Ripples';
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const readers = useMemo(() => (data?.book ? data.readers.map((r) => analyze(data.book, r, data.now)) : []), [data]);

  if (error?.status === 401) return <SignIn onDone={load} />;
  if (error?.status === 403) return <main className="notice"><p>Set a real password first.</p><a href="/#login">Go to login</a></main>;
  if (!data) return <main className="notice">{error && <p>{error.message}</p>}</main>;
  if (!data.book) return <main className="notice"><p>No chapters published yet.</p></main>;

  const reader = readers.find((r) => r.name === picked)
    || [...readers].sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0))[0];

  return (
    <main className="stats">
      <header>
        <h1>The Ripples</h1>
        <a href="/read">Open the reader</a>
      </header>
      {readers.length > 1 && (
        <nav className="who" aria-label="Reader">
          {readers.map((r) => (
            <button key={r.name} aria-pressed={r === reader} onClick={() => setPicked(r.name)}>
              {cap(r.name)} <span>{pct(r.progress)}</span>
            </button>
          ))}
        </nav>
      )}
      {reader ? <ReaderStats key={reader.name} reader={reader} book={data.book} now={data.now} reload={load} /> : <p>No one is on the list yet.</p>}
      <Access allow={data.allow} reload={load} />
      {error && <p className="toast" role="status">Couldn’t refresh. Showing the last numbers.</p>}
    </main>
  );
}

function ReaderStats({ reader, book, now, reload }) {
  const name = cap(reader.name);
  if (!reader.sessions.length) {
    return <section><h2>{name}</h2><p className="quiet">Hasn’t opened the book yet.</p></section>;
  }
  const status = reader.live ? 'Reading now' : reader.lastSeen ? `Last read ${span(now - reader.lastSeen)} ago` : 'Every visit is excluded';
  return (
    <>
      <section>
        <h2>{name}<span className={reader.live ? 'live' : 'quiet'}>{status}</span></h2>
        <dl className="tiles">
          <div><dt>Read</dt><dd>{pct(reader.progress)}</dd><p>{reader.finished ? 'Reached the end' : reader.place === null ? '' : `Now at ${pct(reader.place / reader.words)} of the text`}</p></div>
          <div><dt>Time reading</dt><dd>{span(reader.ms)}</dd><p>Away and idle time left out</p></div>
          <div><dt>Visits</dt><dd>{reader.visits}</dd><p>30 minutes away starts a new one</p></div>
          <div><dt>Pace</dt><dd>{reader.wpm ? Math.round(reader.wpm) : '–'}</dd><p>words a minute</p></div>
        </dl>
      </section>
      <Pace reader={reader} book={book} />
      <Visits reader={reader} reload={reload} />
      <Manuscript reader={reader} book={book} name={name} />
    </>
  );
}

const Legend = () => (
  <ul className="legend">
    {Object.entries(KIND).map(([id, label]) => <li key={id}><i className={id} />{label}</li>)}
  </ul>
);

// Seconds per 100 words along the book, in stretches of about 100 words.
function Pace({ reader, book }) {
  const [hover, setHover] = useState(null);
  const bins = useMemo(() => {
    const out = [];
    for (const p of reader.paragraphs) {
      let bin = out.at(-1);
      if (!bin || bin.chapter !== p.chapter || bin.w >= 100) out.push(bin = { chapter: p.chapter, k: p.k, w: 0, readMs: 0, readWords: 0, ms: 0 });
      bin.w += p.w; bin.readMs += p.readMs; bin.readWords += p.readWords; bin.ms += p.ms;
    }
    for (const b of out) {
      b.per100 = b.readWords >= 1 ? (b.readMs / b.readWords) * 0.1 : null;
      b.ratio = b.per100 && reader.usual ? b.per100 / (reader.usual * 0.1) : null;
    }
    return out;
  }, [reader]);
  const first = useMemo(() => new Map(book.chapters.flatMap((c) => c.blocks.filter((b) => b.k).map((b) => [b.k, text(b)]))), [book]);

  const usual = reader.usual ? reader.usual * 0.1 : 0;
  const peak = Math.max(...bins.map((b) => b.per100 || 0), usual * 1.3, 10);
  const tick = [10, 20, 30, 60, 120, 300, 600, 1800].find((t) => peak / t <= 4) || 3600;
  const top = Math.ceil(peak / tick) * tick;
  const jump = (k) => document.getElementById(k)?.scrollIntoView({ block: 'center', behavior: 'smooth' });

  return (
    <section>
      <h2>Where the pace changes</h2>
      <p className="quiet">Seconds spent per 100 words, start to finish. Pick a bar to see that passage.</p>
      <Legend />
      <div className="plot" onPointerLeave={() => setHover(null)}>
        <div className="grid" aria-hidden="true">
          {Array.from({ length: top / tick + 1 }, (_, i) => <span key={i} style={{ bottom: `${((i * tick) / top) * 100}%` }}>{i * tick}s</span>)}
        </div>
        {usual > 0 && <div className="usual-line" style={{ bottom: `${(usual / top) * 100}%` }}><span>Usual, {Math.round(usual)}s</span></div>}
        <div className="bars">
          {bins.map((b, i) => (
            <button key={b.k} className={`bin${i && bins[i - 1].chapter !== b.chapter ? ' new-chapter' : ''}`} style={{ flexGrow: b.w }}
              aria-label={`${first.get(b.k).slice(0, 60)}: ${b.per100 ? `${Math.round(b.per100)} seconds per 100 words` : 'not read'}`}
              onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => jump(b.k)}>
              {b.per100 !== null && <i className={kind(b.ratio)} style={{ height: `${(b.per100 / top) * 100}%` }} />}
            </button>
          ))}
        </div>
        {hover !== null && (
          <div className="tip" style={{ left: `${Math.min(Math.max(((hover + 0.5) / bins.length) * 100, 16), 84)}%` }}>
            <strong>{bins[hover].per100 ? `${Math.round(bins[hover].per100)}s per 100 words` : 'Not read'}</strong>
            {bins[hover].ratio !== null && <span>{bins[hover].ratio.toFixed(1)}× usual, {span(bins[hover].ms)} in all</span>}
            <span className="tip-text">{first.get(bins[hover].k).slice(0, 90)}…</span>
          </div>
        )}
      </div>
      <div className="axis" aria-hidden="true">
        {book.chapters.map((c) => <span key={c.id} style={{ flexGrow: c.blocks.reduce((n, b) => n + (b.w || 0), 0) }}>{c.title}</span>)}
      </div>
    </section>
  );
}

function Visits({ reader, reload }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const toggle = async (s) => {
    setBusy(true);
    try {
      await api('/exclude', { reader: reader.name, sid: s.sid, on: !s.excluded });
      await reload();
      setFailed(false);
    } catch { setFailed(true); }
    setBusy(false);
  };
  const place = (n) => (n === null ? '–' : pct(n / reader.words));
  return (
    <section>
      <h2>Visits</h2>
      <div className="scroll">
        <table>
          <thead><tr><th>Started</th><th>Device</th><th>Reading</th><th>Idle</th><th>Pages read</th><th>From</th><th>To</th><th /></tr></thead>
          <tbody>
            {[...reader.sessions].reverse().map((s) => (
              <tr key={s.sid} className={s.excluded ? 'off' : ''}>
                <td>{when(s.start)}</td><td>{cap(s.device)}</td><td>{span(s.ms)}</td><td>{s.idle > 1000 ? span(s.idle) : '–'}</td>
                <td>{s.pages}</td><td>{place(s.from)}</td><td>{place(s.to)}</td>
                <td><button className="link" disabled={busy} onClick={() => toggle(s)}>{s.excluded ? 'Count it' : 'Exclude'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {failed && <p role="alert">That didn’t save. Try again.</p>}
      <p className="quiet">Exclude your own test visits. The reader then resumes from their last visit that counts.</p>
    </section>
  );
}

function Manuscript({ reader, book, name }) {
  const rows = new Map(reader.paragraphs.map((p) => [p.k, p]));
  const longest = Math.max(...reader.paragraphs.map((p) => p.ms), 1);
  return (
    <section>
      <h2>Paragraph by paragraph</h2>
      <p className="quiet">
        Bars show total time on each paragraph; the number after it compares pace with {name}’s usual. Time is measured per page
        and split between the paragraphs on it by length, so neighbours on one page share a pace. Grey text hasn’t been read.
      </p>
      <Legend />
      {book.chapters.map((chapter) => (
        <div key={chapter.id} className="script">
          <h3>{chapter.title} <span>{chapter.pov}</span></h3>
          {chapter.blocks.map((block, i) => {
            if (block.t === 'break') return <p key={i} className="script-break">⁂</p>;
            const p = rows.get(block.k);
            const k = kind(p.ratio);
            return (
              <div key={block.k} id={block.k} className={`para ${k}${p.seen < 0.5 ? ' unread' : ''}`}>
                <div className="gutter">
                  {p.ms >= 500 && <><i style={{ '--share': Math.max(p.ms / longest, 0.02) }} /><span><b>{span(p.ms)}</b>{p.ratio !== null && ` ${p.ratio.toFixed(1)}×`}</span></>}
                  {p.again > 0.6 && <span>Reread{p.again > 1.5 ? ` ${Math.round(p.again)} times` : ''}</span>}
                </div>
                <p>{block.r.map((r, j) => (typeof r === 'string' ? r : <em key={j}>{r.i}</em>))}</p>
                {p.stops.map((s) => (
                  <p key={s.at} className="stop">Left this page {when(s.at)}{s.back ? `, back ${span(s.back - s.at)} later` : ''}</p>
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

function Access({ allow, reload }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const change = async (who, on) => {
    try { await api('/access', { name: who, on }); setName(''); setError(''); await reload(); } catch (err) { setError(err.message); }
  };
  return (
    <section>
      <h2>Who can read</h2>
      <ul className="allow">
        {allow.map((n) => <li key={n}>{cap(n)}<button className="link" aria-label={`Remove ${cap(n)}`} onClick={() => change(n, false)}>Remove</button></li>)}
      </ul>
      <form className="add" onSubmit={(e) => { e.preventDefault(); change(name, true); }}>
        <input aria-label="First name to add" placeholder="First name" required value={name} onChange={(e) => setName(e.target.value)} />
        <button className="solid">Add</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
