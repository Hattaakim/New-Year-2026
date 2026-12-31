import { VOUCHER_SHA256 } from './config.js';
import { COUNTRIES, countryName, flagEmoji } from './data/countries.js';
import {
  enableDemo, disableDemo, formatAccessRemaining, formatCountdown, formatDateId,
  formatClock, formatDateTimeId, getDemoSlider, getNewYearContext, initClock, isDemo, localTimeZone, nowMs,
} from './lib/clock.js';
import { initVoice } from './lib/voice.js';
import { mountSoundToggle, sound } from './lib/audio.js';
import { mountDemoBar, startClockTicker } from './lib/session.js';
import { createWish, getAllWishes, getClientRateLimit, sourceLabel, summarizeWishes } from './lib/data.js';
import { detectCountry, setManualCountry } from './lib/geo.js';
import { LIMITS, charLength, sanitizeText, validateWishInput } from '../shared/validation.js';
import { sha256Hex } from './lib/sha256.js';
import {
  $, $$, toast, openModal, closeModal, setButtonLoading, showFieldError,
  sessionGet, sessionSet, prefersReducedMotion,
} from './lib/ui.js';
import { Fireworks } from './lib/fireworks.js';
import { renderWishCards } from './lib/cards.js';
import { openQuoteModal } from './lib/quoteModal.js';
import { resolveWritingSettings, writingDisabledMessage } from '../shared/settings.js';

const pad2 = (n) => String(n).padStart(2, '0');

/* -------------------------------------------------------------------------- */
/*                                   Elemen                                   */
/* -------------------------------------------------------------------------- */

const el = {
  // header
  soundToggle: $('#soundToggle'),
  settingsBtn: $('#settingsBtn'),
  localClock: $('#localClock'),
  tzLabel: $('#tzLabel'),
  // countdown
  heroKicker: $('#heroKicker'),
  phaseBadge: $('#phaseBadge'),
  kicker: $('.kicker'),
  targetDateLine: $('#targetDateLine'),
  targetYearDisplay: $('#targetYearDisplay'),
  countdownTz: $('#countdownTz'),
  countdownPanel: $('.countdown'),
  cdDays: $('#cdDays'),
  cdHours: $('#cdHours'),
  cdMinutes: $('#cdMinutes'),
  cdSeconds: $('#cdSeconds'),
  currentYearLabel: $('#currentYearLabel'),
  yearProgressLabel: $('#yearProgressLabel'),
  yearProgressBar: $('#yearProgressBar'),
  yearProgressTrack: $('#yearProgressTrack'),
  countdownNote: $('#countdownNote'),
  // gate
  dashLockedBtn: $('#dashboardLockedBtn'),
  dashUnlockCountdown: $('#dashUnlockCountdown'),
  dashActiveLink: $('#dashboardActiveLink'),
  dashActiveTitle: $('#dashActiveTitle'),
  dashActiveSub: $('#dashActiveSub'),
  // actions
  openWishBtn: $('#openWishBtn'),
  openWishBtn2: $('#openWishBtn2'),
  writeClosedNotice: $('#writeClosedNotice'),
  // latest
  latestStats: $('#latestStats'),
  latestGrid: $('#latestGrid'),
  latestScroll: $('#latestScroll'),
  latestMore: $('#latestMore'),
  footerYear: $('#footerYear'),
  // celebration
  celebration: $('#celebration'),
  celebrationCanvas: $('#celebrationCanvas'),
  celebrationYear: $('#celebrationYear'),
  celebrationSub: $('#celebrationSub'),
  celebrationWishBtn: $('#celebrationWishBtn'),
  celebrationClose: $('#celebrationClose'),
};

const state = {
  lastPhase: null,
  lastSeconds: '',
  lastTargetYear: null,
  lastProgressLabel: '',
  fw: null,
  celebrationOpen: false,
  celebrationCloseTimer: 0,
  latestWishes: [],
  latestRendered: 0,
  latestScrollBound: false,
  appSettings: null,
  writingKey: '',
  writingEffective: { enabled: true },
};

/* -------------------------------------------------------------------------- */
/*                                   Ticker                                   */
/* -------------------------------------------------------------------------- */

function setText(node, value) {
  if (node && node.textContent !== value) node.textContent = value;
}

/* -------------------------------------------------------------------------- */
/*                        Status global Tulis Harapan                        */
/* -------------------------------------------------------------------------- */

