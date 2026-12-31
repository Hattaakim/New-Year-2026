import { GALLERY_PAGE_SIZE } from './config.js';
import { COUNTRY_BY_CODE, COUNTRIES, countryName, flagEmoji } from './data/countries.js';
import {
  disableDemo, formatAccessRemaining, formatClock, formatCountdown, formatDateId,
  getNewYearContext, initClock, isDemo, localTimeZone, nowMs,
} from './lib/clock.js';
import { mountSoundToggle, sound } from './lib/audio.js';
import { mountDemoBar, startClockTicker } from './lib/session.js';
import { getAllWishes, sourceLabel, summarizeWishes } from './lib/data.js';
import {
  $, $$, toast, prefersReducedMotion, isMobileViewport, formatNumberId, sessionGet, sessionSet,
} from './lib/ui.js';
import { renderWishCards, foldSearch } from './lib/cards.js';
import { openQuoteModal } from './lib/quoteModal.js';
import { Fireworks } from './lib/fireworks.js';

/* -------------------------------------------------------------------------- */
/*                                   Konstanta                                */
/* -------------------------------------------------------------------------- */

const RTL_RE = /[\u0590-\u05FF\u0600-\u06FF]/;
const PLANET_SWATCH = {
  sun: '#ffd27d', mercury: '#b9ab9c', venus: '#e8b87f', earth: '#5aa7ff',
  mars: '#d2684a', jupiter: '#d7b48b', saturn: '#e9d3a5', uranus: '#9adbe2', neptune: '#5d80ea',
};
const YEAR_BASIS = {
  sapiens: {
    base: 300_000,
    unit: 'pergantian tahun sejak Homo sapiens',
    note: 'Basis: Bumi mengelilingi Matahari ±300.000 kali sejak Homo sapiens muncul (±300.000 tahun lalu). Ini adalah tahun astronomis, bukan perayaan kalender.',
  },
  calendar: {
    base: 5_000,
    unit: 'tahun sejak kalender tercatat',
    note: 'Basis: ±5.000 tahun sejarah kalender tercatat. Angka ini adalah perkiraan tahunan astronomis, bukan hitungan pasti perayaan malam tahun baru.',
  },
};

/* -------------------------------------------------------------------------- */
/*                                   Elemen                                   */
/* -------------------------------------------------------------------------- */

const el = {
  localClock: $('#localClock'),
  tzLabel: $('#tzLabel'),
  dashDate: $('#dashDate'),
  sourcePill: $('#sourcePill'),
  sourcePillText: $('#sourcePillText'),
  statWishes: $('#statWishes'),
  statCountries: $('#statCountries'),
  phaseTitle: $('#phaseTitle'),
  phaseDetail: $('#phaseDetail'),
  phaseTimer: $('#phaseTimer'),
  cosmicRotations: $('#cosmicRotations'),
  cosmicTodayFraction: $('#cosmicTodayFraction'),
  humanYears: $('#humanYears'),
  humanUnit: $('#humanUnit'),
  humanBasisNote: $('#humanBasisNote'),
  generationsValue: $('#generationsValue'),
  generationsUnit: $('#generationsUnit'),
  basisButtons: $$('.segmented__btn'),
  globeStage: $('#globeStage'),
  globeCanvas: $('#globeCanvas'),
  globeLoading: $('#globeLoading'),
  globeFallback: $('#globeFallback'),
  globeTooltip: $('#globeTooltip'),
  globeLegend: $('#globeLegend'),
  globeChips: $('#globeChips'),
  globeReset: $('#globeReset'),
  wishGrid: $('#wishGrid'),
  wishResultCount: $('#wishResultCount'),
  wishSearch: $('#wishSearch'),
  wishSort: $('#wishSort'),
  activeFilterChip: $('#activeFilterChip'),
  wishResetFilter: $('#wishResetFilter'),
  wishPrev: $('#wishPrev'),
  wishNext: $('#wishNext'),
  wishPageInfo: $('#wishPageInfo'),
  wishPager: $('#wishPager'),
  solarStage: $('#solarStage'),
  solarCanvas: $('#solarCanvas'),
  solarLoading: $('#solarLoading'),
  solarFallback: $('#solarFallback'),
  solarLabels: $('#solarLabels'),
  solarTip: $('#solarTip'),
  solarInfoType: $('#solarInfoType'),
  solarInfoName: $('#solarInfoName'),
  solarInfoDesc: $('#solarInfoDesc'),
  solarInfoDistance: $('#solarInfoDistance'),
  solarInfoPeriod: $('#solarInfoPeriod'),
  solarInfoMoons: $('#solarInfoMoons'),
  solarInnerBtn: $('#solarInnerBtn'),
  solarFullBtn: $('#solarFullBtn'),
  solarExitClimax: $('#solarExitClimax'),
  solarCelebrate: $('#solarCelebrate'),
  solarLegend: $('#solarLegend'),
  celebrationCanvas: $('#dashCelebrationCanvas'),
  footerYear: $('#footerYear'),
};

