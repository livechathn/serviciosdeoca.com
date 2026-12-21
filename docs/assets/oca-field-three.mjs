/**
 * Oca Field Three.js — Volumetric 3D glyph fireball, depth glyph rain,
 * PBR specular rings, real point lighting, and 2-pass additive bloom.
 *
 * Local-only decorative module (zero network calls, zero external CDNs,
 * CSP `script-src 'self'` compliant). Preserves the 2D `.oca-glyph-fireball`
 * canvas untouched on mobile, `prefers-reduced-motion: reduce`, save-data,
 * low-core devices, or WebGL failure / context loss.
 *
 * Mount contract:
 *   import { mountOcaFieldThree } from './oca-field-three.mjs';
 *   const handle = mountOcaFieldThree({
 *     container: document.querySelector('.oca-field-host'), // or pass `canvas`
 *     canvas: null,            // optional existing <canvas>
 *     minWidth: 768,           // < minWidth falls back to 2D
 *     maxDpr: 1.75,            // desktop DPR cap
 *     enableBloom: true,       // 2-pass selective additive bloom
 *     onMounted(canvas) {},    // called when WebGL is live (hide/pause 2D)
 *     onFallback(reason) {},   // called if ineligible or context lost (show 2D)
 *   });
 *   // handle: { ok: boolean, reason?: string, canvas?: HTMLCanvasElement,
 *   //           setScrollProgress(0..1), setIntensity(0..1.5), destroy() }
 */

import * as THREE from './vendor/three-0.160.1.module.mjs';

export const OCA_FIELD_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789λ{}<>/+=*';

export const OCA_FIELD_PALETTE = Object.freeze({
  crimson: '#d1092b',
  violet: '#7025b6',
  magenta: '#a10a65',
  ember: '#b82036',
  coreHot: '#ff5c7c',
  obsidian: '#09060d',
});

export function canMountOcaFieldThree(env = {}) {
  const minWidth = Number.isFinite(env.minWidth) ? env.minWidth : 768;
  const width = Number.isFinite(env.width)
    ? env.width
    : (typeof window !== 'undefined' ? window.innerWidth : 0);

  if (width < minWidth) return { ok: false, reason: 'mobile-viewport' };

  const reducedMotion = typeof env.reducedMotion === 'boolean'
    ? env.reducedMotion
    : (typeof window !== 'undefined' &&
       typeof window.matchMedia === 'function' &&
       window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reducedMotion) return { ok: false, reason: 'reduced-motion' };

  const saveData = typeof env.saveData === 'boolean'
    ? env.saveData
    : Boolean(typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData);
  if (saveData) return { ok: false, reason: 'save-data' };

  const cores = Number.isFinite(env.hardwareConcurrency)
    ? env.hardwareConcurrency
    : (typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency)
        ? navigator.hardwareConcurrency
        : 4);
  if (cores <= 2) return { ok: false, reason: 'low-concurrency' };

  return { ok: true };
}

function makeSeededRandom(initialSeed = 7631) {
  let seed = initialSeed;
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

function buildGlyphAtlas(alphabet) {
  const cols = 16;
  const rows = Math.ceil(alphabet.length / cols);
  const cell = 48;
  const c = document.createElement('canvas');
  c.width = cols * cell;
  c.height = rows * cell;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, c.width, c.height);
  ctx.font = '600 32px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.85)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffffff';

  for (let i = 0; i < alphabet.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    ctx.fillText(alphabet[i], (col + 0.5) * cell, (row + 0.5) * cell);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { texture: tex, cols, rows, count: alphabet.length };
}

function createFireballCore() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uInner: { value: new THREE.Color(0x2c0412) },
      uMid: { value: new THREE.Color(OCA_FIELD_PALETTE.crimson) },
      uHot: { value: new THREE.Color(OCA_FIELD_PALETTE.coreHot) },
      uAura: { value: new THREE.Color(OCA_FIELD_PALETTE.violet) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vPos;
      void main() {
        vPos = position;
        float pulse = sin(position.x * 3.4 + uTime * 1.4) *
                      cos(position.y * 3.1 - uTime * 1.1) *
                      sin(position.z * 3.7 + uTime * 0.9);
        vec3 displaced = position * (1.0 + pulse * 0.055);
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uInner;
      uniform vec3 uMid;
      uniform vec3 uHot;
      uniform vec3 uAura;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vPos;
      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.0);
        float swirl = 0.5 + 0.5 * sin(vPos.y * 5.0 + uTime * 1.6 + vPos.x * 3.0);
        vec3 base = mix(uInner, uMid, smoothstep(0.1, 0.85, fresnel + swirl * 0.25));
        vec3 rim = mix(uHot, uAura, smoothstep(0.35, 0.95, swirl));
        vec3 col = (base + rim * fresnel * 1.9) * uIntensity;
        float alpha = clamp(0.28 + fresnel * 0.72, 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 4), mat);
}

