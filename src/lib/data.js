import { RATE_LIMIT, VOUCHER_SHA256, apiBase } from '../config.js';
import { nowMs } from './clock.js';
import { getPreference, localAdd, localGetAll, localReplaceAll, localReset, setPreference } from './store.js';
import { sanitizeStoredWish, validateWishInput } from '../../shared/validation.js';
import { sha256Hex } from './sha256.js';
import {
  normalizeAppSettings, normalizeWritingSettings, publicAppSettings, resolveWritingSettings,
  validateWritingSettingsInput, writingDisabledMessage,
} from '../../shared/settings.js';

const SANDBOX_KEY = 'lumen_demo_sandbox_v1';
const POST_TIMES_KEY = 'lumen_post_times_v1';

let memorySandbox = null;
let memoryPostTimes = [];

export class ApiError extends Error {
  constructor(status, code, message, payload = null) {
    super(message || 'Permintaan gagal.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'api_error';
    this.payload = payload;
  }
}

export class RateLimitError extends Error {
  constructor(message, { retryAfterSec = 1, reason = 'cooldown' } = {}) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfterSec = retryAfterSec;
    this.reason = reason;
  }
}

function sortNewest(wishes) {
  return [...wishes].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function emitWishesChanged(detail = {}) {
  try { window.dispatchEvent(new CustomEvent('lumen:wishes', { detail })); } catch { /* ignore */ }
}

const SETTINGS_PREF_KEY = 'app_settings';

function emitSettingsChanged(settings) {
  try { window.dispatchEvent(new CustomEvent('lumen:settings', { detail: { settings } })); } catch { /* ignore */ }
}

async function readCachedSettings() {
  let stored = null;
  try { stored = await getPreference(SETTINGS_PREF_KEY, null); } catch { stored = null; }
  return normalizeAppSettings(stored);
}

async function cacheSettings(settings) {
  const normalized = normalizeAppSettings(settings);
  try { await setPreference(SETTINGS_PREF_KEY, normalized); } catch { /* penyimpanan preferensi opsional */ }
  emitSettingsChanged(normalized);
  return publicAppSettings(normalized);
}

async function cachedPublicSettings() {
  return publicAppSettings(await readCachedSettings());
}

function errorDescription(error) {
  return error?.message || 'Permintaan gagal.';
}

/* ------------------------------ Sandbox demo ------------------------------ */

function readSandbox() {
  try {
    const raw = sessionStorage.getItem(SANDBOX_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.wishes)) return { wishes: parsed.wishes };
    }
  } catch { /* lanjut ke memori */ }
  return memorySandbox;
}

function writeSandbox(wishes) {
  const data = { initializedAt: new Date().toISOString(), wishes: Array.isArray(wishes) ? wishes : [] };
  memorySandbox = data;
  try { sessionStorage.setItem(SANDBOX_KEY, JSON.stringify(data)); } catch { /* memori saja */ }
}

export function clearSandboxMemory() {
  memorySandbox = null;
}

/* ------------------------------- Rate limit ------------------------------- */

function readPostTimes() {
  try {
    const raw = localStorage.getItem(POST_TIMES_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((n) => Number.isFinite(n));
    }
  } catch { /* lanjut ke memori */ }
  return memoryPostTimes;
}

function writePostTimes(times) {
  memoryPostTimes = times;
  try { localStorage.setItem(POST_TIMES_KEY, JSON.stringify(times)); } catch { /* memori saja */ }
}