const state = {
  initialized: false,
  wishSource: 'local',
  wishes: [],
  summary: { total: 0, countries: 0, byCountry: [], maxCount: 0 },
  filterCountry: null,
  search: '',
  sort: 'newest',
  page: 1,
  humanBasis: 'sapiens',
  globe: null,
  globeReady: false,
  solar: null,
  solarReady: false,
  lastPhase: null,
  celebrationTimer: 0,
  fw: null,
  fireworkStopTimer: 0,
  loadSeq: 0,
};

const setText = (node, value) => {
  if (node && node.textContent !== value) node.textContent = value;
};

/* -------------------------------------------------------------------------- */
/*                                  Penjaga                                   */
/* -------------------------------------------------------------------------- */

function guardAccess() {
  initClock();
  if (isDemo()) return true;
  const ctx = getNewYearContext();
  if (ctx.isLocked) {
    location.replace('./index.html#locked');
    return false;
  }
  return true;
}

/* -------------------------------------------------------------------------- */
/*                              Jam & fase global                             */
/* -------------------------------------------------------------------------- */

function updateClock() {
  const tz = localTimeZone();
  setText(el.tzLabel, tz.replace(/_/g, ' ').split('/').pop() || tz);
  setText(el.localClock, formatClock(nowMs()));
  setText(el.dashDate, formatDateId(nowMs(), { day: 'numeric', month: 'long', year: 'numeric' }));
}

function updatePhase(ctx) {
  const cd = formatCountdown(ctx.remainingMs);
  if (ctx.isCelebration) {
    setText(el.phaseTitle, `Tahun Baru ${ctx.targetYear} telah tiba`);
    setText(el.phaseDetail, 'Selamat Tahun Baru! Semoga tahun ini penuh kehangatan dan keberanian.');
    setText(el.phaseTimer, '00:00:00');
  } else if (ctx.isPreray) {
    setText(el.phaseTitle, 'Pra-perayaan');
    setText(el.phaseDetail, 'Dasbor terbuka. Tahun baru tiba dalam:');
    const h = Math.floor(ctx.remainingMs / 3_600_000);
    setText(el.phaseTimer, h >= 1 ? `${String(h).padStart(2, '0')}:${cd.minutes}:${cd.seconds}` : `${cd.minutes}:${cd.seconds}`);
  } else {
    setText(el.phaseTitle, 'Malam masih tenang');
    setText(el.phaseDetail, `Dasbor terbuka dalam ${formatAccessRemaining(ctx.accessRemainingMs)}`);
    setText(el.phaseTimer, 'Terkunci');
  }
}

/* -------------------------------------------------------------------------- */
/*                              Penghitung kosmis                            */
/* -------------------------------------------------------------------------- */

const COSMIC = {
  earthAgeYears: 4.54e9,
  daysPerYear: 365.2425,
  humanBasis: {
    sapiens: 300_000,
    calendar: 5_000,
  },
  generationSize: 27.5,
};

const rotationsBase = COSMIC.earthAgeYears * COSMIC.daysPerYear;
let lastRotationsStr = '';
let lastTodayStr = '';
let lastHumanStr = '';
let lastGenStr = '';

