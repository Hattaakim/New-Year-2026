import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

/**
 * Lapisan obfuskasi penyimpanan dokumen di repositori GitHub.
 *
 * JSON → gzip (deterministik) → XOR dengan keystream SHA-256(key || counter)
 *      → Base64 → "LUMEN1:<base64>"
 *
 * PENTING: Ini adalah obfuskasi, BUKAN enkripsi tingkat tinggi. Tujuannya
 * hanya agar isi berkas tidak terbaca mentah saat repositori dilihat sekilas.
 * Jangan pernah menyimpan data pribadi sensitif (email, koordinat presisi,
 * IP permanen, kata sandi) di dokumen ini.
 */
export const OBFUSCATION_PREFIX = 'LUMEN1:';

function keystream(key, length) {
  const chunks = [];
  let produced = 0;
  let counter = 0;
  const keyBuf = Buffer.from(String(key), 'utf8');
  while (produced < length) {
    const block = createHash('sha256').update(keyBuf).update(Buffer.from([0])).update(String(counter)).digest();
    chunks.push(block);
    produced += block.length;
    counter += 1;
  }
  return Buffer.concat(chunks, produced).subarray(0, length);
}

function xorBuffers(input, key) {
  const stream = keystream(key, input.length);
  const out = Buffer.allocUnsafe(input.length);
  for (let i = 0; i < input.length; i++) out[i] = input[i] ^ stream[i];
  return out;
}

/** @param {object} doc @param {string} key */
export function encodeDocument(doc, key) {
  if (!key) throw new Error('Kunci obfuskasi belum dikonfigurasi.');
  const json = Buffer.from(JSON.stringify(doc), 'utf8');
  const gz = gzipSync(json, { level: 9 });
  const enc = xorBuffers(gz, key);
  return OBFUSCATION_PREFIX + enc.toString('base64');
}

/** @param {string} text @param {string} key */
export function decodeDocument(text, key) {
  if (!key) throw new Error('Kunci obfuskasi belum dikonfigurasi.');
  const raw = String(text || '').trim();
  if (!raw.startsWith(OBFUSCATION_PREFIX)) {
    throw new Error('Format berkas data tidak dikenali.');
  }
  const b64 = raw.slice(OBFUSCATION_PREFIX.length).replace(/\s+/g, '');
  const enc = Buffer.from(b64, 'base64');
  const gz = xorBuffers(enc, key);
  const json = gunzipSync(gz).toString('utf8');
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.wishes)) {
    throw new Error('Struktur dokumen data tidak valid.');
  }
  return parsed;
}

export function emptyDocument(now = new Date().toISOString()) {
  return {
    version: 1,
    updatedAt: now,
    wishes: [],
    settings: { writing: { enabled: true, schedule: null } },
  };
}