/** Status cooldown & kuota kirim sisi klien (timestamp nyata, bukan waktu virtual). */
export function getClientRateLimit(now = Date.now()) {
  const times = readPostTimes().filter((t) => now - t < RATE_LIMIT.windowMs && t <= now + 1000);
  const last = times.length ? Math.max(...times) : 0;
  const cooldownLeftMs = last ? Math.max(0, last + RATE_LIMIT.cooldownMs - now) : 0;
  const oldest = times.length ? Math.min(...times) : 0;
  const windowLeftMs = times.length >= RATE_LIMIT.maxPerWindow
    ? Math.max(0, RATE_LIMIT.windowMs - (now - oldest))
    : 0;
  if (cooldownLeftMs > 0) {
    return {
      allowed: false,
      reason: 'cooldown',
      retryAfterMs: cooldownLeftMs,
      retryAfterSec: Math.max(1, Math.ceil(cooldownLeftMs / 1000)),
      remaining: Math.max(0, RATE_LIMIT.maxPerWindow - times.length),
    };
  }
  if (windowLeftMs > 0) {
    return {
      allowed: false,
      reason: 'window',
      retryAfterMs: windowLeftMs,
      retryAfterSec: Math.max(1, Math.ceil(windowLeftMs / 1000)),
      remaining: 0,
    };
  }
  return {
    allowed: true,
    reason: null,
    retryAfterMs: 0,
    retryAfterSec: 0,
    remaining: Math.max(0, RATE_LIMIT.maxPerWindow - times.length),
  };
}

function reservePostSlot() {
  const now = Date.now();
  const times = readPostTimes().filter((t) => now - t < RATE_LIMIT.windowMs);
  times.push(now);
  writePostTimes(times);
}

/* --------------------------------- HTTP ---------------------------------- */

async function apiRequest(path, { method = 'GET', body, headers = {}, timeoutMs = 12000 } = {}) {
  const base = apiBase();
  if (!base) throw new ApiError(0, 'api_disabled', 'API serverless tidak diaktifkan.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      signal: controller.signal,
      credentials: 'same-origin',
    });
  } catch (error) {
    throw new ApiError(0, 'network_error', error?.name === 'AbortError' ? 'Waktu koneksi ke server habis.' : 'Tidak dapat terhubung ke server.');
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || 'http_error', data?.message || `Server merespons HTTP ${res.status}.`, data);
  }
  return data || {};
}

/* ------------------------------- Public API ------------------------------- */

async function getRealWishes() {
  const base = apiBase();
  if (base) {
    try {
      const data = await apiRequest('/quotes');
      const wishes = sortNewest((Array.isArray(data.wishes) ? data.wishes : []).map(sanitizeStoredWish).filter(Boolean));
      await localReplaceAll(wishes);
      const settings = data.settings
        ? await cacheSettings(data.settings)
        : await cachedPublicSettings();
      return {
        wishes,
        source: 'github',
        meta: { ...(data.meta || {}), syncedAt: new Date().toISOString() },
        syncError: null,
        settings,
      };
    } catch (error) {
      const cached = sortNewest(await localGetAll());
      return {
        wishes: cached,
        source: 'local',
        meta: { fallback: true },
        syncError: error?.message || 'Sinkronisasi gagal.',
        settings: await cachedPublicSettings(),
      };
    }
  }
  const local = sortNewest(await localGetAll());
  return {
    wishes: local,
    source: 'local',
    meta: { fallback: true },
    syncError: null,
    settings: await cachedPublicSettings(),
  };
}

/**
 * Daftar harapan. Dalam Demo Mode, data berasal dari sandbox sesi terpisah
 * sehingga eksperimen tidak menyentuh database asli.
 */
export async function getAllWishes({ demo = false } = {}) {
  if (demo) {
    let sandbox = readSandbox();
    if (!sandbox) {
      const real = await getRealWishes();
      const virtualNow = nowMs();
      // Selaraskan timestamp salinan sandbox dengan jam virtual agar label
      // waktu relatif ("12 mnt lalu") masuk akal saat time-travel.
      const wishes = real.wishes.map((wish, i) => ({
        ...wish,
        createdAt: new Date(virtualNow - (i * 23 + 6) * 60_000).toISOString(),
      }));
      sandbox = { wishes };
      writeSandbox(sandbox.wishes);
      return {
        wishes: sortNewest(wishes.map(sanitizeStoredWish).filter(Boolean)),
        source: 'sandbox',
        meta: { virtual: true },
        syncError: null,
        settings: real.settings,
      };
    }
    const wishes = sortNewest(sandbox.wishes.map(sanitizeStoredWish).filter(Boolean));
    return {
      wishes,
      source: 'sandbox',
      meta: { virtual: true },
      syncError: null,
      settings: await cachedPublicSettings(),
    };
  }
  return getRealWishes();
}