function updateCosmic(ctx) {
  const ms = ctx.nowMs;
  const local = new Date(ms);
  const dayFraction = (local.getHours() * 3600 + local.getMinutes() * 60 + local.getSeconds() + local.getMilliseconds() / 1000) / 86400;
  const yearFraction = ctx.yearProgress;

  const rotations = rotationsBase + yearFraction * COSMIC.daysPerYear;
  const rotationsStr = formatNumberId(Math.floor(rotations));
  if (rotationsStr !== lastRotationsStr) {
    lastRotationsStr = rotationsStr;
    setText(el.cosmicRotations, rotationsStr);
  }
  const todayStr = `+${dayFraction.toLocaleString('id-ID', { minimumFractionDigits: 5, maximumFractionDigits: 5 })} rotasi`;
  if (todayStr !== lastTodayStr) {
    lastTodayStr = todayStr;
    setText(el.cosmicTodayFraction, todayStr);
  }

  const human = YEAR_BASIS[state.humanBasis];
  const humanValue = Math.floor(human.base + yearFraction);
  const humanStr = formatNumberId(humanValue);
  if (humanStr !== lastHumanStr) {
    lastHumanStr = humanStr;
    setText(el.humanYears, humanStr);
  }

  // Generasi selalu memakai basis catatan sejarah (±5.000 tahun), bukan basis Homo sapiens.
  const gens = Math.round((COSMIC.humanBasis.calendar + yearFraction) / COSMIC.generationSize);
  const genStr = `±${formatNumberId(gens)}`;
  if (genStr !== lastGenStr) {
    lastGenStr = genStr;
    setText(el.generationsValue, genStr);
  }
}

function applyHumanBasis(basis) {
  if (!YEAR_BASIS[basis]) return;
  state.humanBasis = basis;
  const cfg = YEAR_BASIS[basis];
  setText(el.humanUnit, cfg.unit);
  setText(el.humanBasisNote, cfg.note);
  el.basisButtons.forEach((btn) => {
    const active = btn.dataset.basis === basis;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  lastHumanStr = '';
  lastGenStr = '';
  updateCosmic(getNewYearContext());
}

function bindHumanBasis() {
  el.basisButtons.forEach((btn) => btn.addEventListener('click', () => applyHumanBasis(btn.dataset.basis)));
  applyHumanBasis(state.humanBasis);
}

/* -------------------------------------------------------------------------- */
/*                                  Harapan                                   */
/* -------------------------------------------------------------------------- */

function sourceText(source) {
  if (isDemo()) return 'Sandbox Demo';
  if (source === 'github') return 'Tersinkron GitHub';
  return 'Tersimpan lokal';
}

function updateOverview() {
  const { summary } = state;
  setText(el.statWishes, formatNumberId(summary.total));
  setText(el.statCountries, formatNumberId(summary.countries));
  setText(el.sourcePillText, sourceText(state.wishSource));
  if (el.sourcePill) {
    el.sourcePill.classList.toggle('is-github', state.wishSource === 'github' && !isDemo());
    el.sourcePill.classList.toggle('is-sandbox', isDemo());
  }
  setText(el.globeLegend, `${formatNumberId(summary.total)} harapan · ${formatNumberId(summary.countries)} negara`);
}

function renderGlobeChips() {
  if (!el.globeChips) return;
  el.globeChips.replaceChildren();
  const top = state.summary.byCountry.slice(0, 5);
  top.forEach((entry) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'country-chip';
    btn.dataset.code = entry.countryCode;
    btn.title = `${entry.countryName}: ${entry.count} harapan`;
    const flag = document.createElement('span');
    flag.setAttribute('aria-hidden', 'true');
    flag.textContent = flagEmoji(entry.countryCode);
    const name = document.createElement('span');
    name.textContent = entry.countryName;
    const count = document.createElement('b');
    count.textContent = String(entry.count);
    btn.append(flag, name, count);
    btn.addEventListener('click', () => selectCountry(state.filterCountry === entry.countryCode ? null : entry.countryCode, { scroll: true }));
    el.globeChips.append(btn);
  });
}

function syncFilterUi() {
  const code = state.filterCountry;
  const name = code ? (COUNTRY_BY_CODE[code]?.name || countryName(code)) : null;
  setText(el.activeFilterChip, name ? `${flagEmoji(code)} ${name}` : 'Semua Negara');
  if (el.activeFilterChip) el.activeFilterChip.classList.toggle('is-active', Boolean(name));
  if (el.wishResetFilter) el.wishResetFilter.disabled = !name;
  if (el.globeReset) {
    const all = !name;
    el.globeReset.classList.toggle('is-active', all);
    el.globeReset.setAttribute('aria-pressed', String(all));
  }
  $$('.country-chip', el.globeChips || document).forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.code === code);
  });
}

function getFilteredWishes() {
  const query = foldSearch(state.search);
  const code = state.filterCountry;
  let list = state.wishes;
  if (code) list = list.filter((w) => w.countryCode === code);
  if (query) {
    list = list.filter((w) => {
      const haystack = foldSearch(`${w.quote} ${w.alias} ${w.countryName} ${w.countryCode}`);
      return haystack.includes(query);
    });
  }
  const sorted = [...list].sort((a, b) => {
    const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return state.sort === 'oldest' ? diff : -diff;
  });
  return sorted;
}

