import { flagEmoji } from './data/countries.js';
import { mountSoundToggle, sound } from './lib/audio.js';
import { formatClock, formatDateTimeId } from './lib/clock.js';
import {
  backupFilename, deleteWishesAdmin, downloadJson, getAllWishes, resetDatabase,
  sourceLabel, summarizeWishes, updateWritingSettings, verifyAdminVoucher,
} from './lib/data.js';
import { resolveWritingSettings } from '../shared/settings.js';
import {
  $, toast, openModal, closeModal, setButtonLoading, showFieldError,
  formatNumberId, sessionGet, sessionSet,
} from './lib/ui.js';

const ADMIN_SESSION_KEY = 'lumen_admin_session_v1';
const WISH_PAGE_SIZE = 8;

const el = {
  loginView: $('#adminLoginView'),
  loginForm: $('#adminLoginForm'),
  voucher: $('#adminVoucher'),
  voucherToggle: $('#adminVoucherToggle'),
  loginError: $('#adminLoginError'),
  loginSubmit: $('#adminLoginSubmit'),
  app: $('#adminApp'),
  logoutBtn: $('#adminLogoutBtn'),
  clock: $('#adminClock'),
  footerYear: $('#footerYear'),
  sourcePill: $('#adminSourcePill'),
  source: $('#adminSource'),
  statWishes: $('#adminStatWishes'),
  statCountries: $('#adminStatCountries'),
  statWriting: $('#adminStatWriting'),
  writingBadge: $('#writingStatusBadge'),
  writingStatusText: $('#writingStatusText'),
  writingScheduleStatus: $('#writingScheduleStatus'),
  writingToggleBtn: $('#writingToggleBtn'),
  scheduleForm: $('#writingScheduleForm'),
  scheduleAt: $('#writingScheduleAt'),
  scheduleAction: $('#writingScheduleAction'),
  scheduleError: $('#writingScheduleError'),
  scheduleSubmit: $('#writingScheduleSubmit'),
  scheduleClear: $('#writingScheduleClear'),
  wishCount: $('#adminWishCount'),
  wishSearch: $('#adminWishSearch'),
  selectAll: $('#adminSelectAll'),
  selectedCount: $('#adminSelectedCount'),
  bulkDeleteBtn: $('#adminBulkDeleteBtn'),
  wishList: $('#adminWishList'),
  wishPrev: $('#adminWishPrev'),
  wishNext: $('#adminWishNext'),
  wishPageInfo: $('#adminWishPageInfo'),
  openResetBtn: $('#adminOpenResetBtn'),
  deleteModal: $('#deleteModal'),
  deleteCount: $('#deleteCount'),
  deletePreview: $('#deletePreview'),
  deleteError: $('#deleteError'),
  deleteCancelBtn: $('#deleteCancelBtn'),
  deleteConfirmBtn: $('#deleteConfirmBtn'),
  resetModal: $('#resetModal'),
  resetStep1: $('#resetStep1'),
  resetStep2: $('#resetStep2'),
  resetDone: $('#resetDone'),
  resetCount: $('#resetCount'),
  resetVoucher: $('#resetVoucher'),
  resetVoucherError: $('#resetVoucherError'),
  resetNext: $('#resetNext'),
  resetConfirmInput: $('#resetConfirmInput'),
  resetConfirmError: $('#resetConfirmError'),
  resetFinal: $('#resetFinal'),
  resetBack: $('#resetBack'),
  resetDoneText: $('#resetDoneText'),
  resetDownloadAgain: $('#resetDownloadAgain'),
};

const state = {
  voucher: '',
  source: 'local',
  wishes: [],
  filtered: [],
  summary: { total: 0, countries: 0, byCountry: [], maxCount: 0 },
  settings: null,
  search: '',
  page: 1,
  selected: new Set(),
  deleting: false,
  deleteIds: [],
  writingBusy: false,
  writingKey: '',
  resetBackup: null,
  resetWorking: false,
};

