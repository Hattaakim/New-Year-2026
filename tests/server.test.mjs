import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { encodeDocument, decodeDocument } from '../server/obfuscation.js';
import { appendWish, loadDocument, resetWishes } from '../server/github.js';
import {
  adminDeleteWishesHandler, adminResetHandler, adminSettingsHandler, adminVerifyHandler, quotesHandler,
} from '../server/http.js';
import { resetRateLimitStore } from '../server/rateLimit.js';

const KEY = 'kunci-uji-server';
const VOUCHER = '58SYA_Gi-gUoGYGqpMd+_=qq';

const CONFIG = {
  token: 'test-token',
  repo: 'owner/repo',
  branch: 'main',
  dataPath: 'data/wishes.obf',
  key: KEY,
  apiUrl: 'https://api.github.test',
};

function jsonRes(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(data),
  };
}

function mockGitHub({ initialWishes = [], initialSettings = null, failCommits = 0 } = {}) {
  const store = new Map();
  let shaCounter = 0;
  let pendingConflicts = failCommits;
  const commits = [];

  if (initialWishes) {
    const doc = { version: 1, updatedAt: '2026-12-31T00:00:00.000Z', wishes: initialWishes };
    if (initialSettings) doc.settings = initialSettings;
    store.set(CONFIG.dataPath, { text: encodeDocument(doc, KEY), sha: 'sha-0' });
  }

  const calls = [];
  async function fetchMock(url, options = {}) {
    calls.push({ url, method: options.method || 'GET' });
    const path = decodeURIComponent(new URL(url).pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ''));
    if (!options.method || options.method === 'GET') {
      const file = store.get(path);
      if (!file) return jsonRes(404, { message: 'Not Found' });
      return jsonRes(200, { content: Buffer.from(file.text, 'utf8').toString('base64'), sha: file.sha, path });
    }
    if (options.method === 'PUT') {
      if (pendingConflicts > 0) {
        pendingConflicts -= 1;
        return jsonRes(409, { message: 'is at abc but expected def' });
      }
      const body = JSON.parse(options.body);
      const text = Buffer.from(body.content, 'base64').toString('utf8');
      const newSha = `sha-${++shaCounter}`;
      store.set(path, { text, sha: newSha });
      commits.push({ path, message: body.message });
      return jsonRes(200, { content: { sha: newSha }, commit: { sha: `commit-${shaCounter}` } });
    }
    return jsonRes(405, { message: 'Method Not Allowed' });
  }
  return { fetchMock, store, commits, calls };
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(chunk) { this.body = chunk ? String(chunk) : ''; },
    json() { return JSON.parse(this.body || '{}'); },
  };
}

function withEnv(fn) {
  return async () => {
    const prev = {};
    const next = {
      GITHUB_TOKEN: 'test-token',
      GITHUB_REPO: 'owner/repo',
      GITHUB_BRANCH: 'main',
      GITHUB_DATA_PATH: 'data/wishes.obf',
      DATA_XOR_KEY: KEY,
      ADMIN_VOUCHER_SHA256: createHash('sha256').update(VOUCHER).digest('hex'),
      GITHUB_API_URL: 'https://api.github.test',
    };
    for (const [k, v] of Object.entries(next)) { prev[k] = process.env[k]; process.env[k] = v; }
    try { await fn(); } finally {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k]; else process.env[k] = v;
      }
    }
  };
}

const sampleWish = (i = 0) => ({
  id: `00000000-0000-4000-8000-00000000000${i}`,
  alias: `Tamu ${i}`,
  quote: `Harapan hangat nomor ${i} untuk tahun baru.`,
  countryCode: 'ID',
  countryName: 'Indonesia',
  createdAt: '2026-12-31T12:00:00.000Z',
});

test('loadDocument membaca dokumen terobfuskasi', withEnv(async () => {
  const { fetchMock } = mockGitHub({ initialWishes: [sampleWish(1)] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const { doc, sha } = await loadDocument(CONFIG);
    assert.equal(doc.wishes.length, 1);
    assert.equal(doc.wishes[0].id, sampleWish(1).id);
    assert.equal(sha, 'sha-0');
  } finally { globalThis.fetch = prevFetch; }
}));

test('appendWish mengulang otomatis saat commit bentrok (409)', withEnv(async () => {
  const { fetchMock, store } = mockGitHub({ initialWishes: [sampleWish(1)], failCommits: 2 });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const result = await appendWish(sampleWish(2), CONFIG);
    assert.equal(result.attempts, 3);
    assert.equal(result.doc.wishes.length, 2);
    const saved = decodeDocument(store.get(CONFIG.dataPath).text, KEY);
    assert.equal(saved.wishes[0].id, sampleWish(2).id);
  } finally { globalThis.fetch = prevFetch; }
}));

