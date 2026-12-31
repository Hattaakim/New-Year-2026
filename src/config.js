/** Konfigurasi aplikasi yang aman diekspos ke klien. */
export const APP_NAME = 'LUMEN';

/**
 * Hanya HASH SHA-256 dari kode voucher yang boleh ada di frontend.
 * Kode mentah tidak pernah disimpan di repositori maupun browser.
 */
export const VOUCHER_SHA256 = 'fbb58d6fd4d6598012227a0ff8eb26d7c66051fa2351d75eb99454d4490ceddd';

export const DEMO_SLIDER_DEFAULT = 650;
export const DEMO_SLIDER_KEY = 'lumen_demo_slider';
export const DEMO_SESSION_KEY = 'lumen_demo_active';
export const SOUND_SESSION_KEY = 'lumen_sound_on';

/** Anti-spam sisi klien — serverless memiliki batas sendiri berbasis hash IP. */
export const RATE_LIMIT = Object.freeze({
  cooldownMs: 10_000,
  windowMs: 10 * 60_000,
  maxPerWindow: 8,
});

export const GALLERY_PAGE_SIZE = 4;

export function apiBase() {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  if (params.get('api') === '0') return '';
  const explicit = window.__LUMEN_API_BASE__ || params.get('api');
  if (explicit && explicit !== '1') return explicit.replace(/\/$/, '');
  const env = import.meta.env?.VITE_API_BASE;
  if (env) return String(env).replace(/\/$/, '');
  if (params.get('api') === '1') return '/api';
  const host = window.location.hostname;
  if (import.meta.env?.PROD && /\.(vercel\.app|netlify\.app|workers\.dev)$/i.test(host)) return '/api';
  return '';
}
