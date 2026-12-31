import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  sliderToVirtualMs, getNewYearContext, formatCountdown, formatAccessRemaining,
  formatCountdown as _fc, getCountdownParts,
} from '../src/lib/clock.js';
import { validateWishInput, sanitizeText, sanitizeStoredWish, charLength } from '../shared/validation.js';
import { findProfanity } from '../shared/filter.js';
import { encodeDocument, decodeDocument, OBFUSCATION_PREFIX } from '../server/obfuscation.js';
import { VOUCHER_SHA256 } from '../src/config.js';
import { GREETINGS } from '../src/data/greetings.js';
import {
  normalizeAppSettings, publicAppSettings, resolveWritingSettings, validateWritingSettingsInput,
} from '../shared/settings.js';

const YEAR = 2027;

test('slider 0–399 sebelum 23:00 terkunci; 400–799 pra-perayaan; 900 perayaan', () => {
  const a = getNewYearContext(sliderToVirtualMs(0, YEAR));
  assert.equal(a.phase, 'locked');
  assert.equal(a.isLocked, true);
  const b = getNewYearContext(sliderToVirtualMs(399, YEAR));
  assert.equal(b.phase, 'locked');

  const c = getNewYearContext(sliderToVirtualMs(400, YEAR));
  assert.equal(c.phase, 'preray');
  assert.equal(c.dashboardOpen, true);
  assert.equal(new Date(c.nowMs).getHours(), 23);
  assert.equal(new Date(c.nowMs).getDate(), 31);

  const d = getNewYearContext(sliderToVirtualMs(899, YEAR));
  assert.equal(d.phase, 'preray');
  assert.ok(d.remainingMs > 0 && d.remainingMs <= 1000); // 23:59:59.9

  const e = getNewYearContext(sliderToVirtualMs(900, YEAR));
  assert.equal(e.phase, 'celebration');
  assert.equal(e.targetYear, YEAR);
  assert.equal(e.isCelebration, true);
  assert.equal(new Date(e.nowMs).getMonth(), 0);
  assert.equal(new Date(e.nowMs).getDate(), 1);
  assert.equal(e.remainingMs, 0);
});

test('1 Januari tetap dalam fase perayaan untuk tahun berjalan', () => {
  const jan1 = new Date(YEAR, 0, 1, 0, 0, 5);
  const ctx = getNewYearContext(jan1);
  assert.equal(ctx.phase, 'celebration');
  assert.equal(ctx.targetYear, YEAR);
  assert.equal(ctx.yearProgress, 1);
});

test('format countdown & akses', () => {
  const parts = getCountdownParts(((3 * 24 + 4) * 3600 + 5 * 60 + 6) * 1000 + 999);
  assert.deepEqual(
    { d: parts.days, h: parts.hours, m: parts.minutes, s: parts.seconds },
    { d: 3, h: 4, m: 5, s: 6 },
  );
  assert.deepEqual(formatCountdown(3723000), { days: '00', hours: '01', minutes: '02', seconds: '03' });
  assert.equal(formatAccessRemaining(2 * 86400_000 + 3600_000 + 5000), '2 hari 01:00:05');
  assert.equal(formatAccessRemaining(65_000), '00:01:05');
});

test('validasi harapan: trim, panjang, negara, alias default', () => {
  const ok = validateWishInput({ alias: '  Rani  ', quote: '  Semoga tahun baru penuh keberanian!  ', countryCode: 'id' });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.alias, 'Rani');
  assert.equal(ok.value.countryCode, 'ID');
  assert.ok(ok.value.countryName.length > 2);

  const anon = validateWishInput({ alias: '', quote: 'Semoga selalu sehat semuanya.', countryCode: 'ID' });
  assert.equal(anon.ok, true);
  assert.equal(anon.value.alias, 'Anonim');

  assert.equal(validateWishInput({ quote: 'hai', countryCode: 'ID' }).ok, false);
  assert.match(validateWishInput({ alias: 'x'.repeat(29), quote: 'Harapan yang cukup panjang.', countryCode: 'ID' }).errors.alias, /maksimal/);
  assert.ok(validateWishInput({ quote: 'a'.repeat(241), countryCode: 'ID' }).errors.quote);
  assert.ok(validateWishInput({ quote: 'Harapan baik untuk semua.', countryCode: 'XX1' }).errors.countryCode);
});

