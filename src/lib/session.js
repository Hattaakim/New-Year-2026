import {
  demoStageLabel, disableDemo, formatClock, getDemoSlider, getNewYearContext,
  getNewYearContext as contextAt, initClock, isDemo, setDemoSlider,
} from './clock.js';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Format jam virtual untuk bilah Demo Mode: "31 Des · 23:35:02". */
export function formatDemoClock(ms) {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} · ${formatClock(ms)}`;
}

/**
 * Ticker pusat: memanggil onTick setiap 250ms dan saat jam virtual berubah.
 * Memancarkan window event "lumen:phase" saat fase (locked → preray →
 * celebration) berubah, sehingga kedua halaman dapat memicu perayaan.
 */
export function startClockTicker(onTick) {
  initClock();
  let lastPhase = null;
  let running = false;

  const run = () => {
    const ctx = getNewYearContext();
    if (lastPhase !== null && lastPhase !== ctx.phase) {
      window.dispatchEvent(new CustomEvent('lumen:phase', { detail: { prev: lastPhase, ctx } }));
      lastPhase = ctx.phase;
    } else if (lastPhase === null) {
      lastPhase = ctx.phase;
    }
    try { onTick?.(ctx); } catch (error) { console.error('[lumen] tick error', error); }
  };

  if (!running) {
    running = true;
    window.setInterval(() => {
      if (document.hidden) return;
      window.dispatchEvent(new CustomEvent('lumen:ticks'));
    }, 250);
  }
  window.addEventListener('lumen:ticks', run);
  window.addEventListener('lumen:clock', run);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
  run();
  return {
    refresh: run,
    getContext: () => contextAt(),
    getLastPhase: () => lastPhase,
  };
}

/**
 * Pasang bilah Demo Mode (slider time-travel, preset, jam virtual, tombol
 * keluar). Memerlukan #demoBar di halaman.
 */
export function mountDemoBar({ onExit } = {}) {
  const bar = document.getElementById('demoBar');
  const slider = document.getElementById('demoSlider');
  const presets = [...document.querySelectorAll('#demoPresets button')];
  const clockOut = document.getElementById('demoClock');
  const stageEl = document.getElementById('demoStage');
  const exitBtn = document.getElementById('demoExit');

  const sync = () => {
    const active = isDemo();
    if (bar) bar.hidden = !active;
    if (!active) return;
    const ctx = getNewYearContext();
    const current = getDemoSlider();
    if (slider && Number(slider.value) !== current) slider.value = String(current);
    if (clockOut) clockOut.textContent = formatDemoClock(ctx.nowMs);
    if (stageEl) stageEl.textContent = demoStageLabel(ctx);
    presets.forEach((btn) => {
      const value = Number(btn.dataset.slider);
      btn.classList.toggle('is-active', Math.abs(value - current) <= 2);
    });
  };

  slider?.addEventListener('input', () => {
    setDemoSlider(Number(slider.value));
    sync();
  });
  presets.forEach((btn) => btn.addEventListener('click', () => {
    setDemoSlider(Number(btn.dataset.slider));
    sync();
  }));
  exitBtn?.addEventListener('click', () => {
    disableDemo();
    sync();
    onExit?.();
  });
  window.addEventListener('lumen:clock', sync);
  window.addEventListener('lumen:ticks', () => { if (isDemo()) sync(); });

  sync();
  return { sync };
}