test('resetWishes membuat backup sebelum mengosongkan dokumen', withEnv(async () => {
  const { fetchMock, store, commits } = mockGitHub({ initialWishes: [sampleWish(1), sampleWish(2)] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const result = await resetWishes(CONFIG);
    assert.equal(result.backup.wishes.length, 2);
    assert.ok(result.backupFile && result.backupFile.startsWith('data/backups/wishes-backup-'));
    const backup = decodeDocument(store.get(result.backupFile).text, KEY);
    assert.equal(backup.wishes.length, 2);
    const live = decodeDocument(store.get(CONFIG.dataPath).text, KEY);
    assert.equal(live.wishes.length, 0);
    assert.ok(commits.some((c) => /backup/.test(c.message)));
    assert.ok(commits.some((c) => /reset/.test(c.message)));
  } finally { globalThis.fetch = prevFetch; }
}));

test('adminResetHandler menolak voucher salah (401) tanpa menyentuh GitHub', withEnv(async () => {
  const { fetchMock, calls } = mockGitHub({ initialWishes: [sampleWish(1)] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const res = makeRes();
    await adminResetHandler({
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.10', 'x-admin-voucher': 'voucher-salah-sekali-123' },
      body: '{}',
      socket: {},
    }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error, 'invalid_voucher');
    assert.equal(calls.length, 0);
  } finally { globalThis.fetch = prevFetch; }
}));

test('adminResetHandler dengan voucher benar mengembalikan backup & mengosongkan data', withEnv(async () => {
  const { fetchMock, store } = mockGitHub({ initialWishes: [sampleWish(1)] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const res = makeRes();
    await adminResetHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.11' },
      body: '{}',
      socket: {},
    }, res);
    assert.equal(res.statusCode, 200);
    const data = res.json();
    assert.equal(data.ok, true);
    assert.equal(data.backup.count, 1);
    assert.ok(data.backupFile);
    assert.equal(decodeDocument(store.get(CONFIG.dataPath).text, KEY).wishes.length, 0);
  } finally { globalThis.fetch = prevFetch; }
}));

test('POST /api/quotes menolak harapan tidak valid dan menerima yang valid', withEnv(async () => {
  resetRateLimitStore();
  const { fetchMock, store } = mockGitHub({ initialWishes: [] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const badRes = makeRes();
    await quotesHandler({
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.20' },
      body: JSON.stringify({ alias: 'Uji', quote: 'dasar b4ngs4t', countryCode: 'ID' }),
      socket: {},
    }, badRes);
    assert.equal(badRes.statusCode, 422);
    assert.equal(badRes.json().error, 'validation_failed');

    const okRes = makeRes();
    await quotesHandler({
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.21' },
      body: JSON.stringify({ alias: 'Uji', quote: 'Semoga tahun baru penuh keberanian!', countryCode: 'id' }),
      socket: {},
    }, okRes);
    assert.equal(okRes.statusCode, 201);
    const created = okRes.json();
    assert.equal(created.wish.countryCode, 'ID');
    assert.equal(created.meta.source, 'github');
    const saved = decodeDocument(store.get(CONFIG.dataPath).text, KEY);
    assert.equal(saved.wishes.length, 1);
    assert.equal(saved.wishes[0].quote, 'Semoga tahun baru penuh keberanian!');

    // Permintaan kedua dari IP yang sama langsung kena cooldown.
    const spamRes = makeRes();
    await quotesHandler({
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.21' },
      body: JSON.stringify({ alias: 'Uji', quote: 'Satu lagi harapan hangat.', countryCode: 'ID' }),
      socket: {},
    }, spamRes);
    assert.equal(spamRes.statusCode, 429);
    assert.equal(spamRes.json().error, 'cooldown_active');

    const getRes = makeRes();
    await quotesHandler({ method: 'GET', headers: {}, socket: {} }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.json().wishes.length, 1);
  } finally { globalThis.fetch = prevFetch; }
}));

test('adminVerifyHandler memverifikasi voucher tanpa mengubah data', withEnv(async () => {
  const { fetchMock, calls } = mockGitHub({ initialWishes: [] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const okRes = makeRes();
    await adminVerifyHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.30' },
      body: '{}',
      socket: {},
    }, okRes);
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.json().ok, true);

    const badRes = makeRes();
    await adminVerifyHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': 'salah', 'x-forwarded-for': '203.0.113.31' },
      body: '{}',
      socket: {},
    }, badRes);
    assert.equal(badRes.statusCode, 401);
    assert.equal(badRes.json().error, 'invalid_voucher');
    assert.equal(calls.length, 0);
  } finally { globalThis.fetch = prevFetch; }
}));

