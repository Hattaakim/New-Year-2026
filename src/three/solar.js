/**
 * Model tata surya 3D dinamis (Three.js dimuat dinamis / lazy).
 * - Default: 4 planet dalam (Merkurius, Venus, Bumi, Mars).
 * - Mode "full": 8 planet + orbit luar; aktif lewat tombol atau zoom-out.
 * - Klik planet → callback info; klimaks Tahun Baru: kamera sinematik ke Bumi,
 *   aurora rings, gelombang cahaya, dan kembang api partikel 3D.
 */

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function assetUrl(path) {
  const base = import.meta.env?.BASE_URL || '/';
  return `${base.replace(/\/?$/, '/')}${path}`;
}

/* --------------------------------- Data ---------------------------------- */

export const SUN_INFO = {
  id: 'sun',
  name: 'Matahari',
  type: 'BINTANG INDUK',
  description: 'Bintang di jantung tata surya kita. Hampir seluruh massa tata surya — sekitar 99,8% — terkumpul di sini.',
  distance: '±149,6 juta km',
  period: '±230 juta tahun (mengelilingi Galaksi)',
  moons: '8 planet',
};

const PLANETS = [
  {
    id: 'mercury', name: 'Merkurius', type: 'PLANET DALAM',
    radius: 0.3, orbit: 4.7, speed: 0.6, angle: 0.7, tilt: 0.02, spin: 0.25, outer: false,
    description: 'Planet terkecil dan terdekat dari Matahari. Permukaannya berkawah dan mengalami suhu ekstrem antara siang dan malam.',
    distance: '±91,7 juta km', period: '88 hari', moons: '0',
    tex: { base: '#a99c8f', bands: [{ y: 0.2, h: 0.12, color: '#8d8176', alpha: 0.5 }, { y: 0.55, h: 0.1, color: '#c2b5a6', alpha: 0.45 }, { y: 0.8, h: 0.08, color: '#7d7268', alpha: 0.4 }], noise: 0.16 },
  },
  {
    id: 'venus', name: 'Venus', type: 'PLANET DALAM',
    radius: 0.43, orbit: 6.25, speed: 0.44, angle: 2.4, tilt: 0.05, spin: -0.14, outer: false,
    description: 'Planet terpanas di tata surya karena atmosfer tebal karbon dioksida yang memerangkap panas. Kadang disebut Bintang Fajar.',
    distance: '±41,4 juta km', period: '224,7 hari', moons: '0',
    tex: { base: '#dfae76', bands: [{ y: 0.18, h: 0.1, color: '#f0cd9a', alpha: 0.55 }, { y: 0.42, h: 0.14, color: '#c8965f', alpha: 0.45 }, { y: 0.68, h: 0.1, color: '#f2d3a4', alpha: 0.5 }, { y: 0.86, h: 0.08, color: '#bd8a57', alpha: 0.4 }], noise: 0.05 },
  },
  {
    id: 'earth', name: 'Bumi', type: 'PLANET DALAM · RUMAH KITA',
    radius: 0.47, orbit: 8.05, speed: 0.33, angle: 4.4, tilt: 0.41, spin: 0.9, outer: false, earth: true, moon: true,
    description: 'Satu-satunya dunia yang kita tahu memiliki kehidupan. 71% permukaannya tertutup air, dan atmosfernya melindungi kita dari radiasi keras.',
    distance: '0 km — tempat kita berdiri', period: '365,25 hari', moons: '1 (Bulan)',
  },
  {
    id: 'mars', name: 'Mars', type: 'PLANET DALAM',
    radius: 0.35, orbit: 10.1, speed: 0.25, angle: 1.3, tilt: 0.44, spin: 0.82, outer: false,
    description: 'Planet Merah, dunia gurun dingin dengan gunung tertinggi di tata surya, Olympus Mons. Es di kutubnya menjadi incaran eksplorasi manusia.',
    distance: '±78,3 juta km', period: '687 hari', moons: '2 (Phobos, Deimos)',
    tex: { base: '#c15b3e', bands: [{ y: 0.25, h: 0.14, color: '#9f4029', alpha: 0.42 }, { y: 0.58, h: 0.12, color: '#d97a52', alpha: 0.45 }, { y: 0.82, h: 0.1, color: '#8c3826', alpha: 0.4 }], spots: [{ x: 0.3, y: 0.62, rx: 0.08, ry: 0.07, color: '#7e2f20', alpha: 0.4 }], poles: '#f4eadf', noise: 0.12 },
  },
  {
    id: 'jupiter', name: 'Jupiter', type: 'RAKSASA GAS',
    radius: 0.92, orbit: 14.5, speed: 0.155, angle: 3.2, tilt: 0.05, spin: 1.0, outer: true,
    description: 'Planet terbesar di tata surya — lebih dari 1.300 Bumi bisa muat di dalamnya. Badai raksasa Bintik Merah Besar telah berputar berabad-abad.',
    distance: '±628,7 juta km', period: '11,9 tahun', moons: '95+',
    tex: {
      base: '#d7b48b',
      bands: [
        { y: 0.1, h: 0.08, color: '#e9d2b3', alpha: 0.6 }, { y: 0.25, h: 0.07, color: '#a97b56', alpha: 0.55 },
        { y: 0.38, h: 0.06, color: '#f0dcc0', alpha: 0.55 }, { y: 0.5, h: 0.08, color: '#b98a63', alpha: 0.5 },
        { y: 0.64, h: 0.06, color: '#efd9bb', alpha: 0.5 }, { y: 0.78, h: 0.08, color: '#a97a57', alpha: 0.55 },
        { y: 0.9, h: 0.06, color: '#e5cdae', alpha: 0.5 },
      ],
      spots: [{ x: 0.68, y: 0.63, rx: 0.075, ry: 0.05, color: '#b4452f', alpha: 0.85 }], noise: 0.06,
    },
  },
  {
    id: 'saturn', name: 'Saturnus', type: 'RAKSASA GAS', ring: true,
    radius: 0.78, orbit: 19.1, speed: 0.115, angle: 5.2, tilt: 0.47, spin: 0.95, outer: true,
    description: 'Terkenal dengan cincin es dan batunya yang menakjubkan. Kepadatannya lebih rendah dari air — Saturnus akan mengapung jika ada lautan raksasa.',
    distance: '±1,28 miliar km', period: '29,4 tahun', moons: '146+',
    tex: { base: '#e2cb9d', bands: [{ y: 0.22, h: 0.12, color: '#f1e0bd', alpha: 0.55 }, { y: 0.48, h: 0.1, color: '#c9ae7f', alpha: 0.45 }, { y: 0.72, h: 0.12, color: '#f3e4c4', alpha: 0.5 }], noise: 0.04 },
  },
  {
    id: 'uranus', name: 'Uranus', type: 'RAKSASA ES',
    radius: 0.56, orbit: 23.3, speed: 0.085, angle: 0.2, tilt: 1.7, spin: -0.7, outer: true,
    description: 'Planet yang "berbaring" — porosnya miring hampir 98°, kemungkinan akibat tumbukan raksasa di masa lalu. Warnanya hijau kebiruan dari metana.',
    distance: '±2,72 miliar km', period: '84 tahun', moons: '28',
    tex: { base: '#96d7dd', bands: [{ y: 0.35, h: 0.2, color: '#b7e9ed', alpha: 0.4 }, { y: 0.65, h: 0.18, color: '#7bc4cc', alpha: 0.4 }], noise: 0.03 },
  },
  {
    id: 'neptune', name: 'Neptunus', type: 'RAKSASA ES',
    radius: 0.54, orbit: 27.3, speed: 0.065, angle: 2.9, tilt: 0.49, spin: 0.9, outer: true,
    description: 'Planet terjauh dari Matahari, biru tua karena metana di atmosfernya. Angin di sini termasuk yang tercepat di tata surya — lebih dari 2.000 km/jam.',
    distance: '±4,35 miliar km', period: '164,8 tahun', moons: '16',
    tex: { base: '#5378e6', bands: [{ y: 0.3, h: 0.12, color: '#7c9bf5', alpha: 0.45 }, { y: 0.58, h: 0.1, color: '#3e60c4', alpha: 0.45 }, { y: 0.8, h: 0.1, color: '#6f8ff0', alpha: 0.4 }], spots: [{ x: 0.4, y: 0.55, rx: 0.06, ry: 0.045, color: '#263f8e', alpha: 0.6 }], noise: 0.04 },
  },
];

