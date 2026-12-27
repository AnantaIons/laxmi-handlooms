const crypto = require('node:crypto');
const { promisify } = require('node:util');
const express = require('express');
const store = require('./store');
const scrypt = promisify(crypto.scrypt);
const sessions = new Map();
const COOKIE = 'atelier_customer';
const TTL = 7 * 24 * 60 * 60 * 1000;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
function field(value, label, max, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw fail(`Please enter a valid ${label}.`);
  return value.trim();
}
function email(value) {
  const result = field(value, 'email address', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw fail('Please enter a valid email address.');
  return result;
}
function password(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) throw fail('Use a password with 12–128 characters.');
  return value;
}
async function hashPassword(value) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(value, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return salt + ':' + hash.toString('hex');
}
async function verify(value, stored) {
  const [salt, hex] = (stored || '00000000000000000000000000000000:' + '0'.repeat(128)).split(':');
  const hash = await scrypt(value, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return crypto.timingSafeEqual(hash, Buffer.from(hex, 'hex'));
}
function publicCustomer(c) { return { id: c.id, name: c.name, email: c.email, phone: c.phone, address: c.address }; }
function token(req) {
  return (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
}
function cookieOptions(req) {
  return { httpOnly: true, sameSite: 'lax', secure: req.secure || process.env.SITE_ORIGIN?.startsWith('https://') || false, path: '/api' };
}
function revoke(customerId) { for (const [key, session] of sessions) if (session.customerId === customerId) sessions.delete(key); }
function signIn(req, res, customer) {
  const old = token(req); if (old) sessions.delete(digest(old));
  const value = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(32).toString('hex');
  sessions.set(digest(value), { customerId: customer.id, csrf, until: Date.now() + TTL });
  res.cookie(COOKIE, value, { ...cookieOptions(req), maxAge: TTL });
  return { customer: publicCustomer(customer), csrf };
}
async function identity(req, required = false) {
  const value = token(req), session = value && sessions.get(digest(value));
  if (!session || session.until <= Date.now()) {
    if (value) sessions.delete(digest(value));
    if (required || value) throw fail('Your session has ended. Please sign in again.', 401);
    return null;
  }
  const customer = (await store.read('customers', [])).find(c => c.id === session.customerId);
  if (!customer) throw fail('Please sign in again.', 401);
  return { customer, csrf: session.csrf };
}
function checkCsrf(req, account) {
  if (account && req.get('X-CSRF-Token') !== account.csrf) throw fail('Please refresh the page and try again.', 403);
}
setInterval(() => { for (const [key, s] of sessions) if (s.until <= Date.now()) sessions.delete(key); }, 60000).unref();

function router(throttle) {
  const r = express.Router();
  r.use((req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.is('application/json')) return next(fail('JSON requests are required.', 415));
    next();
  });
  r.get('/me', wrap(async (req, res) => {
    let account;
    try { account = await identity(req); } catch (e) { if (e.status !== 401) throw e; res.clearCookie(COOKIE, cookieOptions(req)); }
    res.json(account ? { customer: publicCustomer(account.customer), csrf: account.csrf } : { customer: null, csrf: null });
  }));
  r.post('/register', wrap(async (req, res) => {
    throttle(req, 'customer-register', 5, 15);
    const b = req.body || {}, name = field(b.name, 'name', 100), address = email(b.email);
    const passwordHash = await hashPassword(password(b.password));
    const recoveryCode = crypto.randomBytes(24).toString('hex');
    const customer = { id: crypto.randomUUID(), name, email: address, phone: '', address: '', passwordHash, recoveryHash: digest(recoveryCode), createdAt: new Date().toISOString() };
    await store.update('customers', [], list => {
      if (list.some(c => c.email === address)) throw fail('An account already uses this email. Sign in or use your recovery code.', 409);
      return [...list, customer];
    });
    res.status(201).json({ ...signIn(req, res, customer), recoveryCode });
  }));
  r.post('/login', wrap(async (req, res) => {
    throttle(req, 'customer-login', 10, 15);
    const b = req.body || {}, address = email(b.email);
    if (typeof b.password !== 'string' || b.password.length > 128) throw fail('Email or password is incorrect.', 401);
    const customer = (await store.read('customers', [])).find(c => c.email === address);
    const valid = await verify(b.password, customer?.passwordHash);
    if (!customer || !valid) throw fail('Email or password is incorrect.', 401);
    const current=(await store.read('customers', [])).find(c=>c.id===customer.id);
    if(current?.passwordHash!==customer.passwordHash)throw fail('Password changed. Please sign in again.',401);
    res.json(signIn(req, res, customer));
  }));
  r.post('/recover', wrap(async (req, res) => {
    throttle(req, 'customer-recover', 5, 15);
    const b = req.body || {}, address = email(b.email), code = field(b.recoveryCode, 'recovery code', 48, 48).toLowerCase();
    password(b.password);
    const customer = (await store.read('customers', [])).find(c => c.email === address);
    if (!customer || !crypto.timingSafeEqual(Buffer.from(digest(code), 'hex'), Buffer.from(customer.recoveryHash, 'hex'))) throw fail('Email or recovery code is incorrect.', 401);
    const passwordHash = await hashPassword(b.password), recoveryCode = crypto.randomBytes(24).toString('hex');
    let updated;
    await store.update('customers', [], list => list.map(c => {
      if (c.id !== customer.id) return c;
      if (c.recoveryHash !== customer.recoveryHash) throw fail('This recovery code has already been used.', 401);
      updated = { ...c, passwordHash, recoveryHash: digest(recoveryCode) }; return updated;
    }));
    revoke(customer.id);
    res.json({ ...signIn(req, res, updated), recoveryCode });
  }));
  r.use(wrap(async (req, res, next) => { req.account = await identity(req, true); if (req.method !== 'GET') checkCsrf(req, req.account); next(); }));
  r.post('/logout', (req, res) => { sessions.delete(digest(token(req))); res.clearCookie(COOKIE, cookieOptions(req)); res.json({ ok: true }); });
  r.put('/profile', wrap(async (req, res) => {
    const b = req.body || {}, profile = { name: field(b.name, 'name', 100), phone: field(b.phone || '', 'phone number', 30, 0), address: field(b.address || '', 'delivery address', 1000, 0) };
    let updated;
    await store.update('customers', [], list => list.map(c => { if (c.id !== req.account.customer.id) return c; updated = { ...c, ...profile }; return updated; }));
    res.json({ customer: publicCustomer(updated) });
  }));
  r.get('/orders', wrap(async (req, res) => {
    const orders = (await store.read('orders', [])).filter(o => o.customerId === req.account.customer.id).reverse();
    res.json({ orders });
  }));
  r.post('/password', wrap(async (req, res) => {
    throttle(req, 'customer-password', 5, 15);
    const b = req.body || {}, customer = req.account.customer;
    if (typeof b.currentPassword !== 'string' || b.currentPassword.length > 128 || !await verify(b.currentPassword, customer.passwordHash)) throw fail('Current password is incorrect.', 401);
    const passwordHash = await hashPassword(password(b.password));
    const recoveryCode = crypto.randomBytes(24).toString('hex');
    let updated;
    await store.update('customers', [], list => list.map(c => { if (c.id !== customer.id) return c; if (c.passwordHash !== customer.passwordHash) throw fail('Password changed. Please sign in again.', 401); updated = { ...c, passwordHash, recoveryHash: digest(recoveryCode) }; return updated; }));
    revoke(customer.id);
    res.json({ ...signIn(req, res, updated), recoveryCode });
  }));
  return r;
}
module.exports = { router, identity, checkCsrf };
