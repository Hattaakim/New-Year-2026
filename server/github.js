import { decodeDocument, encodeDocument, emptyDocument } from './obfuscation.js';
import { normalizeAppSettings, resolveWritingSettings } from '../shared/settings.js';

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
    this.status = 503;
    this.code = 'storage_not_configured';
  }
}

export class GitHubError extends Error {
  constructor(message, status = 502, code = 'github_error') {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.code = code;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Baca konfigurasi dari environment. Token PAT tidak pernah dikirim ke klien. */
export function getStorageConfig() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO
    || (process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG
      ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}`
      : '');
  const branch = process.env.GITHUB_BRANCH || process.env.VERCEL_GIT_COMMIT_REF || 'main';
  const dataPath = (process.env.GITHUB_DATA_PATH || 'data/wishes.obf').replace(/^\/+/, '');
  const key = process.env.DATA_XOR_KEY || '';
  const apiUrl = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
  const missing = [];
  if (!token) missing.push('GITHUB_TOKEN');
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) missing.push('GITHUB_REPO');
  if (!key) missing.push('DATA_XOR_KEY');
  if (missing.length) {
    throw new ConfigError(`Penyimpanan GitHub belum dikonfigurasi: ${missing.join(', ')}.`);
  }
  return { token, repo, branch, dataPath, key, apiUrl };
}

function contentsUrl(cfg, path) {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return `${cfg.apiUrl}/repos/${cfg.repo}/contents/${encoded}`;
}

async function githubFetch(cfg, url, options = {}) {
  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'lumen-newyear-serverless',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    throw new GitHubError(`Tidak dapat menghubungi GitHub: ${error.message}`, 502, 'github_unreachable');
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { res, data };
}

async function readFile(cfg, path, { optional = false } = {}) {
  const url = `${contentsUrl(cfg, path)}?ref=${encodeURIComponent(cfg.branch)}`;
  const { res, data } = await githubFetch(cfg, url);
  if (res.status === 404 && optional) return null;
  if (!res.ok) {
    throw new GitHubError(`Gagal membaca ${path} dari GitHub (HTTP ${res.status}).`, res.status === 404 ? 502 : 502, 'github_read_failed');
  }
  if (!data || typeof data.content !== 'string') {
    throw new GitHubError(`Berkas ${path} tidak memiliki konten yang dapat dibaca.`, 502, 'github_invalid_content');
  }
  const text = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
  return { sha: data.sha || null, text, path: data.path || path };
}

async function writeFile(cfg, { path, text, sha = null, message }) {
  const body = {
    message,
    content: Buffer.from(text, 'utf8').toString('base64'),
    branch: cfg.branch,
  };
  if (sha) body.sha = sha;
  const { res, data } = await githubFetch(cfg, contentsUrl(cfg, path), {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const messageText = data?.message || `HTTP ${res.status}`;
    const conflict = res.status === 409 || (res.status === 422 && /sha|not match|already exists|reference/i.test(messageText));
    const error = new GitHubError(`Gagal menulis ${path} ke GitHub: ${messageText}`, conflict ? 409 : 502, conflict ? 'github_conflict' : 'github_write_failed');
    error.conflict = conflict;
    throw error;
  }
  return { sha: data?.content?.sha || null, commit: data?.commit?.sha || null };
}

function backupPathFor(dataPath, stamp) {
  const dir = dataPath.includes('/') ? dataPath.slice(0, dataPath.lastIndexOf('/')) : '';
  const prefix = dir ? `${dir}/backups` : 'backups';
  return `${prefix}/wishes-backup-${stamp}.obf`;
}

/** Dokumen saat ini; jika belum ada, kembalikan dokumen kosong tanpa SHA. */
export async function loadDocument(config = getStorageConfig()) {
  const file = await readFile(config, config.dataPath, { optional: true });
  if (!file || !file.text.trim()) {
    return { doc: emptyDocument(null), sha: null, exists: false };
  }
  let doc;
  try {
    doc = decodeDocument(file.text, config.key);
  } catch (error) {
    throw new GitHubError(`Berkas data tidak dapat didekode: ${error.message}`, 500, 'decode_failed');
  }
  return { doc, sha: file.sha, exists: true };
}

/**
 * Mutasi dokumen dengan optimistic concurrency: baca SHA terbaru → ubah →
 * commit. Jika commit bentrok (409/422) karena pengguna lain menulis lebih
 * dulu, ulangi dari awal dengan SHA terbaru + backoff.
 */
export async function mutateDocument(mutator, { message = 'chore(data): perbarui harapan', maxAttempts = 5 } = {}, config = getStorageConfig()) {
  let lastError;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const { doc, sha } = await loadDocument(config);
    const working = structuredClone(doc);
    const result = await mutator(working, { attempt, config });
    working.updatedAt = new Date().toISOString();
    const nextDoc = result?.doc || working;
    const encoded = encodeDocument(nextDoc, config.key);
    try {
      const commit = await writeFile(config, { path: config.dataPath, text: encoded, sha, message });
      return { doc: nextDoc, sha: commit.sha, commit: commit.commit, attempts: attempt + 1, meta: result?.meta || null };
    } catch (error) {
      lastError = error;
      if (!error.conflict || attempt === maxAttempts - 1) throw error;
      await sleep(60 * 2 ** attempt + Math.floor(Math.random() * 90));
    }
  }
  throw lastError;
}

export async function appendWish(wish, config = getStorageConfig()) {
  return mutateDocument((doc) => {
    if (!Array.isArray(doc.wishes)) doc.wishes = [];
    const writing = resolveWritingSettings(normalizeAppSettings(doc.settings).writing);
    if (!writing.enabled) {
      throw new GitHubError('Tulis Harapan sedang dinonaktifkan oleh admin.', 403, 'writing_disabled');
    }
    doc.settings = normalizeAppSettings(doc.settings);
    if (doc.wishes.length >= 5000) {
      throw new GitHubError('Kapasitas dinding harapan sudah penuh (5.000 dokumen).', 507, 'capacity_full');
    }
    doc.wishes.unshift(wish);
    return { doc };
  }, { message: 'feat(wishes): tambah satu harapan tahun baru' }, config);
}

/** Perbarui pengaturan global aplikasi di dokumen data. */
export async function updateAppSettings(settings, config = getStorageConfig()) {
  return mutateDocument((doc) => {
    doc.settings = normalizeAppSettings(settings);
    return { doc, meta: { settings: doc.settings } };
  }, { message: 'chore(settings): perbarui pengaturan global aplikasi' }, config);
}

/** Hapus harapan berdasarkan daftar id (satuan atau bulk) dalam satu commit. */
export async function deleteWishesByIds(ids, config = getStorageConfig()) {
  const targets = new Set((Array.isArray(ids) ? ids : []).map((id) => String(id)));
  return mutateDocument((doc) => {
    const before = Array.isArray(doc.wishes) ? doc.wishes : [];
    const deletedIds = [];
    const remaining = [];
    for (const wish of before) {
      if (targets.has(String(wish?.id))) deletedIds.push(wish.id);
      else remaining.push(wish);
    }
    doc.wishes = remaining;
    return {
      doc,
      meta: { deletedIds, deletedCount: deletedIds.length, remaining: remaining.length },
    };
  }, { message: 'chore(wishes): hapus harapan terpilih' }, config);
}

/**
 * Reset database: buat backup obfuscated di folder backups/ lalu tulis dokumen
 * kosong. Jika commit reset bentrok, seluruh langkah diulang dengan snapshot
 * terbaru agar tidak ada harapan yang hilang dari backup.
 */
export async function resetWishes(config = getStorageConfig()) {
  let lastError;
  for (let attempt = 0; attempt < 5; attempt++) {
    const { doc, sha } = await loadDocument(config);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    let backupFile = null;
    if (doc.wishes.length > 0) {
      backupFile = backupPathFor(config.dataPath, stamp) + (attempt ? `-${attempt + 1}` : '');
      await writeFile(config, {
        path: backupFile,
        text: encodeDocument(doc, config.key),
        message: `chore(backup): arsipkan ${doc.wishes.length} harapan sebelum reset`,
      });
    }
    const nextDoc = {
      version: 1,
      updatedAt: new Date().toISOString(),
      wishes: [],
      settings: normalizeAppSettings(doc.settings),
    };
    try {
      const commit = await writeFile(config, {
        path: config.dataPath,
        text: encodeDocument(nextDoc, config.key),
        sha,
        message: `chore(data): reset database harapan${backupFile ? ' (backup tersimpan)' : ''}`,
      });
      return { backup: doc, backupFile, doc: nextDoc, sha: commit.sha, commit: commit.commit, attempts: attempt + 1 };
    } catch (error) {
      lastError = error;
      if (!error.conflict || attempt === 4) throw error;
      await sleep(80 * 2 ** attempt + Math.floor(Math.random() * 90));
    }
  }
  throw lastError;
}

/** Backup cadangan untuk pengujian lokal tanpa GitHub. */
export async function getBackupFile(config = getStorageConfig()) {
  const file = await readFile(config, config.dataPath, { optional: true });
  if (!file || !file.text.trim()) return null;
  return decodeDocument(file.text, config.key);
}