test('adminSettingsHandler mengubah sakelar global dan server menolak harapan baru saat nonaktif', withEnv(async () => {
  resetRateLimitStore();
  const { fetchMock, store } = mockGitHub({ initialWishes: [sampleWish(1)] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const disabledRes = makeRes();
    await adminSettingsHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.32' },
      body: JSON.stringify({ writing: { enabled: false, schedule: null } }),
      socket: {},
    }, disabledRes);
    assert.equal(disabledRes.statusCode, 200);
    assert.equal(disabledRes.json().settings.writing.effective.enabled, false);
    const saved = decodeDocument(store.get(CONFIG.dataPath).text, KEY);
    assert.equal(saved.settings.writing.enabled, false);

    const getRes = makeRes();
    await quotesHandler({ method: 'GET', headers: {}, socket: {} }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.json().settings.writing.enabled, false);

    const rejectedRes = makeRes();
    await quotesHandler({
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.33' },
      body: JSON.stringify({ alias: 'Uji', quote: 'Harapan yang ditolak saat dinonaktifkan.', countryCode: 'ID' }),
      socket: {},
    }, rejectedRes);
    assert.equal(rejectedRes.statusCode, 403);
    assert.equal(rejectedRes.json().error, 'writing_disabled');
    assert.equal(rejectedRes.json().writingDisabled, true);
    assert.equal(decodeDocument(store.get(CONFIG.dataPath).text, KEY).wishes.length, 1);

    const futureAt = new Date(Date.now() + 60 * 60_000).toISOString();
    const scheduleRes = makeRes();
    await adminSettingsHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.34' },
      body: JSON.stringify({ writing: { enabled: true, schedule: { at: futureAt, enabled: false } } }),
      socket: {},
    }, scheduleRes);
    assert.equal(scheduleRes.statusCode, 200);
    const scheduleData = scheduleRes.json();
    assert.equal(scheduleData.settings.writing.effective.enabled, true);
    assert.equal(scheduleData.settings.writing.effective.nextChangeAt, futureAt);
    assert.equal(scheduleData.settings.writing.schedule.enabled, false);
  } finally { globalThis.fetch = prevFetch; }
}));

test('adminSettingsHandler menolak voucher salah, payload salah, dan jadwal lampau', withEnv(async () => {
  const { fetchMock, calls } = mockGitHub({ initialWishes: [] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const authRes = makeRes();
    await adminSettingsHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': 'voucher-salah', 'x-forwarded-for': '203.0.113.35' },
      body: JSON.stringify({ writing: { enabled: false, schedule: null } }),
      socket: {},
    }, authRes);
    assert.equal(authRes.statusCode, 401);

    const validationRes = makeRes();
    await adminSettingsHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.36' },
      body: JSON.stringify({
        writing: { enabled: true, schedule: { at: new Date(Date.now() - 1000).toISOString(), enabled: false } },
      }),
      socket: {},
    }, validationRes);
    assert.equal(validationRes.statusCode, 422);
    assert.equal(validationRes.json().error, 'validation_failed');
    assert.equal(calls.length, 0);
  } finally { globalThis.fetch = prevFetch; }
}));