function applyWritingSettings(settings, { force = false } = {}) {
  if (settings) state.appSettings = settings;
  const raw = state.appSettings?.writing || { enabled: true, schedule: null };
  const effective = resolveWritingSettings(raw, Date.now());
  const key = [effective.enabled, effective.source, effective.scheduleApplied, effective.nextChangeAt || ''].join('|');
  if (!force && key === state.writingKey) return effective;

  state.writingKey = key;
  state.writingEffective = effective;
  const disabled = !effective.enabled;
  const buttons = [el.openWishBtn, el.openWishBtn2, el.celebrationWishBtn].filter(Boolean);
  buttons.forEach((btn) => {
    btn.disabled = disabled;
    btn.classList.toggle('is-writing-closed', disabled);
    if (disabled) {
      if (btn.dataset.baseTitle === undefined) btn.dataset.baseTitle = btn.getAttribute('title') || '';
      btn.setAttribute('title', 'Tulis Harapan sedang dinonaktifkan oleh admin.');
      btn.setAttribute('aria-disabled', 'true');
    } else {
      btn.removeAttribute('aria-disabled');
      if (btn.dataset.baseTitle !== undefined) {
        const base = btn.dataset.baseTitle;
        if (base) btn.setAttribute('title', base); else btn.removeAttribute('title');
      }
    }
  });

  if (el.writeClosedNotice) {
    if (disabled) {
      let message = `${writingDisabledMessage()} Fitur Tulis Harapan akan tersedia kembali setelah admin mengaktifkannya.`;
      if (effective.nextChangeAt) {
        const time = formatDateTimeId(Date.parse(effective.nextChangeAt));
        const action = effective.nextChangeEnabled ? 'diaktifkan' : 'dinonaktifkan';
        message += ` Perubahan terjadwal: ${action} pada ${time}.`;
      }
      el.writeClosedNotice.textContent = message;
      el.writeClosedNotice.hidden = false;
    } else {
      el.writeClosedNotice.textContent = '';
      el.writeClosedNotice.hidden = true;
    }
  }

  if (disabled && wish.modal && !wish.modal.hidden) {
    showFormError(writingDisabledMessage(), 'writing');
  }
  return effective;
}

