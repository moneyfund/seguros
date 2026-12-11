import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCustomerHttpServer } from './http-api.mjs';
import { OperationError } from './customer-service.mjs';
import { readConfig } from './runtime.mjs';

async function withServer(options, fn) {
  const server = createCustomerHttpServer(options);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await fn('http://127.0.0.1:' + server.address().port); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const auth = { Authorization: 'Bearer test-token' };
const json = { ...auth, 'Content-Type': 'application/json' };
test('default is disabled, no credentials or service required', async () => {
  assert.equal(readConfig({}).mode, 'disabled');
  assert.throws(() => readConfig({ ACOS_SQL_MODE: 'read-only' }), /MISSING_/);
  assert.throws(() => readConfig({ ACOS_SQL_MODE: 'bad' }), /INVALID/);
  assert.throws(() => readConfig({ ACOS_SQL_ORIGINS: 'http://example.com' }), /INVALID/);
  await withServer({}, async url => {
    for (const path of ['/health', '/healthz']) {
      const response = await fetch(url + path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await response.json(), { status: 'ok', mode: 'disabled' });
    }
    assert.equal((await fetch(url + '/v1/customers')).status, 503);
  });
});
test('read-only mode, no credentials, origin and page validation', async () => {
  let calls = 0;
  const service = { list: async (token, page) => { calls++; assert.equal(token, 'test-token'); return page; } };
  await withServer({ service, mode: 'read-only', allowedOrigins: ['https://admin.acosseguros.com'] }, async url => {
    const health = await fetch(url + '/health');
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok', mode: 'read-only' });
    const path = url + '/v1/customers';
    assert.equal((await fetch(path)).status, 401);
    assert.equal((await fetch(path, { method: 'POST', headers: json, body: '{}' })).status, 403);
    assert.equal((await fetch(path, { headers: { ...auth, Origin: 'https://evil.test' } })).status, 403);
    assert.equal((await fetch(path + '?limit=3&limit=4', { headers: auth })).status, 400);
    const preflight = await fetch(path, { method: 'OPTIONS', headers: { Origin: 'https://admin.acosseguros.com' } });
    assert.equal(preflight.status, 204);
    const res = await fetch(path + '?limit=3', { headers: { ...auth, Origin: 'https://admin.acosseguros.com' } });
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://admin.acosseguros.com');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { limit: 3, after: null });
    assert.equal(calls, 1);
  });
});
test('creation, validation and sanitized errors', async () => {
  let calls = 0, logs = 0;
  const service = {
    list: async () => { throw new Error('database secret'); },
    create: async (_token, body) => {
      calls++;
      if (body.deny) throw new OperationError('ACCESS_DENIED');
      return { created: calls === 1, customer: body };
    },
  };
  await withServer({ service, mode: 'read-write', logger: { error: msg => { assert.equal(msg, 'SQL_REQUEST_FAILED'); logs++; } } }, async url => {
    const path = url + '/v1/customers';
    const post = body => fetch(path, { method: 'POST', headers: json, body });
    assert.equal((await post('{')).status, 400);
    assert.equal((await post(JSON.stringify({ name: 'x'.repeat(17000) }))).status, 400);
    assert.equal((await post('{}')).status, 201);
    assert.equal((await post('{}')).status, 200);
    assert.equal((await post('{"deny":true}')).status, 403);
    const res = await fetch(path, { headers: auth });
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'INTERNAL_ERROR' });
    assert.equal(logs, 1);
  });
});
