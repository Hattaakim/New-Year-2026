import { DEMO_SESSION_KEY, DEMO_SLIDER_DEFAULT, DEMO_SLIDER_KEY } from '../config.js';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

const session = {
  get(key) {
    try { return globalThis.sessionStorage?.getItem(key) ?? null; } catch { return null; }
  },
  set(key, value) {
    try { globalThis.sessionStorage?.setItem(key, String(value)); } catch { /* private mode */ }
  },
  remove(key) {
    try { globalThis.sessionStorage?.removeItem(key); } catch { /* private mode */ }
  },
};

const state = {
  active: false,
  slider: DEMO_SLIDER_DEFAULT,
  virtualStart: 0,
  realStart: 0,
};

function clampSlider(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEMO_SLIDER_DEFAULT;
  return Math.min(1000, Math.max(0, Math.round(n)));
}

/**
 * Tahun baru yang sedang dituju berdasarkan tanggal internal perangkat.
 * Jika hari ini 1 Januari, tahun berjalan sedang dirayakan; selain itu
 * targetnya adalah 1 Januari tahun berikutnya.
 */
export function simulationYear(realMs = Date.now()) {
  const d = new Date(realMs);
  return d.getMonth() === 0 && d.getDate() === 1 ? d.getFullYear() : d.getFullYear() + 1;
}

/**
 * Peta penggeser waktu Demo Mode (0–1000) ke waktu virtual lokal:
 *   0–399    : 31 Des 20:00:00 → 22:59:50  (sebelum 23:00, dasbor terkunci)
 *   400–799  : 31 Des 23:00:00 → 23:59:50  (pra-perayaan)
 *   800–1000 : 31 Des 23:59:50 → 1 Jan 00:00:10 (tepat 00:00 di nilai 900)
 */
export function sliderToVirtualMs(value, simYear = simulationYear()) {
  const v = clampSlider(value);
  const y = simYear;
  if (v < 400) {
    const a = new Date(y - 1, 11, 31, 20, 0, 0, 0).getTime();
    const b = new Date(y - 1, 11, 31, 22, 59, 50, 0).getTime();
    return Math.round(a + (b - a) * (v / 400));
  }
  if (v < 800) {
    const a = new Date(y - 1, 11, 31, 23, 0, 0, 0).getTime();
    const b = new Date(y - 1, 11, 31, 23, 59, 50, 0).getTime();
    return Math.round(a + (b - a) * ((v - 400) / 400));
  }
  const a = new Date(y - 1, 11, 31, 23, 59, 50, 0).getTime();
  const b = new Date(y, 0, 1, 0, 0, 10, 0).getTime();
  return Math.round(a + (b - a) * ((v - 800) / 200));
}

/** Muat status Demo Mode dari sessionStorage. Panggil sekali saat halaman mulai. */
export function initClock() {
  state.active = DEMO_SESSION_KEY ? session.get(DEMO_SESSION_KEY) === '1' : false;
  if (state.active) {
    const raw = session.get(DEMO_SLIDER_KEY);
    state.slider = clampSlider(raw === null ? DEMO_SLIDER_DEFAULT : raw);
    state.virtualStart = sliderToVirtualMs(state.slider, simulationYear(Date.now()));
    state.realStart = Date.now();
  }
  return { ...state };
}

export function isDemo() {
  return state.active;
}

export function getDemoSlider() {
  return state.slider;
}

export function enableDemo(slider = DEMO_SLIDER_DEFAULT) {
  state.active = true;
  state.slider = clampSlider(slider);
  session.set(DEMO_SESSION_KEY, '1');
  session.set(DEMO_SLIDER_KEY, state.slider);
  state.virtualStart = sliderToVirtualMs(state.slider, simulationYear(Date.now()));
  state.realStart = Date.now();
  emitClock('demo:on');
}

export function disableDemo() {
  state.active = false;
  session.remove(DEMO_SESSION_KEY);
  emitClock('demo:off');
}

export function setDemoSlider(value) {
  state.slider = clampSlider(value);
  if (!state.active) return;
  session.set(DEMO_SLIDER_KEY, state.slider);
  state.virtualStart = sliderToVirtualMs(state.slider, simulationYear(Date.now()));
  state.realStart = Date.now();
  emitClock('demo:slider');
}

function emitClock(detail) {
  try {
    globalThis.dispatchEvent?.(new CustomEvent('lumen:clock', { detail }));
  } catch { /* lingkungan tanpa window */ }
}