function updateCountdown(ctx) {
  const tz = state.tzLabel || localTimeZone();
  if (state.lastTargetYear !== ctx.targetYear) {
    state.lastTargetYear = ctx.targetYear;
    $$('[data-target-year]').forEach((node) => { node.textContent = String(ctx.targetYear); });
    setText(el.targetYearDisplay, String(ctx.targetYear));
  }

  const parts = formatCountdown(ctx.remainingMs);
  setText(el.cdDays, parts.days);
  setText(el.cdHours, parts.hours);
  setText(el.cdMinutes, parts.minutes);
  if (el.cdSeconds && state.lastSeconds !== parts.seconds) {
    state.lastSeconds = parts.seconds;
    el.cdSeconds.textContent = parts.seconds;
    if (!prefersReducedMotion()) {
      el.cdSeconds.classList.remove('is-tick');
      void el.cdSeconds.offsetWidth;
      el.cdSeconds.classList.add('is-tick');
    }
  }

  setText(el.targetDateLine, formatDateId(ctx.targetMs, { day: 'numeric', month: 'long' }));
  setText(el.countdownTz, tz);
  if (el.countdownTz) el.countdownTz.title = `Target: 1 Januari ${ctx.targetYear} pukul 00.00 waktu lokal (${tz})`;

  const yearPct = ctx.yearProgress * 100;
  if (el.yearProgressBar) el.yearProgressBar.style.width = `${yearPct.toFixed(2)}%`;
  const pctLabel = `${yearPct.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  if (state.lastProgressLabel !== pctLabel) {
    state.lastProgressLabel = pctLabel;
    setText(el.yearProgressLabel, pctLabel);
    el.yearProgressTrack?.setAttribute('aria-valuenow', String(Math.round(yearPct)));
  }
  setText(el.currentYearLabel, String(ctx.isCelebration ? ctx.targetYear : ctx.targetYear - 1));

  // Kicker & fase
  let kickerText;
  let phaseText;
  let note;
  if (ctx.isLocked) {
    kickerText = `MENUJU 1 JANUARI ${ctx.targetYear}`;
    phaseText = 'Malam masih tenang';
    note = 'Akses Dasbor terbuka pukul 23.00 waktu lokal pada 31 Desember.';
  } else if (ctx.isPreray) {
    kickerText = `MENUJU 1 JANUARI ${ctx.targetYear}`;
    phaseText = 'Pra-perayaan telah dibuka';
    note = 'Pra-perayaan dimulai. Dasbor sudah terbuka — masuk dan jelajahi semesta.';
  } else {
    kickerText = `TAHUN BARU ${ctx.targetYear} TELAH TIBA`;
    phaseText = 'Selamat Tahun Baru!';
    note = `Selamat Tahun Baru ${ctx.targetYear}! Semoga tahun ini membawa keberanian dan kehangatan.`;
  }
  setText(el.heroKicker, kickerText);
  setText(el.phaseBadge, phaseText);
  setText(el.countdownNote, note);
  el.kicker?.classList.toggle('is-preray', ctx.isPreray);
  el.kicker?.classList.toggle('is-celebration', ctx.isCelebration);
  el.countdownPanel?.classList.toggle('is-celebration', ctx.isCelebration);

  // Gerbang dasbor
  const locked = ctx.isLocked;
  if (el.dashLockedBtn) {
    el.dashLockedBtn.hidden = !locked;
    el.dashLockedBtn.disabled = locked;
  }
  if (el.dashActiveLink) el.dashActiveLink.hidden = locked;
  if (locked) {
    setText(el.dashUnlockCountdown, `Terbuka dalam ${formatAccessRemaining(ctx.accessRemainingMs)}`);
  } else if (ctx.isCelebration) {
    setText(el.dashActiveTitle, 'Rayakan di Dasbor');
    setText(el.dashActiveSub, `Tahun Baru ${ctx.targetYear} telah tiba`);
  } else {
    setText(el.dashActiveTitle, 'Masuk ke Dasbor');
    setText(el.dashActiveSub, 'Peta harapan & tata surya 3D');
  }
}

function onTick(ctx) {
  updateCountdown(ctx);
  updateLocalClock();
  checkCelebration(ctx);
  applyWritingSettings();
}

function updateLocalClock() {
  if (!el.localClock) return;
  setText(el.localClock, formatClock(nowMs()));
}

/* -------------------------------------------------------------------------- */
/*                                 Perayaan                                   */
/* -------------------------------------------------------------------------- */

function ensureFireworks() {
  if (state.fw || !el.celebrationCanvas) return state.fw;
  const mobile = window.matchMedia('(max-width: 720px)').matches;
  state.fw = new Fireworks(el.celebrationCanvas, {
    density: mobile ? 0.7 : 1,
    maxParticles: mobile ? 720 : 1400,
  });
  return state.fw;
}

function triggerCelebration(ctx) {
  if (!el.celebration) return;
  clearTimeout(state.celebrationCloseTimer);
  el.celebration.hidden = false;
  el.celebration.classList.remove('is-leaving');
  state.celebrationOpen = true;
  document.body.classList.add('celebration-open');
  setText(el.celebrationYear, String(ctx.targetYear));
  setText(el.celebrationSub, 'Semoga tahun ini membawa keberanian, kehangatan, dan harapan yang tumbuh.');
  ensureFireworks()?.start();
  sound.playChime();
  if (sound.isEnabled()) {
    [650, 1500, 2400].forEach((delay) => setTimeout(() => sound.playFirework(), delay));
  }
  requestAnimationFrame(() => {
    const target = document.getElementById('celebrationDashLink') || el.celebrationClose;
    try { target?.focus({ preventScroll: true }); } catch { /* ignore */ }
  });
}

function closeCelebration() {
  if (!state.celebrationOpen || !el.celebration) return;
  state.celebrationOpen = false;
  el.celebration.classList.add('is-leaving');
  document.body.classList.remove('celebration-open');
  state.celebrationCloseTimer = setTimeout(() => {
    el.celebration.hidden = true;
    el.celebration.classList.remove('is-leaving');
    state.fw?.stop();
    try { el.openWishBtn?.focus({ preventScroll: true }); } catch { /* ignore */ }
  }, 460);
}

function checkCelebration(ctx) {
  const prev = state.lastPhase;
  state.lastPhase = ctx.phase;
  if (ctx.phase !== 'celebration') return;
  const real = !isDemo();
  const seenKey = `lumen_celeb_seen_${ctx.targetYear}`;
  const seen = sessionGet(seenKey, false);
  const crossed = prev !== null && prev !== 'celebration';
  const firstLoad = prev === null;
  if (crossed || (firstLoad && (!real || !seen))) {
    // Saat demo, beri jeda kecil agar transisi slider terasa mulus.
    if (crossed && isDemo()) setTimeout(() => triggerCelebration(ctx), 260);
    else triggerCelebration(ctx);
  }
  if (real) sessionSet(seenKey, true);
}

function initCelebration() {
  el.celebrationClose?.addEventListener('click', closeCelebration);
  el.celebrationWishBtn?.addEventListener('click', () => {
    closeCelebration();
    setTimeout(() => openWishModal(), 380);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.celebrationOpen) closeCelebration();
  });
}

/* -------------------------------------------------------------------------- */
/*                              Harapan terbaru                              */
/* -------------------------------------------------------------------------- */

let latestSeq = 0;
const LATEST_BATCH_SIZE = 4;

function updateLatestMore() {
  if (!el.latestMore) return;
  const total = state.latestWishes.length;
  if (!total) {
    el.latestMore.hidden = true;
    el.latestMore.disabled = true;
    el.latestMore.textContent = '';
    return;
  }
  const done = state.latestRendered >= total;
  el.latestMore.hidden = false;
  el.latestMore.disabled = done;
  el.latestMore.classList.toggle('is-done', done);
  el.latestMore.textContent = done
    ? `${total} harapan telah ditampilkan`
    : `Menampilkan ${state.latestRendered} dari ${total} harapan — gulir atau klik untuk memuat lebih banyak`;
}

function appendLatestBatch() {
  const total = state.latestWishes.length;
  if (state.latestRendered >= total) {
    updateLatestMore();
    return false;
  }
  const next = state.latestWishes.slice(state.latestRendered, state.latestRendered + LATEST_BATCH_SIZE);
  renderWishCards(el.latestGrid, next, {
    baseMs: nowMs(),
    append: true,
    indexOffset: state.latestRendered,
    onSelect: openQuoteModal,
  });
  state.latestRendered += next.length;
  updateLatestMore();
  return state.latestRendered < total;
}

/** Pastikan area gulir benar-benar dapat di-scroll sebelum lazy load dimulai. */
function fillLatestScroll() {
  if (!el.latestScroll) return;
  let guard = 0;
  while (
    state.latestRendered < state.latestWishes.length
    && el.latestScroll.scrollHeight <= el.latestScroll.clientHeight + 8
    && guard < 6
  ) {
    if (!appendLatestBatch()) break;
    guard += 1;
  }
}

function setupLatestLazy() {
  if (!el.latestScroll) return;
  if (!state.latestScrollBound) {
    state.latestScrollBound = true;
    el.latestScroll.addEventListener('scroll', () => {
      if (state.latestRendered >= state.latestWishes.length) return;
      const nearBottom = el.latestScroll.scrollTop + el.latestScroll.clientHeight >= el.latestScroll.scrollHeight - 140;
      if (nearBottom) appendLatestBatch();
    }, { passive: true });
    if (el.latestMore) {
      el.latestMore.addEventListener('click', () => {
        if (state.latestRendered < state.latestWishes.length) appendLatestBatch();
      });
    }
  }
}

async function loadLatest() {
  if (!el.latestGrid) return;
  const seq = ++latestSeq;
  let result;
  try {
    result = await getAllWishes({ demo: isDemo() });
  } catch {
    if (seq !== latestSeq) return;
    el.latestGrid.replaceChildren();
    if (el.latestMore) { el.latestMore.hidden = true; el.latestMore.textContent = ''; }
    const empty = document.createElement('div');
    empty.className = 'latest-empty';
    empty.textContent = 'Belum dapat memuat harapan. Coba muat ulang halaman.';
    el.latestGrid.append(empty);
    return;
  }
  if (seq !== latestSeq) return;
  const { wishes, source } = result;
  applyWritingSettings(result.settings, { force: true });
  state.latestWishes = wishes;
  state.latestRendered = 0;
  el.latestGrid.replaceChildren();
  if (el.latestScroll) el.latestScroll.scrollTop = 0;

  if (wishes.length) {
    appendLatestBatch();
    fillLatestScroll();
    setupLatestLazy();
  } else {
    const empty = document.createElement('div');
    empty.className = 'latest-empty';
    empty.textContent = 'Belum ada harapan malam ini. Jadilah yang pertama menulis untuk tahun yang baru.';
    el.latestGrid.replaceChildren(empty);
    updateLatestMore();
  }
  const summary = summarizeWishes(wishes);
  const badge = isDemo() ? 'sandbox demo' : source === 'github' ? 'tersinkron GitHub' : 'tersimpan lokal';
  setText(el.latestStats, `${summary.total} harapan · ${summary.countries} negara · ${badge}`);
}

/* -------------------------------------------------------------------------- */
/*                                Modal Harapan                              */
/* -------------------------------------------------------------------------- */

const wish = {
  modal: $('#wishModal'),
  formWrap: $('#wishFormWrap'),
  form: $('#wishForm'),
  alias: $('#wishAlias'),
  quote: $('#wishQuote'),
  country: $('#wishCountry'),
  aliasCounter: $('#aliasCounter'),
  quoteCounter: $('#quoteCounter'),
  aliasError: $('#aliasError'),
  quoteError: $('#quoteError'),
  countryError: $('#countryError'),
  formError: $('#wishFormError'),
  geoStatus: $('#geoStatus'),
  submit: $('#wishSubmit'),
  success: $('#wishSuccess'),
  successQuote: $('#wishSuccessQuote'),
  successMeta: $('#wishSuccessMeta'),
  successTitle: $('#wishSuccessTitle'),
  successClose: $('#wishSuccessClose'),
  writeAnother: $('#wishWriteAnother'),
};

const wishState = {
  countriesLoaded: false,
  countryTouched: false,
  countryToken: 0,
  submitting: false,
  cooldownTimer: 0,
  formErrorKind: '',
};

function setGeoStatus(text, { loading = false, tone = '' } = {}) {
  if (!wish.geoStatus) return;
  wish.geoStatus.replaceChildren();
  wish.geoStatus.className = `detect-chip${tone ? ` is-${tone}` : ''}`;
  if (loading) {
    const spinner = document.createElement('span');
    spinner.className = 'spinner spinner--xs';
    wish.geoStatus.append(spinner);
  }
  wish.geoStatus.append(document.createTextNode(text));
}

function ensureCountryOptions() {
  if (wishState.countriesLoaded || !wish.country) return;
  wishState.countriesLoaded = true;
  const fragment = document.createDocumentFragment();
  const placeholder = new Option('Pilih negara...', '', true, true);
  placeholder.disabled = true;
  placeholder.hidden = true;
  fragment.append(placeholder);
  COUNTRIES.forEach((c) => {
    fragment.append(new Option(`${flagEmoji(c.code)} ${c.name}`, c.code));
  });
  wish.country.replaceChildren(fragment);
}

function ensureCountryOption(code, name) {
  if (!wish.country) return;
  if ([...wish.country.options].some((opt) => opt.value === code)) return;
  const option = new Option(`${flagEmoji(code)} ${name || countryName(code)}`, code);
  wish.country.insertBefore(option, wish.country.options[1] || null);
}

const GEO_TEXT = {
  ip: 'Terdeteksi via jaringan · tanpa GPS',
  timezone: 'Dari zona waktu perangkat',
  locale: 'Dari bahasa perangkat',
  manual: 'Dipilih manual',
  default: 'Pilih negara secara manual',
  cache: 'Terdeteksi sebelumnya',
};

async function detectAndApplyCountry() {
  const token = ++wishState.countryToken;
  setGeoStatus('Mendeteksi negara...', { loading: true });
  let geo;
  try {
    geo = await detectCountry();
  } catch {
    geo = { code: 'ID', name: countryName('ID'), source: 'default' };
  }
  if (token !== wishState.countryToken || wish.modal?.hidden) return;
  if (wishState.countryTouched) return;
  ensureCountryOption(geo.code, geo.name);
  if (wish.country) wish.country.value = geo.code;
  const tone = geo.source === 'ip' || geo.source === 'timezone' || geo.source === 'cache' ? '' : geo.source === 'manual' ? '' : 'is-fallback';
  setGeoStatus(GEO_TEXT[geo.source] || GEO_TEXT.default, { tone });
}

function updateCounter(input, counter, max) {
  if (!input || !counter) return;
  const len = charLength(input.value);
  counter.textContent = `${len}/${max}`;
  counter.classList.toggle('is-near', len >= max * 0.9);
}

function clearWishErrors() {
  showFieldError(wish.alias, wish.aliasError, '');
  showFieldError(wish.quote, wish.quoteError, '');
  showFieldError(wish.country, wish.countryError, '');
  if (wish.formError) {
    wish.formError.hidden = true;
    wish.formError.textContent = '';
    wishState.formErrorKind = '';
  }
}

function applyFieldErrors(errors = {}) {
  if (errors.alias) showFieldError(wish.alias, wish.aliasError, errors.alias);
  if (errors.quote) showFieldError(wish.quote, wish.quoteError, errors.quote);
  if (errors.countryCode) showFieldError(wish.country, wish.countryError, errors.countryCode);
  const first = errors.alias ? wish.alias : errors.quote ? wish.quote : errors.countryCode ? wish.country : null;
  try { first?.focus({ preventScroll: false }); } catch { /* ignore */ }
}

function showFormError(message, kind = 'api') {
  if (!wish.formError) return;
  wishState.formErrorKind = kind;
  wish.formError.textContent = message;
  wish.formError.hidden = false;
}

function syncWishCooldown() {
  const limit = getClientRateLimit();
  if (!limit.allowed) {
    if (wishState.formErrorKind !== 'rate' && wish.formError) {
      wishState.formErrorKind = 'rate';
      wish.formError.textContent = limit.reason === 'cooldown'
        ? `Tunggu ${limit.retryAfterSec} detik sebelum mengirim harapan lagi.`
        : 'Terlalu banyak harapan dalam 10 menit. Istirahat sejenak, ya.';
      wish.formError.hidden = false;
    } else if (wishState.formErrorKind === 'rate' && wish.formError) {
      wish.formError.textContent = limit.reason === 'cooldown'
        ? `Tunggu ${limit.retryAfterSec} detik sebelum mengirim harapan lagi.`
        : 'Terlalu banyak harapan dalam 10 menit. Istirahat sejenak, ya.';
    }
    if (wish.submit && !wishState.submitting) wish.submit.disabled = true;
    if (!wishState.cooldownTimer) {
      wishState.cooldownTimer = window.setInterval(() => {
        if (wish.modal?.hidden) { clearInterval(wishState.cooldownTimer); wishState.cooldownTimer = 0; return; }
        syncWishCooldown();
      }, 400);
    }
  } else {
    if (wishState.formErrorKind === 'rate') {
      if (wish.formError) { wish.formError.hidden = true; wish.formError.textContent = ''; }
      wishState.formErrorKind = '';
    }
    if (wish.submit && !wishState.submitting) wish.submit.disabled = false;
    if (wishState.cooldownTimer) { clearInterval(wishState.cooldownTimer); wishState.cooldownTimer = 0; }
  }
}

function showWishForm() {
  if (wish.formWrap) wish.formWrap.hidden = false;
  if (wish.success) wish.success.hidden = true;
}

function openWishModal({ keepValues = false } = {}) {
  if (!wish.modal) return;
  if (!state.writingEffective.enabled) {
    toast(writingDisabledMessage(), { variant: 'info' });
    return;
  }
  ensureCountryOptions();
  showWishForm();
  clearWishErrors();
  if (!keepValues) {
    wishState.countryTouched = false;
    if (wish.country && !wish.country.value) wish.country.value = '';
  }
  updateCounter(wish.alias, wish.aliasCounter, LIMITS.alias);
  updateCounter(wish.quote, wish.quoteCounter, LIMITS.quote);
  syncWishCooldown();
  detectAndApplyCountry();
  openModal('wishModal', { focus: '#wishAlias' });
}

function closeWishModal() {
  closeModal('wishModal');
}

function bindWishModal() {
  if (!wish.modal) return;
  el.openWishBtn?.addEventListener('click', () => openWishModal());
  el.openWishBtn2?.addEventListener('click', () => openWishModal());

  wish.alias?.addEventListener('input', () => {
    updateCounter(wish.alias, wish.aliasCounter, LIMITS.alias);
    if (wish.aliasError && !wish.aliasError.hidden) showFieldError(wish.alias, wish.aliasError, '');
  });
  wish.quote?.addEventListener('input', () => {
    updateCounter(wish.quote, wish.quoteCounter, LIMITS.quote);
    if (wish.quoteError && !wish.quoteError.hidden) showFieldError(wish.quote, wish.quoteError, '');
  });
  wish.country?.addEventListener('change', () => {
    wishState.countryTouched = true;
    const code = wish.country.value;
    if (/^[A-Z]{2}$/.test(code)) {
      setManualCountry(code);
      setGeoStatus(GEO_TEXT.manual);
    }
    if (wish.countryError && !wish.countryError.hidden) showFieldError(wish.country, wish.countryError, '');
  });

  wish.modal.addEventListener('lumen:modalclose', () => {
    if (wishState.cooldownTimer) { clearInterval(wishState.cooldownTimer); wishState.cooldownTimer = 0; }
  });

  wish.form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (wishState.submitting) return;
    clearWishErrors();
    if (!state.writingEffective.enabled) {
      showFormError(writingDisabledMessage(), 'writing');
      return;
    }

    const payload = {
      alias: wish.alias?.value ?? '',
      quote: wish.quote?.value ?? '',
      countryCode: wish.country?.value ?? '',
      countryName: '',
    };
    const check = validateWishInput(payload);
    if (!check.ok) {
      applyFieldErrors(check.errors);
      return;
    }

    wishState.submitting = true;
    setButtonLoading(wish.submit, true, 'Mengirim...');
    try {
      const result = await createWish(payload, { demo: isDemo() });
      const saved = result.wish;
      if (wish.successQuote) {
        wish.successQuote.textContent = `“${saved.quote}”`;
        if (/[\u0590-\u06FF]/.test(saved.quote)) wish.successQuote.dir = 'rtl';
      }
      if (wish.successMeta) {
        wish.successMeta.textContent = `${saved.alias} · ${flagEmoji(saved.countryCode)} ${saved.countryName} · ${sourceLabel(result.source)}`;
      }
      if (wish.formWrap) wish.formWrap.hidden = true;
      if (wish.success) wish.success.hidden = false;
      sound.playSuccess();
      if (result.warning) toast(result.warning, { variant: 'gold', duration: 6200 });
      loadLatest();
      requestAnimationFrame(() => {
        try { wish.successClose?.focus({ preventScroll: true }); } catch { /* ignore */ }
      });
      if (wish.quote) wish.quote.value = '';
      updateCounter(wish.quote, wish.quoteCounter, LIMITS.quote);
    } catch (error) {
      const fieldErrors = error?.errors || error?.payload?.errors;
      if (fieldErrors && Object.keys(fieldErrors).length) {
        applyFieldErrors(fieldErrors);
      } else if (error?.name === 'RateLimitError') {
        showFormError(error.message || 'Tunggu sebentar sebelum mengirim lagi.', 'rate');
      } else if (error?.name === 'ApiError' && error.status === 429) {
        showFormError(error.message || 'Terlalu banyak permintaan. Coba lagi nanti.', 'rate');
      } else if (error?.code === 'writing_disabled' || error?.status === 403) {
        if (error?.payload?.settings) applyWritingSettings(error.payload.settings, { force: true });
        showFormError(error?.message || writingDisabledMessage(), 'writing');
      } else if (error?.name === 'ValidationError') {
        showFormError(error.message || 'Harapan belum valid.', 'validation');
      } else {
        showFormError(error?.message || 'Harapan gagal dikirim. Coba lagi sebentar lagi.', 'api');
      }
    } finally {
      wishState.submitting = false;
      setButtonLoading(wish.submit, false);
      syncWishCooldown();
    }
  });

  wish.successClose?.addEventListener('click', () => closeWishModal());
  wish.writeAnother?.addEventListener('click', () => {
    showWishForm();
    updateCounter(wish.alias, wish.aliasCounter, LIMITS.alias);
    updateCounter(wish.quote, wish.quoteCounter, LIMITS.quote);
    syncWishCooldown();
    try { wish.quote?.focus({ preventScroll: true }); } catch { /* ignore */ }
  });
}

/* -------------------------------------------------------------------------- */
/*                            Pengaturan & Voucher                           */
/* -------------------------------------------------------------------------- */

const settings = {
  modal: $('#settingsModal'),
  form: $('#voucherForm'),
  input: $('#voucherInput'),
  toggle: $('#voucherToggle'),
  error: $('#voucherError'),
  submit: $('#voucherSubmit'),
  activePanel: $('#demoActivePanel'),
  disableBtn: $('#demoDisableBtn'),
};

const FAILS_KEY = 'lumen_voucher_fails_v1';
const FAIL_WINDOW = 10 * 60_000;
const MAX_FAILS = 5;

function getFails() {
  const list = sessionGet(FAILS_KEY, []);
  const now = Date.now();
  return Array.isArray(list) ? list.filter((t) => Number.isFinite(t) && now - t < FAIL_WINDOW) : [];
}

function syncSettingsPanel() {
  const active = isDemo();
  if (settings.form) settings.form.hidden = active;
  if (settings.activePanel) settings.activePanel.hidden = !active;
}

function setVoucherError(message) {
  if (!settings.error) return;
  settings.error.textContent = message || '';
  settings.error.hidden = !message;
  if (message) settings.input?.setAttribute('aria-invalid', 'true');
  else settings.input?.removeAttribute('aria-invalid');
}

function openSettings() {
  if (!settings.modal) return;
  setVoucherError('');
  if (settings.input) settings.input.value = '';
  syncSettingsPanel();
  openModal('settingsModal', { focus: isDemo() ? '#demoDisableBtn' : '#voucherInput' });
  const fails = getFails();
  if (!isDemo() && fails.length >= MAX_FAILS) {
    setVoucherError('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
    if (settings.submit) settings.submit.disabled = true;
  } else if (settings.submit) {
    settings.submit.disabled = false;
  }
}

async function submitVoucher(event) {
  event.preventDefault();
  if (!settings.input) return;
  setVoucherError('');
  const code = settings.input.value;
  if (!code) {
    setVoucherError('Masukkan kode voucher terlebih dahulu.');
    settings.input.focus();
    return;
  }
  const fails = getFails();
  if (fails.length >= MAX_FAILS) {
    setVoucherError('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
    return;
  }
  setButtonLoading(settings.submit, true, 'Memeriksa...');
  let hash = '';
  try {
    hash = await sha256Hex(code);
  } catch {
    hash = '';
  }
  setButtonLoading(settings.submit, false);
  if (!hash || hash !== VOUCHER_SHA256) {
    fails.push(Date.now());
    sessionSet(FAILS_KEY, fails);
    setVoucherError('Kode voucher tidak valid. Periksa kembali penulisannya.');
    settings.input.select?.();
    if (fails.length >= MAX_FAILS) {
      setVoucherError('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
      if (settings.submit) settings.submit.disabled = true;
    }
    return;
  }
  // Voucher benar — aktifkan Demo Mode sepenuhnya di sisi klien.
  try { sessionStorage.removeItem(FAILS_KEY); } catch { /* ignore */ }
  if (settings.input) settings.input.value = '';
  enableDemo();
  syncSettingsPanel();
  closeModal('settingsModal');
  toast('Mode Demo aktif. Geser bilah waktu virtual di bagian atas untuk menjelajah malam pergantian tahun.', {
    variant: 'gold', duration: 5600,
  });
  loadLatest();
}

function exitDemo() {
  if (!isDemo()) return;
  disableDemo();
  syncSettingsPanel();
  toast('Mode Demo nonaktif. Kembali ke waktu nyata.', { variant: 'info' });
  loadLatest();
}

function bindSettings() {
  el.settingsBtn?.addEventListener('click', openSettings);
  settings.form?.addEventListener('submit', submitVoucher);
  settings.toggle?.addEventListener('click', () => {
    if (!settings.input) return;
    const show = settings.input.type === 'password';
    settings.input.type = show ? 'text' : 'password';
    settings.toggle.setAttribute('aria-pressed', show ? 'true' : 'false');
    settings.toggle.setAttribute('aria-label', show ? 'Sembunyikan kode voucher' : 'Tampilkan kode voucher');
    settings.input.focus();
  });
  settings.input?.addEventListener('input', () => {
    if (settings.error && !settings.error.hidden && !/Terlalu banyak/.test(settings.error.textContent || '')) setVoucherError('');
  });
  settings.disableBtn?.addEventListener('click', () => {
    exitDemo();
    closeModal('settingsModal');
  });
}

/* -------------------------------------------------------------------------- */
/*                                    Boot                                    */
/* -------------------------------------------------------------------------- */

function boot() {
  initClock();

  // Tahun di footer mengikuti tahun nyata perangkat.
  setText(el.footerYear, String(new Date().getFullYear()));

  const tz = localTimeZone();
  state.tzLabel = tz;
  setText(el.tzLabel, tz.replace(/_/g, ' ').split('/').pop() || tz);

  mountSoundToggle(el.soundToggle);
  mountDemoBar({ onExit: exitDemo });

  initVoice({
    stage: $('#voiceStage'),
    indexEl: $('#voiceIndex'),
    countEl: $('#voiceCount'),
    motivationEl: $('#voiceMotivation'),
    meaningEl: $('#voiceMeaning'),
    flagEl: $('#voiceFlag'),
    langEl: $('#voiceLang'),
    nativeEl: $('#voiceNative'),
    dotsEl: $('#voiceDots'),
    prevBtn: $('#voicePrev'),
    nextBtn: $('#voiceNext'),
    progressEl: $('#voiceProgressBar'),
    totalEl: $('#voiceTotal'),
  });

  bindWishModal();
  bindSettings();
  initCelebration();
  syncSettingsPanel();

  startClockTicker(onTick);
  loadLatest();

  // Pesan bila diarahkan dari dasbor yang masih terkunci.
  if (location.hash === '#locked') {
    toast('Dasbor masih terkunci. Akses dibuka mulai pukul 23.00 waktu lokal pada 31 Desember.', {
      variant: 'gold', duration: 5200,
    });
    try { history.replaceState(null, '', `${location.pathname}${location.search}`); } catch { /* ignore */ }
  }

  // Muat ulang data terbaru saat tab kembali aktif (sinkronisasi ringan).
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadLatest();
  });
  window.addEventListener('lumen:wishes', () => loadLatest());
}

boot();

// Ekspor untuk pengujian manual di konsol (tidak diekspos sebagai global).
export { sanitizeText, pad2, getNewYearContext, getDemoSlider };
