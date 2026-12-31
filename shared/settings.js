/**
 * Pengaturan global aplikasi yang dipakai bersama klien dan server.
 *
 * Dokumen `data/wishes.obf` menyimpan:
 *   settings: { writing: { enabled: boolean, schedule: null | { at, enabled } } }
 *
 * `enabled` adalah sakelar instan. `schedule` adalah perubahan terjadwal satu
 * kali pada waktu ISO tertentu; sebelum waktunya `enabled` tetap berlaku,
 * sesudahnya nilai `schedule.enabled` yang berlaku.
 */

export const DEFAULT_WRITING_SETTINGS = Object.freeze({
  enabled: true,
  schedule: null,
});

function normalizeSchedule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.enabled !== 'boolean') return null;
  const atMs = Date.parse(raw.at);
  if (!Number.isFinite(atMs)) return null;
  return { at: new Date(atMs).toISOString(), enabled: raw.enabled };
}

/** Normalisasi konfigurasi Tulis Harapan (aman untuk data lama/rusak). */
export function normalizeWritingSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_WRITING_SETTINGS.enabled,
    schedule: normalizeSchedule(input.schedule),
  };
}

/** Normalisasi dokumen pengaturan global; menerima `{ writing }` atau langsung writing. */
export function normalizeAppSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const writing = Object.prototype.hasOwnProperty.call(input, 'writing') ? input.writing : input;
  return { writing: normalizeWritingSettings(writing) };
}

/**
 * Validasi input admin sebelum disimpan. Jadwal wajib berada di masa depan
 * agar tidak ada perubahan yang langsung "terlewat" saat disimpan.
 */
export function validateWritingSettingsInput(raw, { now = Date.now() } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Pengaturan Tulis Harapan harus berupa objek.' };
  }
  if (typeof raw.enabled !== 'boolean') {
    return { ok: false, error: 'Status Tulis Harapan harus berupa boolean.' };
  }
  let schedule = null;
  if (raw.schedule !== null && raw.schedule !== undefined) {
    if (typeof raw.schedule !== 'object' || Array.isArray(raw.schedule)) {
      return { ok: false, error: 'Format jadwal tidak valid.' };
    }
    if (typeof raw.schedule.enabled !== 'boolean') {
      return { ok: false, error: 'Aksi jadwal harus berupa aktif atau nonaktif.' };
    }
    const atMs = Date.parse(raw.schedule.at);
    if (!Number.isFinite(atMs)) {
      return { ok: false, error: 'Waktu jadwal tidak valid.' };
    }
    if (atMs <= now) {
      return { ok: false, error: 'Waktu jadwal harus berada di masa depan.' };
    }
    schedule = { at: new Date(atMs).toISOString(), enabled: raw.schedule.enabled };
  }
  return { ok: true, value: { enabled: raw.enabled, schedule } };
}

/** Hitung status Tulis Harapan yang berlaku pada `now`. */
export function resolveWritingSettings(raw, now = Date.now()) {
  const writing = normalizeWritingSettings(raw);
  const schedule = writing.schedule;
  if (schedule) {
    const scheduleMs = Date.parse(schedule.at);
    if (now >= scheduleMs) {
      return {
        enabled: schedule.enabled,
        source: 'schedule',
        scheduled: true,
        scheduleApplied: true,
        schedule,
        nextChangeAt: null,
        nextChangeEnabled: null,
      };
    }
    return {
      enabled: writing.enabled,
      source: 'instant',
      scheduled: true,
      scheduleApplied: false,
      schedule,
      nextChangeAt: schedule.at,
      nextChangeEnabled: schedule.enabled,
    };
  }
  return {
    enabled: writing.enabled,
    source: 'instant',
    scheduled: false,
    scheduleApplied: false,
    schedule: null,
    nextChangeAt: null,
    nextChangeEnabled: null,
  };
}

/** Bentuk publik pengaturan untuk response API dan UI. */
export function publicAppSettings(raw, now = Date.now()) {
  const normalized = normalizeAppSettings(raw);
  return {
    writing: {
      enabled: normalized.writing.enabled,
      schedule: normalized.writing.schedule,
      effective: resolveWritingSettings(normalized.writing, now),
    },
  };
}

export function writingDisabledMessage() {
  return 'Tulis Harapan sedang dinonaktifkan oleh admin.';
}
