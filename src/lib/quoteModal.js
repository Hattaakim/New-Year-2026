import { flagEmoji } from '../data/countries.js';
import { formatDateTimeId, formatRelativeId, nowMs } from './clock.js';
import { openModal } from './ui.js';

const RTL_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

function setText(id, value) {
  const node = document.getElementById(id);
  if (node && node.textContent !== value) node.textContent = value;
}

/**
 * Buka pop-up detail satu harapan. Aman dari XSS karena hanya memakai textContent.
 * Modal #quoteModal tersedia di index.html dan dashboard.html.
 */
export function openQuoteModal(wish, { baseMs = nowMs() } = {}) {
  if (!wish) return;
  const modal = document.getElementById('quoteModal');
  if (!modal) return;

  const alias = String(wish.alias || 'Anonim').trim() || 'Anonim';
  const quoteText = String(wish.quote || '');
  const created = Date.parse(wish.createdAt);
  const createdMs = Number.isFinite(created) ? created : baseMs;

  setText('quoteModalQuote', quoteText);
  setText('quoteModalAlias', alias);
  setText('quoteModalCountry', wish.countryName || wish.countryCode || 'Bumi');
  setText('quoteModalFlag', flagEmoji(wish.countryCode));
  setText('quoteModalAvatar', Array.from(alias)[0]?.toUpperCase() || 'A');
  setText('quoteModalTime', `${formatRelativeId(createdMs, baseMs)} · ${formatDateTimeId(createdMs)}`);

  const quote = document.getElementById('quoteModalQuote');
  if (quote) {
    quote.dir = RTL_RE.test(quoteText) ? 'rtl' : 'ltr';
    quote.classList.toggle('is-rtl', RTL_RE.test(quoteText));
  }

  const dialog = modal.querySelector('.modal__dialog');
  if (dialog) dialog.scrollTop = 0;
  openModal(modal, { focus: '.modal__close' });
}