test('filter umpatan sadar-leetspeak dan tidak salah menangkap kata wajar', () => {
  assert.ok(findProfanity('dasar b4ngs4t kamu').length > 0);
  assert.ok(findProfanity('f u c k this').length > 0);
  assert.ok(findProfanity('sh1t happens').length > 0);
  assert.ok(findProfanity('k0nt0l').length > 0);
  assert.equal(findProfanity('Semoga sukses dan bahagia selalu').length, 0);
  assert.equal(findProfanity('Classic cocktail di cockpit').length, 0);
  assert.equal(findProfanity('Passport dan klasik').length, 0);
  const bad = validateWishInput({ quote: 'Dasar b4ngs4t semua', countryCode: 'ID' });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.quote, /tidak pantas/);
});

test('sanitasi membuang karakter kontrol dan zero-width', () => {
  const out = sanitizeText('  Halo\u0000\u200b\u202e dunia  ');
  assert.equal(out, 'Halo dunia');
  assert.equal(charLength('😀😀'), 2);
  assert.equal(sanitizeStoredWish({ id: 'short', quote: 'x', countryCode: 'ID' }), null);
  const cleaned = sanitizeStoredWish({
    id: '12345678-1234-4123-8123-123456789abc',
    alias: 'A\u200bli',
    quote: '  Tetap semangat  ',
    countryCode: 'id',
    countryName: 'Indonesia',
    createdAt: '2026-12-31T10:00:00.000Z',
  });
  assert.equal(cleaned.quote, 'Tetap semangat');
  assert.equal(cleaned.countryCode, 'ID');
  assert.equal(cleaned.alias, 'Ali');
});

test('obfuskasi round-trip, deterministik, dan menolak kunci salah', () => {
  const doc = { version: 1, updatedAt: '2026-12-31T00:00:00.000Z', wishes: [{ id: 'a', quote: 'Halo dunia' }] };
  const key = 'kunci-uji-rahasia';
  const enc = encodeDocument(doc, key);
  assert.ok(enc.startsWith(OBFUSCATION_PREFIX));
  assert.equal(enc, encodeDocument(doc, key));
  assert.deepEqual(decodeDocument(enc, key), doc);
  assert.throws(() => decodeDocument(enc, 'kunci-salah'));
  assert.throws(() => decodeDocument('bukan-format', key));
  assert.throws(() => encodeDocument(doc, ''));
});

test('berkas data/wishes.obf valid dengan kunci contoh', () => {
  const raw = readFileSync(resolve('data/wishes.obf'), 'utf8');
  const doc = decodeDocument(raw, 'lumen-example-obfuscation-key-change-me');
  assert.ok(Array.isArray(doc.wishes));
  assert.ok(doc.wishes.length >= 50);
  for (const wish of doc.wishes) {
    assert.ok(wish.id && wish.quote && wish.countryCode && wish.createdAt);
  }
});

test('hash voucher di config berupa SHA-256 valid dan tidak diubah sembarangan', () => {
  assert.match(VOUCHER_SHA256, /^[0-9a-f]{64}$/);
});

test('voucher pendek tidak ditolak oleh batas panjang di frontend', () => {
  const main = readFileSync(resolve('src/main.js'), 'utf8');
  const dashboard = readFileSync(resolve('src/dashboard.js'), 'utf8');
  const index = readFileSync(resolve('index.html'), 'utf8');
  assert.doesNotMatch(main, /code\.length\s*<\s*16/);
  assert.doesNotMatch(dashboard, /code\.length\s*<\s*16/);
  assert.doesNotMatch(index, /Min\.\s*16 karakter/);
});

