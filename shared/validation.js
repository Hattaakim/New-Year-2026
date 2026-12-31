import { findProfanity } from './filter.js';

export const LIMITS = Object.freeze({
  alias: 28,
  quote: 240,
  quoteMin: 4,
  countryName: 64,
});

const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;

/** Bersihkan teks: Unicode NFC, buang karakter kontrol, rapikan spasi. */
export function sanitizeText(value, maxLength = 500) {
  const clean = String(value ?? '')
    .normalize('NFC')
    .replace(CONTROL_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...clean].slice(0, maxLength).join('');
}

/** Hitung panjang karakter (code point) agar emoji tidak terpotong. */
export function charLength(value) {
  return [...String(value ?? '')].length;
}

export function normalizeCountryCode(value) {
  return String(value ?? '').trim().toUpperCase();
}

/** Nama negara kanonik versi Indonesia; fallback ke nama dari klien. */
export function resolveCountryName(code, fallback = '') {
  const cc = normalizeCountryCode(code);
  if (!/^[A-Z]{2}$/.test(cc)) return sanitizeText(fallback, LIMITS.countryName);
  try {
    const name = new Intl.DisplayNames(['id'], { type: 'region' }).of(cc);
    if (name && name !== cc) return sanitizeText(name, LIMITS.countryName);
  } catch {
    /* ignore */
  }
  return sanitizeText(fallback, LIMITS.countryName) || cc;
}

/**
 * Validasi + normalisasi payload harapan. Dipakai di browser (umpan balik
 * instan) dan di serverless (sumber kebenaran).
 *
 * @param {object} raw
 * @returns {{ok: boolean, value?: object, errors: Record<string,string>, error?: string}}
 */
export function validateWishInput(raw = {}) {
  const errors = {};

  const aliasRaw = sanitizeText(raw.alias, 200);
  let alias = aliasRaw || 'Anonim';
  if (!aliasRaw) alias = 'Anonim';
  if (charLength(aliasRaw) > LIMITS.alias) {
    errors.alias = `Nama samaran maksimal ${LIMITS.alias} karakter.`;
  }

  const quoteRaw = sanitizeText(raw.quote, 2000);
  const quoteLen = charLength(quoteRaw);
  if (quoteLen === 0) {
    errors.quote = 'Tulis harapanmu terlebih dahulu.';
  } else if (quoteLen < LIMITS.quoteMin) {
    errors.quote = `Harapan minimal ${LIMITS.quoteMin} karakter.`;
  } else if (quoteLen > LIMITS.quote) {
    errors.quote = `Harapan maksimal ${LIMITS.quote} karakter (saat ini ${quoteLen}).`;
  }

  const countryCode = normalizeCountryCode(raw.countryCode);
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    errors.countryCode = 'Pilih negara terlebih dahulu.';
  }

  const hitsQuote = findProfanity(quoteRaw);
  const hitsAlias = findProfanity(aliasRaw);
  if (hitsQuote.length > 0) {
    errors.quote = 'Harapanmu mengandung kata yang tidak pantas. Yuk, tulis dengan lebih hangat.';
  }
  if (hitsAlias.length > 0) {
    errors.alias = 'Nama samaran mengandung kata yang tidak pantas.';
  }

  if (Object.keys(errors).length > 0) {
    const first = errors.quote || errors.alias || errors.countryCode || 'Data belum valid.';
    return { ok: false, errors, error: first };
  }

  return {
    ok: true,
    errors: {},
    value: {
      alias: alias.slice(0, LIMITS.alias),
      quote: [...quoteRaw].slice(0, LIMITS.quote).join(''),
      countryCode,
      countryName: resolveCountryName(countryCode, raw.countryName),
    },
  };
}

/** Validasi dokumen yang diterima dari jaringan/penyimpanan lokal. */
export function sanitizeStoredWish(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && /^[a-z0-9-]{8,64}$/i.test(raw.id) ? raw.id : null;
  const quote = sanitizeText(raw.quote, LIMITS.quote);
  if (!id || !quote) return null;
  const alias = sanitizeText(raw.alias, LIMITS.alias) || 'Anonim';
  const countryCode = normalizeCountryCode(raw.countryCode);
  if (!/^[A-Z]{2}$/.test(countryCode)) return null;
  const created = Date.parse(raw.createdAt);
  return {
    id,
    alias,
    quote,
    countryCode,
    countryName: resolveCountryName(countryCode, raw.countryName),
    createdAt: Number.isFinite(created) ? new Date(created).toISOString() : new Date().toISOString(),
  };
}
