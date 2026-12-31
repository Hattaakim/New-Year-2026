/**
 * Utilitas UI bersama: toast, pengelola modal (focus trap + Escape + backdrop),
 * dan helper kecil untuk tombol loading.
 */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* ---------------------------------- Toast --------------------------------- */

const TOAST_ICONS = { info: '', gold: '', error: '' };

export function toast(message, { variant = 'info', duration = 4200 } = {}) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  while (stack.children.length >= 4) stack.firstElementChild?.remove();
  const el = document.createElement('div');
  el.className = `toast${variant && variant !== 'info' ? ` toast--${variant}` : ''}`;
  el.setAttribute('role', variant === 'error' ? 'alert' : 'status');
  const text = document.createElement('span');
  text.textContent = message;
  el.append(text);
  stack.append(el);
  const remove = () => {
    if (!el.isConnected || el.classList.contains('is-leaving')) return;
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 320);
  };
  const timer = setTimeout(remove, Math.max(1800, duration));
  el.addEventListener('click', () => {
    clearTimeout(timer);
    remove();
  });
  return el;
}

/* ---------------------------------- Modal --------------------------------- */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let activeModal = null;
let lastFocused = null;
let listenersBound = false;

function focusableIn(root) {
  return $$(FOCUSABLE, root).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

function onKeydown(event) {
  if (!activeModal) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeModal(activeModal);
    return;
  }
  if (event.key !== 'Tab') return;
  const items = focusableIn(activeModal);
  if (items.length === 0) {
    event.preventDefault();
    activeModal.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const current = document.activeElement;
  if (event.shiftKey && (current === first || !activeModal.contains(current))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (current === last || !activeModal.contains(current))) {
    event.preventDefault();
    first.focus();
  }
}

function bindGlobalModalEvents() {
  if (listenersBound) return;
  listenersBound = true;
  document.addEventListener('keydown', onKeydown, true);
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest?.('[data-close-modal]');
    if (!trigger) return;
    const id = trigger.getAttribute('data-close-modal');
    if (id && activeModal?.id === id) closeModal(activeModal);
  });
}

export function openModal(id, { focus } = {}) {
  bindGlobalModalEvents();
  const modal = typeof id === 'string' ? document.getElementById(id) : id;
  if (!modal) return null;
  if (activeModal && activeModal !== modal) closeModal(activeModal, { restoreFocus: false });
  if (!activeModal) lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modal.hidden = false;
  activeModal = modal;
  document.body.classList.add('modal-open');
  const dialog = modal.querySelector('.modal__dialog') || modal;
  requestAnimationFrame(() => {
    if (activeModal !== modal) return;
    const target = (focus && modal.querySelector(focus)) || dialog.querySelector('[autofocus]') || dialog || modal;
    try { target.focus({ preventScroll: true }); } catch { /* ignore */ }
  });
  return modal;
}

export function closeModal(id, { restoreFocus = true } = {}) {
  const modal = typeof id === 'string' ? document.getElementById(id) : id;
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if (activeModal === modal) {
    activeModal = null;
    document.body.classList.remove('modal-open');
    if (restoreFocus && lastFocused?.isConnected && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    lastFocused = null;
  }
  modal.dispatchEvent(new CustomEvent('lumen:modalclose', { bubbles: false }));
}

export function getActiveModal() {
  return activeModal;
}

/* -------------------------------- Tombol UI ------------------------------- */

export function setButtonLoading(button, loading, labelWhenLoading = 'Memproses...') {
  if (!button) return;
  if (loading) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.classList.add('is-loading');
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    const label = button.querySelector('.btn__label');
    if (label) label.textContent = labelWhenLoading;
  } else {
    button.classList.remove('is-loading');
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

export function showFieldError(input, errorEl, message) {
  if (errorEl) {
    errorEl.textContent = message || '';
    errorEl.hidden = !message;
  }
  if (input) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

/** Format angka Indonesia, mis. 1.658.200.950.000 */
export function formatNumberId(value, options = {}) {
  try {
    return new Intl.NumberFormat('id-ID', options).format(value);
  } catch {
    return String(value);
  }
}

/** Simpan / baca JSON ke sessionStorage dengan aman. */
export function sessionGet(key, fallback = null) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function sessionSet(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

export function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

export function isMobileViewport() {
  try { return window.matchMedia('(max-width: 720px)').matches; } catch { return false; }
}

void TOAST_ICONS;