test('pengaturan Tulis Harapan: default, sakelar instan, dan jadwal satu kali', () => {
  const base = Date.parse('2026-12-31T10:00:00.000Z');
  assert.deepEqual(normalizeAppSettings(null), { writing: { enabled: true, schedule: null } });

  const scheduled = {
    enabled: true,
    schedule: { at: '2026-12-31T11:00:00.000Z', enabled: false },
  };
  const before = resolveWritingSettings(scheduled, base);
  assert.equal(before.enabled, true);
  assert.equal(before.source, 'instant');
  assert.equal(before.scheduleApplied, false);
  assert.equal(before.nextChangeAt, '2026-12-31T11:00:00.000Z');

  const after = resolveWritingSettings(scheduled, base + 60 * 60_000);
  assert.equal(after.enabled, false);
  assert.equal(after.source, 'schedule');
  assert.equal(after.scheduleApplied, true);
  assert.equal(after.nextChangeAt, null);

  const publicBefore = publicAppSettings({ writing: scheduled }, base);
  assert.equal(publicBefore.writing.effective.enabled, true);
  assert.equal(publicBefore.writing.schedule.enabled, false);

  const valid = validateWritingSettingsInput(scheduled, { now: base });
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.value, scheduled);

  const past = validateWritingSettingsInput(
    { enabled: true, schedule: { at: new Date(base - 1).toISOString(), enabled: false } },
    { now: base },
  );
  assert.equal(past.ok, false);
  assert.match(past.error, /masa depan/);
  assert.equal(validateWritingSettingsInput({ enabled: 'ya' }, { now: base }).ok, false);
  assert.equal(validateWritingSettingsInput({ enabled: true, schedule: { enabled: true } }, { now: base }).ok, false);
});

test('kontrol reset hanya ada di dasbor admin, bukan halaman pengguna', () => {
  const dashboardHtml = readFileSync(resolve('dashboard.html'), 'utf8');
  const dashboardJs = readFileSync(resolve('src/dashboard.js'), 'utf8');
  const mainJs = readFileSync(resolve('src/main.js'), 'utf8');
  const adminHtml = readFileSync(resolve('admin.html'), 'utf8');
  assert.doesNotMatch(dashboardHtml, /openResetBtn|resetModal|resetVoucher/);
  assert.doesNotMatch(dashboardJs, /resetDatabase|bindResetModal|resetModal/);
  assert.doesNotMatch(mainJs, /resetDatabase/);
  assert.match(adminHtml, /adminOpenResetBtn/);
  assert.match(adminHtml, /resetModal/);
  assert.match(adminHtml, /writingToggleBtn/);
  assert.match(adminHtml, /adminWishList/);
});

test('daftar ucapan: 15–30 bahasa, unik, punya terjemahan lengkap', () => {
  assert.ok(GREETINGS.length >= 15 && GREETINGS.length <= 30);
  assert.equal(GREETINGS.length, 27);
  const codes = new Set(GREETINGS.map((g) => g.code));
  assert.equal(codes.size, GREETINGS.length);
  for (const g of GREETINGS) {
    assert.ok(g.greeting && g.label && g.native && g.motivation && g.meaning, `lengkap: ${g.code}`);
    assert.ok(g.meaning.length >= 20, `terjemahan: ${g.code}`);
  }
});

test('ucapan bahasa daerah dan Jaksel tersedia', () => {
  const codes = new Set(GREETINGS.map((g) => g.code));
  for (const code of ['jv', 'su', 'bbc', 'ban', 'bew', 'hak', 'id-x-jaksel']) {
    assert.ok(codes.has(code), `ucapan tersedia: ${code}`);
  }
  const jv = GREETINGS.find((g) => g.code === 'jv');
  assert.match(jv.motivation, /Ora perlu noleh mburi/);
  assert.match(jv.meaning, /Tak perlu menengok ke belakang/);
});
