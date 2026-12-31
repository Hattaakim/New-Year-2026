import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { validateWishInput } from '../shared/validation.js';
import { ConfigError, GitHubError, appendWish, getStorageConfig, loadDocument, resetWishes } from './github.js';
import { clientKeyFromRequest, consumeRateLimit } from './rateLimit.js';

const MAX_BODY_BYTES = 16 * 1024;

class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(body);
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'payload_too_large', 'Payload terlalu besar.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => reject(new HttpError(400, 'bad_request', 'Tidak dapat membaca body permintaan.')));
  });
}

async function parseJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
    const text = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new HttpError(413, 'payload_too_large', 'Payload terlalu besar.');
    try { return JSON.parse(text || '{}'); } catch { throw new HttpError(400, 'invalid_json', 'Body JSON tidak valid.'); }
  }
  const text = await readRawBody(req);
  if (!text.trim()) return {};
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'invalid_json', 'Body JSON tidak valid.'); }
}

function errorResponse(res, error) {
  if (error instanceof HttpError) {
    return sendJson(res, error.status, { error: error.code, message: error.message, ...error.extra });
  }
  if (error instanceof ConfigError) {
    return sendJson(res, 503, {
      error: error.code,
      message: 'Penyimpanan GitHub belum dikonfigurasi di server. Aplikasi otomatis memakai penyimpanan lokal.',
    });
  }
  if (error instanceof GitHubError) {
    return sendJson(res, error.status || 502, { error: error.code, message: error.message });
  }
  console.error('[lumen] unexpected error:', error);
  return sendJson(res, 500, { error: 'internal_error', message: 'Terjadi kesalahan pada server.' });
}

/**
 * GET  /api/quotes  → daftar harapan (didekode di server, bukan di klien)
 * POST /api/quotes  → validasi, filter, rate limit, lalu commit ke GitHub
 */
export async function quotesHandler(req, res) {
  try {
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Allow', 'GET, POST, OPTIONS');
      res.end();
      return;
    }
    if (req.method === 'GET') {
      const config = getStorageConfig();
      const { doc, sha } = await loadDocument(config);
      return sendJson(res, 200, {
        wishes: doc.wishes,
        meta: { source: 'github', sha: sha || null, updatedAt: doc.updatedAt || null, count: doc.wishes.length },
      });
    }
    if (req.method === 'POST') {
      const body = await parseJsonBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'invalid_body', 'Payload harus berupa objek JSON.');
      }
      const validation = validateWishInput(body);
      if (!validation.ok) {
        return sendJson(res, 422, { error: 'validation_failed', message: validation.error, errors: validation.errors });
      }
      const limit = consumeRateLimit(clientKeyFromRequest(req));
      if (!limit.allowed) {
        return sendJson(res, 429, {
          error: limit.reason === 'cooldown' ? 'cooldown_active' : 'rate_limited',
          message: limit.reason === 'cooldown'
            ? `Tunggu ${limit.retryAfterSec} detik sebelum mengirim harapan lagi.`
            : 'Terlalu banyak harapan dalam waktu singkat. Coba lagi nanti.',
          retryAfterSec: limit.retryAfterSec,
        }, { 'Retry-After': String(limit.retryAfterSec) });
      }
      const config = getStorageConfig();
      const wish = {
        id: randomUUID(),
        alias: validation.value.alias,
        quote: validation.value.quote,
        countryCode: validation.value.countryCode,
        countryName: validation.value.countryName,
        createdAt: new Date().toISOString(),
      };
      const result = await appendWish(wish, config);
      return sendJson(res, 201, {
        wish,
        meta: {
          source: 'github',
          sha: result.sha || null,
          updatedAt: result.doc.updatedAt,
          attempts: result.attempts,
          cached: false,
        },
      });
    }
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    throw new HttpError(405, 'method_not_allowed', 'Metode tidak didukung.');
  } catch (error) {
    return errorResponse(res, error);
  }
}

/* ----------------------------- Admin reset ----------------------------- */

const failedAdmin = new Map();
const ADMIN_MAX_FAILS = 5;
const ADMIN_FAIL_WINDOW_MS = 10 * 60_000;

function digest(value) {
  return createHash('sha256').update(String(value), 'utf8').digest();
}

function readVoucher(req, body) {
  const header = req.headers?.['x-admin-voucher'];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  return String(fromHeader || body?.voucher || '');
}

function safeHexEqual(expected, actual) {
  if (!/^[a-f0-9]{64}$/i.test(expected)) return false;
  const a = Buffer.from(expected.toLowerCase(), 'hex');
  const b = Buffer.from(actual.toLowerCase(), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * POST /api/admin/reset
 * Header: x-admin-voucher: <kode voucher>
 * Validasi ulang memakai SHA-256 dari environment variable serverless,
 * lalu backup otomatis + reset dokumen. Klien tidak pernah mengirim hash.
 */
export async function adminResetHandler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      throw new HttpError(405, 'method_not_allowed', 'Gunakan metode POST.');
    }
    const expectedHash = (process.env.ADMIN_VOUCHER_SHA256 || '').trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(expectedHash)) {
      throw new HttpError(503, 'admin_not_configured', 'ADMIN_VOUCHER_SHA256 belum dikonfigurasi di server.');
    }
    const body = await parseJsonBody(req).catch(() => ({}));
    const voucher = readVoucher(req, body);
    const clientKey = clientKeyFromRequest(req);
    const now = Date.now();
    const fails = (failedAdmin.get(clientKey) || []).filter((t) => now - t < ADMIN_FAIL_WINDOW_MS);
    if (fails.length >= ADMIN_MAX_FAILS) {
      throw new HttpError(429, 'too_many_attempts', 'Terlalu banyak percobaan voucher yang salah. Coba lagi nanti.');
    }
    const submittedHash = digest(voucher).toString('hex');
    if (!voucher || !safeHexEqual(expectedHash, submittedHash)) {
      fails.push(now);
      failedAdmin.set(clientKey, fails);
      await new Promise((resolve) => setTimeout(resolve, 220));
      throw new HttpError(401, 'invalid_voucher', 'Kode voucher admin tidak valid.');
    }
    failedAdmin.delete(clientKey);
    const config = getStorageConfig();
    const result = await resetWishes(config);
    return sendJson(res, 200, {
      ok: true,
      backup: {
        exportedAt: new Date().toISOString(),
        schemaVersion: 1,
        count: result.backup.wishes.length,
        wishes: result.backup.wishes,
      },
      backupFile: result.backupFile,
      meta: {
        source: 'github',
        sha: result.sha || null,
        updatedAt: result.doc.updatedAt,
        attempts: result.attempts,
      },
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}
