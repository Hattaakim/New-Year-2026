import { flagEmoji } from '../data/countries.js';
import { formatDateTimeId, formatRelativeId, nowMs } from './clock.js';

const RTL_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

/**
 * Bangun kartu harapan dengan DOM API murni (textContent), tidak pernah
 * innerHTML, sehingga input pengguna tidak dapat menjadi vektor XSS.
 */
export function buildWishCard(wish, { baseMs = nowMs(), index = 0, onSelect = null } = {}) {
  const article = document.createElement('article');
  article.className = 'wish-card';
  article.dataset.id = wish.id || '';
  if (index > 0) article.style.animationDelay = `${Math.min(index * 45, 270)}ms`;
  if (typeof onSelect === 'function') {
    article.classList.add('wish-card--interactive');
    article.tabIndex = 0;
    article.setAttribute('role', 'button');
    article.setAttribute('aria-haspopup', 'dialog');
    const aliasLabel = String(wish.alias || 'Anonim');
    article.setAttribute('aria-label', `Buka harapan dari ${aliasLabel}: ${String(wish.quote || '').slice(0, 90)}`);
    const activate = () => onSelect(wish, { baseMs });
    article.addEventListener('click', activate);
    article.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate();
      }
    });
  }

  const top = document.createElement('div');
  top.className = 'wish-card__top';
  const flag = document.createElement('span');
  flag.className = 'wish-card__flag';
  flag.setAttribute('aria-hidden', 'true');
  flag.textContent = flagEmoji(wish.countryCode);
  const origin = document.createElement('div');
  origin.className = 'wish-card__origin';
  const country = document.createElement('strong');
  country.textContent = wish.countryName || wish.countryCode || 'Bumi';
  const time = document.createElement('span');
  time.textContent = formatRelativeId(wish.createdAt, baseMs);
  time.title = formatDateTimeId(Date.parse(wish.createdAt) || baseMs);
  origin.append(country, time);
  top.append(flag, origin);

  const quote = document.createElement('p');
  quote.className = 'wish-card__quote';
  quote.textContent = wish.quote;
  if (RTL_RE.test(wish.quote)) quote.dir = 'rtl';

  const foot = document.createElement('footer');
  foot.className = 'wish-card__foot';
  const avatar = document.createElement('span');
  avatar.className = 'wish-card__avatar';
  avatar.setAttribute('aria-hidden', 'true');
  const alias = wish.alias || 'Anonim';
  avatar.textContent = Array.from(alias.trim())[0]?.toUpperCase() || 'A';
  const aliasEl = document.createElement('span');
  aliasEl.className = 'wish-card__alias';
  aliasEl.textContent = alias;
  foot.append(avatar, aliasEl);

  article.append(top, quote, foot);
  return article;
}

/** Isi kontainer dengan daftar kartu; mengembalikan jumlah yang dirender. */
export function renderWishCards(container, wishes, options = {}) {
  if (!container) return 0;
  const { append = false, indexOffset = 0, ...cardOptions } = options;
  const fragment = document.createDocumentFragment();
  wishes.forEach((wish, i) => fragment.append(buildWishCard(wish, {
    ...cardOptions,
    index: indexOffset + i,
  })));
  if (append) container.append(fragment);
  else container.replaceChildren(fragment);
  return wishes.length;
}

/** Normalisasi untuk pencarian: huruf kecil, tanpa diakritik. */
export function foldSearch(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
