/**
 * Kembang api 2D di atas canvas untuk perayaan Tahun Baru.
 * Ringan: partikel dibatasi, DPR maksimal 2, otomatis berhenti saat
 * dokumen tersembunyi atau prefers-reduced-motion aktif.
 */

const PALETTES = [
  [40, 42, 36, 48, 28], // emas → oranye
  [165, 155, 182, 150, 190], // mint → sian
  [265, 280, 248, 300], // violet → ungu
  [345, 355, 12, 28], // rose → merah muda
];

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(list) {
  return list[(Math.random() * list.length) | 0];
}

export class Fireworks {
  constructor(canvas, { density = 1, maxParticles = 1500, paletteSet = 0 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas?.getContext?.('2d', { alpha: true }) || null;
    this.density = density;
    this.maxParticles = maxParticles;
    this.paletteSet = paletteSet;
    this.particles = [];
    this.rockets = [];
    this.running = false;
    this.raf = 0;
    this.last = 0;
    this.elapsed = 0;
    this.nextBurst = 0;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.reduced = false;
    this.resizeObserver = null;
    this.onBurst = null;
    this.boundLoop = (now) => this.#loop(now);
  }

  resize() {
    const canvas = this.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(rect.width || window.innerWidth));
    this.h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(this.w * this.dpr);
    canvas.height = Math.round(this.h * this.dpr);
    this.ctx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  start() {
    if (this.running || !this.ctx) return;
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.resize();
    this.running = true;
    this.last = performance.now();
    this.elapsed = 0;
    this.nextBurst = 0.25;
    if (this.reduced) {
      this.#drawStatic();
      return;
    }
    if ('ResizeObserver' in window) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
    window.addEventListener('resize', this.#onResize, { passive: true });
    document.addEventListener('visibilitychange', this.#onVisibility);
    // Pembuka: tiga roket sekaligus.
    this.#launchRocket(0.22, 0.86);
    this.#launchRocket(0.5, 0.92);
    this.#launchRocket(0.78, 0.85);
    this.raf = requestAnimationFrame(this.boundLoop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.#onResize);
    document.removeEventListener('visibilitychange', this.#onVisibility);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.particles = [];
    this.rockets = [];
    this.ctx?.clearRect(0, 0, this.w, this.h);
  }

  #onResize = () => this.resize();

  #onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
    } else if (this.running && !this.reduced) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.boundLoop);
    }
  };

  #drawStatic() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    for (let i = 0; i < 7; i++) {
      const x = rand(this.w * 0.12, this.w * 0.88);
      const y = rand(this.h * 0.14, this.h * 0.58);
      const hue = pick(PALETTES[i % PALETTES.length]);
      const r = rand(36, 86);
      ctx.save();
      ctx.globalAlpha = 0.6;
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * Math.PI * 2;
        ctx.fillStyle = `hsl(${hue} 92% 72%)`;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.82, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  #launchRocket(relX = null, relY = 0.84) {
    const x = rand(this.w * 0.1, this.w * 0.9);
    const targetX = relX === null ? x : this.w * relX + rand(-this.w * 0.02, this.w * 0.02);
    const targetY = this.h * (1 - relY) + rand(-this.h * 0.02, this.h * 0.04);
    const duration = rand(0.62, 0.92);
    this.rockets.push({
      x,
      y: this.h + 6,
      startX: x,
      startY: this.h + 6,
      targetX,
      targetY,
      t: 0,
      duration,
      hue: pick([38, 40, 44, 160, 190, 265, 340]),
    });
  }

  #explode(x, y, hueBase) {
    const count = Math.round(rand(56, 92) * this.density);
    const palette = Math.random() < 0.55 ? PALETTES[this.paletteSet % PALETTES.length] : pick(PALETTES);
    const room = Math.max(0, this.maxParticles - this.particles.length);
    const n = Math.min(count, room);
    if (n <= 0) return;
    const speedScale = Math.min(this.w, this.h) / 800;
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = rand(70, 330) * speedScale * (Math.random() < 0.35 ? 1.0 : 0.72);
      const hue = Math.random() < 0.3 ? hueBase : pick(palette);
      const life = rand(0.9, 1.75);
      this.particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20 * speedScale,
        life,
        maxLife: life,
        hue,
        light: rand(62, 82),
        size: rand(1.1, 2.3),
        drag: rand(0.972, 0.988),
      });
    }
    // Kilau inti ledakan.
    this.particles.push({
      x, y, px: x, py: y, vx: 0, vy: 0, life: 0.28, maxLife: 0.28, hue: hueBase, light: 92, size: 2.6, drag: 1, core: true,
    });
    this.onBurst?.();
  }

  #loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.boundLoop);
    if (document.hidden) return;
    const ctx = this.ctx;
    if (!ctx) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.elapsed += dt;

    // Auto-launch roket.
    if (this.elapsed >= this.nextBurst) {
      this.#launchRocket();
      if (Math.random() < 0.35) this.#launchRocket();
      this.nextBurst = this.elapsed + rand(0.48, 0.95) / Math.sqrt(this.density);
    }

    // Jejak memudar.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0, 0, 0, ${0.18 * (dt * 60)})`;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = 'lighter';

    // Roket naik.
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt / r.duration;
      if (r.t >= 1) {
        this.#explode(r.targetX, r.targetY, r.hue);
        this.rockets.splice(i, 1);
        continue;
      }
      const e = 1 - (1 - r.t) ** 2;
      const nx = r.startX + (r.targetX - r.startX) * e;
      const ny = r.startY + (r.targetY - r.startY) * e;
      ctx.strokeStyle = `hsla(${r.hue} 95% 78% / 0.9)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      ctx.fillStyle = `hsla(${r.hue} 100% 90% / 1)`;
      ctx.beginPath();
      ctx.arc(nx, ny, 1.9, 0, Math.PI * 2);
      ctx.fill();
      r.x = nx;
      r.y = ny;
    }

    // Partikel.
    const dragBase = Math.pow(0.5, dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const ratio = p.life / p.maxLife;
      p.px = p.x;
      p.py = p.y;
      if (!p.core) {
        const drag = Math.pow(p.drag, dt * 60);
        p.vx *= drag;
        p.vy = p.vy * drag + 105 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      const alpha = Math.min(1, ratio * 1.6);
      const flicker = ratio < 0.35 ? 0.65 + Math.random() * 0.35 : 1;
      ctx.strokeStyle = `hsla(${p.hue} 95% ${p.light}% / ${(alpha * flicker).toFixed(3)})`;
      ctx.lineWidth = p.size * (0.55 + ratio * 0.65);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x + (p.core ? 0.01 : 0), p.y);
      ctx.stroke();
      if (p.core) {
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46);
        grad.addColorStop(0, `hsla(${p.hue} 100% 88% / ${alpha})`);
        grad.addColorStop(1, `hsla(${p.hue} 100% 70% / 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 46, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}