function setText(node, value) {
  if (node && node.textContent !== value) node.textContent = value;
}

function foldSearch(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/* -------------------------------------------------------------------------- */
/*                             Sesi & autentikasi                             */
/* -------------------------------------------------------------------------- */

function showLogin() {
  window.scrollTo(0, 0);
  if (el.app) el.app.hidden = true;
  if (el.loginView) el.loginView.hidden = false;
  if (el.logoutBtn) el.logoutBtn.hidden = true;
  el.voucher?.focus({ preventScroll: true });
}

function showApp() {
  window.scrollTo(0, 0);
  if (el.loginView) el.loginView.hidden = true;
  if (el.app) el.app.hidden = false;
  if (el.logoutBtn) el.logoutBtn.hidden = false;
}

function logout(message = '') {
  try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch { /* ignore */ }
  state.voucher = '';
  state.wishes = [];
  state.filtered = [];
  state.settings = null;
  state.selected.clear();
  state.search = '';
  state.page = 1;
  if (el.wishList) el.wishList.replaceChildren();
  if (el.voucher) el.voucher.value = '';
  if (el.wishSearch) el.wishSearch.value = '';
  showLogin();
  showFieldError(el.voucher, el.loginError, message);
  if (message) toast(message, { variant: 'error', duration: 5000 });
}

function isAuthError(error) {
  return error?.status === 401 || error?.status === 403 || error?.code === 'invalid_voucher';
}

async function submitLogin(event) {
  event.preventDefault();
  if (!el.voucher) return;
  const code = el.voucher.value.trim();
  if (!code) {
    showFieldError(el.voucher, el.loginError, 'Masukkan kode voucher admin terlebih dahulu.');
    el.voucher.focus();
    return;
  }
  showFieldError(el.voucher, el.loginError, '');
  setButtonLoading(el.loginSubmit, true, 'Memeriksa...');
  try {
    await verifyAdminVoucher(code);
    state.voucher = code;
    sessionSet(ADMIN_SESSION_KEY, code);
    el.voucher.value = '';
    showApp();
    toast('Sesi admin aktif. Selamat datang di dasbor admin.', { variant: 'gold', duration: 3600 });
    sound.playSuccess();
    await loadAll();
  } catch (error) {
    const message = error?.code === 'invalid_voucher' || error?.status === 401
      ? 'Kode voucher admin tidak valid. Periksa kembali penulisannya.'
      : (error?.message || 'Tidak dapat memverifikasi voucher admin.');
    showFieldError(el.voucher, el.loginError, message);
    el.voucher.select?.();
  } finally {
    setButtonLoading(el.loginSubmit, false);
  }
}

/* -------------------------------------------------------------------------- */
/*                              Pemuatan data                                 */
/* -------------------------------------------------------------------------- */

function applyResult(result) {
  state.wishes = Array.isArray(result.wishes) ? result.wishes : [];
  state.source = result.source || 'local';
  state.settings = result.settings || null;
  state.summary = summarizeWishes(state.wishes);
  const existing = new Set(state.wishes.map((wish) => String(wish.id)));
  state.selected = new Set([...state.selected].filter((id) => existing.has(String(id))));
  renderOverview();
  renderWritingState();
  renderWishes();
}

async function loadAll({ silent = false } = {}) {
  if (!silent && el.wishList) {
    const loading = document.createElement('div');
    loading.className = 'wish-empty wish-empty--loading';
    loading.textContent = 'Memuat harapan...';
    el.wishList.replaceChildren(loading);
  }
  try {
    const result = await getAllWishes({ demo: false });
    applyResult(result);
    if (result.syncError) {
      toast('Server tidak dapat dihubungi. Menampilkan data cache lokal.', { variant: 'info', duration: 4600 });
    }
  } catch (error) {
    toast(error?.message || 'Gagal memuat data admin.', { variant: 'error' });
    renderWishes();
  }
}

function renderOverview() {
  setText(el.statWishes, formatNumberId(state.summary.total));
  setText(el.statCountries, formatNumberId(state.summary.countries));
  const label = state.source === 'github'
    ? 'Tersinkron GitHub'
    : state.source === 'sandbox'
      ? 'Sandbox Demo'
      : sourceLabel(state.source);
  setText(el.source, label);
  if (el.sourcePill) {
    el.sourcePill.classList.toggle('is-github', state.source === 'github');
    el.sourcePill.classList.toggle('is-local', state.source === 'local');
  }
  const eff = resolveWritingSettings(state.settings?.writing, Date.now());
  setText(el.statWriting, eff.enabled ? 'AKTIF' : 'NONAKTIF');
  if (el.statWriting) {
    el.statWriting.classList.toggle('status-pill--on', eff.enabled);
    el.statWriting.classList.toggle('status-pill--off', !eff.enabled);
  }
}

/* -------------------------------------------------------------------------- */
/*                          Pengaturan global aplikasi                        */
/* -------------------------------------------------------------------------- */

function currentWriting() {
  return state.settings?.writing || { enabled: true, schedule: null };
}

function currentEffective() {
  return resolveWritingSettings(currentWriting(), Date.now());
}

function renderWritingState(force = false) {
  const writing = currentWriting();
  const eff = resolveWritingSettings(writing, Date.now());
  const key = [eff.enabled, eff.source, eff.scheduleApplied, eff.nextChangeAt || '', writing.schedule?.at || ''].join('|');
  if (!force && key === state.writingKey) return eff;
  state.writingKey = key;

  const badgeText = eff.enabled ? 'AKTIF' : 'NONAKTIF';
  [el.writingBadge, el.statWriting].forEach((node) => {
    if (!node) return;
    node.textContent = badgeText;
    node.classList.toggle('status-pill--on', eff.enabled);
    node.classList.toggle('status-pill--off', !eff.enabled);
  });

  if (el.writingStatusText) {
    el.writingStatusText.textContent = eff.enabled
      ? 'Tulis Harapan aktif. Pengunjung dapat mengirim harapan baru dan server menerimanya.'
      : 'Tulis Harapan nonaktif. Tombol di halaman utama dinonaktifkan dan server menolak harapan baru.';
  }

  if (el.writingScheduleStatus) {
    if (!writing.schedule) {
      el.writingScheduleStatus.textContent = 'Tidak ada jadwal perubahan.';
    } else {
      const when = formatDateTimeId(Date.parse(writing.schedule.at));
      const action = writing.schedule.enabled ? 'mengaktifkan' : 'menonaktifkan';
      if (eff.scheduleApplied) {
        el.writingScheduleStatus.textContent = `Jadwal ${action} Tulis Harapan telah diterapkan pada ${when}.`;
      } else {
        el.writingScheduleStatus.textContent = `Dijadwalkan ${action} Tulis Harapan pada ${when}.`;
      }
    }
  }

  if (el.writingToggleBtn && !state.writingBusy) {
    el.writingToggleBtn.textContent = eff.enabled ? 'Nonaktifkan Sekarang' : 'Aktifkan Sekarang';
    el.writingToggleBtn.className = `btn ${eff.enabled ? 'btn--danger' : 'btn--wish'}`;
  }
  if (el.scheduleClear) {
    el.scheduleClear.hidden = !writing.schedule;
    el.scheduleClear.textContent = eff.scheduleApplied ? 'Bersihkan jadwal' : 'Batalkan jadwal';
  }
  return eff;
}

function setWritingControlsDisabled(disabled) {
  [el.writingToggleBtn, el.scheduleAt, el.scheduleAction, el.scheduleSubmit, el.scheduleClear]
    .forEach((node) => { if (node) node.disabled = disabled; });
}

async function handleActionError(error, errorTarget = null, field = null) {
  if (isAuthError(error)) {
    logout('Sesi admin tidak valid atau kedaluwarsa. Silakan masuk kembali.');
    return true;
  }
  const message = error?.message || 'Permintaan gagal. Coba lagi.';
  if (errorTarget) showFieldError(field, errorTarget, message);
  else toast(message, { variant: 'error', duration: 5200 });
  return false;
}

async function saveWriting(payload, { button, loadingLabel, focusError = false } = {}) {
  if (state.writingBusy) return;
  state.writingBusy = true;
  showFieldError(el.scheduleAt, el.scheduleError, '');
  setWritingControlsDisabled(true);
  if (button) setButtonLoading(button, true, loadingLabel || 'Menyimpan...');
  try {
    const result = await updateWritingSettings({ voucher: state.voucher, writing: payload });
    state.settings = result.settings;
    state.writingKey = '';
    renderOverview();
    renderWritingState(true);
    toast('Pengaturan global Tulis Harapan berhasil disimpan.', { variant: 'gold', duration: 4200 });
    sound.playSuccess();
    return true;
  } catch (error) {
    const authFailed = await handleActionError(error, focusError ? el.scheduleError : null, focusError ? el.scheduleAt : null);
    if (!authFailed && focusError) {
      if (error?.errors?.writing) showFieldError(el.scheduleAt, el.scheduleError, error.errors.writing);
      el.scheduleAt?.focus();
    }
    return false;
  } finally {
    state.writingBusy = false;
    setButtonLoading(button, false);
    setWritingControlsDisabled(false);
    renderWritingState(true);
    if (button === el.scheduleSubmit) {
      // tombol submit form perlu dikembalikan ke keadaan normal
      if (el.scheduleSubmit) el.scheduleSubmit.disabled = false;
    }
  }
}

async function handleInstantToggle() {
  const eff = currentEffective();
  const writing = currentWriting();
  const futureSchedule = writing.schedule && !eff.scheduleApplied ? writing.schedule : null;
  const next = !eff.enabled;
  await saveWriting(
    { enabled: next, schedule: futureSchedule },
    { button: el.writingToggleBtn, loadingLabel: 'Menyimpan...' },
  );
}

async function handleScheduleSubmit(event) {
  event.preventDefault();
  const raw = el.scheduleAt?.value || '';
  if (!raw) {
    showFieldError(el.scheduleAt, el.scheduleError, 'Pilih tanggal dan waktu jadwal terlebih dahulu.');
    el.scheduleAt?.focus();
    return;
  }
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) {
    showFieldError(el.scheduleAt, el.scheduleError, 'Waktu jadwal tidak valid.');
    el.scheduleAt?.focus();
    return;
  }
  if (date.getTime() <= Date.now()) {
    showFieldError(el.scheduleAt, el.scheduleError, 'Waktu jadwal harus berada di masa depan.');
    el.scheduleAt?.focus();
    return;
  }
  const scheduledEnabled = el.scheduleAction?.value === 'true';
  const eff = currentEffective();
  const ok = await saveWriting(
    { enabled: eff.enabled, schedule: { at: date.toISOString(), enabled: scheduledEnabled } },
    { button: el.scheduleSubmit, loadingLabel: 'Menyimpan...', focusError: true },
  );
  if (ok && el.scheduleAt) el.scheduleAt.value = '';
}