function renderWishes() {
  if (!el.wishGrid) return;
  const list = getFilteredWishes();
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / GALLERY_PAGE_SIZE));
  if (state.page > pages) state.page = pages;
  if (state.page < 1) state.page = 1;
  const start = (state.page - 1) * GALLERY_PAGE_SIZE;
  const pageItems = list.slice(start, start + GALLERY_PAGE_SIZE);

  if (pageItems.length) {
    renderWishCards(el.wishGrid, pageItems, { baseMs: nowMs(), onSelect: openQuoteModal });
  } else {
    const empty = document.createElement('div');
    empty.className = 'wish-empty';
    if (state.search || state.filterCountry) {
      empty.textContent = 'Tidak ada harapan yang cocok dengan pencarian atau filter ini. Coba kata kunci lain atau reset filter.';
    } else {
      empty.textContent = 'Belum ada harapan yang terkumpul. Jadilah yang pertama menulis di halaman utama.';
    }
    el.wishGrid.replaceChildren(empty);
  }

  const hasFilter = Boolean(state.search || state.filterCountry);
  setText(el.wishResultCount, `${formatNumberId(total)} harapan${hasFilter ? ' ditemukan' : ''}`);
  setText(el.wishPageInfo, `Halaman ${state.page} dari ${pages}`);
  if (el.wishPrev) el.wishPrev.disabled = state.page <= 1;
  if (el.wishNext) el.wishNext.disabled = state.page >= pages;
  if (el.wishPager) el.wishPager.hidden = false;
}

function selectCountry(code, { scroll = false } = {}) {
  state.filterCountry = code && COUNTRY_BY_CODE[code] ? code : (code && COUNTRIES.some((c) => c.code === code) ? code : null);
  state.page = 1;
  syncFilterUi();
  renderWishes();
  state.globe?.setSelected?.(state.filterCountry);
  if (scroll) {
    document.getElementById('harapan')?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start',
    });
  }
}

async function loadWishes() {
  const seq = ++state.loadSeq;
  if (el.wishGrid) {
    const loading = document.createElement('div');
    loading.className = 'wish-empty wish-empty--loading';
    loading.textContent = 'Memuat harapan...';
    el.wishGrid.replaceChildren(loading);
  }
  let result;
  try {
    result = await getAllWishes({ demo: isDemo() });
  } catch (error) {
    if (seq !== state.loadSeq) return;
    const empty = document.createElement('div');
    empty.className = 'wish-empty';
    empty.textContent = 'Harapan gagal dimuat. Coba muat ulang halaman.';
    el.wishGrid?.replaceChildren(empty);
    toast(error?.message || 'Gagal memuat harapan.', { variant: 'error' });
    return;
  }
  if (seq !== state.loadSeq) return;
  state.wishes = result.wishes;
  state.wishSource = result.source;
  state.summary = summarizeWishes(result.wishes);
  if (state.filterCountry && !state.summary.byCountry.some((c) => c.countryCode === state.filterCountry)) {
    state.filterCountry = null;
  }
  if (result.syncError && !isDemo()) {
    toast('Tidak dapat menyinkronkan ke GitHub. Menampilkan data cache lokal.', { variant: 'info', duration: 4600 });
  }
  updateOverview();
  renderGlobeChips();
  syncFilterUi();
  renderWishes();
  state.globe?.setData?.(state.summary);
}

function bindWishControls() {
  let searchTimer = 0;
  el.wishSearch?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = el.wishSearch.value.trim();
      state.page = 1;
      renderWishes();
    }, 140);
  });
  el.wishSort?.addEventListener('change', () => {
    state.sort = el.wishSort.value === 'oldest' ? 'oldest' : 'newest';
    state.page = 1;
    renderWishes();
  });
  el.wishPrev?.addEventListener('click', () => {
    if (state.page > 1) { state.page -= 1; renderWishes(); }
  });
  el.wishNext?.addEventListener('click', () => {
    state.page += 1;
    renderWishes();
  });
  el.wishResetFilter?.addEventListener('click', () => selectCountry(null));
  el.globeReset?.addEventListener('click', () => selectCountry(null));
}

/* -------------------------------------------------------------------------- */
/*                                    Globe                                   */
/* -------------------------------------------------------------------------- */

