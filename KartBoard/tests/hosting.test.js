const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { HOSTED_BASE_PATH, LEGACY_BASE_PATH, ADMIN_BASE_PATH } = require('../src/http/constants');
const { createKartBoardApp } = require('../src/application/create-app');
const { createDefaultState } = require('../src/domain/state');
const { controllerUser, mutationHeaders } = require('./helpers');

class MemoryRepository {
  constructor() { this.state = createDefaultState(100); }
  load() { return this.state; }
  save(state) { this.state = structuredClone(state); }
}

class MemoryStorage {
  constructor() { this.map = new Map(); }
  async get(key) { return this.map.has(key) ? structuredClone(this.map.get(key)) : undefined; }
  async put(key, value) { this.map.set(key, structuredClone(value)); }
}

test('base path routes the hosted API and rejects the unprefixed API', async () => {
  const user = await controllerUser();
  const app = createKartBoardApp({
    basePath: HOSTED_BASE_PATH,
    publicDir: path.join(__dirname, '..', 'public'),
    repository: new MemoryRepository(),
    now: () => 1_000,
    users: [user],
    sessionSecret: 'test-secret',
    logger: { error() {} }
  });
  const board = await app.handle(new Request(`https://designacle.au${HOSTED_BASE_PATH}/board.html`));
  assert.equal(board.status, 200);
  assert.match(await board.text(), /Live Practice/);
  const outside = await app.handle(new Request('https://designacle.au/api/state'));
  assert.equal(outside.status, 404);
  const state = await app.handle(new Request(`https://designacle.au${HOSTED_BASE_PATH}/api/state`));
  assert.equal(state.status, 200);
  const root = await app.handle(new Request(`https://designacle.au${HOSTED_BASE_PATH}`));
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), `${HOSTED_BASE_PATH}/control.html`);
  const traversal = await app.handle(new Request(`https://designacle.au${HOSTED_BASE_PATH}/%2e%2e/package.json`));
  assert.equal(traversal.status, 404);
});