async function handleClearSchedule() {
  const eff = currentEffective();
  await saveWriting(
    { enabled: eff.enabled, schedule: null },
    { button: el.scheduleClear, loadingLabel: 'Menyimpan...' },
  );
}

/* -------------------------------------------------------------------------- */
/*                            Hapus harapan (admin)                          */
/* -------------------------------------------------------------------------- */

function getFilteredWishes() {
  const query = foldSearch(state.search);
  if (!query) return [...state.wishes];
  return state.wishes.filter((wish) => {
    const haystack = foldSearch(`${wish.quote || ''} ${wish.alias || ''} ${wish.countryName || ''} ${wish.countryCode || ''}`);
    return haystack.includes(query);
  });
}

function updateSelectionUi() {
  const selectedCount = state.selected.size;
  setText(el.selectedCount, `${formatNumberId(selectedCount)} dipilih`);
  if (el.bulkDeleteBtn) el.bulkDeleteBtn.disabled = selectedCount === 0 || state.deleting;
  if (el.selectAll) {
    const filteredIds = state.filtered.map((wish) => String(wish.id));
    const selectedInFiltered = filteredIds.filter((id) => state.selected.has(id)).length;
    el.selectAll.disabled = filteredIds.length === 0;
    el.selectAll.checked = filteredIds.length > 0 && selectedInFiltered === filteredIds.length;
    el.selectAll.indeterminate = selectedInFiltered > 0 && selectedInFiltered < filteredIds.length;
  }
}