async function initGlobe() {
  if (!el.globeCanvas || !el.globeStage) return;
  try {
    const { createGlobe } = await import('./three/globe.js');
    const globe = await createGlobe({
      canvas: el.globeCanvas,
      container: el.globeStage,
      tooltip: el.globeTooltip,
      onSelect: (code) => {
        selectCountry(state.filterCountry === code ? null : code, { scroll: true });
      },
    });
    state.globe = globe;
    state.globeReady = true;
    globe.setData(state.summary);
    globe.setSelected(state.filterCountry);
    if (el.globeLoading) el.globeLoading.hidden = true;
    if (el.globeCanvas) el.globeCanvas.classList.add('is-ready');
  } catch (error) {
    console.warn('[lumen] globe init failed', error);
    if (el.globeLoading) el.globeLoading.hidden = true;
    if (el.globeFallback) el.globeFallback.hidden = false;
    if (el.globeCanvas) el.globeCanvas.hidden = true;
  }
}

/* -------------------------------------------------------------------------- */
/*                                 Tata surya                                 */
/* -------------------------------------------------------------------------- */

function showPlanetInfo(info) {
  if (!info) return;
  setText(el.solarInfoType, info.type || '');
  setText(el.solarInfoName, info.name || '');
  setText(el.solarInfoDesc, info.description || '');
  setText(el.solarInfoDistance, info.distance || '—');
  setText(el.solarInfoPeriod, info.period || '—');
  setText(el.solarInfoMoons, info.moons || '—');
}

function renderSolarLegend() {
  if (!el.solarLegend) return;
  el.solarLegend.replaceChildren();
  const items = [
    { id: 'sun', name: 'Matahari' },
    { id: 'mercury', name: 'Merkurius' }, { id: 'venus', name: 'Venus' }, { id: 'earth', name: 'Bumi' }, { id: 'mars', name: 'Mars' },
    { id: 'jupiter', name: 'Jupiter', outer: true }, { id: 'saturn', name: 'Saturnus', outer: true },
    { id: 'uranus', name: 'Uranus', outer: true }, { id: 'neptune', name: 'Neptunus', outer: true },
  ];
  items.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `legend-item${item.outer ? ' is-outer' : ''}`;
    btn.dataset.id = item.id;
    const dot = document.createElement('i');
    dot.style.background = PLANET_SWATCH[item.id];
    const label = document.createElement('span');
    label.textContent = item.name;
    btn.append(dot, label);
    btn.addEventListener('click', () => {
      if (item.outer && state.solar?.mode === 'inner') {
        state.solar.setMode('full');
      }
      state.solar?.selectPlanet(item.id);
    });
    el.solarLegend.append(btn);
  });
}

function syncSolarModeUi(mode) {
  const inner = mode !== 'full';
  if (el.solarInnerBtn) {
    el.solarInnerBtn.classList.toggle('is-active', inner);
    el.solarInnerBtn.setAttribute('aria-pressed', String(inner));
  }
  if (el.solarFullBtn) {
    el.solarFullBtn.classList.toggle('is-active', !inner);
    el.solarFullBtn.setAttribute('aria-pressed', String(!inner));
  }
  if (el.solarLegend) {
    $$('.legend-item.is-outer', el.solarLegend).forEach((btn) => {
      btn.classList.toggle('is-dim', inner);
    });
  }
}

function setClimaxUi(active) {
  if (el.solarExitClimax) el.solarExitClimax.hidden = !active;
  if (el.solarCelebrate) el.solarCelebrate.hidden = !active;
  el.solarStage?.classList.toggle('is-climax', active);
}

async function initSolar() {
  if (!el.solarCanvas || !el.solarStage) return;
  try {
    const { createSolar } = await import('./three/solar.js');
    const solar = await createSolar({
      canvas: el.solarCanvas,
      container: el.solarStage,
      labelsEl: el.solarLabels,
      tooltipEl: el.solarTip,
      onSelectPlanet: (info) => {
        showPlanetInfo(info);
        $$('.legend-item', el.solarLegend || document).forEach((btn) => {
          btn.classList.toggle('is-selected', btn.dataset.id === info?.id);
        });
      },
      onModeChange: (mode) => syncSolarModeUi(mode),
      onClimaxChange: (active) => setClimaxUi(active),
    });
    state.solar = solar;
    state.solarReady = true;
    if (el.solarLoading) el.solarLoading.hidden = true;
    if (el.solarCanvas) el.solarCanvas.classList.add('is-ready');
    renderSolarLegend();
    syncSolarModeUi(solar.mode);
    // Jika halaman dibuka saat perayaan sudah berlangsung, mulai klimaks.
    const ctx = getNewYearContext();
    if (ctx.isCelebration && !sessionGet(`lumen_solar_climax_${ctx.targetYear}`, false)) {
      sessionSet(`lumen_solar_climax_${ctx.targetYear}`, true);
      setTimeout(() => { if (state.solar) { state.solar.triggerClimax(); triggerDashboardFireworks(ctx); } }, 700);
    }
  } catch (error) {
    console.warn('[lumen] solar init failed', error);
    if (el.solarLoading) el.solarLoading.hidden = true;
    if (el.solarFallback) el.solarFallback.hidden = false;
    if (el.solarCanvas) el.solarCanvas.hidden = true;
    renderSolarLegend();
  }
}