function createPbrOrbitalRings() {
  const group = new THREE.Group();
  const specs = [
    { r: 2.35, tube: 0.032, rot: [0.55, 0.22, 0.14], em: 0xd1092b, ei: 0.65 },
    { r: 3.18, tube: 0.026, rot: [-0.72, 0.44, -0.25], em: 0x7025b6, ei: 0.55 },
    { r: 4.05, tube: 0.018, rot: [1.08, -0.35, 0.42], em: 0xa10a65, ei: 0.42 },
  ];
  const meshes = specs.map((s) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(s.r, s.tube, 16, 112),
      new THREE.MeshPhysicalMaterial({
        color: 0x120916,
        metalness: 0.92,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        emissive: s.em,
        emissiveIntensity: s.ei,
      })
    );
    mesh.rotation.set(...s.rot);
    group.add(mesh);
    return mesh;
  });

  // Instanced obsidian-metallic micro-shards orbiting the fireball
  const shardCount = 96;
  const shardGeo = new THREE.OctahedronGeometry(0.065, 0);
  const shardMat = new THREE.MeshPhysicalMaterial({
    color: 0x160c1c,
    metalness: 0.94,
    roughness: 0.18,
    emissive: 0xd1092b,
    emissiveIntensity: 0.32,
  });
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  const rand = makeSeededRandom(9137);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < shardCount; i++) {
    const r = 1.9 + rand() * 3.1;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    dummy.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) * 0.78,
      r * Math.sin(phi) * Math.sin(theta)
    );
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const sc = 0.45 + rand() * 1.1;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    shards.setMatrixAt(i, dummy.matrix);
  }
  shards.instanceMatrix.needsUpdate = true;
  group.add(shards);

  return { group, meshes, shards };
}