function buildWishRow(wish) {
  const id = String(wish.id || '');
  const row = document.createElement('article');
  row.className = `admin-wish${state.selected.has(id) ? ' is-selected' : ''}`;
  row.dataset.id = id;

  const checkLabel = document.createElement('label');
  checkLabel.className = 'admin-wish__check';
  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = state.selected.has(id);
  check.setAttribute('aria-label', `Pilih harapan dari ${wish.alias || 'Anonim'}`);
  check.addEventListener('change', () => {
    if (check.checked) state.selected.add(id);
    else state.selected.delete(id);
    row.classList.toggle('is-selected', check.checked);
    updateSelectionUi();
  });
  checkLabel.append(check);

  const body = document.createElement('div');
  body.className = 'admin-wish__body';

  const meta = document.createElement('div');
  meta.className = 'admin-wish__meta';
  const flag = document.createElement('span');
  flag.className = 'admin-wish__flag';
  flag.setAttribute('aria-hidden', 'true');
  flag.textContent = flagEmoji(wish.countryCode);
  const alias = document.createElement('strong');
  alias.textContent = wish.alias || 'Anonim';
  const country = document.createElement('span');
  country.textContent = `${wish.countryName || wish.countryCode || 'Bumi'}`;
  const time = document.createElement('time');
  const createdMs = Date.parse(wish.createdAt);
  time.textContent = Number.isFinite(createdMs) ? formatDateTimeId(createdMs) : '—';
  if (Number.isFinite(createdMs)) time.dateTime = new Date(createdMs).toISOString();
  meta.append(flag, alias, country, time);

  const quote = document.createElement('p');
  quote.className = 'admin-wish__quote';
  quote.textContent = wish.quote || '';
  if (/[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(wish.quote || '')) quote.dir = 'rtl';

  body.append(meta, quote);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn--ghost btn--sm admin-wish__delete';
  deleteBtn.textContent = 'Hapus';
  deleteBtn.setAttribute('aria-label', `Hapus harapan dari ${wish.alias || 'Anonim'}`);
  deleteBtn.addEventListener('click', () => openDeleteModal([id]));

  row.append(checkLabel, body, deleteBtn);
  return row;
}

function renderWishes() {
  const filtered = getFilteredWishes();
  state.filtered = filtered;
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / WISH_PAGE_SIZE));
  if (state.page > pages) state.page = pages;
  if (state.page < 1) state.page = 1;
  const start = (state.page - 1) * WISH_PAGE_SIZE;
  const pageItems = filtered.slice(start, start + WISH_PAGE_SIZE);

  setText(el.wishCount, `${formatNumberId(total)} harapan${state.search ? ' ditemukan' : ''}`);
  if (el.wishList) {
    if (pageItems.length) {
      const fragment = document.createDocumentFragment();
      pageItems.forEach((wish) => fragment.append(buildWishRow(wish)));
      el.wishList.replaceChildren(fragment);
    } else {
      const empty = document.createElement('div');
      empty.className = 'wish-empty';
      empty.textContent = state.search
        ? 'Tidak ada harapan yang cocok dengan pencarian ini.'
        : 'Belum ada harapan tersimpan.';
      el.wishList.replaceChildren(empty);
    }
  }
  setText(el.wishPageInfo, `Halaman ${state.page} dari ${pages}`);
  if (el.wishPrev) el.wishPrev.disabled = state.page <= 1;
  if (el.wishNext) el.wishNext.disabled = state.page >= pages;
  updateSelectionUi();
}

