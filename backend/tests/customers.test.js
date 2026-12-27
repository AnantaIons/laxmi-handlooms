const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

test('customer accounts, privacy, session protection and proxy limits', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'atelier-accounts-'));
  await require('./fixtures')(temp);
  process.env.DATA_DIR = temp;
  process.env.TRUST_PROXY = 'loopback';
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const alice = {}, bob = {};
  async function request(route, method = 'GET', body, jar = {}, headers = {}) {
    const response = await fetch(base + route, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(jar.cookie ? { Cookie: jar.cookie } : {}), ...(jar.csrf ? { 'X-CSRF-Token': jar.csrf } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await response.json();
    if (response.headers.get('set-cookie')) jar.cookie = response.headers.get('set-cookie').split(';')[0];
    if (data.csrf) jar.csrf = data.csrf;
    return { status: response.status, data, cookie: response.headers.get('set-cookie') };
  }
  const password = 'a-long-test-password-123'; let recoveryCode, originalCookie;
  try {
    await t.test('registers with normalized email, hashed credentials and HttpOnly session', async () => {
      const result = await request('/api/customer/register', 'POST', { name: 'Alice', email: ' ALICE@example.com ', password }, alice);
      assert.equal(result.status, 201); assert.equal(result.data.customer.email, 'alice@example.com');
      assert.match(result.cookie, /HttpOnly/); assert.match(result.cookie, /SameSite=Lax/); assert.match(result.cookie, /Path=\/api/);
      assert.equal(result.data.customer.passwordHash, undefined); recoveryCode = result.data.recoveryCode; originalCookie = alice.cookie;
      const stored = JSON.parse(await fs.readFile(path.join(temp, 'customers.json'), 'utf8'))[0];
      assert.notEqual(stored.passwordHash, password); assert.notEqual(stored.recoveryHash, recoveryCode);
      assert.equal((await request('/api/customer/register', 'POST', { name: 'Alice', email: 'alice@example.com', password })).status, 409);
      assert.equal((await request('/api/customer/login', 'POST', { email: 'alice@example.com', password: 'wrong' })).status, 401);
      assert.equal((await request('/api/customer/register', 'POST', { name: 'Bob', email: 'bob@example.com', password }, bob)).status, 201);
    });
    await t.test('protects profile changes and cross-origin requests', async () => {
      const profile = { name: 'Alice Updated', phone: '9876543210', address: 'A full delivery address, Jaipur' };
      assert.equal((await request('/api/customer/profile', 'PUT', profile, { cookie: alice.cookie })).status, 403);
      assert.equal((await request('/api/customer/profile', 'PUT', profile, alice, { Origin: 'https://unrelated.example' })).status, 403);
      assert.equal((await request('/api/customer/profile', 'PUT', profile, alice)).status, 200);
      assert.equal((await request('/api/customer/me', 'GET', null, alice)).data.customer.phone, profile.phone);
      assert.equal((await request('/api/customer/orders')).status, 401);
      const response = await fetch(base + '/api/customer/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=alice@example.com&password=wrong' });
      assert.equal(response.status, 415);
    });
    await t.test('links only authenticated orders, rejects stale prices, isolates history', async () => {
      const order = { name: 'Alice', email: 'bob@example.com', phone: '9876543210', address: 'A full address, Jaipur', customerId: 'forged', items: [{ id: 'chanderi-1', quantity: 1, expectedUnitPrice: 1 }] };
      assert.equal((await request('/api/order-requests', 'POST', order, alice)).status, 409);
      order.items[0].expectedUnitPrice = 2499;
      assert.equal((await request('/api/order-requests', 'POST', order, alice)).status, 201);
      assert.equal((await request('/api/order-requests', 'POST', order)).status, 201);
      const history = (await request('/api/customer/orders', 'GET', null, alice)).data.orders;
      assert.equal(history.length, 1); assert.equal(history[0].email, 'alice@example.com');
      assert.equal((await request('/api/customer/orders', 'GET', null, bob)).data.orders.length, 0);
    });
    await t.test('recovery rotates code and invalidates existing sessions', async () => {
      const result = await request('/api/customer/recover', 'POST', { email: 'alice@example.com', recoveryCode, password: 'a-replacement-password-456' }, alice);
      assert.equal(result.status, 200); assert.notEqual(result.data.recoveryCode, recoveryCode);
      assert.equal((await request('/api/customer/orders', 'GET', null, { cookie: originalCookie })).status, 401);
      assert.equal((await request('/api/customer/recover', 'POST', { email: 'alice@example.com', recoveryCode, password })).status, 401);
      assert.equal((await request('/api/customer/login', 'POST', { email: 'alice@example.com', password })).status, 401);
      assert.equal((await request('/api/customer/password', 'POST', { currentPassword: 'a-replacement-password-456', password }, alice)).status, 200);
      assert.equal((await request('/api/customer/logout', 'POST', {}, alice)).status, 200);
      assert.equal((await request('/api/customer/orders', 'GET', null, alice)).status, 401);
    });
    await t.test('rate limiting separates visitors only through an explicitly trusted proxy', async () => {
      for (let i = 0; i < 10; i++) assert.equal((await request('/api/customer/login', 'POST', { email: 'nobody@example.com', password }, {}, { 'X-Forwarded-For': '203.0.113.20' })).status, 401);
      assert.equal((await request('/api/customer/login', 'POST', { email: 'nobody@example.com', password }, {}, { 'X-Forwarded-For': '203.0.113.20' })).status, 429);
      assert.equal((await request('/api/customer/login', 'POST', { email: 'nobody@example.com', password }, {}, { 'X-Forwarded-For': '203.0.113.21' })).status, 401);
      app.set('trust proxy', false);
      for (let i = 0; i < 12; i++) await request('/api/customer/login', 'POST', { email: 'nobody@example.com', password }, {}, { 'X-Forwarded-For': `203.0.113.${30 + i}` });
      assert.equal((await request('/api/customer/login', 'POST', { email: 'nobody@example.com', password }, {}, { 'X-Forwarded-For': '203.0.113.99' })).status, 429);
    });
  } finally {
    await new Promise(r => server.close(r));
    assert.ok(path.resolve(temp).startsWith(path.resolve(os.tmpdir()) + path.sep));
    await fs.rm(temp, { recursive: true, force: true });
  }
});
