import { createHash, randomBytes } from 'node:crypto';

/**
 * Rate limiter sederhana in-memory (per instance serverless).
 * Tidak ada IP mentah yang disimpan: kunci berupa hash SHA-256(IP + salt).
 * Pada traffic tinggi, gunakan penyimpanan bersama (Redis/KV) untuk batas global.
 */
export const RATE_LIMIT = Object.freeze({
  cooldownMs: Number(process.env.RATE_LIMIT_COOLDOWN_MS || 10_000),
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 10 * 60_000),
  maxPerWindow: Number(process.env.RATE_LIMIT_MAX || 8),
  maxEntries: 4000,
});

const buckets = new Map();
const FALLBACK_SALT = randomBytes(16).toString('hex');
const SALT = process.env.RATE_LIMIT_SALT || FALLBACK_SALT;

export function clientKeyFromRequest(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const raw = (Array.isArray(forwarded) ? forwarded[0] : forwarded || '')
    .split(',')[0]
    .trim() || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
  return createHash('sha256').update(`${SALT}:${raw}`).digest('hex').slice(0, 32);
}

function prune(now) {
  if (buckets.size < RATE_LIMIT.maxEntries) return;
  for (const [key, bucket] of buckets) {
    if (now - bucket.updatedAt > RATE_LIMIT.windowMs) buckets.delete(key);
  }
  if (buckets.size >= RATE_LIMIT.maxEntries) {
    const oldest = buckets.keys().next().value;
    if (oldest !== undefined) buckets.delete(oldest);
  }
}

/**
 * Periksa dan pesan slot kirim. Mengembalikan {allowed, retryAfterSec, reason}.
 * Slot langsung dicatat agar dua permintaan paralel tidak lolos bersamaan.
 */
export function consumeRateLimit(key, now = Date.now()) {
  prune(now);
  const bucket = buckets.get(key) || { hits: [], lastAt: 0, updatedAt: now };
  bucket.hits = bucket.hits.filter((t) => now - t < RATE_LIMIT.windowMs);
  bucket.updatedAt = now;

  const sinceLast = now - bucket.lastAt;
  if (bucket.lastAt && sinceLast < RATE_LIMIT.cooldownMs) {
    return {
      allowed: false,
      reason: 'cooldown',
      retryAfterSec: Math.max(1, Math.ceil((RATE_LIMIT.cooldownMs - sinceLast) / 1000)),
    };
  }
  if (bucket.hits.length >= RATE_LIMIT.maxPerWindow) {
    const oldest = Math.min(...bucket.hits);
    return {
      allowed: false,
      reason: 'window',
      retryAfterSec: Math.max(1, Math.ceil((RATE_LIMIT.windowMs - (now - oldest)) / 1000)),
    };
  }

  bucket.lastAt = now;
  bucket.hits.push(now);
  buckets.set(key, bucket);
  return { allowed: true, retryAfterSec: 0, reason: null };
}

export function resetRateLimitStore() {
  buckets.clear();
}