function openDeleteModal(ids) {
  const unique = [...new Set((ids || []).map(String).filter(Boolean))];
  if (!unique.length) return;
  state.deleteIds = unique;
  showFieldError(null, el.deleteError, '');
  setText(el.deleteCount, formatNumberId(unique.length));
  if (el.deletePreview) {
    el.deletePreview.replaceChildren();
    const byId = new Map(state.wishes.map((wish) => [String(wish.id), wish]));
    unique.slice(0, 4).forEach((id) => {
      const wish = byId.get(id);
      if (!wish) return;
      const item = document.createElement('div');
      item.className = 'admin-delete-preview__item';
      const who = document.createElement('strong');
      who.textContent = `${wish.alias || 'Anonim'} · ${wish.countryName || wish.countryCode || 'Bumi'}`;
      const text = document.createElement('span');
      const quote = String(wish.quote || '');
      text.textContent = quote.length > 96 ? `${quote.slice(0, 95)}…` : quote;
      item.append(who, text);
      el.deletePreview.append(item);
    });
    if (unique.length > 4) {
      const more = document.createElement('p');
      more.className = 'admin-delete-preview__more';
      more.textContent = `+${formatNumberId(unique.length - 4)} harapan lainnya`;
      el.deletePreview.append(more);
    }
  }
  if (el.deleteConfirmBtn) {
    el.deleteConfirmBtn.disabled = false;
    const label = el.deleteConfirmBtn.querySelector('.btn__label');
    if (label) label.textContent = unique.length > 1 ? `Hapus ${formatNumberId(unique.length)} Harapan` : 'Hapus Harapan';
  }
  openModal('deleteModal', { focus: '#deleteCancelBtn' });
}

