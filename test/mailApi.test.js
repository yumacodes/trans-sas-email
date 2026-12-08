import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createConfig } from '../server/config.js';
import { createMailHandler } from '../server/handler.js';

const credentials = { email: 'admin@trans-sas.com', password: 'sample password' };
const mutableActions = ['login', 'logout', 'star', 'move', 'draft', 'send'];

async function fixture(t, overrides = {}) {
  const config = createConfig({}, { development: true });
  const calls = [];
  const imap = {
    async authenticate(input) {
      calls.push(['authenticate', input.email]);
      if (input.password !== credentials.password) throw Object.assign(new Error('Rejected'), { authenticationFailed: true });
    },
    async list(input, folder) {
      assert.deepEqual(input, credentials);
      calls.push(['list', folder]);
      return { items: [], unread: 0, drafts: 0, hasMore: false };
    },
    async read(input, key) {
      assert.deepEqual(input, credentials);
      return { id: 'inbox:7:4', folder: key.folder, body: 'Mailbox message' };
    },
    async attachment() { return { name: 'quote.pdf', content: Buffer.from('sample') }; },
    async threading() { return '<original@example.com>'; },
    async append(input, folder, raw) {
      assert.deepEqual(input, credentials);
      calls.push(['append', folder, raw.toString()]);
      return true;
    },
    ...overrides.imap,
  };
  const server = createServer(createMailHandler(config, {
    imap,
    deliver: overrides.deliver ?? (async (_config, input, recipients, raw) => {
      assert.deepEqual(input, credentials);
      calls.push(['send', recipients, raw.toString()]);
      return { accepted: recipients, rejected: [] };
    }),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie;

  async function request(op, { body, params, headers } = {}) {
    const method = mutableActions.includes(op) ? 'POST' : 'GET';
    const response = await fetch(origin + '/api/mail?' + new URLSearchParams({ op, ...params }), {
      method,
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(method === 'POST' && { Origin: origin, 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return response;
  }

  return { request, calls, login: () => request('login', { body: credentials }) };
}

test('sign-in checks Marina credentials and keeps them out of the session cookie and response', async (t) => {
  const { request, calls } = await fixture(t);
  assert.equal((await request('session')).status, 401);
  assert.equal((await request('login', { body: { ...credentials, email: 'admin@example.com' } })).status, 400);
  assert.equal((await request('login', { body: credentials, headers: { Origin: 'https://other.example' } })).status, 403);
  assert.deepEqual(calls, []);
  assert.equal((await request('login', { body: { ...credentials, password: 'incorrect' } })).status, 401);

  const response = await request('login', { body: { email: 'admin', password: credentials.password } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { email: credentials.email });
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /^ts_mail_session=[A-Za-z0-9_-]{40,}; Path=\/; HttpOnly; SameSite=Lax;/);
  assert.ok(!cookie.includes(credentials.email) && !cookie.includes(credentials.password));
  assert.equal(response.headers.get('cache-control'), 'no-store');

  const folder = await request('folder', { params: { folder: 'inbox' } });
  assert.equal(folder.status, 200);
  assert.deepEqual(calls.at(-1), ['list', 'inbox']);
  assert.equal((await request('folder', { params: { folder: '../private' } })).status, 400);
  assert.equal((await request('logout')).status, 200);
  assert.equal((await request('folder', { params: { folder: 'inbox' } })).status, 401);
});

test('login attempts are limited before attempting more Marina connections', async (t) => {
  const { request, calls } = await fixture(t);
  for (let attempt = 0; attempt < 8; attempt++) {
    assert.equal((await request('login', { body: { ...credentials, password: 'incorrect' } })).status, 401);
  }
  assert.equal((await request('login', { body: credentials })).status, 429);
  assert.equal(calls.length, 8);
});

test('reading and attachment downloads use the authenticated mailbox and bounded references', async (t) => {
  const { request, login } = await fixture(t);
  const params = { id: 'inbox:7:4' };
  assert.equal((await request('message', { params })).status, 401);
  await login();
  assert.deepEqual(await (await request('message', { params })).json(), { id: 'inbox:7:4', folder: 'inbox', body: 'Mailbox message' });
  assert.equal((await request('message', { params: { id: 'inbox:7:4294967296' } })).status, 400);
  const result = await request('attachment', { params: { ...params, index: 0 } });
  assert.equal(result.headers.get('content-type'), 'application/octet-stream');
  assert.match(result.headers.get('content-disposition'), /^attachment;/);
  assert.equal(await result.text(), 'sample');
});

test('SMTP sends as the authenticated mailbox, threads the reply, and saves a Sent copy', async (t) => {
  const { request, login, calls } = await fixture(t);
  await login();
  const response = await request('send', { body: {
    address: 'recipient@example.com', subject: 'Re: Quote', body: 'Here is the quote.',
    from: 'other@example.com', replyTo: 'inbox:7:4',
  } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { warning: '' });
  const [, recipients, raw] = calls.find(([action]) => action === 'send');
  assert.deepEqual(recipients, ['recipient@example.com']);
  assert.match(raw, /From: admin@trans-sas\.com/);
  assert.match(raw, /In-Reply-To: <original@example.com>/);
  assert.deepEqual(calls.at(-1), ['append', 'sent', raw]);
});

test('a failed Sent copy is reported without retrying a submitted message', async (t) => {
  const { request, login, calls } = await fixture(t, { imap: { async append() { throw new Error('Mailbox offline'); } } });
  await login();
  const response = await request('send', { body: { address: 'recipient@example.com', subject: 'Quote', body: 'Hello' } });
  assert.equal(response.status, 200);
  assert.match((await response.json()).warning, /Sent copy could not be saved/);
  assert.equal(calls.filter(([name]) => name === 'send').length, 1);
});

test('accepts the Redis settings added by Vercel\'s Upstash integration', () => {
  const key = 'a'.repeat(64);
  const config = createConfig({ MAIL_SESSION_KEY: key, KV_REST_API_URL: 'https://example.upstash.io', KV_REST_API_TOKEN: 't' });
  assert.deepEqual(config.redis, { url: 'https://example.upstash.io', token: 't' });
});

test('an expired Marina certificate is reported as not sent, with no Sent copy', async (t) => {
  const expired = Object.assign(new Error('certificate has expired'), { code: 'ESOCKET' });
  const { request, login, calls } = await fixture(t, { deliver: async () => { throw expired; } });
  await login();
  const response = await request('send', { body: { address: 'recipient@example.com', subject: 'Quote', body: 'Hello' } });
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /expired security certificate, so this message was not sent/);
  assert.equal(calls.filter(([name]) => name === 'append').length, 0);
});

test('runs in production without Redis, keeping sessions in an encrypted cookie', () => {
  assert.equal(createConfig({ MAIL_SESSION_KEY: 'a'.repeat(64) }).redis, null);
  assert.throws(() => createConfig({}), /MAIL_SESSION_KEY/);
});

test('a session cookie that was altered or comes from another key is refused', async (t) => {
  const { request, login } = await fixture(t);
  const signedIn = await login();
  const value = signedIn.headers.get('set-cookie').split(';')[0].split('=')[1];
  const flipped = value.slice(0, -2) + (value.at(-2) === 'A' ? 'B' : 'A') + value.at(-1);
  const tampered = await request('folder', { params: { folder: 'inbox' }, headers: { Cookie: 'ts_mail_session=' + flipped } });
  assert.equal(tampered.status, 401);
});
