import { createSeedWishes } from '../data/seed.js';
import { sanitizeStoredWish } from '../../shared/validation.js';

/**
 * Cache lokal: IndexedDB (utama) dengan fallback localStorage.
 * Data benih hanya ditanam sekali; setelah reset admin, database kosong
 * tidak akan diisi ulang secara otomatis.
 */
const DB_NAME = 'lumen-ny-db';
const DB_VERSION = 1;
const WISHES = 'wishes';
const META = 'meta';
const LS_WISHES = 'lumen_real_wishes_v1';
const LS_META = 'lumen_meta_v1';
const LS_PREF_PREFIX = 'lumen_pref_v1_';

const memory = new Map();
let idbOk = typeof indexedDB !== 'undefined';
let dbPromise = null;
let fallbackSeeded = false;

function lsGet(key, fallbackValue) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallbackValue : JSON.parse(raw);
  } catch {
    return memory.has(key) ? memory.get(key) : fallbackValue;
  }
}

function lsSet(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* kuota/privat */ }
  return value;
}

function openDB() {
  if (!idbOk) return Promise.reject(new Error('IndexedDB tidak tersedia'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (error) { reject(error); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(WISHES)) db.createObjectStore(WISHES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB diblokir'));
  }).catch((error) => {
    idbOk = false;
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

function requestResult(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Transaksi IndexedDB gagal'));
    tx.onabort = () => reject(tx.error || new Error('Transaksi IndexedDB dibatalkan'));
  });
}

function normalizeList(list) {
  return (Array.isArray(list) ? list : []).map(sanitizeStoredWish).filter(Boolean);
}

function seedNow() {
  return createSeedWishes(new Date());
}

async function idbSeed() {
  const db = await openDB();
  const seed = seedNow();
  const tx = db.transaction([WISHES, META], 'readwrite');
  const ws = tx.objectStore(WISHES);
  for (const wish of seed) ws.put(wish);
  tx.objectStore(META).put({ seeded: true, seededAt: new Date().toISOString() }, 'seeded');
  await txDone(tx);
  return seed;
}

function lsSeed() {
  const seed = seedNow();
  lsSet(LS_WISHES, seed);
  lsSet(LS_META, { seeded: true, seededAt: new Date().toISOString() });
  fallbackSeeded = true;
  return seed;
}

function readLocalStorageWishes() {
  const meta = lsGet(LS_META, null);
  if (!meta || meta.seeded !== true) return lsSeed();
  return normalizeList(lsGet(LS_WISHES, []));
}

/** Baca semua harapan dari cache lokal; menanam benih bila pertama kali. */
export async function localGetAll() {
  if (idbOk) {
    try {
      const db = await openDB();
      const readTx = db.transaction([META, WISHES], 'readonly');
      const [meta, all] = await Promise.all([
        requestResult(readTx.objectStore(META).get('seeded')),
        requestResult(readTx.objectStore(WISHES).getAll()),
      ]);
      if (!meta || meta.seeded !== true) return await idbSeed();
      return normalizeList(all);
    } catch {
      idbOk = false;
    }
  }
  return readLocalStorageWishes();
}

/** Tambah satu dokumen ke cache lokal (cache dianggap sudah ada). */
export async function localAdd(wish) {
  const clean = sanitizeStoredWish(wish);
  if (!clean) throw new Error('Dokumen harapan tidak valid.');
  if (idbOk) {
    try {
      const db = await openDB();
      const tx = db.transaction([WISHES, META], 'readwrite');
      tx.objectStore(WISHES).put(clean);
      tx.objectStore(META).put({ seeded: true, updatedAt: new Date().toISOString() }, 'seeded');
      await txDone(tx);
      return clean;
    } catch {
      idbOk = false;
    }
  }
  const list = readLocalStorageWishes();
  lsSet(LS_META, { ...(lsGet(LS_META, {}) || {}), seeded: true });
  lsSet(LS_WISHES, [clean, ...list.filter((w) => w.id !== clean.id)]);
  return clean;
}

/** Ganti seluruh cache lokal (mis. hasil sinkronisasi dari GitHub). */
export async function localReplaceAll(wishes) {
  const list = normalizeList(wishes);
  if (idbOk) {
    try {
      const db = await openDB();
      const tx = db.transaction([WISHES, META], 'readwrite');
      const store = tx.objectStore(WISHES);
      store.clear();
      for (const wish of list) store.put(wish);
      tx.objectStore(META).put({ seeded: true, syncedAt: new Date().toISOString() }, 'seeded');
      await txDone(tx);
      lsSet(LS_WISHES, list);
      return list;
    } catch {
      idbOk = false;
    }
  }
  lsSet(LS_META, { ...(lsGet(LS_META, {}) || {}), seeded: true, syncedAt: new Date().toISOString() });
  lsSet(LS_WISHES, list);
  return list;
}

/** Kosongkan database lokal dan tandai sudah di-seed agar tidak terisi ulang. */
export async function localReset() {
  if (idbOk) {
    try {
      const db = await openDB();
      const tx = db.transaction([WISHES, META], 'readwrite');
      tx.objectStore(WISHES).clear();
      tx.objectStore(META).put({ seeded: true, resetAt: new Date().toISOString() }, 'seeded');
      await txDone(tx);
      lsSet(LS_META, { seeded: true, resetAt: new Date().toISOString() });
      lsSet(LS_WISHES, []);
      return;
    } catch {
      idbOk = false;
    }
  }
  lsSet(LS_META, { seeded: true, resetAt: new Date().toISOString() });
  lsSet(LS_WISHES, []);
  fallbackSeeded = true;
}

export function isFallbackSeeded() {
  return fallbackSeeded;
}

/**
 * Preferensi personal pengguna (mis. status mute/unmute suara).
 * Disimpan di IndexedDB (store META) dengan fallback localStorage.
 */
export async function getPreference(key, fallbackValue = null) {
  const idbKey = `pref:${key}`;
  if (idbOk) {
    try {
      const db = await openDB();
      const tx = db.transaction(META, 'readonly');
      const record = await requestResult(tx.objectStore(META).get(idbKey));
      if (record && Object.prototype.hasOwnProperty.call(record, 'value')) return record.value;
      const lsValue = lsGet(`${LS_PREF_PREFIX}${key}`, undefined);
      return lsValue === undefined ? fallbackValue : lsValue;
    } catch {
      idbOk = false;
    }
  }
  const lsValue = lsGet(`${LS_PREF_PREFIX}${key}`, undefined);
  return lsValue === undefined ? fallbackValue : lsValue;
}

export async function setPreference(key, value) {
  const idbKey = `pref:${key}`;
  const record = { value, updatedAt: new Date().toISOString() };
  lsSet(`${LS_PREF_PREFIX}${key}`, value);
  if (idbOk) {
    try {
      const db = await openDB();
      const tx = db.transaction(META, 'readwrite');
      tx.objectStore(META).put(record, idbKey);
      await txDone(tx);
    } catch {
      idbOk = false;
    }
  }
  return value;
}