function clientId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch { /* fallback */ }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function normalizeInput(input) {
  return {
    alias: input?.alias ?? '',
    quote: input?.quote ?? '',
    countryCode: input?.countryCode ?? '',
    countryName: input?.countryName ?? '',
  };
}

/**
 * Validasi, cek rate limit, lalu simpan harapan.
 * - Demo Mode   → hanya ke sandbox sesi (tidak menyentuh data asli/GitHub).
 * - Mode asli   → POST ke /api/quotes; bila server tidak tersedia → fallback lokal.
 */
async function assertLocalWritingOpen() {
  const settings = await readCachedSettings();
  const writing = resolveWritingSettings(settings.writing, Date.now());
  if (!writing.enabled) {
    throw new ApiError(403, 'writing_disabled', writingDisabledMessage(), {
      writingDisabled: true,
      settings: publicAppSettings(settings),
    });
  }
}

export async function createWish(rawInput, { demo = false } = {}) {
  const validation = validateWishInput(normalizeInput(rawInput));
  if (!validation.ok) {
    const error = new Error(validation.error || 'Data belum valid.');
    error.name = 'ValidationError';
    error.errors = validation.errors;
    throw error;
  }

  if (demo || !apiBase()) await assertLocalWritingOpen();

  const limit = getClientRateLimit();
  if (!limit.allowed) {
    throw new RateLimitError(
      limit.reason === 'cooldown'
        ? `Tunggu ${limit.retryAfterSec} detik sebelum mengirim harapan lagi.`
        : 'Terlalu banyak harapan dalam 10 menit. Istirahat sejenak, ya.',
      limit,
    );
  }
  reservePostSlot();

  const value = validation.value;

  if (demo) {
    const sandbox = readSandbox() || { wishes: [] };
    const wish = {
      id: clientId(),
      ...value,
      createdAt: new Date(nowMs()).toISOString(),
    };
    writeSandbox([wish, ...sandbox.wishes]);
    emitWishesChanged({ source: 'sandbox', wish });
    return { wish, source: 'sandbox', warning: null };
  }

  if (apiBase()) {
    try {
      const data = await apiRequest('/quotes', { method: 'POST', body: value });
      const clean = sanitizeStoredWish(data.wish);
      if (!clean) throw new ApiError(502, 'invalid_server_response', 'Server mengembalikan dokumen yang tidak valid.');
      await localAdd(clean);
      emitWishesChanged({ source: 'github', wish: clean });
      return { wish: clean, source: 'github', warning: null, meta: data.meta || {} };
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 429) {
          const sec = Number(error.payload?.retryAfterSec) || 10;
          throw new RateLimitError(error.message, { retryAfterSec: sec, reason: 'server' });
        }
        if ([400, 401, 403, 413, 422].includes(error.status)) throw error;
      }
      // Gangguan jaringan / server belum siap → simpan lokal agar harapan tidak hilang.
      await assertLocalWritingOpen();
      const fallback = await saveLocalWish(value);
      return { ...fallback, warning: 'Server sedang tidak dapat dihubungi. Harapanmu tersimpan aman di perangkat ini.' };
    }
  }

  const fallback = await saveLocalWish(value);
  return { ...fallback, warning: null };
}

async function saveLocalWish(value) {
  const wish = {
    id: clientId(),
    ...value,
    createdAt: new Date(nowMs()).toISOString(),
  };
  const clean = await localAdd(wish);
  emitWishesChanged({ source: 'local', wish: clean });
  return { wish: clean, source: 'local', warning: null };
}