test('browser files use document-relative URLs', () => {
  const files = ['public/board.html', 'public/control.html', 'public/help.html', 'public/admin.html', 'public/index.html', 'public/board.js', 'public/control.js', 'public/admin.js', 'public/js/api.js'];
  for (const file of files) {
    const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.doesNotMatch(text, /(?:src|href)=["']\//, file);
    assert.doesNotMatch(text, /(?:fetch|EventSource|window\.open)\(\s*['"]\//, file);
  }
});

test('worker serves the public board and keeps mutations behind the room', async () => {
  await import('../scripts/embed-assets.mjs');
  const user = await controllerUser();
  const storage = new MemoryStorage();
  const { default: worker, KartBoardRoom } = await import('../worker/index.mjs');
  const env = {
    KARTBOARD_USERS: JSON.stringify({ users: [user] }),
    KARTBOARD_SESSION_SECRET: 'test-secret',
    KARTBOARD: {
      idFromName: () => 'practice-day',
      get: () => ({ fetch: request => room.fetch(request) })
    }
  };
  const room = new KartBoardRoom({ storage, blockConcurrencyWhile: fn => fn() }, env);
  const board = await worker.fetch(new Request(`https://designacle.au${HOSTED_BASE_PATH}/board.html`), env);
  assert.equal(board.status, 200);
  assert.match(await board.text(), /Live Practice/);
  const control = await worker.fetch(new Request(`https://designacle.au${HOSTED_BASE_PATH}/control.html`), env);
  assert.equal(control.status, 200);
  const state = await worker.fetch(new Request(`https://designacle.au${HOSTED_BASE_PATH}/api/state`), env);
  assert.equal(state.status, 200);
  const denied = await worker.fetch(new Request(`https://designacle.au${HOSTED_BASE_PATH}/api/action`, {
    method: 'POST',
    headers: mutationHeaders(`https://designacle.au${HOSTED_BASE_PATH}/api/action`),
    body: JSON.stringify({ action: 'start', expectedRevision: 0 })
  }), env);
  assert.equal(denied.status, 401);
  const login = await worker.fetch(new Request(`https://designacle.au${HOSTED_BASE_PATH}/api/login`, {
    method: 'POST',
    headers: mutationHeaders(`https://designacle.au${HOSTED_BASE_PATH}/api/login`),
    body: JSON.stringify({ name: 'KAC', pin: '2468' })
  }), env);
  assert.equal(login.status, 200);
  const setCookie = login.headers.getSetCookie()[0];
  assert.match(setCookie, /; Path=\/happykarts\/kartboard;/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  assert.match(setCookie, /Secure/);
  const cookie = setCookie.split(';')[0];
  const changed = await worker.fetch(new Request(`https://designacle.au${HOSTED_BASE_PATH}/api/action`, {
    method: 'POST',
    headers: mutationHeaders(`https://designacle.au${HOSTED_BASE_PATH}/api/action`, cookie),
    body: JSON.stringify({ action: 'notice', payload: { notice: 'Hosted' }, expectedRevision: 0 })
  }), env);
  assert.equal(changed.status, 200);
  assert.equal((await changed.json()).updatedBy, 'KAC');
  const saved = await storage.get('state');
  assert.equal(saved.notice, 'Hosted');
  assert.equal((await worker.fetch(new Request('https://designacle.au/api/state'), env)).status, 404);
});

test('hosted paths live under /happykarts/kartboard', () => {
  assert.equal(HOSTED_BASE_PATH, '/happykarts/kartboard');
  assert.equal(LEGACY_BASE_PATH, '/auth/apps/kartboard');
  assert.equal(ADMIN_BASE_PATH, '/auth/apps/kartboard-admin');
});

test('worker routes /happykarts, the board root, and the old /auth/apps/kartboard prefix', async () => {
  await import('../scripts/embed-assets.mjs');
  const { default: worker } = await import('../worker/index.mjs');
  const env = {};
  const get = (pathname, init) => worker.fetch(new Request(`https://designacle.au${pathname}`, init), env);
  for (const pathname of ['/happykarts', '/happykarts/']) {
    const response = await get(pathname);
    assert.equal(response.status, 302, pathname);
    assert.equal(response.headers.get('location'), '/happykarts/kartboard/board.html', pathname);
  }
  for (const pathname of ['/happykarts/kartboard', '/happykarts/kartboard/']) {
    const response = await get(pathname);
    assert.equal(response.status, 302, pathname);
    assert.equal(response.headers.get('location'), '/happykarts/kartboard/board.html', pathname);
  }
  for (const pathname of ['/happykarts/other', '/happykarts/other/board.html', '/happykarts/kartboardx', '/happykarts/KartBoard/board.html', '/happykarts/kartboard/missing.html']) {
    assert.equal((await get(pathname)).status, 404, pathname);
  }
  const help = await get('/happykarts/kartboard/help.html');
  assert.equal(help.status, 200);
  const legacyBoard = await get('/auth/apps/kartboard/board.html?x=1');
  assert.equal(legacyBoard.status, 301);
  assert.equal(legacyBoard.headers.get('location'), '/happykarts/kartboard/board.html?x=1');
  const legacyRoot = await get('/auth/apps/kartboard');
  assert.equal(legacyRoot.status, 301);
  assert.equal(legacyRoot.headers.get('location'), '/happykarts/kartboard/');
  const legacyApi = await get('/auth/apps/kartboard/api/state');
  assert.equal(legacyApi.status, 301);
  assert.equal(legacyApi.headers.get('location'), '/happykarts/kartboard/api/state');
  const legacyPost = await get('/auth/apps/kartboard/api/action', { method: 'POST', body: '{}' });
  assert.equal(legacyPost.status, 301);
  const legacyAdmin = await get('/auth/apps/kartboard/admin.html');
  assert.equal(legacyAdmin.status, 302);
  assert.equal(legacyAdmin.headers.get('location'), `${ADMIN_BASE_PATH}/admin.html`);
  assert.equal((await get('/auth/apps/kartboard/%2e%2e/package.json')).status, 404);
  const admin = await get(`${ADMIN_BASE_PATH}/admin.html`, { headers: { accept: 'text/html' } });
  assert.equal(admin.status, 401);
  assert.equal((await get('/auth/apps/kartboardx')).status, 404);
});
