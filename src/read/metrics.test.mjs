// node --test src/read/metrics.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from './metrics.js';

const book = { chapters: [{ id: 'c1', blocks: [
  { t: 'p', k: 'a', w: 100 }, { t: 'break' }, { t: 'p', k: 'b', w: 50 }, { t: 'p', k: 'c', w: 50 },
] }] };
let n = 0;
const view = (segs, ms, extra = {}) => ({
  id: `v${++n}`, sid: 's1', at: n * 1000, ms, idle: 0, nav: 'next', device: 'phone', segs,
  words: segs.reduce((sum, [k, a, b]) => sum + { a: 100, b: 50, c: 50, gone: 100 }[k] * (b - a), 0),
  anchor: [segs[0][0], segs[0][1], 0], ...extra,
});
const run = (views, excluded = []) => analyze(book, { name: 'x', views, excluded });
const row = (r, k) => r.paragraphs.find((p) => p.k === k);

test('page time is shared by visible words', () => {
  const r = run([view([['a', 0, 1], ['b', 0, 1]], 30000)]);
  assert.equal(row(r, 'a').ms, 20000);
  assert.equal(row(r, 'b').ms, 10000);
  assert.equal(r.progress, 0.75);
  assert.equal(r.wpm, 300);
});
test('paging past is not reading', () => {
  const r = run([view([['a', 0, 1]], 800)]);
  assert.equal(r.progress, 0);
  assert.equal(row(r, 'a').pace, null);
  assert.equal(r.ms, 800);
});
test('a paragraph split over two pages is one reading', () => {
  const r = run([view([['a', 0, 0.5]], 10000), view([['a', 0.5, 1]], 10000)]);
  assert.equal(row(r, 'a').seen, 1);
  assert.equal(row(r, 'a').again, 0);
  assert.equal(row(r, 'a').ms, 20000);
});
test('going back counts as rereading; reopening the same page does not', () => {
  const back = run([view([['a', 0, 1]], 20000), view([['b', 0, 1]], 10000), view([['a', 0, 1]], 20000, { nav: 'prev' })]);
  assert.equal(row(back, 'a').again, 1);
  const reopened = run([view([['a', 0, 1]], 20000), view([['a', 0, 1]], 20000, { nav: 'resume', sid: 's2' })]);
  assert.equal(row(reopened, 'a').again, 0);
  assert.equal(row(reopened, 'a').pace, 400);
});
test('a page first glanced at, then read after a resize, still counts', () => {
  const r = run([view([['a', 0, 1]], 500), view([['a', 0, 1]], 20000, { nav: 'relayout' })]);
  assert.equal(row(r, 'a').seen, 1);
});
test('excluded sessions leave every number', () => {
  const r = run([view([['a', 0, 1]], 20000), view([['b', 0, 1]], 9000, { sid: 's2' })], ['s2']);
  assert.equal(r.ms, 20000);
  assert.equal(r.visits, 1);
  assert.equal(row(r, 'b').seen, 0);
  assert.equal(r.sessions.length, 2);
});
test('edited paragraphs drop out without inflating their neighbours', () => {
  const r = run([view([['gone', 0, 1], ['a', 0, 1]], 40000)]);
  assert.equal(row(r, 'a').ms, 20000);
});
test('slow and fast are relative to the reader', () => {
  const r = run([view([['a', 0, 1]], 20000), view([['b', 0, 1]], 30000), view([['c', 0, 1]], 5000)]);
  assert.equal(row(r, 'a').ratio, 1);
  assert.equal(row(r, 'b').ratio, 3);
  assert.equal(row(r, 'c').ratio, 0.5);
  assert.equal(r.finished, true);
});
test('stops record where each visit ended and when they came back', () => {
  const r = run([view([['a', 0, 1]], 20000, { at: 1000 }), view([['b', 0, 1]], 9000, { at: 99000, sid: 's2' })]);
  assert.deepEqual(row(r, 'a').stops, [{ at: 21000, back: 99000 }]);
  assert.equal(row(r, 'b').stops[0].back, null);
});
test('no data is all zeros, not NaN', () => {
  const r = run([]);
  assert.equal(r.progress, 0);
  assert.equal(r.wpm, null);
  assert.equal(r.lastSeen, null);
  assert.equal(r.live, false);
});
