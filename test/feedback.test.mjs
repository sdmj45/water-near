import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_LIMIT, handleFeedback } from '../src/feedback.js';

function fakeDb() {
  const rows = [];
  const db = {
    rows,
    prepare(sql) {
      let args = [];
      const q = {
        bind: (...a) => ((args = a), q),
        run: async () => {
          if (sql.startsWith('INSERT')) {
            if (!rows.some((r) => r[0] === args[0] && r[1] === args[1] && r[2] === args[2])) rows.push(args);
          }
        },
        first: async () => ({ n: rows.filter((r) => r[2] === args[0]).length }),
      };
      return q;
    },
  };
  return db;
}
const req = (body, init = {}) =>
  new Request('https://x.test/api/feedback', { method: 'POST', headers: { 'cf-connecting-ip': '1.2.3.4', ...init.headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('accepts a valid report and stores no raw ip', async () => {
  const env = { DB: fakeDb() };
  const r = await handleFeedback(req({ pointId: 'edp:450024987', kind: 'OUT_OF_ORDER' }), env);
  assert.equal(r.status, 200);
  assert.equal(env.DB.rows.length, 1);
  assert.ok(!JSON.stringify(env.DB.rows).includes('1.2.3.4'));
});
test('same voter/point/kind twice stores once', async () => {
  const env = { DB: fakeDb() };
  for (let i = 0; i < 2; i++) await handleFeedback(req({ pointId: 'osm:node/1', kind: 'GONE' }), env);
  assert.equal(env.DB.rows.length, 1);
});
test('rejects unknown kind, bad point id, free-text payloads, wrong method, foreign origin', async () => {
  const env = { DB: fakeDb() };
  assert.equal((await handleFeedback(req({ pointId: 'edp:1', kind: 'HELLO' }), env)).status, 400);
  assert.equal((await handleFeedback(req({ pointId: '<script>', kind: 'GONE' }), env)).status, 400);
  assert.equal((await handleFeedback(req('x'.repeat(600)), env)).status, 413);
  assert.equal((await handleFeedback(new Request('https://x.test/api/feedback'), env)).status, 405);
  assert.equal((await handleFeedback(req({ pointId: 'edp:1', kind: 'GONE' }, { headers: { origin: 'https://evil.test' } }), env)).status, 403);
  assert.equal(env.DB.rows.length, 0);
});
test('rate limit per voter per day', async () => {
  const env = { DB: fakeDb() };
  let last;
  for (let i = 0; i <= DAILY_LIMIT; i++) last = await handleFeedback(req({ pointId: `edp:${i}`, kind: 'GONE' }), env);
  assert.equal(last.status, 429);
});
test('503 when D1 binding is missing', async () => {
  assert.equal((await handleFeedback(req({ pointId: 'edp:1', kind: 'GONE' }), {})).status, 503);
});