function bindSolarControls() {
  el.solarInnerBtn?.addEventListener('click', () => state.solar?.setMode('inner'));
  el.solarFullBtn?.addEventListener('click', () => state.solar?.setMode('full'));
  el.solarExitClimax?.addEventListener('click', () => state.solar?.exitClimax());
}

/* -------------------------------------------------------------------------- */
/*                           Kembang api dasbor (fase)                        */
/* -------------------------------------------------------------------------- */

function triggerDashboardFireworks(ctx) {
  const canvas = el.celebrationCanvas;
  if (!canvas) return;
  clearTimeout(state.fireworkStopTimer);
  canvas.hidden = false;
  if (!state.fw) {
    state.fw = new Fireworks(canvas, {
      density: isMobileViewport() ? 0.55 : 0.85,
      maxParticles: isMobileViewport() ? 520 : 1000,
    });
  }
  state.fw.start();
  state.fw.onBurst = () => { if (sound.isEnabled()) sound.playFirework(); };
  const stopAfter = prefersReducedMotion() ? 2500 : 7500;
  state.fireworkStopTimer = setTimeout(() => {
    state.fw?.stop();
    canvas.hidden = true;
  }, stopAfter);
  sound.playChime();
  toast(`Selamat Tahun Baru ${ctx.targetYear}! Semoga tahun ini membawa keberanian dan kehangatan.`, {
    variant: 'gold', duration: 7000,
  });
}

function handlePhaseChange(ctx) {
  const prev = state.lastPhase;
  state.lastPhase = ctx.phase;
  if (prev === null || prev === ctx.phase) return;
  if (ctx.phase === 'celebration') {
    state.solar?.triggerClimax();
    triggerDashboardFireworks(ctx);
  } else if (ctx.phase === 'locked' && !isDemo()) {
    location.replace('./index.html#locked');
  } else if (prev === 'celebration') {
    state.solar?.exitClimax();
  }
}

/* -------------------------------------------------------------------------- */
/*                                    Boot                                    */
/* -------------------------------------------------------------------------- */

function bindDemoSync() {
  mountDemoBar({
    onExit: () => {
      toast('Mode Demo nonaktif. Kembali ke waktu nyata.', { variant: 'info' });
      if (!getNewYearContext().dashboardOpen) {
        location.replace('./index.html#locked');
        return;
      }
      loadWishes();
    },
  });
  window.addEventListener('lumen:clock', () => {
    const ctx = getNewYearContext();
    updateClock();
    updatePhase(ctx);
    updateCosmic(ctx);
    handlePhaseChange(ctx);
  });
}

function boot() {
  if (!guardAccess()) return;
  state.initialized = true;

  setText(el.footerYear, String(new Date().getFullYear()));
  mountSoundToggle($('#soundToggle'));
  bindDemoSync();

  startClockTicker((ctx) => {
    updateClock();
    updatePhase(ctx);
    updateCosmic(ctx);
    handlePhaseChange(ctx);
  });

  bindHumanBasis();
  bindWishControls();
  bindSolarControls();
  renderSolarLegend();

  loadWishes().then(() => {
    initGlobe();
    initSolar();
  });

  window.addEventListener('lumen:wishes', () => loadWishes());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !isDemo()) loadWishes();
  });

  // Pemanasan chord agar perayaan tetap responsif.
  window.addEventListener('pointerdown', () => sound.unlock?.(), { once: true, passive: true });

  // Navigasi anchor: sorot tautan aktif.
  const navLinks = $$('.dash-nav a');
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === id));
      });
    }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
    sections.forEach((section) => io.observe(section));
  }
}

boot();

export { isDemo, disableDemo };
