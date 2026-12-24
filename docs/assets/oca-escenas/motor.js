/**
 * Motor compartido de escenas Three.js para los niveles de Servicios de Oca.
 * - Un solo WebGLRenderer compartido y máximo un lienzo activo a la vista.
 * - Carga local de three-0.160.1.module.mjs (cero CDN).
 * - Prototipo activo actual: ARIS (ciclo 12 s de piel hexagonal -> 4 casas -> edificio -> ser).
 * - Conserva la recuperación de c9115ee: webglcontextlost/restored (también en pausa),
 *   bfcache pagehide/pageshow, pausa fuera de pantalla, oca-motion-change, prefers-reduced-motion
 *   y mesh.dispose().
 */

import { construirEscenaAria } from './aria.js';
import { construirEscenaAris, ARIS_DURACION, ARIS_TIEMPO_ESTATICO } from './aris.js';
import { construirEscenaFriday } from './friday.js';

const GLYPHS = '01λ{}<>/+=:.*AB57';

function esMovil() {
  return window.matchMedia('(max-width: 760px)').matches;
}

function esReducido() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function estaPausado() {
  return document.documentElement.hasAttribute('data-oca-paused');
}

function crearAtlasGlifos(THREE, renderer) {
  const cols = 4;
  const rows = 4;
  const cell = 128;
  const c = document.createElement('canvas');
  c.width = cols * cell;
  c.height = rows * cell;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 88px "Oca Mono", PresenceMono, ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < GLYPHS.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    ctx.fillText(GLYPHS[i], (col + 0.5) * cell, (row + 0.5) * cell);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter ?? THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (renderer?.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function') {
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  tex.needsUpdate = true;
  return tex;
}

export async function iniciarMotorEscenas(opts = {}) {
  const stages = [...document.querySelectorAll('[data-oca-scene]')];
  if (stages.length === 0) return null;

  if (!opts.threeModule) {
    const probe = document.createElement('canvas');
    const tieneWebGL = Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
    if (!tieneWebGL) return null;
  }

  let THREE;
  try {
    THREE = opts.threeModule || (await import('../vendor/three-0.160.1.module.mjs'));
  } catch {
    return null;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }

  const atlas = crearAtlasGlifos(THREE, renderer);
  if (!atlas) {
    renderer.dispose();
    return null;
  }

  const compacto = esMovil();
  let dprCap = 2;
  let slowFrames = 0;
  const canvas = renderer.domElement;
  canvas.className = 'oca-scene-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const instancias = {
    aria: construirEscenaAria(THREE, atlas, compacto),
    aris: construirEscenaAris(THREE, atlas, compacto),
    friday: construirEscenaFriday(THREE, atlas, compacto),
  };

  const ratios = new Map();
  let activeStage = null;
  let raf = 0;
  let elapsed = 0;
  let prev = null;
  let lastDraw = -Infinity;
  let contextLost = false;
  let suspendido = false;
  let destruido = false;
  let cicloUnicoActivo = false;
  let tiempoFijo = null;
  let resaltarRecorrido = false;

  function cancelarRaf() {
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
    prev = null;
  }

  function limpiarMarcasReady() {
    stages.forEach((st) => st.removeAttribute('data-scene-ready'));
  }

  function tiempoActualPara(inst) {
    if (tiempoFijo !== null) return tiempoFijo;
    if (esReducido() || estaPausado()) return inst.tiempoEstatico ?? ARIS_TIEMPO_ESTATICO;
    return elapsed;
  }

  function renderOne(tOverride = null) {
    if (!activeStage || contextLost || destruido) return;
    const key = activeStage.dataset.ocaScene;
    const inst = instancias[key];
    if (!inst) return;
    const tUse = tOverride !== null ? tOverride : tiempoActualPara(inst);
    const estatico = esReducido() || estaPausado();
    inst.update(tUse, { resaltarRecorrido: estatico && resaltarRecorrido });
    renderer.render(inst.scene, inst.camera);
    if (activeStage.dataset.sceneReady !== 'true') {
      activeStage.dataset.sceneReady = 'true';
    }
  }

  function resizeActive() {
    if (!activeStage || contextLost || destruido) return;
    const rect = activeStage.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const inst = instancias[activeStage.dataset.ocaScene];
    if (inst) inst.resize(w, h);
    renderOne();
  }

  function mountTo(stage) {
    if (activeStage === stage) return;
    if (activeStage) activeStage.removeAttribute('data-scene-ready');
    activeStage = stage;
    if (activeStage) {
      activeStage.appendChild(canvas);
      if (!contextLost) resizeActive();
    } else if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  }

  function pickMostVisible() {
    if (destruido) return;
    let bestStage = null;
    let bestRatio = 0;
    for (const [st, r] of ratios.entries()) {
      const key = st.dataset.ocaScene;
      if (!instancias[key]) continue;
      // Prioridad a ARIA en empate de visibilidad (DISEÑO.md)
      const esEmpateAria = Math.abs(r - bestRatio) < 0.03 && key === 'aria';
      if (r > bestRatio + 0.03 || esEmpateAria) {
        bestRatio = r;
        bestStage = st;
      }
    }
    mountTo(bestRatio > 0.05 ? bestStage : null);
    syncLoop();
  }

  function tick(now) {
    raf = 0;
    if (!activeStage || contextLost || suspendido || destruido || document.hidden || esReducido() || estaPausado() || tiempoFijo !== null) {
      return;
    }
    const inst = instancias[activeStage.dataset.ocaScene];
    const dur = inst?.duracion || ARIS_DURACION;

    if (prev !== null) {
      const dtMs = now - prev;
      elapsed += Math.min(dtMs, 100) / 1000;
      if (dprCap > 1.5 && dtMs > 30) {
        slowFrames += 1;
        if (slowFrames >= 12) {
          dprCap = 1.5;
          resizeActive();
        }
      } else {
        slowFrames = 0;
      }
    }
    prev = now;

    if (cicloUnicoActivo && elapsed >= dur) {
      elapsed = 0;
      cicloUnicoActivo = false;
      renderOne(0);
      return;
    }

    const minDelta = 1000 / (esMovil() ? 30 : 60) - 1;
    if (now - lastDraw >= minDelta) {
      renderOne(elapsed % dur);
      lastDraw = now;
    }
    raf = window.requestAnimationFrame(tick);
  }

  function syncLoop() {
    cancelarRaf();
    if (!activeStage || contextLost || suspendido || destruido || document.hidden) return;
    if (tiempoFijo !== null) {
      renderOne(tiempoFijo);
      return;
    }
    if (esReducido() || estaPausado()) {
      renderOne();
      return;
    }
    raf = window.requestAnimationFrame(tick);
  }

  function onContextLost(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    contextLost = true;
    cancelarRaf();
    limpiarMarcasReady();
  }

  function onContextRestored() {
    if (destruido) return;
    contextLost = false;
    atlas.needsUpdate = true;
    if (!suspendido) {
      resizeActive();
      syncLoop();
    }
  }

  // Interacción: clic/toque/teclado inicia un ciclo completo y termina en el ser en reposo;
  // en pausa o movimiento reducido resalta el recorrido completo sin animarlo.
  const triggerCleanups = [];
  stages.forEach((st) => {
    const key = st.dataset.ocaScene;
    const inst = instancias[key];
    const btn = st.closest('button.nivel-figura') || st;

    const onActivate = () => {
      if (!inst) {
        st.dataset.recorridoActivo = st.dataset.recorridoActivo === 'true' ? 'false' : 'true';
        return;
      }
      if (esReducido() || estaPausado()) {
        resaltarRecorrido = !resaltarRecorrido;
        st.dataset.recorridoActivo = String(resaltarRecorrido);
        mountTo(st);
        renderOne();
        return;
      }
      tiempoFijo = null;
      elapsed = 0;
      cicloUnicoActivo = true;
      mountTo(st);
      renderOne(0);
      syncLoop();
    };

    const onPointerMove = (e) => {
      if (!inst || typeof inst.setPointer !== 'function' || esReducido() || estaPausado()) return;
      const rect = st.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      inst.setPointer(nx, ny, true);
    };

    const onPointerLeave = () => {
      if (inst && typeof inst.setPointer === 'function') inst.setPointer(0, 0, false);
    };

    btn.addEventListener('click', onActivate);
    btn.addEventListener('pointermove', onPointerMove);
    btn.addEventListener('pointerleave', onPointerLeave);
    triggerCleanups.push(() => {
      btn.removeEventListener('click', onActivate);
      btn.removeEventListener('pointermove', onPointerMove);
      btn.removeEventListener('pointerleave', onPointerLeave);
    });
  });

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
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  document.addEventListener('visibilitychange', syncLoop);
  document.addEventListener('oca-motion-change', syncLoop);
  reducedMq.addEventListener('change', syncLoop);

  function destruir() {
    if (destruido) return;
    destruido = true;
    cancelarRaf();
    limpiarMarcasReady();
    io.disconnect();
    ro.disconnect();
    triggerCleanups.forEach((fn) => fn());
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    document.removeEventListener('visibilitychange', syncLoop);
    document.removeEventListener('oca-motion-change', syncLoop);
    reducedMq.removeEventListener('change', syncLoop);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    Object.values(instancias).forEach((inst) => inst.dispose());
    atlas.dispose();
    renderer.dispose();
  }

  function onPageHide(event) {
    if (event && event.persisted) {
      suspendido = true;
      cancelarRaf();
      return;
    }
    destruir();
  }

  function onPageShow(event) {
    if (destruido) return;
    if (event && event.persisted) {
      suspendido = false;
      if (!contextLost) {
        resizeActive();
        syncLoop();
      }
    }
  }

  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);

  const api = {
    canvas,
    renderer,
    instancias,
    destruir,
    ir(nombre, t) {
      const target = stages.find((s) => s.dataset.ocaScene === nombre);
      if (!target || !instancias[nombre]) return null;
      tiempoFijo = Number(t);
      elapsed = tiempoFijo;
      cancelarRaf();
      mountTo(target);
      renderOne(tiempoFijo);
      return { nombre, t: tiempoFijo, ready: target.dataset.sceneReady === 'true' };
    },
    estado() {
      return {
        activo: activeStage?.dataset.ocaScene || null,
        elapsed,
        tiempoFijo,
        contextLost,
        suspendido,
        pausado: estaPausado(),
        reducido: esReducido(),
      };
    },
  };

  if (typeof window !== 'undefined') {
    window.__ocaEscenas = api;
  }

  return api;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => iniciarMotorEscenas(), { once: true });
  } else {
    iniciarMotorEscenas();
  }
}