const HUE_PALETTE = [40, 160, 195, 270, 335];

/* ------------------------------ Tekstur kanvas ---------------------------- */

function makeBandedTexture(THREE, spec) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = spec.base;
  ctx.fillRect(0, 0, w, h);
  const rand = seededRandom(hashString(spec.base + (spec.bands?.length || 0)));
  for (const band of spec.bands || []) {
    ctx.fillStyle = band.color;
    ctx.globalAlpha = band.alpha ?? 0.5;
    const y0 = band.y * h;
    const bh = (band.h ?? 0.06) * h;
    const waves = 5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const y = y0 + Math.sin((x / w) * Math.PI * waves + band.y * 10) * bh * 0.24;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = w; x >= 0; x -= 12) {
      const y = y0 + bh + Math.sin((x / w) * Math.PI * waves + band.y * 10 + 0.7) * bh * 0.24;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 420; i++) {
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? `rgba(255,255,255,${rand() * (spec.noise ?? 0.08)})` : `rgba(0,0,0,${rand() * (spec.noise ?? 0.08)})`;
    const rw = 10 + rand() * 54;
    ctx.fillRect(rand() * w - rw / 2, rand() * h, rw, 1 + rand() * 2);
  }
  for (const spot of spec.spots || []) {
    ctx.fillStyle = spot.color;
    ctx.globalAlpha = spot.alpha ?? 0.8;
    ctx.beginPath();
    ctx.ellipse(spot.x * w, spot.y * h, spot.rx * w, spot.ry * h, spot.rot ?? 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (spec.poles) {
    const cap = ctx.createLinearGradient(0, 0, 0, h);
    cap.addColorStop(0, spec.poles);
    cap.addColorStop(0.07, 'rgba(244,234,223,0.5)');
    cap.addColorStop(0.13, 'rgba(244,234,223,0)');
    cap.addColorStop(0.87, 'rgba(244,234,223,0)');
    cap.addColorStop(0.93, 'rgba(244,234,223,0.5)');
    cap.addColorStop(1, spec.poles);
    ctx.fillStyle = cap;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function makeSunTexture(THREE) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffcf69';
  ctx.fillRect(0, 0, w, h);
  const rand = seededRandom(77);
  for (let i = 0; i < 520; i++) {
    const r = 4 + rand() * 22;
    const x = rand() * w;
    const y = rand() * h;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const hot = rand() > 0.45;
    grad.addColorStop(0, hot ? 'rgba(255,244,200,0.5)' : 'rgba(255,140,50,0.42)');
    grad.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function makeGlowTexture(THREE) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.46, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRingTexture(THREE) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  const stops = [
    [0.0, 'rgba(0,0,0,0)'], [0.6, 'rgba(214,192,156,0)'], [0.63, 'rgba(232,212,178,0.6)'],
    [0.7, 'rgba(170,148,116,0.24)'], [0.74, 'rgba(240,222,190,0.75)'], [0.83, 'rgba(196,172,136,0.32)'],
    [0.9, 'rgba(242,226,194,0.55)'], [0.97, 'rgba(210,190,158,0.16)'], [1.0, 'rgba(0,0,0,0)'],
  ];
  stops.forEach(([offset, color]) => grad.addColorStop(offset, color));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  // celah tipis khas cincin Saturnus
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.865, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------ Helper kamera ----------------------------- */

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

/* --------------------------------- create --------------------------------- */

export async function createSolar({
  canvas, container, labelsEl, tooltipEl,
  onModeChange, onSelectPlanet, onClimaxChange, onBurst,
} = {}) {
  if (!canvas || !container) throw new Error('Kontainer tata surya tidak ditemukan.');
  const THREE = await import('three');
  const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');

  const isMobile = window.matchMedia('(max-width: 760px)').matches;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const FOV = 40;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 700);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.8;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI / 2 + 0.16;

  /* ------------------------------- Lampu & latar --------------------------- */
  scene.add(new THREE.AmbientLight(0x8ea2d6, 0.62));
  scene.add(new THREE.HemisphereLight(0xa9bcff, 0x0a0c1c, 0.5));
  const sunLight = new THREE.PointLight(0xfff0d4, 2.5, 0, 0);
  scene.add(sunLight);

  // Bintang latar.
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  const rand = seededRandom(4242);
  for (let i = 0; i < starCount; i++) {
    const u = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = 90 + rand() * 180;
    const s = Math.sqrt(1 - u * u);
    starPos[i * 3] = Math.cos(a) * s * r;
    starPos[i * 3 + 1] = u * r;
    starPos[i * 3 + 2] = Math.sin(a) * s * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xd7e4ff, size: 1.05, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  const root = new THREE.Group();
  scene.add(root);

  /* --------------------------------- Tekstur ------------------------------- */
  const glowTex = makeGlowTexture(THREE);
  let earthMap = null;
  try {
    const tex = await new THREE.TextureLoader().loadAsync(assetUrl('textures/earth-day.jpg'));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    earthMap = tex;
  } catch { earthMap = null; }

  /* ---------------------------------- Matahari ----------------------------- */
  const sunGroup = new THREE.Group();
  root.add(sunGroup);
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.85, 48, 32),
    new THREE.MeshBasicMaterial({ map: makeSunTexture(THREE) }),
  );
  sunMesh.userData.planetId = 'sun';
  sunGroup.add(sunMesh);

  const sunGlowInner = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sunGlowInner.scale.set(6.4, 6.4, 1);
  const sunGlowOuter = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xff9648, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sunGlowOuter.scale.set(13.5, 13.5, 1);
  sunGroup.add(sunGlowOuter, sunGlowInner);

  /* --------------------------------- Planet -------------------------------- */
  const planets = [];
  const clickable = [sunMesh];
  const orbitMats = new Map();
  const labelItems = [];

  function makeOrbitLine(radius, inclination) {
    const pts = [];
    const segments = 180;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x9db8ff, transparent: true, opacity: 0.18, depthWrite: false });
    const line = new THREE.LineLoop(geo, mat);
    const holder = new THREE.Group();
    holder.rotation.x = inclination;
    holder.add(line);
    return { holder, mat };
  }

  for (const def of PLANETS) {
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.x = def.outer ? (def.id === 'jupiter' ? -0.025 : 0.03) : 0.04;
    root.add(orbitGroup);

    const { holder: orbitLineHolder, mat: orbitMat } = makeOrbitLine(def.orbit, 0);
    orbitGroup.add(orbitLineHolder);
    orbitMats.set(def.id, orbitMat);

    const mover = new THREE.Group();
    mover.rotation.y = def.angle;
    orbitGroup.add(mover);

    const meshHolder = new THREE.Group();
    meshHolder.position.x = def.orbit;
    mover.add(meshHolder);

    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = def.tilt;
    meshHolder.add(tiltGroup);

    let material;
    if (def.earth) {
      material = new THREE.MeshStandardMaterial({
        map: earthMap, color: earthMap ? 0xffffff : 0x2f6bb0, roughness: 0.72, metalness: 0.02,
        emissive: 0x1d335f, emissiveIntensity: 0.22,
      });
    } else {
      material = new THREE.MeshStandardMaterial({
        map: makeBandedTexture(THREE, def.tex), roughness: 0.86, metalness: 0.0,
      });
    }

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.radius, 36, 26), material);
    mesh.userData.planetId = def.id;
    tiltGroup.add(mesh);

    // Cincin Saturnus.
    if (def.ring) {
      const ringGeo = new THREE.RingGeometry(def.radius * 1.35, def.radius * 2.35, 96, 1);
      const ringMat = new THREE.MeshBasicMaterial({
        map: makeRingTexture(THREE), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.95,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      tiltGroup.add(ring);
    }

    // Bulan untuk Bumi.
    let moonPivot = null;
    if (def.moon) {
      moonPivot = new THREE.Group();
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xc9c6c0, roughness: 0.95 }),
      );
      moon.position.set(0.95, 0.05, 0);
      moonPivot.add(moon);
      tiltGroup.add(moonPivot);
    }

    // Area klik yang lebih besar dari planet.
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(def.radius * 1.6, 0.62), 10, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    hit.userData.planetId = def.id;
    meshHolder.add(hit);
    clickable.push(mesh, hit);

    const info = {
      id: def.id, name: def.name, type: def.type, description: def.description,
      distance: def.distance, period: def.period, moons: def.moons,
    };
    const planet = {
      def, info, orbitGroup, mover, meshHolder, tiltGroup, mesh, moonPivot, outer: def.outer,
      baseAngle: def.angle,
    };
    planets.push(planet);
  }

  /* --------------------------------- Label --------------------------------- */
  function makeLabel(id, name, className = '') {
    if (!labelsEl) return null;
    const node = document.createElement('div');
    node.className = `solar-label${className ? ` ${className}` : ''}`;
    node.dataset.id = id;
    node.textContent = name;
    labelsEl.append(node);
    return node;
  }

  const sunLabel = makeLabel('sun', 'Matahari', 'is-sun');
  const labelMap = new Map();
  labelMap.set('sun', sunLabel);
  const sunInfoRef = { getWorld: (v) => sunMesh.getWorldPosition(v), el: sunLabel, always: true };
  labelItems.push(sunInfoRef);
  for (const p of planets) {
    const node = makeLabel(p.def.id, p.def.name);
    labelMap.set(p.def.id, node);
    labelItems.push({ getWorld: (v) => p.meshHolder.getWorldPosition(v), el: node, planet: p });
  }

  /* -------------------------------- Mode & kamera -------------------------- */
  let mode = 'inner';
  let camTween = null;
  let returning = false;
  let selectedId = 'sun';
  let framedOnce = false;

  function framingDistance(forMode = mode) {
    const aspect = Math.max(0.45, camera.aspect);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const R = forMode === 'full' ? 28.4 : 10.6;
    const distH = (R * 1.04 / aspect) / tanHalf;
    const distV = (R * 0.58) / tanHalf;
    return Math.max(distH, distV) + 0.8;
  }

  function framingFor(forMode = mode) {
    const dist = framingDistance(forMode);
    const elev = THREE.MathUtils.degToRad(forMode === 'full' ? 36 : 33);
    return new THREE.Vector3(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
  }

  function applyModeVisibility() {
    for (const p of planets) {
      p.orbitGroup.visible = mode === 'full' || !p.outer;
    }
  }

  function updateSelectionVisuals() {
    for (const [id, mat] of orbitMats) {
      const on = id === selectedId && !(climax.phase === 'approach' || climax.phase === 'orbit');
      mat.color.setHex(on ? 0xffd18c : 0x9db8ff);
      mat.opacity = on ? 0.62 : (planets.find((p) => p.def.id === id)?.outer ? 0.14 : 0.2);
    }
    for (const [id, node] of labelMap) {
      if (!node) continue;
      node.classList.toggle('is-selected', id === selectedId);
    }
  }

  function setMode(next, { immediate = false } = {}) {
    if (next !== 'inner' && next !== 'full') return;
    const changed = next !== mode;
    mode = next;
    applyModeVisibility();
    const baseDist = framingDistance(mode);
    controls.minDistance = mode === 'full' ? 4.5 : 5.5;
    controls.maxDistance = baseDist * (mode === 'full' ? 1.28 : 1.24);
    if (climax.phase === 'approach' || climax.phase === 'orbit') {
      if (changed) onModeChange?.(mode);
      updateSelectionVisuals();
      return;
    }
    if (returning) {
      climax.returnTo = framingFor(mode);
    } else {
      const toPos = framingFor(mode);
      if (immediate || reducedMotion) {
        camera.position.copy(toPos);
        controls.target.set(0, 0, 0);
        camTween = null;
        controls.update();
      } else {
        camTween = {
          fromPos: camera.position.clone(),
          toPos,
          fromTarget: controls.target.clone(),
          toTarget: new THREE.Vector3(0, 0, 0),
          t: 0,
          dur: 1.6,
        };
      }
    }
    if (changed) onModeChange?.(mode);
    updateSelectionVisuals();
  }

  controls.addEventListener('start', () => {
    if (climax.phase === 'approach' || climax.phase === 'orbit' || returning) return;
    camTween = null;
  });

  controls.addEventListener('change', () => {
    if (climax.phase === 'approach' || climax.phase === 'orbit' || returning || camTween) return;
    if (mode === 'inner' && camera.position.length() > framingDistance('inner') * 1.08) {
      setMode('full');
    }
  });

  /* -------------------------------- Klimaks -------------------------------- */
  const earthPlanet = planets.find((p) => p.def.id === 'earth');
  const earthMesh = earthPlanet.mesh;
  const earthHolder = earthPlanet.meshHolder;

  // Aurora & gelombang cahaya menempel pada Bumi.
  const auroraGroup = new THREE.Group();
  auroraGroup.visible = false;
  earthHolder.add(auroraGroup);

  const billboard = new THREE.Group();
  auroraGroup.add(billboard);

  const auroraRings = [
    { radius: 0.86, tube: 0.02, color: 0x6df0d2, speed: 0.55, tilt: 0.18 },
    { radius: 1.14, tube: 0.016, color: 0x6fd6ff, speed: -0.4, tilt: -0.32 },
    { radius: 1.46, tube: 0.014, color: 0xb39bff, speed: 0.3, tilt: 0.42 },
  ].map((cfg) => {
    const geo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 8, 120);
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = cfg.tilt;
    billboard.add(mesh);
    return { ...cfg, mesh, mat };
  });

  const shockwaves = [0, 1].map(() => {
    const geo = new THREE.TorusGeometry(0.9, 0.018, 6, 100);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe2ad, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    billboard.add(mesh);
    return { mesh, mat };
  });

  const earthHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0x74e6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  earthHalo.scale.set(3.2, 3.2, 1);
  auroraGroup.add(earthHalo);

  const climax = {
    phase: 'idle', // idle | approach | orbit | returning
    elapsed: 0,
    fireworksElapsed: 0,
    nextBurst: 0.25,
    savedMode: 'inner',
    returnT: 0,
    returnFrom: new THREE.Vector3(),
    returnFromTarget: new THREE.Vector3(),
    returnTo: new THREE.Vector3(),
    autoReturnAt: 17,
    auraRamp: 0,
  };

  const bursts = [];
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpV3 = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  function spawnBurst(earthPos) {
    const count = isMobile ? 46 : 88;
    const camDir = tmpV.copy(earthPos).sub(camera.position).normalize().clone();
    const right = tmpV2.crossVectors(camDir, camera.up).normalize().clone();
    const upv = tmpV3.crossVectors(right, camDir).normalize().clone();
    const origin = earthPos.clone()
      .addScaledVector(right, (Math.random() * 2 - 1) * 2.15)
      .addScaledVector(upv, (Math.random() * 2 - 1) * 1.35 + 0.25)
      .addScaledVector(camDir, 0.25 + Math.random() * 1.05);

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const hue = HUE_PALETTE[(Math.random() * HUE_PALETTE.length) | 0] + (Math.random() * 16 - 8);
    const col = new THREE.Color();
    const speedScale = 1.32;
    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const speed = (0.9 + Math.random() * 2.4) * speedScale;
      velocities[i * 3] = Math.cos(a) * s * speed;
      velocities[i * 3 + 1] = u * speed;
      velocities[i * 3 + 2] = Math.sin(a) * s * speed;
      col.setHSL(((hue + (Math.random() * 20 - 10)) % 360) / 360, 0.92, 0.62 + Math.random() * 0.16, THREE.SRGBColorSpace);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: isMobile ? 0.1 : 0.085, map: glowTex, transparent: true, opacity: 1, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.position.copy(origin);
    points.frustumCulled = false;
    scene.add(points);
    bursts.push({ points, velocities, age: 0, life: 1.55 + Math.random() * 0.35, gravity: -0.42, drag: 0.982 });
    onBurst?.();
  }

  function spawnShapeBurst(earthPos) {
    // Variasi: ledakan berbentuk cincin tipis.
    const count = isMobile ? 40 : 72;
    const camDir = tmpV.copy(earthPos).sub(camera.position).normalize().clone();
    const right = tmpV2.crossVectors(camDir, camera.up).normalize().clone();
    const upv = tmpV3.crossVectors(right, camDir).normalize().clone();
    const origin = earthPos.clone()
      .addScaledVector(right, (Math.random() * 2 - 1) * 2.3)
      .addScaledVector(upv, (Math.random() * 2 - 1) * 1.4 + 0.35)
      .addScaledVector(camDir, 0.35 + Math.random() * 0.8);
    const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const orthoA = new THREE.Vector3().crossVectors(axis, upv).normalize();
    const orthoB = new THREE.Vector3().crossVectors(axis, orthoA).normalize();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const hue = HUE_PALETTE[(Math.random() * HUE_PALETTE.length) | 0];
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const speed = 2.05 + Math.random() * 0.55;
      const vx = (orthoA.x * Math.cos(a) + orthoB.x * Math.sin(a)) * speed;
      const vy = (orthoA.y * Math.cos(a) + orthoB.y * Math.sin(a)) * speed;
      const vz = (orthoA.z * Math.cos(a) + orthoB.z * Math.sin(a)) * speed;
      velocities[i * 3] = vx;
      velocities[i * 3 + 1] = vy;
      velocities[i * 3 + 2] = vz;
      col.setHSL(((hue + Math.random() * 14) % 360) / 360, 0.95, 0.66, THREE.SRGBColorSpace);
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: isMobile ? 0.095 : 0.08, map: glowTex, transparent: true, opacity: 1, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.position.copy(origin);
    points.frustumCulled = false;
    scene.add(points);
    bursts.push({ points, velocities, age: 0, life: 1.45, gravity: -0.32, drag: 0.983 });
    onBurst?.();
  }

  function updateBursts(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      const arr = b.points.geometry.attributes.position.array;
      const drag = Math.pow(b.drag, dt * 60);
      for (let j = 0; j < arr.length; j += 3) {
        b.velocities[j] *= drag;
        b.velocities[j + 1] = b.velocities[j + 1] * drag + b.gravity * dt;
        b.velocities[j + 2] *= drag;
        arr[j] += b.velocities[j] * dt;
        arr[j + 1] += b.velocities[j + 1] * dt;
        arr[j + 2] += b.velocities[j + 2] * dt;
      }
      b.points.geometry.attributes.position.needsUpdate = true;
      const ratio = b.age / b.life;
      b.points.material.opacity = Math.max(0, 1 - Math.max(0, (ratio - 0.45) / 0.55)) ** 1.5;
      if (b.age >= b.life) {
        scene.remove(b.points);
        b.points.geometry.dispose();
        b.points.material.dispose();
        bursts.splice(i, 1);
      }
    }
  }

  function clearBursts() {
    for (const b of bursts) {
      scene.remove(b.points);
      b.points.geometry.dispose();
      b.points.material.dispose();
    }
    bursts.length = 0;
  }

  function triggerClimax() {
    if (climax.phase === 'approach' || climax.phase === 'orbit') return;
    climax.savedMode = mode;
    climax.phase = 'approach';
    climax.elapsed = 0;
    climax.fireworksElapsed = 0;
    climax.nextBurst = 0.35;
    climax.auraRamp = 0;
    returning = false;
    camTween = null;
    controls.enabled = false;
    auroraGroup.visible = true;
    for (const sw of shockwaves) { sw.mat.opacity = 0; }
    updateSelectionVisuals();
    onClimaxChange?.(true);
    // Ledakan pembuka.
    const earthPos = earthMesh.getWorldPosition(new THREE.Vector3());
    spawnBurst(earthPos);
  }

  function exitClimax() {
    if (climax.phase !== 'approach' && climax.phase !== 'orbit') return;
    climax.phase = 'returning';
    climax.returnT = 0;
    climax.returnFrom.copy(camera.position);
    climax.returnFromTarget.copy(controls.target);
    climax.returnTo.copy(framingFor(mode));
    returning = true;
    controls.enabled = false;
    onClimaxChange?.(false);
  }

  /* --------------------------- Interaksi pointer --------------------------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0;
  let downY = 0;
  let pointerDown = false;

  function pickPlanet(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(clickable.filter((o) => {
      let obj = o;
      while (obj) {
        if (obj.visible === false) return false;
        obj = obj.parent;
      }
      return true;
    }), false);
    return hits.length ? hits[0].object.userData.planetId || null : null;
  }

  function showTip(name, event) {
    if (!tooltipEl) return;
    const rect = container.getBoundingClientRect();
    tooltipEl.textContent = name;
    tooltipEl.hidden = false;
    tooltipEl.style.left = `${Math.max(54, Math.min(rect.width - 54, event.clientX - rect.left))}px`;
    tooltipEl.style.top = `${Math.max(30, event.clientY - rect.top - 16)}px`;
  }

  const onPointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    pointerDown = true;
    downX = event.clientX;
    downY = event.clientY;
  };

  const onPointerMove = (event) => {
    if (pointerDown) return;
    const id = pickPlanet(event);
    canvas.style.cursor = id ? 'pointer' : 'grab';
    if (id) {
      const info = id === 'sun' ? SUN_INFO : planets.find((p) => p.def.id === id)?.info;
      if (info) showTip(info.name, event);
      else if (tooltipEl) tooltipEl.hidden = true;
    } else if (tooltipEl) {
      tooltipEl.hidden = true;
    }
  };

  const onPointerUp = (event) => {
    if (!pointerDown) return;
    pointerDown = false;
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 7) return;
    const id = pickPlanet(event);
    if (id) selectPlanet(id);
  };

  const onPointerLeave = () => {
    pointerDown = false;
    if (tooltipEl) tooltipEl.hidden = true;
    canvas.style.cursor = 'grab';
  };

  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerLeave);
  canvas.addEventListener('pointerleave', onPointerLeave);

  function selectPlanet(id) {
    if (id !== 'sun' && !planets.some((p) => p.def.id === id)) return;
    selectedId = id;
    updateSelectionVisuals();
    const info = id === 'sun' ? SUN_INFO : planets.find((p) => p.def.id === id).info;
    onSelectPlanet?.(info);
  }

  /* --------------------------------- Resize -------------------------------- */
  let lastWidth = 0;

  function resize(forceFrame = false) {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const widthChanged = Math.abs(w - lastWidth) > Math.max(24, lastWidth * 0.12);
    lastWidth = w;
    if (!framedOnce) {
      framedOnce = true;
      setMode(mode, { immediate: true });
    } else if (forceFrame || widthChanged) {
      const idle = climax.phase === 'idle' && !returning && !camTween;
      if (idle) {
        const pos = framingFor(mode);
        camera.position.copy(pos);
        controls.target.set(0, 0, 0);
        controls.update();
      }
      const baseDist = framingDistance(mode);
      controls.maxDistance = baseDist * (mode === 'full' ? 1.28 : 1.24);
      controls.minDistance = mode === 'full' ? 4.5 : 5.5;
    }
  }

  let resizeObserver = null;
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(container);
  } else {
    window.addEventListener('resize', resize);
  }
  resize(true);

  /* ---------------------------------- Loop --------------------------------- */
  let raf = 0;
  let last = performance.now();
  let visible = true;
  let disposed = false;
  let frames = 0;
  let slowAccum = 0;
  let timeScale = 1;
  let waveClock = 0;

  const observer = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => { visible = entries[0]?.isIntersecting ?? true; }, { threshold: 0.01 })
    : null;
  observer?.observe(container);

  function updateLabels(width, height) {
    for (const item of labelItems) {
      const el = item.el;
      if (!el) continue;
      let show = true;
      if (item.planet) show = mode === 'full' || !item.planet.outer;
      if (!show) { el.style.opacity = '0'; continue; }
      item.getWorld(tmpV);
      tmpV.project(camera);
      const inFront = tmpV.z > -1 && tmpV.z < 1;
      const x = (tmpV.x * 0.5 + 0.5) * width;
      const y = (-tmpV.y * 0.5 + 0.5) * height;
      if (!inFront || x < -40 || x > width + 40 || y < -30 || y > height + 30) {
        el.style.opacity = '0';
        continue;
      }
      el.style.opacity = '1';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) translateY(-18px)`;
    }
  }

  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (!visible || document.hidden) return;

    const t = now / 1000;
    const activeShow = climax.phase === 'approach' || climax.phase === 'orbit';

    // Adaptive pixel ratio.
    frames += 1;
    slowAccum += dt;
    if (frames >= 90) {
      const avg = slowAccum / frames;
      frames = 0;
      slowAccum = 0;
      if (avg > 0.032 && pixelRatio > 1) {
        pixelRatio = Math.max(1, pixelRatio - 0.25);
        renderer.setPixelRatio(pixelRatio);
        resize();
      }
    }

    // Skala waktu: orbit melambat saat klimaks.
    const targetScale = activeShow ? 0.16 : 1;
    timeScale += (targetScale - timeScale) * Math.min(1, dt * 2.2);
    const pdt = dt * timeScale;

    // Matahari berdenyut halus.
    sunMesh.rotation.y += pdt * 0.06;
    const sunPulse = 1 + Math.sin(t * 1.4) * 0.035;
    sunGlowInner.scale.set(6.4 * sunPulse, 6.4 * sunPulse, 1);
    sunGlowOuter.scale.set(13.5 / sunPulse, 13.5 / sunPulse, 1);
    sunGlowOuter.material.opacity = 0.5 + Math.sin(t * 1.1) * 0.06;

    // Planet mengorbit & berputar.
    for (const p of planets) {
      if (!p.orbitGroup.visible) continue;
      p.mover.rotation.y += pdt * p.def.speed;
      p.mesh.rotation.y += pdt * p.def.spin;
      if (p.moonPivot) p.moonPivot.rotation.y += pdt * 1.8;
    }
    stars.rotation.y += dt * 0.003;

    // ---- Kamera & klimaks ----
    if (climax.phase === 'approach' || climax.phase === 'orbit') {
      climax.elapsed += dt;
      const earthPos = earthMesh.getWorldPosition(tmpV);
      const radial = tmpV2.copy(earthPos).normalize();
      const desired = tmpV3.copy(earthPos).clone()
        .addScaledVector(radial, 2.55)
        .add(new THREE.Vector3(0, 0.78, 0));
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 1.9);
      camera.position.lerp(desired, k);
      controls.target.lerp(earthPos, k);
      camera.lookAt(controls.target);

      if (climax.phase === 'approach' && (camera.position.distanceTo(desired) < 1.25 || climax.elapsed > 3.2)) {
        climax.phase = 'orbit';
      }

      // Aurora & shockwave.
      climax.auraRamp = Math.min(1, climax.auraRamp + dt * 0.9);
      billboard.quaternion.copy(camera.quaternion);
      auroraGroup.visible = true;
      auroraRings.forEach((ring, i) => {
        const wave = 0.68 + 0.32 * Math.sin(t * 1.5 + i * 1.7);
        ring.mat.opacity = (0.5 - i * 0.08) * climax.auraRamp * wave;
        ring.mesh.rotation.z += dt * ring.speed;
        const s = 1 + 0.035 * Math.sin(t * 1.8 + i);
        ring.mesh.scale.set(s, s, 1);
      });
      earthHalo.material.opacity = (0.42 + 0.1 * Math.sin(t * 2.2)) * climax.auraRamp;
      const haloScale = 3.0 + 0.25 * Math.sin(t * 1.6);
      earthHalo.scale.set(haloScale, haloScale, 1);
      waveClock += dt;
      shockwaves.forEach((sw, i) => {
        const w = (waveClock / 2.1 + i * 0.5) % 1;
        const s = 0.85 + w * 2.9;
        sw.mesh.scale.set(s, s, 1);
        sw.mat.opacity = (1 - w) ** 2 * 0.5 * climax.auraRamp;
      });

      // Kembang api 3D.
      if (climax.elapsed < 9.6) {
        climax.fireworksElapsed += dt;
        if (climax.fireworksElapsed >= climax.nextBurst) {
          if (Math.random() < 0.55) spawnShapeBurst(earthPos);
          else spawnBurst(earthPos);
          climax.nextBurst = climax.fireworksElapsed + 0.34 + Math.random() * 0.28;
        }
      }
      if (!reducedMotion && climax.elapsed >= climax.autoReturnAt) exitClimax();
    } else if (climax.phase === 'returning') {
      climax.returnT += dt / 1.7;
      const k = easeInOut(Math.min(1, climax.returnT));
      camera.position.lerpVectors(climax.returnFrom, climax.returnTo, k);
      controls.target.set(0, 0, 0).lerp(climax.returnFromTarget, 1 - k);
      camera.lookAt(controls.target);

      const fade = Math.max(0, 1 - k);
      climax.auraRamp = fade;
      billboard.quaternion.copy(camera.quaternion);
      auroraRings.forEach((ring, i) => {
        ring.mat.opacity = (0.5 - i * 0.08) * fade * (0.72 + 0.28 * Math.sin(t * 1.5 + i * 1.7));
        ring.mesh.rotation.z += dt * ring.speed;
      });
      earthHalo.material.opacity = 0.42 * fade;
      shockwaves.forEach((sw) => { sw.mat.opacity = 0; });

      if (climax.returnT >= 1) {
        climax.phase = 'idle';
        returning = false;
        controls.enabled = true;
        auroraGroup.visible = false;
        controls.target.set(0, 0, 0);
        const baseDist = framingDistance(mode);
        controls.maxDistance = baseDist * (mode === 'full' ? 1.28 : 1.24);
        controls.minDistance = mode === 'full' ? 4.5 : 5.5;
        controls.update();
        updateSelectionVisuals();
      }
    } else if (camTween) {
      camTween.t += dt / camTween.dur;
      const k = easeInOut(Math.min(1, camTween.t));
      camera.position.lerpVectors(camTween.fromPos, camTween.toPos, k);
      controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, k);
      if (camTween.t >= 1) camTween = null;
      controls.update();
    } else {
      controls.update();
      if (climax.auraRamp > 0) climax.auraRamp = 0;
    }

    updateBursts(dt);
    updateLabels(renderer.domElement.clientWidth || container.clientWidth, renderer.domElement.clientHeight || container.clientHeight);

    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  // Info awal.
  onSelectPlanet?.(SUN_INFO);
  onModeChange?.(mode);

  return {
    setMode,
    selectPlanet,
    triggerClimax,
    exitClimax,
    get mode() { return mode; },
    get climaxActive() { return climax.phase === 'approach' || climax.phase === 'orbit' || returning; },
    resize,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerLeave);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      clearBursts();
      controls.dispose();
      starGeo.dispose();
      starMat.dispose();
      glowTex.dispose();
      renderer.dispose();
    },
  };
}