function createVortexGlyphs(atlas, count = 1200) {
  const rand = makeSeededRandom(7631);
  const palette = [
    new THREE.Color(OCA_FIELD_PALETTE.crimson),
    new THREE.Color(OCA_FIELD_PALETTE.violet),
    new THREE.Color(OCA_FIELD_PALETTE.magenta),
    new THREE.Color(OCA_FIELD_PALETTE.ember),
    new THREE.Color(OCA_FIELD_PALETTE.coreHot),
  ];

  const basePos = new Float32Array(count * 3);
  const params = new Float32Array(count * 4); // angle, speed, radius, glyphIdx
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const lat = Math.acos(2 * rand() - 1);
    const radius = 1.55 + Math.pow(rand(), 0.7) * 3.65;
    const speed = 0.14 + rand() * 0.28;
    const glyphIdx = Math.floor(rand() * atlas.count);

    basePos[i * 3] = Math.sin(lat);
    basePos[i * 3 + 1] = Math.cos(lat);
    basePos[i * 3 + 2] = rand() * Math.PI * 2; // phase

    params[i * 4] = angle;
    params[i * 4 + 1] = speed;
    params[i * 4 + 2] = radius;
    params[i * 4 + 3] = glyphIdx;

    const c = radius < 2.25 && i % 3 === 0
      ? palette[4]
      : palette[Math.floor(rand() * 4)];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
  geo.setAttribute('aParam', new THREE.BufferAttribute(params, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uAtlas: { value: atlas.texture },
      uGrid: { value: new THREE.Vector2(atlas.cols, atlas.rows) },
      uGlyphCount: { value: atlas.count },
    },
    vertexShader: `
      attribute vec4 aParam;
      uniform float uTime;
      uniform float uGlyphCount;
      varying vec3 vColor;
      varying float vGlyph;
      varying float vAlpha;
      void main() {
        float sinLat = position.x;
        float cosLat = position.y;
        float phase = position.z;
        float angle = aParam.x + uTime * aParam.y;
        float r = aParam.z * (1.0 + 0.065 * sin(uTime * 0.7 + phase));

        vec3 p;
        p.x = cos(angle) * sinLat * r;
        p.z = sin(angle) * sinLat * r;
        p.y = cosLat * r * 0.88 + 0.18 * p.x;

        vColor = color;
        vGlyph = mod(aParam.w + floor(uTime * 0.4 + phase), uGlyphCount);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float depthFade = clamp(1.15 - (-mv.z - 5.0) * 0.08, 0.22, 1.0);
        vAlpha = depthFade * 0.86;
        gl_PointSize = clamp(210.0 / max(-mv.z, 1.0), 7.0, 28.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uAtlas;
      uniform vec2 uGrid;
      uniform float uIntensity;
      varying vec3 vColor;
      varying float vGlyph;
      varying float vAlpha;
      void main() {
        float idx = floor(vGlyph);
        float col = mod(idx, uGrid.x);
        float row = floor(idx / uGrid.x);
        vec2 uv = vec2(
          (col + gl_PointCoord.x) / uGrid.x,
          1.0 - (row + gl_PointCoord.y) / uGrid.y
        );
        vec4 tex = texture2D(uAtlas, uv);
        if (tex.a < 0.08) discard;
        gl_FragColor = vec4(vColor * 1.45 * uIntensity, tex.a * vAlpha);
      }
    `,
  });

  return new THREE.Points(geo, mat);
}

function createDepthGlyphRain(atlas, count = 520) {
  const rand = makeSeededRandom(4409);
  const palette = [
    new THREE.Color(OCA_FIELD_PALETTE.crimson),
    new THREE.Color(OCA_FIELD_PALETTE.violet),
    new THREE.Color(OCA_FIELD_PALETTE.magenta),
  ];

  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2); // speed, glyphIdx
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rand() - 0.5) * 26.0;
    pos[i * 3 + 1] = (rand() - 0.5) * 16.0;
    pos[i * 3 + 2] = (rand() - 0.5) * 16.0 - 2.5;
    seed[i * 2] = 0.55 + rand() * 1.15;
    seed[i * 2 + 1] = Math.floor(rand() * atlas.count);
    const c = palette[i % palette.length];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uAtlas: { value: atlas.texture },
      uGrid: { value: new THREE.Vector2(atlas.cols, atlas.rows) },
    },
    vertexShader: `
      attribute vec2 aSeed;
      uniform float uTime;
      varying vec3 vColor;
      varying float vGlyph;
      varying float vGlow;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + 8.0 - uTime * aSeed.x, 16.0) - 8.0;
        float distCenter = length(p);
        vGlow = 0.35 + 0.85 * exp(-distCenter * 0.22);
        vColor = color;
        vGlyph = aSeed.y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(165.0 / max(-mv.z, 1.0), 5.0, 20.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uAtlas;
      uniform vec2 uGrid;
      uniform float uIntensity;
      varying vec3 vColor;
      varying float vGlyph;
      varying float vGlow;
      void main() {
        float idx = floor(vGlyph);
        float col = mod(idx, uGrid.x);
        float row = floor(idx / uGrid.x);
        vec2 uv = vec2(
          (col + gl_PointCoord.x) / uGrid.x,
          1.0 - (row + gl_PointCoord.y) / uGrid.y
        );
        vec4 tex = texture2D(uAtlas, uv);
        if (tex.a < 0.08) discard;
        gl_FragColor = vec4(vColor * vGlow * uIntensity, tex.a * 0.56);
      }
    `,
  });

  return new THREE.Points(geo, mat);
}

