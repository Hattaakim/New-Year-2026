import { COUNTRY_BY_CODE, flagEmoji } from '../data/countries.js';

/**
 * Globe Bumi 3D interaktif (Three.js dimuat dinamis / lazy).
 * - Permukaan siang + lampu kota malam + kilau laut + atmosfer (shader kustom).
 * - Marker bercahaya per negara; ukuran & warna mengikuti jumlah harapan.
 * - Klik marker → callback onSelect(countryCode) untuk memfilter daftar.
 * - Adaptive pixel ratio: turun otomatis bila frame time tinggi.
 */

function latLngToVector3(lat, lng, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function assetUrl(path) {
  const base = import.meta.env?.BASE_URL || '/';
  return `${base.replace(/\/?$/, '/')}${path}`;
}

function fallbackCanvas(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(kind === 'day' ? 11 : kind === 'night' ? 23 : 37);
  if (kind === 'day') {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#1c3f78');
    grad.addColorStop(0.5, '#12346b');
    grad.addColorStop(1, '#0c2350');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `hsla(${100 + rand() * 40} 34% ${28 + rand() * 14}%, ${0.55 + rand() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(rand() * 512, 40 + rand() * 176, 18 + rand() * 46, 10 + rand() * 28, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(235, 244, 255, 0.55)';
    ctx.fillRect(0, 0, 512, 12);
    ctx.fillRect(0, 244, 512, 12);
  } else if (kind === 'night') {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = `rgba(255, 214, 150, ${0.25 + rand() * 0.6})`;
      ctx.fillRect(rand() * 512, 30 + rand() * 196, 1 + rand() * 2, 1 + rand() * 2);
    }
  } else {
    ctx.fillStyle = '#7d7d7d';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 256, 14 + rand() * 40, 8 + rand() * 20, rand(), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

function makeGlowTexture(THREE) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.34)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRingTexture(THREE) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 6;
  ctx.setLineDash([15, 11]);
  ctx.beginPath();
  ctx.arc(0, 0, size / 2 - 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, size / 2 - 22, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createGlobe({ canvas, container, tooltip, onSelect, onHover } = {}) {
  if (!canvas || !container) throw new Error('Kontainer globe tidak ditemukan.');
  const THREE = await import('three');
  const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');

  const mobileQuery = window.matchMedia('(max-width: 760px)');
  let pixelRatio = Math.min(window.devicePixelRatio || 1, mobileQuery.matches ? 1.6 : 2);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobileQuery.matches, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  camera.position.set(0, 0.55, 3.45);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.65;
  controls.minDistance = 2.1;
  controls.maxDistance = 5.4;
  controls.minPolarAngle = 0.36;
  controls.maxPolarAngle = Math.PI - 0.36;
  controls.enableZoom = true;
  controls.target.set(0, 0, 0);

  let interacting = false;
  let lastInteractionEnd = 0;
  controls.addEventListener('start', () => { interacting = true; });
  controls.addEventListener('end', () => { interacting = false; lastInteractionEnd = performance.now(); });

  /* ------------------------------- Bintang -------------------------------- */
  const starCount = 820;
  const starPositions = new Float32Array(starCount * 3);
  const rand = seededRandom(2027);
  for (let i = 0; i < starCount; i++) {
    const u = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = 24 + rand() * 42;
    const s = Math.sqrt(1 - u * u);
    starPositions[i * 3] = Math.cos(a) * s * r;
    starPositions[i * 3 + 1] = u * r;
    starPositions[i * 3 + 2] = Math.sin(a) * s * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xcfe2ff, size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.82, depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  /* --------------------------------- Bumi --------------------------------- */
  const tilt = new THREE.Group();
  tilt.rotation.z = THREE.MathUtils.degToRad(-23.4);
  const spin = new THREE.Group();
  tilt.add(spin);
  scene.add(tilt);

  const sunDir = new THREE.Vector3(1.0, 0.24, 0.72).normalize();
  const uniforms = {
    dayMap: { value: null },
    nightMap: { value: null },
    specMap: { value: null },
    sunDir: { value: sunDir },
  };

  const earthMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vUv = uv;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D dayMap;
      uniform sampler2D nightMap;
      uniform sampler2D specMap;
      uniform vec3 sunDir;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 viewDir = normalize(cameraPosition - vPosW);
        vec3 sun = normalize(sunDir);
        float sunDot = dot(n, sun);
        float dayMix = smoothstep(-0.14, 0.26, sunDot);
        vec3 dayColor = texture2D(dayMap, vUv).rgb;
        dayColor *= (0.30 + 0.98 * max(sunDot, 0.0));
        // sedikit pemanasan atmosfer di sisi terang
        dayColor += vec3(0.05, 0.03, 0.01) * dayMix;
        vec3 night = texture2D(nightMap, vUv).rgb;
        vec3 nightColor = night * vec3(1.0, 0.82, 0.56) * 2.0;
        vec3 specTex = texture2D(specMap, vUv).rgb;
        vec3 halfVec = normalize(sun + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 48.0) * specTex.g * 0.7 * dayMix;
        vec3 col = mix(nightColor, dayColor, dayMix) + vec3(1.0, 0.9, 0.74) * spec;
        float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
        col += vec3(0.24, 0.5, 1.0) * rim * (0.25 + 0.55 * dayMix);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), earthMat);
  spin.add(earth);

  // Cincin atmosfer dalam (front side, additive) + halo luar (back side).
  const atmoInner = new THREE.Mesh(
    new THREE.SphereGeometry(1.012, 64, 48),
    new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 3.2); gl_FragColor = vec4(0.34, 0.66, 1.0, 1.0) * rim * 0.62; }`,
    }),
  );
  tilt.add(atmoInner);

  const atmoOuter = new THREE.Mesh(
    new THREE.SphereGeometry(1.13, 48, 32),
    new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
      uniforms: { glowColor: { value: new THREE.Color(0x4b86ff) } },
      vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vN; uniform vec3 glowColor; void main(){ float i = pow(0.66 - dot(normalize(vN), vec3(0.0, 0.0, 1.0)), 3.4); gl_FragColor = vec4(glowColor, 1.0) * clamp(i, 0.0, 1.0) * 0.85; }`,
    }),
  );
  scene.add(atmoOuter);

  /* ------------------------------- Tekstur -------------------------------- */
  const loader = new THREE.TextureLoader();
  async function loadTexture(path, srgb) {
    try {
      const tex = await loader.loadAsync(assetUrl(path));
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      return tex;
    } catch {
      return null;
    }
  }

  const makeFallback = (kind, srgb) => {
    const tex = new THREE.CanvasTexture(fallbackCanvas(kind));
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const [dayTex, nightTex, specTex] = await Promise.all([
    loadTexture('textures/earth-day.jpg', true),
    loadTexture('textures/earth-lights.png', true),
    loadTexture('textures/earth-specular.jpg', false),
  ]);
  uniforms.dayMap.value = dayTex || makeFallback('day', true);
  uniforms.nightMap.value = nightTex || makeFallback('night', true);
  uniforms.specMap.value = specTex || makeFallback('spec', false);
  const texturesReady = true;

  /* ------------------------------- Marker --------------------------------- */
  const glowTex = makeGlowTexture(THREE);
  const ringTex = makeRingTexture(THREE);
  const hitGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const markersGroup = new THREE.Group();
  spin.add(markersGroup);
  const lowColor = new THREE.Color(0x6ff0d2);
  const highColor = new THREE.Color(0xffd27d);

  let markers = [];
  let hitList = [];
  let selectedCode = null;

  function disposeMarkers() {
    for (const m of markers) {
      m.hit.material.dispose();
      m.halo.material.dispose();
      m.core.material.dispose();
      m.ring.material.dispose();
    }
    markersGroup.clear();
    markers = [];
    hitList = [];
  }

  function buildMarkers(summary) {
    disposeMarkers();
    const byCountry = Array.isArray(summary?.byCountry) ? summary.byCountry : [];
    const maxCount = Math.max(1, summary?.maxCount || 1);
    const entries = byCountry.filter((entry) => COUNTRY_BY_CODE[entry.countryCode]);
    for (const entry of entries) {
      const country = COUNTRY_BY_CODE[entry.countryCode];
      const [x, y, z] = latLngToVector3(country.lat, country.lng, 1.014);
      const norm = Math.log1p(entry.count) / Math.log1p(maxCount);
      const base = 0.092 + 0.15 * norm;
      const color = lowColor.clone().lerp(highColor, norm);
      const phase = (entry.countryCode.charCodeAt(0) * 1.7 + entry.countryCode.charCodeAt(1) * 0.9) % 6.28;

      const group = new THREE.Group();
      group.position.set(x, y, z);

      const haloMat = new THREE.SpriteMaterial({
        map: glowTex, color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(base, base, 1);

      const coreMat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xfff6e6, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
      });
      const core = new THREE.Sprite(coreMat);
      core.scale.set(base * 0.46, base * 0.46, 1);

      const ringMat = new THREE.SpriteMaterial({
        map: ringTex, color: 0xfff0cf, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
      });
      const ring = new THREE.Sprite(ringMat);
      ring.scale.set(base * 2.1, base * 2.1, 1);
      ring.visible = false;

      const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.scale.setScalar(0.9 + norm * 0.5);

      const marker = {
        code: entry.countryCode,
        name: entry.countryName || country.name,
        count: entry.count,
        base,
        phase,
        group,
        halo,
        core,
        ring,
        hit,
      };
      hit.userData.marker = marker;
      group.add(halo, core, ring, hit);
      markersGroup.add(group);
      markers.push(marker);
      hitList.push(hit);
    }
    setSelected(selectedCode);
    syncLegendMarkers();
  }

  function syncLegendMarkers() {
    // Tidak ada aksi tambahan; hook untuk konsistensi di masa depan.
  }

  function setSelected(code) {
    selectedCode = code && markers.some((m) => m.code === code) ? code : null;
    for (const m of markers) {
      const on = m.code === selectedCode;
      m.ring.visible = on;
      m.halo.material.opacity = on ? 0.95 : 0.72;
    }
  }

  /* --------------------------- Interaksi pointer --------------------------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerIsDown = false;
  let downX = 0;
  let downY = 0;
  let hovered = null;

  function pickMarker(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(hitList, false);
    return hits.length ? hits[0].object.userData.marker : null;
  }

  function showTooltip(marker, clientX, clientY) {
    if (!tooltip) return;
    const rect = container.getBoundingClientRect();
    tooltip.replaceChildren();
    const strong = document.createElement('strong');
    strong.textContent = `${flagEmoji(marker.code)} ${marker.name}`;
    const span = document.createElement('span');
    span.textContent = ` · ${marker.count} harapan`;
    tooltip.append(strong, span);
    tooltip.hidden = false;
    const x = Math.min(Math.max(clientX - rect.left, 78), Math.max(78, rect.width - 78));
    const y = Math.max(clientY - rect.top, 40);
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  function clearTooltip() {
    if (tooltip) tooltip.hidden = true;
  }

  const onPointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    pointerIsDown = true;
    downX = event.clientX;
    downY = event.clientY;
  };

  const onPointerMove = (event) => {
    if (pointerIsDown) return;
    const marker = pickMarker(event);
    if (marker !== hovered) {
      hovered = marker;
      canvas.style.cursor = marker ? 'pointer' : 'grab';
      if (marker) onHover?.(marker.code);
      else onHover?.(null);
    }
    if (marker) showTooltip(marker, event.clientX, event.clientY);
    else clearTooltip();
  };

  const onPointerUp = (event) => {
    if (!pointerIsDown) return;
    pointerIsDown = false;
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 7) return;
    const marker = pickMarker(event);
    if (marker) {
      onSelect?.(marker.code);
    }
  };

  const onPointerLeave = () => {
    hovered = null;
    pointerIsDown = false;
    canvas.style.cursor = 'grab';
    clearTooltip();
    onHover?.(null);
  };

  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerLeave);
  canvas.addEventListener('pointerleave', onPointerLeave);

  /* --------------------------------- Resize -------------------------------- */
  function fitDistance() {
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const needH = 1.08 / (tanHalfV * Math.max(0.5, camera.aspect));
    return Math.max(3.4, needH);
  }

  let hasFramed = false;
  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const fit = fitDistance();
    controls.minDistance = Math.max(1.9, fit * 0.58);
    controls.maxDistance = fit * 1.6;
    if (!hasFramed) {
      hasFramed = true;
      camera.position.setLength(fit);
      controls.update();
    }
  }

  let resizeObserver = null;
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(container);
  } else {
    window.addEventListener('resize', resize);
  }
  resize();

  /* ---------------------------------- Loop --------------------------------- */
  let raf = 0;
  let last = performance.now();
  let visible = true;
  let disposed = false;
  let frames = 0;
  let slowAccum = 0;

  const observer = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => { visible = entries[0]?.isIntersecting ?? true; }, { threshold: 0.01 })
    : null;
  observer?.observe(container);

  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (!visible || document.hidden) return;

    const t = now / 1000;

    // Adaptive pixel ratio.
    frames += 1;
    slowAccum += dt;
    if (frames >= 80) {
      const avg = slowAccum / frames;
      frames = 0;
      slowAccum = 0;
      if (avg > 0.031 && pixelRatio > 1) {
        pixelRatio = Math.max(1, pixelRatio - 0.25);
        renderer.setPixelRatio(pixelRatio);
        resize();
      }
    }

    if (!interacting && now - lastInteractionEnd > 900) {
      spin.rotation.y += dt * 0.052;
    }
    for (const m of markers) {
      const pulse = 1 + 0.1 * Math.sin(t * 2.1 + m.phase);
      const s = m.base * pulse;
      m.halo.scale.set(s, s, 1);
      m.core.scale.set(s * 0.46, s * 0.46, 1);
      if (m.ring.visible) {
        const rs = m.base * 2.1 * (1 + 0.08 * Math.sin(t * 2.6));
        m.ring.scale.set(rs, rs, 1);
        m.ring.material.rotation = t * 0.7;
      }
    }
    stars.rotation.y += dt * 0.004;
    controls.update();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  /* --------------------------------- Publik -------------------------------- */
  return {
    setData(summary) {
      buildMarkers(summary);
    },
    setSelected(code) {
      setSelected(code);
    },
    get selected() { return selectedCode; },
    resize,
    get ready() { return texturesReady; },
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
      controls.dispose();
      disposeMarkers();
      hitGeo.dispose();
      starGeo.dispose();
      starMat.dispose();
      glowTex.dispose();
      ringTex.dispose();
      renderer.dispose();
    },
  };
}