async function confirmDelete() {
  if (state.deleting || !state.deleteIds.length) return;
  state.deleting = true;
  showFieldError(null, el.deleteError, '');
  if (el.deleteConfirmBtn) el.deleteConfirmBtn.disabled = true;
  setButtonLoading(el.deleteConfirmBtn, true, 'Menghapus...');
  try {
    const ids = [...state.deleteIds];
    const result = await deleteWishesAdmin({ voucher: state.voucher, ids });
    ids.forEach((id) => state.selected.delete(id));
    closeModal('deleteModal');
    const count = result.deletedCount ?? 0;
    toast(count > 0
      ? `${formatNumberId(count)} harapan berhasil dihapus.`
      : 'Tidak ada harapan yang cocok untuk dihapus.', { variant: count > 0 ? 'gold' : 'info', duration: 4600 });
    if (count > 0) sound.playSuccess();
    state.deleteIds = [];
    await loadAll({ silent: true });
  } catch (error) {
    const authFailed = await handleActionError(error, el.deleteError, null);
    if (authFailed) closeModal('deleteModal');
  } finally {
    state.deleting = false;
    setButtonLoading(el.deleteConfirmBtn, false);
    if (el.deleteConfirmBtn) el.deleteConfirmBtn.disabled = false;
    updateSelectionUi();
  }
}

/* -------------------------------------------------------------------------- */
/*                               Modal reset data                             */
/* -------------------------------------------------------------------------- */

function setResetStep(step) {
  if (el.resetStep1) el.resetStep1.hidden = step !== 1;
  if (el.resetStep2) el.resetStep2.hidden = step !== 2;
  if (el.resetDone) el.resetDone.hidden = step !== 'done';
}

