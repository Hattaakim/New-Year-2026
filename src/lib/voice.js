import { GREETINGS } from '../data/greetings.js';
import { prefersReducedMotion } from './ui.js';

/**
 * Rotator ucapan multibahasa.
 * - Aksara Latin (svg: true)  : teks SVG digambar dengan animasi stroke-dasharray.
 * - Aksara lain (svg: false)  : reveal kaligrafi (clip-path + blur) memakai
 *   subset font Google Fonts yang dibundel lokal.
 */
const DURATION = 9000;
const SVG_NS = 'http://www.w3.org/2000/svg';

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function initVoice(refs) {
  const {
    stage, indexEl, countEl, motivationEl, meaningEl, flagEl, langEl, nativeEl,
    dotsEl, prevBtn, nextBtn, progressEl, totalEl,
  } = refs;
  if (!stage) return null;

  const reduced = prefersReducedMotion();
  const total = GREETINGS.length;
  let index = 0;
  let renderToken = 0;
  let elapsed = 0;
  let last = performance.now();
  let fitFn = null;
  let rafId = 0;

  if (totalEl) totalEl.textContent = String(total);
  if (countEl) countEl.textContent = String(total);
  const voiceSection = stage.closest('.voice');
  if (voiceSection) voiceSection.setAttribute('aria-label', `Ucapan Tahun Baru dalam ${total} bahasa`);

  // ---- Titik navigasi bahasa ----
  const dotButtons = GREETINGS.map((g, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', `${g.label}: ${g.greeting}`);
    btn.title = `${g.flag} ${g.label} — ${g.greeting}`;
    btn.addEventListener('click', () => goTo(i));
    dotsEl?.append(btn);
    return btn;
  });

  function updateDots() {
    dotButtons.forEach((btn, i) => {
      if (i === index) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
  }

  function announce(g) {
    stage.setAttribute('aria-label', `${g.greeting} — ${g.label}`);
    if (indexEl) indexEl.textContent = pad2(index + 1);
    if (flagEl) flagEl.textContent = g.flag;
    if (langEl) langEl.textContent = g.label;
    if (nativeEl) nativeEl.textContent = g.native;
    if (motivationEl) {
      motivationEl.textContent = g.motivation;
      motivationEl.setAttribute('dir', g.dir || 'ltr');
      motivationEl.setAttribute('lang', g.code);
      motivationEl.style.fontFamily = g.svg ? '' : g.font;
      motivationEl.style.fontStyle = g.svg ? '' : 'normal';
    }
    if (meaningEl) {
      meaningEl.textContent = g.meaning;
      meaningEl.setAttribute('lang', 'id');
    }
    if (!reduced) {
      const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
      motivationEl?.animate(
        [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 760, delay: 200, easing: ease, fill: 'both' },
      );
      meaningEl?.animate(
        [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 760, delay: 340, easing: ease, fill: 'both' },
      );
    }
  }

  // ---- Aksara Latin: SVG stroke draw ----
  async function renderSvg(g, token) {
    try {
      await document.fonts.load('400 150px "Great Vibes"', g.greeting);
    } catch { /* font lokal mungkin belum siap; tetap gambar */ }
    if (token !== renderToken) return;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'voice__svg');
    svg.setAttribute('viewBox', '0 0 1000 260');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', g.greeting);

    const defs = document.createElementNS(SVG_NS, 'defs');
    const grad = document.createElementNS(SVG_NS, 'linearGradient');
    const gid = `voiceGrad${index}`;
    grad.setAttribute('id', gid);
    grad.setAttribute('x1', '0');
    grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '1');
    grad.setAttribute('y2', '1');
    [['0', '#fff8e8'], ['0.45', '#ffe0ad'], ['0.78', '#ffc08a'], ['1', '#ff9c86']].forEach(([offset, color]) => {
      const stop = document.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', offset);
      stop.setAttribute('stop-color', color);
      grad.append(stop);
    });
    defs.append(grad);
    svg.append(defs);

    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('class', 'voice__text');
    text.setAttribute('x', '500');
    text.setAttribute('y', '176');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('font-family', "'Great Vibes', cursive");
    text.setAttribute('font-size', '158');
    text.setAttribute('fill', `url(#${gid})`);
    text.setAttribute('stroke', '#ffe6bd');
    text.setAttribute('stroke-width', '1.1');
    text.setAttribute('vector-effect', 'non-scaling-stroke');
    text.setAttribute('stroke-dasharray', '0 99999');
    text.setAttribute('stroke-dashoffset', '0');
    text.textContent = g.greeting;
    svg.append(text);
    stage.replaceChildren(svg);

    if (g.dir === 'rtl') svg.setAttribute('direction', 'rtl');

    // Auto-fit lebar 960 unit, lalu pusatkan secara vertikal di viewBox 260.
    let size = 158;
    text.setAttribute('font-size', String(size));
    let len = 0;
    try { len = text.getComputedTextLength(); } catch { len = 0; }
    if (len > 950) {
      size = Math.max(54, Math.floor(size * 950 / len));
      text.setAttribute('font-size', String(size));
      try { len = text.getComputedTextLength(); } catch { len = 950; }
    }
    try {
      const box = text.getBBox();
      const shift = 130 - (box.y + box.height / 2);
      text.setAttribute('y', String(Math.round(176 + shift)));
    } catch { /* biarkan posisi default */ }

    if (reduced || typeof text.animate !== 'function') {
      text.setAttribute('fill-opacity', '1');
      return;
    }

    const drawLen = Math.max(len * 1.06, 10);
    text.setAttribute('stroke-dasharray', `${drawLen} ${drawLen}`);
    text.animate(
      [{ strokeDashoffset: drawLen }, { strokeDashoffset: 0 }],
      { duration: 1950, easing: 'cubic-bezier(0.48, 0.04, 0.28, 1)', fill: 'both' },
    );
    text.animate(
      [{ fillOpacity: 0 }, { fillOpacity: 1 }],
      { duration: 680, delay: 1280, easing: 'ease-out', fill: 'both' },
    );
  }

  // ---- Aksara non-Latin: reveal kaligrafi ----
  async function renderReveal(g, token) {
    const primary = g.font.split(',')[0].trim();
    try {
      await document.fonts.load(`400 64px ${primary}`, g.greeting);
    } catch { /* lanjut dengan fallback */ }
    if (token !== renderToken) return;

    const wrap = document.createElement('div');
    wrap.className = 'voice__reveal';
    wrap.setAttribute('dir', g.dir || 'ltr');
    const span = document.createElement('span');
    span.className = 'voice__reveal-text';
    span.lang = g.code;
    span.dir = g.dir || 'ltr';
    span.style.fontFamily = g.font;
    span.textContent = g.greeting;
    wrap.append(span);
    stage.replaceChildren(wrap);

    const fit = () => {
      if (!span.isConnected) return;
      const maxW = Math.max(120, (stage.clientWidth || 600) - 6);
      const maxH = Math.max(80, (stage.clientHeight || 200) * 0.9);
      span.style.fontSize = '100px';
      const naturalW = Math.max(1, span.scrollWidth);
      const naturalH = Math.max(1, span.scrollHeight);
      const size = Math.max(24, Math.min(146, 100 * Math.min(maxW / naturalW, maxH / naturalH)));
      span.style.fontSize = `${size.toFixed(1)}px`;
    };
    fit();
    fitFn = fit;

    if (reduced || typeof span.animate !== 'function') return;
    const fromClip = g.dir === 'rtl' ? 'inset(-12% 0 -12% 100%)' : 'inset(-12% 100% -12% 0)';
    span.animate(
      [
        { clipPath: fromClip, opacity: 0, filter: 'blur(11px)', transform: 'translateY(12px)' },
        { clipPath: 'inset(-12% -4% -12% -4%)', opacity: 1, filter: 'blur(0px)', transform: 'translateY(0)' },
      ],
      { duration: 1500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
    );
  }

  function render() {
    const g = GREETINGS[index];
    const token = ++renderToken;
    fitFn = null;
    announce(g);
    updateDots();
    if (g.svg) renderSvg(g, token);
    else renderReveal(g, token);
  }

  function goTo(nextIndex, dir = 1) {
    index = ((nextIndex % total) + total) % total;
    elapsed = 0;
    if (progressEl) progressEl.style.width = '0%';
    render();
    void dir;
  }

  prevBtn?.addEventListener('click', () => goTo(index - 1));
  nextBtn?.addEventListener('click', () => goTo(index + 1));

  // Navigasi papan tunjuk saat fokus di dalam area suara.
  stage.closest('.voice')?.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); goTo(index + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(index - 1); }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => fitFn?.(), 120);
  }, { passive: true });

  function shouldHold() {
    if (document.hidden) return true;
    if (document.body.classList.contains('modal-open')) return true;
    const celebration = document.getElementById('celebration');
    if (celebration && !celebration.hidden) return true;
    return false;
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(120, now - last);
    last = now;
    if (shouldHold()) return;
    elapsed += dt;
    const p = Math.min(1, elapsed / DURATION);
    if (progressEl) progressEl.style.width = `${(p * 100).toFixed(2)}%`;
    if (p >= 1) goTo(index + 1);
  }

  // Pemanasan font agar slide pertama tidak berkedip.
  const warm = [
    ['400 150px "Great Vibes"', GREETINGS.filter((g) => g.svg).map((g) => g.greeting).join(' ')],
    ...GREETINGS.filter((g) => !g.svg).map((g) => [`400 64px ${g.font.split(',')[0].trim()}`, `${g.greeting} ${g.motivation}`]),
  ];
  warm.forEach(([font, text]) => { document.fonts.load(font, text).catch(() => {}); });

  render();
  rafId = requestAnimationFrame(frame);

  return {
    goTo,
    next: () => goTo(index + 1),
    prev: () => goTo(index - 1),
    get index() { return index; },
    get paused() { return shouldHold(); },
    destroy() { cancelAnimationFrame(rafId); },
  };
}