/**
 * Reset database asli dengan backup JSON.
 * - API aktif: server memvalidasi ulang voucher dari env, backup ke GitHub,
 *   lalu mengosongkan dokumen. Gangguan jaringan TIDAK di-fallback ke reset lokal.
 * - API nonaktif (static preview): voucher diverifikasi terhadap hash SHA-256,
 *   data lokal dibackup lalu dikosongkan.
 */
export async function resetDatabase({ voucher }) {
  const code = String(voucher || '');
  if (!code) throw new ApiError(400, 'voucher_required', 'Masukkan kode voucher admin untuk melanjutkan.');

  if (apiBase()) {
    let data;
    try {
      data = await apiRequest('/admin/reset', {
        method: 'POST',
        headers: { 'x-admin-voucher': code },
        body: '{}',
        timeoutMs: 20000,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        throw new ApiError(0, 'network_error', 'Server tidak dapat dihubungi. Database asli tidak diubah.');
      }
      throw error;
    }
    await localReplaceAll([]);
    writeSandbox([]);
    if (data.settings) await cacheSettings(data.settings);
    emitWishesChanged({ source: 'reset-remote' });
    return {
      backup: data.backup || { exportedAt: new Date().toISOString(), schemaVersion: 1, count: 0, wishes: [] },
      backupFile: data.backupFile || null,
      settings: data.settings || null,
      source: 'github',
      meta: data.meta || {},
    };
  }

  const hash = await sha256Hex(code);
  if (hash !== VOUCHER_SHA256) {
    throw new ApiError(401, 'invalid_voucher', 'Kode voucher admin tidak valid.');
  }
  const real = sortNewest(await localGetAll());
  const backup = {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    count: real.length,
    wishes: real,
  };
  await localReset();
  writeSandbox([]);
  emitWishesChanged({ source: 'reset-local' });
  return { backup, backupFile: null, source: 'local', meta: {} };
}

/** Verifikasi voucher admin: server lebih dulu bila API aktif, lalu fallback hash lokal. */
export async function verifyAdminVoucher(voucher) {
  const code = String(voucher || '');
  if (!code) throw new ApiError(400, 'voucher_required', 'Masukkan kode voucher admin terlebih dahulu.');
  if (apiBase()) {
    try {
      await apiRequest('/admin/verify', {
        method: 'POST',
        headers: { 'x-admin-voucher': code },
        body: '{}',
        timeoutMs: 15000,
      });
      return { ok: true, source: 'server' };
    } catch (error) {
      if (error instanceof ApiError && error.status !== 0) throw error;
      // Server tidak dapat dihubungi: fallback pemeriksaan hash lokal.
    }
  }
  const hash = await sha256Hex(code);
  if (hash !== VOUCHER_SHA256) {
    throw new ApiError(401, 'invalid_voucher', 'Kode voucher admin tidak valid.');
  }
  return { ok: true, source: 'local' };
}

/** Perbarui pengaturan global aplikasi (khusus admin). */
export async function updateWritingSettings({ voucher, writing }) {
  const code = String(voucher || '');
  if (!code) throw new ApiError(400, 'voucher_required', 'Sesi admin tidak valid. Silakan masuk kembali.');
  const validation = validateWritingSettingsInput(writing);
  if (!validation.ok) {
    throw new ApiError(422, 'validation_failed', validation.error, { errors: { writing: validation.error } });
  }
  const payload = { writing: validation.value };

  if (apiBase()) {
    let data;
    try {
      data = await apiRequest('/admin/settings', {
        method: 'POST',
        headers: { 'x-admin-voucher': code },
        body: payload,
        timeoutMs: 20000,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        throw new ApiError(0, 'network_error', 'Server tidak dapat dihubungi. Pengaturan global tidak diubah.');
      }
      throw error;
    }
    const settings = await cacheSettings(data.settings || payload);
    return { settings, source: 'github', meta: data.meta || {} };
  }

  const hash = await sha256Hex(code);
  if (hash !== VOUCHER_SHA256) {
    throw new ApiError(401, 'invalid_voucher', 'Kode voucher admin tidak valid.');
  }
  const settings = await cacheSettings(payload);
  return { settings, source: 'local', meta: {} };
}

/** Hapus harapan satuan atau bulk (khusus admin). */
export async function deleteWishesAdmin({ voucher, ids }) {
  const code = String(voucher || '');
  if (!code) throw new ApiError(400, 'voucher_required', 'Sesi admin tidak valid. Silakan masuk kembali.');
  const cleanIds = [...new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean))];
  if (!cleanIds.length) throw new ApiError(422, 'validation_failed', 'Pilih minimal satu harapan untuk dihapus.');

  if (apiBase()) {
    let data;
    try {
      data = await apiRequest('/admin/wishes', {
        method: 'POST',
        headers: { 'x-admin-voucher': code },
        body: { ids: cleanIds },
        timeoutMs: 20000,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        throw new ApiError(0, 'network_error', 'Server tidak dapat dihubungi. Harapan tidak dihapus.');
      }
      throw error;
    }
    const deletedIds = Array.isArray(data.deletedIds) ? data.deletedIds : [];
    const deletedSet = new Set(deletedIds.map(String));
    const local = await localGetAll();
    await localReplaceAll(local.filter((wish) => !deletedSet.has(String(wish.id))));
    const sandbox = readSandbox();
    if (sandbox) writeSandbox(sandbox.wishes.filter((wish) => !deletedSet.has(String(wish.id))));
    emitWishesChanged({ source: 'admin-delete', ids: deletedIds });
    return {
      deletedIds,
      deletedCount: data.deletedCount ?? deletedIds.length,
      remaining: data.remaining ?? null,
      source: 'github',
      meta: data.meta || {},
    };
  }

  const hash = await sha256Hex(code);
  if (hash !== VOUCHER_SHA256) {
    throw new ApiError(401, 'invalid_voucher', 'Kode voucher admin tidak valid.');
  }
  const target = new Set(cleanIds);
  const local = await localGetAll();
  const deletedIds = local.filter((wish) => target.has(String(wish.id))).map((wish) => wish.id);
  const remaining = local.filter((wish) => !target.has(String(wish.id)));
  await localReplaceAll(remaining);
  const sandbox = readSandbox();
  if (sandbox) writeSandbox(sandbox.wishes.filter((wish) => !target.has(String(wish.id))));
  emitWishesChanged({ source: 'admin-delete-local', ids: deletedIds });
  return {
    deletedIds,
    deletedCount: deletedIds.length,
    remaining: remaining.length,
    source: 'local',
    meta: {},
  };
}

/** Unduh objek sebagai berkas JSON (backup otomatis sebelum reset). */
export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function backupFilename(prefix = 'lumen-backup') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `${prefix}-${stamp}.json`;
}

/** Ringkasan data untuk kartu, filter, dan globe. */
export function summarizeWishes(wishes = []) {
  const counts = new Map();
  for (const wish of wishes) {
    if (!wish?.countryCode) continue;
    const entry = counts.get(wish.countryCode) || { countryCode: wish.countryCode, countryName: wish.countryName, count: 0 };
    entry.count += 1;
    counts.set(wish.countryCode, entry);
  }
  const byCountry = [...counts.values()].sort((a, b) => b.count - a.count || a.countryName.localeCompare(b.countryName, 'id'));
  return {
    total: wishes.length,
    countries: byCountry.length,
    byCountry,
    maxCount: byCountry[0]?.count || 0,
  };
}

export function sourceLabel(source) {
  switch (source) {
    case 'github': return 'Tersinkron ke GitHub';
    case 'sandbox': return 'Sandbox Demo';
    case 'local': return 'Tersimpan lokal';
    default: return 'Lokal';
  }
}