function openResetModal() {
  state.resetBackup = null;
  setResetStep(1);
  if (el.resetVoucher) el.resetVoucher.value = '';
  if (el.resetConfirmInput) el.resetConfirmInput.value = '';
  showFieldError(el.resetVoucher, el.resetVoucherError, '');
  showFieldError(el.resetConfirmInput, el.resetConfirmError, '');
  if (el.resetFinal) el.resetFinal.disabled = true;
  if (el.resetNext) el.resetNext.disabled = false;
  setText(el.resetCount, formatNumberId(state.summary.total));
  openModal('resetModal', { focus: '#resetVoucher' });
}

function bindResetModal() {
  el.openResetBtn?.addEventListener('click', openResetModal);

  el.resetNext?.addEventListener('click', () => {
    if (!el.resetVoucher) return;
    const code = el.resetVoucher.value.trim();
    if (!code) {
      showFieldError(el.resetVoucher, el.resetVoucherError, 'Masukkan kode voucher admin terlebih dahulu.');
      el.resetVoucher.focus();
      return;
    }
    showFieldError(el.resetVoucher, el.resetVoucherError, '');
    setResetStep(2);
    if (el.resetConfirmInput) el.resetConfirmInput.value = '';
    if (el.resetFinal) el.resetFinal.disabled = true;
    requestAnimationFrame(() => el.resetConfirmInput?.focus({ preventScroll: true }));
  });

  el.resetConfirmInput?.addEventListener('input', () => {
    const ok = el.resetConfirmInput.value.trim().toUpperCase() === 'RESET';
    if (el.resetFinal) el.resetFinal.disabled = !ok || state.resetWorking;
    if (ok) showFieldError(el.resetConfirmInput, el.resetConfirmError, '');
  });

  el.resetBack?.addEventListener('click', () => {
    setResetStep(1);
    requestAnimationFrame(() => el.resetVoucher?.focus({ preventScroll: true }));
  });

  el.resetFinal?.addEventListener('click', async () => {
    if (state.resetWorking) return;
    if (el.resetConfirmInput?.value.trim().toUpperCase() !== 'RESET') {
      showFieldError(el.resetConfirmInput, el.resetConfirmError, 'Ketik RESET untuk mengonfirmasi.');
      return;
    }
    const voucher = el.resetVoucher?.value.trim() || '';
    if (!voucher) {
      setResetStep(1);
      return;
    }
    state.resetWorking = true;
    setButtonLoading(el.resetFinal, true, 'Menghapus...');
    try {
      const result = await resetDatabase({ voucher });
      const backup = result.backup;
      state.resetBackup = backup;
      const filename = result.backupFile ? String(result.backupFile).split('/').pop() : backupFilename('lumen-backup');
      downloadJson(filename, backup);
      const where = result.source === 'github' ? 'GitHub (dan cache lokal)' : 'penyimpanan lokal perangkat ini';
      setText(
        el.resetDoneText,
        `Backup JSON berisi ${formatNumberId(backup.count || 0)} harapan telah diunduh. Database asli di ${where} kini kosong.`,
      );
      setResetStep('done');
      toast('Database berhasil direset. Backup JSON telah diunduh.', { variant: 'gold', duration: 6000 });
      sound.playSuccess();
      await loadAll({ silent: true });
    } catch (error) {
      const message = error?.message || 'Reset gagal. Coba lagi.';
      if (isAuthError(error)) {
        closeModal('resetModal');
        logout(message);
      } else if (error?.status === 401 || error?.status === 403 || error?.code === 'invalid_voucher') {
        setResetStep(1);
        showFieldError(el.resetVoucher, el.resetVoucherError, message);
        requestAnimationFrame(() => el.resetVoucher?.focus({ preventScroll: true }));
      } else {
        showFieldError(el.resetConfirmInput, el.resetConfirmError, message);
      }
    } finally {
      state.resetWorking = false;
      setButtonLoading(el.resetFinal, false);
      if (el.resetFinal) {
        el.resetFinal.disabled = el.resetConfirmInput?.value.trim().toUpperCase() !== 'RESET';
      }
    }
  });

  el.resetDownloadAgain?.addEventListener('click', () => {
    if (!state.resetBackup) return;
    downloadJson(backupFilename('lumen-backup'), state.resetBackup);
  });

  el.resetModal?.addEventListener('lumen:modalclose', () => {
    if (state.resetWorking) return;
  });
}

