import { SOUND_SESSION_KEY } from '../config.js';

/**
 * Efek suara halus disintesis dengan Web Audio API — tanpa file audio eksternal.
 * Default setiap sesi baru: MUTE. AudioContext baru dibuat setelah interaksi
 * pengguna sehingga mematuhi kebijakan autoplay browser.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    try { this.enabled = sessionStorage.getItem(SOUND_SESSION_KEY) === '1'; } catch { /* ignore */ }
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    try { sessionStorage.setItem(SOUND_SESSION_KEY, this.enabled ? '1' : '0'); } catch { /* ignore */ }
    if (this.enabled) {
      this.#ensure();
      this.playUi();
    }
    this.#emit();
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  #emit() {
    try { window.dispatchEvent(new CustomEvent('lumen:sound', { detail: { enabled: this.enabled } })); } catch { /* ignore */ }
  }

  #ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  #ready() {
    if (!this.enabled) return null;
    const ctx = this.#ensure();
    if (!ctx) return null;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  #tone(freq, when = 0, duration = 0.35, { type = 'sine', gain = 0.1, glideTo = null } = {}) {
    const ctx = this.#ready();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.025, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  playUi() {
    this.#tone(720, 0, 0.14, { gain: 0.045 });
    this.#tone(960, 0.06, 0.18, { gain: 0.035 });
  }

  playSuccess() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.#tone(f, i * 0.085, 0.55, { gain: 0.075, type: 'sine' });
      this.#tone(f * 2, i * 0.085, 0.32, { gain: 0.014, type: 'triangle' });
    });
  }

  playTick() {
    this.#tone(880, 0, 0.07, { gain: 0.035, type: 'triangle' });
  }

  playChime() {
    if (!this.enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    notes.forEach((f, i) => {
      const delay = i * 0.13;
      this.#tone(f, delay, 2.2, { gain: 0.075 - i * 0.006, type: 'sine' });
      this.#tone(f * 2.004, delay + 0.01, 1.4, { gain: 0.016, type: 'sine' });
    });
    [130.81, 196.0, 261.63].forEach((f, i) => this.#tone(f, i * 0.05, 3.2, { gain: 0.035, type: 'triangle' }));
  }

  playFirework() {
    if (!this.enabled) return;
    const ctx = this.#ensure();
    if (!ctx) return;
    const dur = 0.45;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900 + Math.random() * 1400;
    filter.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    this.#tone(150 + Math.random() * 60, 0, 0.35, { gain: 0.045, type: 'sine', glideTo: 48 });
  }

  /** Dipanggil dari gesture pertama jika sesi sebelumnya memilih suara aktif. */
  unlock() {
    if (!this.enabled) return;
    this.#ensure();
  }
}

export const sound = new SoundEngine();

/** Pasang tombol toggle suara; ikon on/off diatur lewat atribut data-sound. */
export function mountSoundToggle(button) {
  if (!button) return;
  const sync = () => {
    const on = sound.isEnabled();
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.setAttribute('aria-label', on ? 'Matikan suara perayaan' : 'Nyalakan suara perayaan');
    button.title = on ? 'Suara aktif — klik untuk mute' : 'Suara mati — klik untuk menyalakan';
    button.dataset.sound = on ? 'on' : 'off';
  };
  sync();
  button.addEventListener('click', () => {
    const enabled = sound.toggle();
    sync();
    if (enabled) button.classList.add('is-pop');
    setTimeout(() => button.classList.remove('is-pop'), 380);
  });
  window.addEventListener('lumen:sound', sync);
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true, passive: true });
  return sync;
}
