/**
 * Motor compartido de escenas Three.js para la portada de Servicios de Oca.
 * - Un solo WebGLRenderer y máximo un lienzo activo a la vista (cambia según IntersectionObserver).
 * - Carga local de three-0.160.1.module.mjs (cero CDN).
 * - Respeta prefers-reduced-motion, pausa fuera de pantalla, data-oca-paused (oca-motion-change)
 *   y deja respaldo HTML/CSS quieto si falta WebGL.
 * - Escenas:
 *   1) aris: la presencia ordenando símbolos en un flujo continuo.
 *   2) friday: edificio de glifos cuyas ventanas se encienden y apagan.
 */

const GLYPHS = '01λ{}<>/+=:.*→◇▦';

function esMovil() {
  return window.matchMedia('(max-width: 760px)').matches;
}

function esReducido() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function estaPausado() {
  return document.documentElement.hasAttribute('data-oca-paused');
}

function crearAtlasGlifos(THREE) {
  const cols = 4;
  const rows = 4;
  const cell = 64;
  const c = document.createElement('canvas');
  c.width = cols * cell;
  c.height = rows * cell;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 42px "Oca Mono", PresenceMono, ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < GLYPHS.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    ctx.fillText(GLYPHS[i], (col + 0.5) * cell, (row + 0.5) * cell);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function crearMaterialGlifos(THREE, atlas) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAtlas: { value: atlas },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aGlyph;
      attribute vec3 aColor;
      attribute float aAlpha;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float col = mod(aGlyph, 4.0);
        float row = floor(aGlyph / 4.0);
        // CanvasTexture tiene v=1 arriba, v=0 abajo
        vUv = vec2((col + uv.x) / 4.0, 1.0 - (row + 1.0 - uv.y) / 4.0);
        vColor = aColor;
        vAlpha = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float mask = texture2D(uAtlas, vUv).a;
        if (mask < 0.06) discard;
        gl_FragColor = vec4(vColor, mask * vAlpha);
      }
    `,
  });
}

function construirEscenaAris(THREE, atlas, compacto) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b0710, 0.065);

  const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 60);
  camera.position.set(0, 0.15, compacto ? 9.4 : 8.2);
  camera.lookAt(0.15, 0, 0);

  const orbCount = compacto ? 150 : 260;
  const flowCount = compacto ? 120 : 210;
  const total = orbCount + flowCount;

  const geo = new THREE.PlaneGeometry(0.32, 0.32);
  const glyphs = new Float32Array(total);
  const colors = new Float32Array(total * 3);
  const alphas = new Float32Array(total);

  const colCrimson = new THREE.Color('#e02458');
  const colViolet = new THREE.Color('#9c57cf');
  const colIvory = new THREE.Color('#f6ecf4');
  const colMint = new THREE.Color('#6be0a6');

  const orbData = [];
  for (let i = 0; i < orbCount; i++) {
    const row = Math.floor(i / (compacto ? 15 : 20));
    const col = i % (compacto ? 15 : 20);
    const rowsTotal = Math.ceil(orbCount / (compacto ? 15 : 20));
    const phi = ((row + 0.5) / rowsTotal) * Math.PI;
    const theta = ((col + (row % 2) * 0.5) / (compacto ? 15 : 20)) * Math.PI * 2;
    const c = i % 7 === 0 ? colIvory : i % 3 === 0 ? colViolet : colCrimson;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    glyphs[i] = (i * 5 + 2) % GLYPHS.length;
    alphas[i] = 0.7;
    orbData.push({ phi, theta, baseGlyph: glyphs[i], phase: i * 0.37 });
  }

  // Tres carriles de flujo que emergen de la presencia hacia la derecha ordenados
  const laneYs = [-1.15, 0.0, 1.15];
  const flowData = [];
  for (let j = 0; j < flowCount; j++) {
    const idx = orbCount + j;
    const lane = j % 3;
    const u = ((j / flowCount) + lane * 0.19) % 1;
    const speed = 0.11 + (lane === 1 ? 0.035 : 0.015);
    const scatterY = ((j * 73) % 100) / 100 * 3.0 - 1.5;
    const scatterZ = ((j * 37) % 100) / 100 * 2.2 - 1.1;
    const glyphIdx = (j * 3 + lane * 4) % GLYPHS.length;
    glyphs[idx] = glyphIdx;
    alphas[idx] = 0.85;
    flowData.push({ lane, u, speed, scatterY, scatterZ, phase: j * 0.53 });
  }

  geo.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(glyphs, 1));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
  geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alphas, 1));

  const mat = crearMaterialGlifos(THREE, atlas);
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Tres líneas guía sutiles de los carriles ordenados
  const railVerts = [];
  for (const ly of laneYs) {
    railVerts.push(-0.6, ly, -0.2, 5.2, ly, -0.2);
  }
  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railVerts, 3));
  const railMat = new THREE.LineBasicMaterial({ color: 0x8b46b5, transparent: true, opacity: 0.24 });
  const rails = new THREE.LineSegments(railGeo, railMat);
  scene.add(rails);

  // Anillo orbital hexagonal de la presencia
  const ringPts = [];
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const ringMat = new THREE.LineBasicMaterial({ color: 0xe02458, transparent: true, opacity: 0.28 });
  const ring = new THREE.Line(ringGeo, ringMat);
  ring.position.set(-1.9, 0, -0.15);
  scene.add(ring);

  const dummy = new THREE.Object3D();
  const colorAttr = geo.getAttribute('aColor');
  const alphaAttr = geo.getAttribute('aAlpha');
  const tmpColor = new THREE.Color();

  function update(t) {
    const orbCenterX = compacto ? -1.45 : -2.0;
    const breath = 1 + 0.04 * Math.sin(t * 1.1);
    ring.position.x = orbCenterX;
    ring.rotation.z = t * 0.12;
    ring.scale.setScalar(breath);

    for (let i = 0; i < orbCount; i++) {
      const p = orbData[i];
      const th = p.theta + t * 0.28;
      const wave = 0.05 * Math.sin(p.phi * 5 + th * 2 - t * 1.4);
      const r = (compacto ? 1.38 : 1.58) * breath * (1 + wave);
      const x = orbCenterX + Math.cos(th) * Math.sin(p.phi) * r;
      const y = Math.cos(p.phi) * r * 1.08;
      const z = Math.sin(th) * Math.sin(p.phi) * r;

      const front = (z / r + 1) * 0.5;
      const stripe = 0.5 + 0.5 * Math.cos(th - p.phi * 2.2 + t * 0.6);
      const scale = 0.65 + 0.55 * front;

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      alphaAttr.setX(i, (0.2 + 0.78 * front) * (0.45 + 0.55 * Math.pow(stripe, 3)));
    }

    for (let j = 0; j < flowCount; j++) {
      const idx = orbCount + j;
      const f = flowData[j];
      const prog = (f.u + t * f.speed) % 1;
      const x = (compacto ? -3.4 : -4.4) + prog * (compacto ? 7.4 : 9.4);
      // Antes de pasar por la presencia (prog < 0.38): dispersos; al salir: alineados al carril
      const orderFactor = Math.min(1, Math.max(0, (prog - 0.24) / 0.28));
      const smooth = orderFactor * orderFactor * (3 - 2 * orderFactor);

      const targetY = laneYs[f.lane] + Math.sin(t * 2.2 + prog * 10 + f.lane) * 0.04 * smooth;
      const y = f.scatterY * (1 - smooth) + targetY * smooth;
      const z = f.scatterZ * (1 - smooth) + 0.1 * smooth;

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(0.75 + 0.35 * smooth);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      // Transición de color: caos violeta/carmesí -> flujo ordenado marfil/esmeralda
      tmpColor.copy(f.lane === 1 ? colCrimson : colViolet).lerp(f.lane === 1 ? colMint : colIvory, smooth);
      colorAttr.setXYZ(idx, tmpColor.r, tmpColor.g, tmpColor.b);

      const edgeFade = Math.min(prog / 0.1, (1 - prog) / 0.12, 1);
      alphaAttr.setX(idx, (0.38 + 0.56 * smooth) * edgeFade);
    }

    mesh.instanceMatrix.needsUpdate = true;
    colorAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  function resize(w, h) {
    camera.aspect = w / Math.max(h, 1);
    camera.position.z = w < 640 ? 9.6 : 8.2;
    camera.updateProjectionMatrix();
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
    railGeo.dispose();
    railMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
  }

  return { scene, camera, update, resize, dispose };
}

function construirEscenaFriday(THREE, atlas, compacto) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x09070d, 0.055);

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 80);
  camera.position.set(0.4, 1.4, compacto ? 12.2 : 11.2);
  camera.lookAt(compacto ? 0.0 : 1.6, 0.6, 0);

  const root = new THREE.Group();
  scene.add(root);

  // Tres torres escalonadas de glifos (central protagonista + dos alas)
  const specs = [
    { cx: 1.8, cz: 0.0, floors: compacto ? 11 : 14, cols: 6, depth: 3, baseY: -3.2 },
    { cx: -0.35, cz: -0.8, floors: compacto ? 8 : 10, cols: 4, depth: 2, baseY: -3.2 },
    { cx: 3.9, cz: -0.7, floors: compacto ? 9 : 11, cols: 4, depth: 2, baseY: -3.2 },
  ];

  const windows = [];
  const frameVerts = [];
  const stepX = 0.42;
  const stepY = 0.44;
  const stepZ = 0.46;

  for (const sp of specs) {
    const halfW = ((sp.cols - 1) * stepX) / 2;
    const topY = sp.baseY + sp.floors * stepY;

    // Aristas estructurales de la torre (mullions finos)
    const x0 = sp.cx - halfW - 0.24;
    const x1 = sp.cx + halfW + 0.24;
    const z0 = sp.cz + 0.2;
    const z1 = sp.cz - (sp.depth - 1) * stepZ - 0.24;
    const corners = [
      [x0, sp.baseY, z0, x0, topY, z0],
      [x1, sp.baseY, z0, x1, topY, z0],
      [x0, sp.baseY, z1, x0, topY, z1],
      [x1, sp.baseY, z1, x1, topY, z1],
      [x0, topY, z0, x1, topY, z0],
      [x1, topY, z0, x1, topY, z1],
      [x1, topY, z1, x0, topY, z1],
      [x0, topY, z1, x0, topY, z0],
    ];
    for (const seg of corners) frameVerts.push(...seg);

    // Ventanas frontales y laterales
    for (let fl = 0; fl < sp.floors; fl++) {
      const y = sp.baseY + (fl + 0.5) * stepY;
      for (let c = 0; c < sp.cols; c++) {
        const x = sp.cx - halfW + c * stepX;
        windows.push({
          x,
          y,
          z: z0,
          rotY: 0,
          floor: fl,
          col: c,
          seed: fl * 13.7 + c * 7.3 + sp.cx * 5.1,
          isConduit: c === Math.floor(sp.cols / 2),
        });
      }
      // Fachada lateral izquierda visible al orbitar
      for (let d = 0; d < sp.depth; d++) {
        const z = z0 - 0.26 - d * stepZ;
        windows.push({
          x: x0,
          y,
          z,
          rotY: -Math.PI / 2,
          floor: fl,
          col: d,
          seed: fl * 11.1 + d * 19.3 + sp.cx * 3.7,
          isConduit: false,
        });
      }
    }
  }

  const total = windows.length;
  const geo = new THREE.PlaneGeometry(0.29, 0.29);
  const glyphs = new Float32Array(total);
  const colors = new Float32Array(total * 3);
  const alphas = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    glyphs[i] = (i * 3 + 15) % GLYPHS.length;
    alphas[i] = 0.2;
  }

  geo.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(glyphs, 1));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
  geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alphas, 1));

  const mat = crearMaterialGlifos(THREE, atlas);
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  mesh.frustumCulled = false;
  root.add(mesh);

  const frameGeo = new THREE.BufferGeometry();
  frameGeo.setAttribute('position', new THREE.Float32BufferAttribute(frameVerts, 3));
  const frameMat = new THREE.LineBasicMaterial({ color: 0xe12456, transparent: true, opacity: 0.24 });
  const frameLines = new THREE.LineSegments(frameGeo, frameMat);
  root.add(frameLines);

  const colDim = new THREE.Color('#4c385a');
  const colAmber = new THREE.Color('#f5c469');
  const colCrimson = new THREE.Color('#e12456');
  const colCyan = new THREE.Color('#6fd3e8');
  const tmpColor = new THREE.Color();
  const dummy = new THREE.Object3D();

  const colorAttr = geo.getAttribute('aColor');
  const alphaAttr = geo.getAttribute('aAlpha');

  function update(t) {
    // Giro arquitectónico muy suave
    root.rotation.y = -0.26 + Math.sin(t * 0.22) * 0.14;
    root.position.x = compacto ? -1.4 : 0.6;
    root.position.y = compacto ? 0.85 : -0.15;

    for (let i = 0; i < total; i++) {
      const w = windows[i];
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(0, w.rotY, 0);

      // Onda de encendido de pisos + pulso individual orgánico por ventana
      const floorWave = 0.5 + 0.5 * Math.sin(t * 1.15 - w.floor * 0.45);
      const roomPulse = 0.5 + 0.5 * Math.sin(t * 0.7 + w.seed);
      const lit = Math.max(0, Math.min(1, roomPulse * 0.72 + floorWave * 0.48 - 0.28));
      const litSharp = lit * lit;

      dummy.scale.setScalar(0.85 + 0.22 * litSharp);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (w.isConduit && floorWave > 0.72) {
        tmpColor.copy(colCyan);
      } else if (w.seed % 5 < 1.2) {
        tmpColor.copy(colDim).lerp(colCrimson, litSharp);
      } else {
        tmpColor.copy(colDim).lerp(colAmber, litSharp);
      }

      colorAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
      alphaAttr.setX(i, 0.16 + 0.82 * litSharp);
    }

    mesh.instanceMatrix.needsUpdate = true;
    colorAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  function resize(w, h) {
    camera.aspect = w / Math.max(h, 1);
    const narrow = w < 640;
    camera.position.z = narrow ? 12.6 : 10.8;
    camera.lookAt(narrow ? 0.2 : 1.5, narrow ? 0.9 : 0.4, 0);
    camera.updateProjectionMatrix();
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
    frameGeo.dispose();
    frameMat.dispose();
  }

  return { scene, camera, update, resize, dispose };
}

async function iniciarMotorEscenas() {
  const stages = [...document.querySelectorAll('[data-oca-scene]')];
  if (stages.length === 0) return;

  // Condicionar la carga dinámica de Three.js: si no hay WebGL, queda el respaldo quieto HTML/CSS
  const probe = document.createElement('canvas');
  const tieneWebGL = Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  if (!tieneWebGL) return;

  let THREE;
  try {
    THREE = await import('../vendor/three-0.160.1.module.mjs');
  } catch {
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
  } catch {
    return;
  }

  const atlas = crearAtlasGlifos(THREE);
  if (!atlas) {
    renderer.dispose();
    return;
  }

  const compacto = esMovil();
  const canvas = renderer.domElement;
  canvas.className = 'oca-scene-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const instancias = {
    aris: construirEscenaAris(THREE, atlas, compacto),
    friday: construirEscenaFriday(THREE, atlas, compacto),
  };

  const ratios = new Map();
  let activeStage = null;
  let raf = 0;
  let elapsed = 0;
  let prev = null;
  let lastDraw = -Infinity;

  function renderOne(t) {
    if (!activeStage) return;
    const key = activeStage.dataset.ocaScene;
    const inst = instancias[key];
    if (!inst) return;
    inst.update(t);
    renderer.render(inst.scene, inst.camera);
  }

  function resizeActive() {
    if (!activeStage) return;
    const rect = activeStage.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, esMovil() ? 1 : 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const inst = instancias[activeStage.dataset.ocaScene];
    if (inst) inst.resize(w, h);
    renderOne(elapsed);
  }

  function mountTo(stage) {
    if (activeStage === stage) return;
    if (activeStage) activeStage.removeAttribute('data-scene-ready');
    activeStage = stage;
    if (activeStage) {
      activeStage.appendChild(canvas);
      activeStage.dataset.sceneReady = 'true';
      resizeActive();
    } else if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  }

  function pickMostVisible() {
    let bestStage = null;
    let bestRatio = 0;
    for (const [st, r] of ratios.entries()) {
      if (r > bestRatio) {
        bestRatio = r;
        bestStage = st;
      }
    }
    mountTo(bestRatio > 0.05 ? bestStage : null);
    syncLoop();
  }

  function tick(now) {
    raf = 0;
    if (!activeStage || document.hidden || esReducido() || estaPausado()) return;
    if (prev !== null) elapsed += Math.min(now - prev, 100) / 1000;
    prev = now;
    const minDelta = 1000 / (esMovil() ? 30 : 60) - 1;
    if (now - lastDraw >= minDelta) {
      renderOne(elapsed);
      lastDraw = now;
    }
    raf = window.requestAnimationFrame(tick);
  }

  function syncLoop() {
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
    prev = null;
    if (!activeStage || document.hidden) return;
    if (esReducido() || estaPausado()) {
      renderOne(esReducido() ? 0 : elapsed);
      return;
    }
    raf = window.requestAnimationFrame(tick);
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) ratios.set(e.target, e.isIntersecting ? e.intersectionRatio : 0);
      pickMostVisible();
    },
    { threshold: [0, 0.08, 0.25, 0.5, 0.75] },
  );
  stages.forEach((st) => io.observe(st));

  const ro = new ResizeObserver(() => resizeActive());
  stages.forEach((st) => ro.observe(st));

  const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('visibilitychange', syncLoop);
  document.addEventListener('oca-motion-change', syncLoop);
  reducedMq.addEventListener('change', syncLoop);

  window.addEventListener('pagehide', () => {
    if (raf) window.cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    document.removeEventListener('visibilitychange', syncLoop);
    document.removeEventListener('oca-motion-change', syncLoop);
    reducedMq.removeEventListener('change', syncLoop);
    Object.values(instancias).forEach((inst) => inst.dispose());
    atlas.dispose();
    renderer.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciarMotorEscenas, { once: true });
} else {
  iniciarMotorEscenas();
}
