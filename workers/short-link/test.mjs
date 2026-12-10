// node test.mjs  (no dependencies; fakes KV)
import assert from 'node:assert/strict';
import worker, { checkUrl } from './src/index.js';

const store = new Map();
const KV = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
const env = { LINKS: KV, DAILY_LIMIT: '3' };
const post = (body, headers = {}) => worker.fetch(new Request('https://idevapp.me/api/short-link', {
  method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4', ...headers }, body: JSON.stringify(body) }), env);

assert.equal(checkUrl('example.com/a?b=1', 'idevapp.me').url, 'https://example.com/a?b=1');
assert.equal(checkUrl('javascript:alert(1)', 'idevapp.me').err, 'invalid_url');
assert.equal(checkUrl('http://127.0.0.1/', 'idevapp.me').err, 'invalid_url');
assert.equal(checkUrl('https://idevapp.me/s/abc', 'idevapp.me').err, 'loop');
assert.equal(checkUrl('https://idevapp.me/tools/', 'idevapp.me').url, 'https://idevapp.me/tools/');

let r = await post({ url: 'https://example.com/long/path' });
assert.equal(r.status, 201);
const made = await r.json();
assert.match(made.short, /^https:\/\/idevapp\.me\/s\/[A-Za-z0-9]{6}$/);

r = await worker.fetch(new Request(made.short), env);
assert.equal(r.status, 302);
assert.equal(r.headers.get('location'), 'https://example.com/long/path');

r = await post({ url: 'https://example.com/x', code: 'my-promo' });
assert.equal(r.status, 201);
r = await post({ url: 'https://example.com/y', code: 'my-promo' });
assert.equal(r.status, 409);
r = await post({ url: 'not a url at all' });
assert.equal(r.status, 400);
r = await post({ url: 'https://example.com/z' }); // 3rd success -> hits the limit of 3 next
assert.equal(r.status, 201);
r = await post({ url: 'https://example.com/w' });
assert.equal(r.status, 429);

r = await worker.fetch(new Request('https://idevapp.me/s/nope99'), env);
assert.equal(r.status, 302);
assert.equal(r.headers.get('location'), 'https://idevapp.me/tools/short-link/?notfound=nope99');

const keyed = { ...env, CREATE_KEY: 'k1' };
r = await worker.fetch(new Request('https://idevapp.me/api/short-link', { method: 'POST', body: '{"url":"https://a.co"}' }), keyed);
assert.equal(r.status, 401);
r = await worker.fetch(new Request('https://idevapp.me/api/short-link', { method: 'POST', headers: { 'x-create-key': 'k1' }, body: '{"url":"https://a.co"}' }), keyed);
assert.equal(r.status, 201);
console.log('all short-link tests passed');