function createBloomPostpass(width, height) {
  const target = new THREE.WebGLRenderTarget(
    Math.max(1, width),
    Math.max(1, height),
    { type: THREE.HalfFloatType }
  );
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      tScene: { value: target.texture },
      uTexel: { value: new THREE.Vector2(1 / Math.max(1, width), 1 / Math.max(1, height)) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        vec4 base = texture2D(tScene, vUv);
        vec3 glow = vec3(0.0);
        float wSum = 0.0;
        for (int x = -3; x <= 3; x++) {
          for (int y = -3; y <= 3; y++) {
            vec2 off = vec2(float(x), float(y)) * uTexel * 3.4;
            vec3 s = texture2D(tScene, vUv + off).rgb;
            float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
            float w = exp(-float(x * x + y * y) * 0.15);
            glow += max(s - vec3(0.26), vec3(0.0)) * smoothstep(0.22, 0.88, lum) * w;
            wSum += w;
          }
        }
        glow /= max(wSum, 0.001);
        vec3 col = base.rgb + glow * 1.55;
        float alpha = clamp(max(base.a, length(glow) * 1.4), 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  postScene.add(quad);
  return { target, postScene, postCam, postMat, quad };
}

export function mountOcaFieldThree(options = {}) {
  const {
    container = null,
    canvas: providedCanvas = null,
    minWidth = 768,
    maxDpr = 1.75,
    enableBloom = true,
    onMounted = null,
    onFallback = null,
  } = options;

  const notifyFallback = (reason) => {
    if (typeof onFallback === 'function') onFallback(reason);
    return {
      ok: false,
      reason,
      setScrollProgress() {},
      setIntensity() {},
      destroy() {},
    };
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return notifyFallback('no-dom');
  }

  const gate = canMountOcaFieldThree({ minWidth });
  if (!gate.ok) return notifyFallback(gate.reason);

  const host = providedCanvas ? providedCanvas.parentElement : container;
  if (!providedCanvas && !host) return notifyFallback('no-container');

  let canvas = providedCanvas;
  let createdCanvas = false;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'oca-field-three-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    createdCanvas = true;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch (_) {
    if (createdCanvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    return notifyFallback('webgl-unavailable');
  }

  const atlas = buildGlyphAtlas(OCA_FIELD_ALPHABET);
  if (!atlas) {
    renderer.dispose();
    if (createdCanvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    return notifyFallback('atlas-failed');
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07040b, 0.042);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 90);
  camera.position.set(0, 0.2, 10.6);

  // Real multi-point lighting rig for PBR rings & shards
  scene.add(new THREE.HemisphereLight(0x7025b6, 0x16050c, 0.55));
  const coreLight = new THREE.PointLight(0xd1092b, 65, 28, 1.35);
  coreLight.position.set(0, 0, 0.4);
  scene.add(coreLight);

  const rimViolet = new THREE.PointLight(0x7025b6, 42, 26, 1.4);
  rimViolet.position.set(-5.2, 3.4, 4.2);
  scene.add(rimViolet);

  const rimMagenta = new THREE.DirectionalLight(0xff5c7c, 1.8);
  rimMagenta.position.set(5.5, -2.5, 4.5);
  scene.add(rimMagenta);

  const root = new THREE.Group();
  const coreMesh = createFireballCore();
  const orbital = createPbrOrbitalRings();
  const vortex = createVortexGlyphs(atlas, 1200);
  const rain = createDepthGlyphRain(atlas, 520);

  root.add(coreMesh, orbital.group, vortex);
  scene.add(root, rain);

  let width = 0;
  let height = 0;
  let bloom = enableBloom ? createBloomPostpass(1, 1) : null;
  let scrollProgress = 0;
  let targetIntensity = 1.0;
  let pointerX = 0;
  let pointerY = 0;
  let elapsed = 0;
  let prevTime = null;
  let rafId = 0;
  let isVisible = true;
  let destroyed = false;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const resize = () => {
    if (destroyed) return;
    const rect = (host || canvas).getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width || window.innerWidth));
    height = Math.max(1, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (bloom) {
      const bw = Math.max(1, Math.floor(width * dpr));
      const bh = Math.max(1, Math.floor(height * dpr));
      bloom.target.setSize(bw, bh);
      bloom.postMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
    }
  };

  const renderFrame = (dt) => {
    elapsed += dt;
    coreMesh.material.uniforms.uTime.value = elapsed;
    coreMesh.material.uniforms.uIntensity.value = targetIntensity;
    vortex.material.uniforms.uTime.value = elapsed;
    vortex.material.uniforms.uIntensity.value = targetIntensity;
    rain.material.uniforms.uTime.value = elapsed;
    rain.material.uniforms.uIntensity.value = targetIntensity;

    // Gentle orbital precession + scroll parallax + pointer response
    orbital.meshes[0].rotation.z += dt * 0.24;
    orbital.meshes[1].rotation.y -= dt * 0.19;
    orbital.meshes[2].rotation.x += dt * 0.15;
    orbital.shards.rotation.y = elapsed * 0.11;

    root.position.y = (0.5 - scrollProgress) * 1.15;
    root.rotation.y += ((pointerX * 0.26) - root.rotation.y) * Math.min(1, dt * 3.5);
    root.rotation.x += ((pointerY * 0.16) - root.rotation.x) * Math.min(1, dt * 3.5);

    coreLight.intensity = (58 + Math.sin(elapsed * 2.1) * 10) * targetIntensity;

    if (bloom) {
      renderer.setRenderTarget(bloom.target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(bloom.postScene, bloom.postCam);
    } else {
      renderer.render(scene, camera);
    }
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    prevTime = null;
  };

  const tick = (now) => {
    rafId = 0;
    if (destroyed || !isVisible || document.hidden || motionQuery.matches) return;
    const dt = prevTime === null ? 0.016 : Math.min((now - prevTime) / 1000, 0.05);
    prevTime = now;
    renderFrame(dt);
    rafId = requestAnimationFrame(tick);
  };

  const sync = () => {
    stopLoop();
    if (destroyed) return;
    if (motionQuery.matches) {
      destroy();
      notifyFallback('reduced-motion');
      return;
    }
    if (isVisible && !document.hidden) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const onPointerMove = (ev) => {
    pointerX = (ev.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    pointerY = (ev.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };

  const onScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  };

  const onContextLost = (ev) => {
    ev.preventDefault();
    destroy();
    notifyFallback('webgl-context-lost');
  };

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(host || canvas);
  else window.addEventListener('resize', resize, { passive: true });

  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        sync();
      })
    : null;
  if (io) io.observe(canvas);

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', sync);
  motionQuery.addEventListener('change', sync);
  canvas.addEventListener('webglcontextlost', onContextLost);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    if (ro) ro.disconnect();
    else window.removeEventListener('resize', resize);
    if (io) io.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', sync);
    motionQuery.removeEventListener('change', sync);
    canvas.removeEventListener('webglcontextlost', onContextLost);

    atlas.texture.dispose();
    coreMesh.geometry.dispose();
    coreMesh.material.dispose();
    orbital.meshes.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
    orbital.shards.geometry.dispose();
    orbital.shards.material.dispose();
    vortex.geometry.dispose();
    vortex.material.dispose();
    rain.geometry.dispose();
    rain.material.dispose();
    if (bloom) {
      bloom.target.dispose();
      bloom.quad.geometry.dispose();
      bloom.postMat.dispose();
    }
    renderer.dispose();
    if (createdCanvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }

  resize();
  onScroll();
  renderFrame(0.016);
  if (typeof onMounted === 'function') onMounted(canvas);
  sync();

  return {
    ok: true,
    canvas,
    setScrollProgress(v) {
      if (Number.isFinite(v)) scrollProgress = Math.min(1, Math.max(0, v));
    },
    setIntensity(v) {
      if (Number.isFinite(v)) targetIntensity = Math.min(1.5, Math.max(0, v));
    },
    destroy,
  };
}