test('adminDeleteWishesHandler menghapus satu dan banyak harapan sekaligus', withEnv(async () => {
  const initial = [sampleWish(1), sampleWish(2), sampleWish(3), sampleWish(4)];
  const { fetchMock, store } = mockGitHub({ initialWishes: initial });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const singleRes = makeRes();
    await adminDeleteWishesHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.37' },
      body: JSON.stringify({ ids: [sampleWish(2).id] }),
      socket: {},
    }, singleRes);
    assert.equal(singleRes.statusCode, 200);
    assert.equal(singleRes.json().deletedCount, 1);
    assert.equal(singleRes.json().remaining, 3);

    const bulkRes = makeRes();
    await adminDeleteWishesHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.38' },
      body: JSON.stringify({ ids: [sampleWish(1).id, sampleWish(3).id, sampleWish(1).id, 'tidak-ada'] }),
      socket: {},
    }, bulkRes);
    assert.equal(bulkRes.statusCode, 200);
    assert.equal(bulkRes.json().deletedCount, 2);
    assert.equal(bulkRes.json().remaining, 1);
    assert.deepEqual(
      bulkRes.json().deletedIds.sort(),
      [sampleWish(1).id, sampleWish(3).id].sort(),
    );
    const remaining = decodeDocument(store.get(CONFIG.dataPath).text, KEY).wishes;
    assert.deepEqual(remaining.map((wish) => wish.id), [sampleWish(4).id]);

    const badRes = makeRes();
    await adminDeleteWishesHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.39' },
      body: JSON.stringify({ ids: [] }),
      socket: {},
    }, badRes);
    assert.equal(badRes.statusCode, 422);
  } finally { globalThis.fetch = prevFetch; }
}));

test('jadwal Tulis Harapan yang sudah lewat berlaku tanpa cron dan menolak POST', withEnv(async () => {
  resetRateLimitStore();
  const pastAt = new Date(Date.now() - 60_000).toISOString();
  const { fetchMock, store } = mockGitHub({
    initialWishes: [sampleWish(1)],
    initialSettings: {
      writing: { enabled: true, schedule: { at: pastAt, enabled: false } },
    },
  });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const getRes = makeRes();
    await quotesHandler({ method: 'GET', headers: {}, socket: {} }, getRes);
    assert.equal(getRes.statusCode, 200);
    const settings = getRes.json().settings.writing;
    assert.equal(settings.enabled, true);
    assert.equal(settings.effective.enabled, false);
    assert.equal(settings.effective.source, 'schedule');
    assert.equal(settings.effective.scheduleApplied, true);

    const postRes = makeRes();
    await quotesHandler({
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.42' },
      body: JSON.stringify({ alias: 'Uji', quote: 'Harapan yang harus ditolak oleh jadwal.', countryCode: 'ID' }),
      socket: {},
    }, postRes);
    assert.equal(postRes.statusCode, 403);
    assert.equal(postRes.json().error, 'writing_disabled');
    assert.equal(postRes.json().settings.writing.effective.enabled, false);
    assert.equal(decodeDocument(store.get(CONFIG.dataPath).text, KEY).wishes.length, 1);
  } finally { globalThis.fetch = prevFetch; }
}));

test('resetWishes mempertahankan pengaturan global Tulis Harapan', withEnv(async () => {
  const { fetchMock, store } = mockGitHub({ initialWishes: [sampleWish(1)] });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const settingsRes = makeRes();
    await adminSettingsHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.40' },
      body: JSON.stringify({ writing: { enabled: false, schedule: null } }),
      socket: {},
    }, settingsRes);
    assert.equal(settingsRes.statusCode, 200);

    const resetRes = makeRes();
    await adminResetHandler({
      method: 'POST',
      headers: { 'x-admin-voucher': VOUCHER, 'x-forwarded-for': '203.0.113.41' },
      body: '{}',
      socket: {},
    }, resetRes);
    assert.equal(resetRes.statusCode, 200);
    const live = decodeDocument(store.get(CONFIG.dataPath).text, KEY);
    assert.equal(live.wishes.length, 0);
    assert.equal(live.settings.writing.enabled, false);
    assert.equal(resetRes.json().settings.writing.enabled, false);
  } finally { globalThis.fetch = prevFetch; }
}));

test('endpoint mengembalikan 503 jika konfigurasi server belum lengkap', async () => {
  const prev = process.env.GITHUB_TOKEN;
  delete process.env.GITHUB_TOKEN;
  try {
    const res = makeRes();
    await quotesHandler({ method: 'GET', headers: {}, socket: {} }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().error, 'storage_not_configured');
  } finally {
    if (prev !== undefined) process.env.GITHUB_TOKEN = prev;
  }
});
