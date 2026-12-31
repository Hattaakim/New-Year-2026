import { SOUND_PREF_KEY } from '../config.js';
import { getPreference, setPreference } from './store.js';
import musicUrl from '../../music-assets/The_Winter_Threshold.mp3?url';

const MUSIC_VOLUME = 0.36;

/**
 * Mesin audio LUMEN:
 * - Musik latar The_Winter_Threshold.mp3 diputar otomatis & looping.
 * - Efek suara halus disintesis dengan Web Audio API (tanpa aset tambahan).
 * - Default: UNMUTE. Preferensi mute/unmute pengguna disimpan di IndexedDB
 *   (fallback localStorage) agar bertahan antar sesi dan antar halaman.
 *
 * Catatan kebijakan browser: autoplay bersuara dapat diblokir sebelum ada
 * interaksi pengguna. Bila itu terjadi, musik otomatis dimulai pada interaksi
 * pertama (pointerdown/keydown/touchstart).
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.userTouched = false;
    this.prefLoaded = false;
    this.initPromise = null;
    this.music = null;
    this.musicBlocked = false;
    this.unlockBound = false;
  }

  /** Muat preferensi tersimpan lalu coba putar musik. Idempoten. */
  init() {
    if (this.initPromise) return this.initPromise;
    this.#ensureMusic();
    this.#bindAutoplayUnlock();
    this.initPromise = getPreference(SOUND_PREF_KEY, true)
      .then((stored) => {
        this.prefLoaded = true;
        if (this.userTouched) return;
        this.enabled = stored !== false;
        if (this.enabled) this.#tryPlayMusic();
        else this.#pauseMusic();
        this.#emit();
      })
      .catch(() => { this.prefLoaded = true; });
    return this.initPromise;
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    this.userTouched = true;
    setPreference(SOUND_PREF_KEY, this.enabled).catch(() => {});
    if (this.enabled) {
      this.#ensure();
      this.#tryPlayMusic();
      this.playUi();
    } else {
      this.#pauseMusic();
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

  #ensureMusic() {
    if (this.music) return this.music;
    if (typeof Audio === 'undefined') return null;
    const audio = new Audio(musicUrl);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = MUSIC_VOLUME;
    audio.setAttribute('playsinline', '');
    audio.addEventListener('error', () => { this.musicBlocked = true; });
    this.music = audio;
    return audio;
  }

  #tryPlayMusic() {
    if (!this.enabled) return;
    const audio = this.#ensureMusic();
    if (!audio || !audio.paused) return;
    try {
      const attempt = audio.play();
      if (attempt && typeof attempt.then === 'function') {
        attempt
          .then(() => { this.musicBlocked = false; })
          .catch(() => { this.musicBlocked = true; });
      }
    } catch {
      this.musicBlocked = true;
    }
  }

  #pauseMusic() {
    if (this.music && !this.music.paused) {
      try { this.music.pause(); } catch { /* ignore */ }
    }
  }

  #bindAutoplayUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      this.#ensure();
      // Tunggu preferensi tersimpan terbaca agar pengguna yang memilih mute
      // tidak mendengar musik sesaat sebelum preferensinya diterapkan.
      if (this.prefLoaded && this.enabled) this.#tryPlayMusic();
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach((event) => {
      window.addEventListener(event, unlock, { passive: true, capture: true });
    });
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
    if (ctx.state === 'suspended') this.ctx.resume().catch(() => {});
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

  /** Dipanggil dari gesture pertama untuk membuka AudioContext & musik. */
  unlock() {
    if (!this.enabled) return;
    this.#ensure();
    this.#tryPlayMusic();
  }
}

export const sound = new SoundEngine();

/** Pasang tombol toggle suara; ikon on/off diatur lewat atribut data-sound. */
export function mountSoundToggle(button) {
  if (!button) return;
  sound.init();
  const sync = () => {
    const on = sound.isEnabled();
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.setAttribute('aria-label', on ? 'Matikan suara' : 'Nyalakan suara');
    button.title = on ? 'Suara & musik aktif — klik untuk mute' : 'Suara & musik mati — klik untuk menyalakan';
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