/** Waktu sekarang (nyata atau virtual). Selalu maju secara real-time. */
export function nowMs() {
  if (!state.active) return Date.now();
  return state.virtualStart + (Date.now() - state.realStart);
}

export function now() {
  return new Date(nowMs());
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Konteks tahun baru untuk waktu tertentu.
 * phase: 'locked' | 'preray' | 'celebration'
 */
export function getNewYearContext(input = nowMs()) {
  const ms = input instanceof Date ? input.getTime() : Number(input);
  const d = new Date(ms);
  const y = d.getFullYear();
  const isJan1 = d.getMonth() === 0 && d.getDate() === 1;
  let targetYear;
  let targetMs;
  let accessStartMs;
  let phase;

  if (isJan1) {
    targetYear = y;
    targetMs = new Date(y, 0, 1, 0, 0, 0, 0).getTime();
    accessStartMs = new Date(y - 1, 11, 31, 23, 0, 0, 0).getTime();
    phase = 'celebration';
  } else {
    targetYear = y + 1;
    targetMs = new Date(y + 1, 0, 1, 0, 0, 0, 0).getTime();
    accessStartMs = new Date(y, 11, 31, 23, 0, 0, 0).getTime();
    phase = ms >= accessStartMs ? 'preray' : 'locked';
  }

  const remainingMs = Math.max(0, targetMs - ms);
  const accessRemainingMs = Math.max(0, accessStartMs - ms);
  const yearStartMs = new Date(targetYear - 1, 0, 1, 0, 0, 0, 0).getTime();
  const yearEndMs = targetMs;
  const yearProgress = phase === 'celebration'
    ? 1
    : Math.min(1, Math.max(0, (ms - yearStartMs) / (yearEndMs - yearStartMs)));

  return {
    nowMs: ms,
    phase,
    targetYear,
    targetMs,
    accessStartMs,
    remainingMs,
    accessRemainingMs,
    yearProgress,
    isCelebration: phase === 'celebration',
    isPreray: phase === 'preray',
    isLocked: phase === 'locked',
    dashboardOpen: phase !== 'locked',
  };
}

/** Pecah sisa waktu menjadi hari/jam/menit/detik (dibulatkan ke bawah). */
export function getCountdownParts(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    totalSeconds: total,
  };
}

export function formatCountdown(ms) {
  const p = getCountdownParts(ms);
  return {
    days: String(p.days).padStart(2, '0'),
    hours: pad2(p.hours),
    minutes: pad2(p.minutes),
    seconds: pad2(p.seconds),
  };
}

/** "21:30:12" atau "340 hari 21:30:12" untuk akses dasbor. */
export function formatAccessRemaining(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hh = pad2(Math.floor((total % 86400) / 3600));
  const mm = pad2(Math.floor((total % 3600) / 60));
  const ss = pad2(total % 60);
  return days > 0 ? `${days} hari ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

export function formatClock(ms) {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Waktu lokal';
  } catch {
    return 'Waktu lokal';
  }
}

export function formatDateId(ms, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  try {
    return new Intl.DateTimeFormat('id-ID', options).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

export function formatDateTimeId(ms) {
  return `${formatDateId(ms, { day: 'numeric', month: 'short', year: 'numeric' })} · ${formatClock(ms)}`;
}

export function formatRelativeId(timestamp, baseMs = nowMs()) {
  const then = new Date(timestamp).getTime();
  if (!Number.isFinite(then)) return 'baru saja';
  const diff = Math.max(0, baseMs - then);
  const mins = Math.floor(diff / MINUTE_MS);
  if (mins < 1) return 'baru saja';
  if (mins < 60) return `${mins} mnt lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari lalu`;
  return formatDateId(then, { day: 'numeric', month: 'short' });
}

/** Label tahap untuk banner demo. */
export function demoStageLabel(ctx) {
  if (ctx.phase === 'celebration') return 'Tahun Baru tiba — perayaan penuh';
  if (ctx.phase === 'preray') return 'Pra-perayaan — dasbor terbuka';
  return 'Sebelum 23:00 — dasbor terkunci';
}

export const DEMO_PRESETS = [
  { value: 0, label: '20:00' },
  { value: 400, label: '23:00' },
  { value: 600, label: '23:30' },
  { value: 800, label: '23:59:50' },
  { value: 900, label: '00:00:00' },
  { value: 950, label: '00:00:05' },
];
