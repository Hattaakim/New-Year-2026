#!/usr/bin/env node
/**
 * Bangun ulang data/wishes.obf dari data benih.
 * Pemakaian: DATA_XOR_KEY="..." node scripts/obfuscate-data.mjs
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeDocument, decodeDocument } from '../server/obfuscation.js';
import { createStaticSeedWishes } from '../src/data/seed.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadDotEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadDotEnv(resolve(root, '.env'));
const key = process.env.DATA_XOR_KEY;
if (!key) {
  console.error('DATA_XOR_KEY belum diatur. Salin .env.example → .env atau ekspor variabel lingkungan.');
  process.exit(1);
}

const theYear = Number(process.argv[2]) || new Date().getFullYear() + 1;
const wishes = createStaticSeedWishes().map((w) => ({ ...w }));
const doc = {
  version: 1,
  updatedAt: new Date().toISOString(),
  wishes,
};
const encoded = encodeDocument(doc, key);
// Pastikan round-trip deterministik sebelum menulis.
const decoded = decodeDocument(encoded, key);
if (decoded.wishes.length !== wishes.length) throw new Error('Verifikasi round-trip gagal.');
const outPath = resolve(root, process.env.GITHUB_DATA_PATH || 'data/wishes.obf');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${encoded}\n`, 'utf8');
console.log(`✓ ${outPath} — ${wishes.length} dokumen terobfuskasi (${(encoded.length / 1024).toFixed(1)} KB, target ${theYear}).`);