/* -------------------------------------------------------------------------- */
/*                                   Binding                                  */
/* -------------------------------------------------------------------------- */

function bindLogin() {
  el.loginForm?.addEventListener('submit', submitLogin);
  el.voucherToggle?.addEventListener('click', () => {
    if (!el.voucher) return;
    const show = el.voucher.type === 'password';
    el.voucher.type = show ? 'text' : 'password';
    el.voucherToggle.setAttribute('aria-pressed', show ? 'true' : 'false');
    el.voucherToggle.setAttribute('aria-label', show ? 'Sembunyikan kode voucher' : 'Tampilkan kode voucher');
    el.voucher.focus();
  });
  el.voucher?.addEventListener('input', () => {
    if (el.loginError && !el.loginError.hidden) showFieldError(el.voucher, el.loginError, '');
  });
  el.logoutBtn?.addEventListener('click', () => {
    logout();
    toast('Sesi admin berakhir.', { variant: 'info' });
  });
}

function bindWritingSettings() {
  el.writingToggleBtn?.addEventListener('click', handleInstantToggle);
  el.scheduleForm?.addEventListener('submit', handleScheduleSubmit);
  el.scheduleClear?.addEventListener('click', handleClearSchedule);
  el.scheduleAt?.addEventListener('input', () => {
    if (el.scheduleError && !el.scheduleError.hidden) showFieldError(el.scheduleAt, el.scheduleError, '');
  });
}

function bindWishManagement() {
  let searchTimer = 0;
  el.wishSearch?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = el.wishSearch.value.trim();
      state.page = 1;
      renderWishes();
    }, 140);
  });
  el.selectAll?.addEventListener('change', () => {
    const ids = state.filtered.map((wish) => String(wish.id));
    if (el.selectAll.checked) ids.forEach((id) => state.selected.add(id));
    else ids.forEach((id) => state.selected.delete(id));
    renderWishes();
  });
  el.bulkDeleteBtn?.addEventListener('click', () => openDeleteModal([...state.selected]));
  el.deleteConfirmBtn?.addEventListener('click', confirmDelete);
  el.wishPrev?.addEventListener('click', () => {
    if (state.page > 1) { state.page -= 1; renderWishes(); }
  });
  el.wishNext?.addEventListener('click', () => {
    state.page += 1;
    renderWishes();
  });
}

function startClock() {
  const update = () => {
    setText(el.clock, formatClock(Date.now()));
    if (state.voucher) renderWritingState();
  };
  update();
  setInterval(update, 1000);
}

async function boot() {
  setText(el.footerYear, String(new Date().getFullYear()));
  mountSoundToggle($('#soundToggle'));
  bindLogin();
  bindWritingSettings();
  bindWishManagement();
  bindResetModal();
  startClock();

  let saved = '';
  try { saved = String(sessionGet(ADMIN_SESSION_KEY, '') || ''); } catch { saved = ''; }
  if (saved) {
    try {
      await verifyAdminVoucher(saved);
      state.voucher = saved;
      showApp();
      await loadAll();
    } catch (error) {
      try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch { /* ignore */ }
      if (error?.status === 401 || error?.code === 'invalid_voucher') {
        showLogin();
        showFieldError(el.voucher, el.loginError, 'Sesi admin sebelumnya tidak berlaku lagi. Silakan masuk kembali.');
      } else {
        showLogin();
      }
    }
  } else {
    showLogin();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.voucher) loadAll({ silent: true });
  });
  window.addEventListener('lumen:wishes', () => {
    if (state.voucher) loadAll({ silent: true });
  });
}

boot();
