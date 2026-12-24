/**
 * Motor compartido de escenas Three.js para los niveles de Servicios de Oca.
 * - Un solo WebGLRenderer fuera de pantalla y un canvas 2D ligero por tarjeta visible.
 * - Cada tarjeta visible (razón > 0.25) avanza su propio reloj (ARIA 9 s, ARIS 12 s, FRIDAY 14 s),
 *   dibuja en el renderer único y copia con clearRect + drawImage a su canvas 2D.
 * - Carga local de three-0.160.1.module.mjs (cero CDN).
 * - Conserva la recuperación de c9115ee para las tres tarjetas: webglcontextlost/restored
 *   (también en pausa), bfcache pagehide/pageshow, pausa fuera de pantalla, oca-motion-change,
 *   prefers-reduced-motion, baja adaptativa de DPR (2 -> 1.5) y mesh.dispose().
 */

import { construirEscenaAria } from './aria.js';
import { construirEscenaAris } from './aris.js';
import { construirEscenaFriday } from './friday.js';

const GLYPHS = '01λ{}<>/+=:.*AB57';
const UMBRAL_VISIBLE = 0.25;
const RETRASO_INICIAL_ESCRITORIO = { aria: 0, aris: 0.3, friday: 0.6 };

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
  const glCanvas = renderer.domElement;

  const instancias = {
    aria: construirEscenaAria(THREE, atlas, compacto),
    aris: construirEscenaAris(THREE, atlas, compacto),
    friday: construirEscenaFriday(THREE, atlas, compacto),
  };

  // Estado y canvas 2D independiente por tarjeta
  const tarjetas = new Map();
  for (const st of stages) {
    const key = st.dataset.ocaScene;
    const inst = instancias[key];
    if (!inst) continue;

    const c2d = document.createElement('canvas');
    c2d.className = 'oca-scene-canvas';
    c2d.setAttribute('aria-hidden', 'true');
    const ctx2d = c2d.getContext('2d');
    if (!ctx2d) continue;
    st.appendChild(c2d);

    tarjetas.set(key, {
      key,
      stage: st,
      inst,
      canvas: c2d,
      ctx: ctx2d,
      ratio: 0,
      visible: false,
      elapsed: 0,
      delayRestante: 0,
      arrancado: false,
      tiempoFijo: null,
      resaltarRecorrido: false,
      width: 0,
      height: 0,
      dpr: 0,
    });
  }

  let raf = 0;
  let prev = null;
  let lastDraw = -Infinity;
  let contextLost = false;
  let suspendido = false;
  let destruido = false;
  let lastGlW = 0;
  let lastGlH = 0;
  let lastGlDpr = 0;

  function cancelarRaf() {
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
    prev = null;
  }

  function limpiarMarcasReady() {
    for (const card of tarjetas.values()) {
      card.stage.removeAttribute('data-scene-ready');
    }
  }

  function hayAlgunaVisible() {
    for (const card of tarjetas.values()) {
      if (card.visible) return true;
    }
    return false;
  }

  function hayAlgunaAnimando() {
    if (esReducido() || estaPausado()) return false;
    for (const card of tarjetas.values()) {
      if (card.visible && card.tiempoFijo === null) return true;
    }
    return false;
  }

  function asegurarTamanoCard(card) {
    const rect = card.stage.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const pw = Math.max(1, Math.floor(w * dpr));
    const ph = Math.max(1, Math.floor(h * dpr));

    if (card.width !== w || card.height !== h || card.dpr !== dpr) {
      card.width = w;
      card.height = h;
      card.dpr = dpr;
      card.canvas.width = pw;
      card.canvas.height = ph;
      card.inst.resize(w, h);
    }

    if (lastGlW !== w || lastGlH !== h || lastGlDpr !== dpr) {
      lastGlW = w;
      lastGlH = h;
      lastGlDpr = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    }
    return { pw, ph };
  }

  function renderCard(card, tOverride = null) {
    if (!card || contextLost || destruido) return;
    const { pw, ph } = asegurarTamanoCard(card);
    const estatico = esReducido() || estaPausado();
    const tUse =
      tOverride !== null
        ? tOverride
        : card.tiempoFijo !== null
          ? card.tiempoFijo
          : estatico
            ? card.inst.tiempoEstatico
            : card.elapsed;

    card.inst.update(tUse, { resaltarRecorrido: estatico && card.resaltarRecorrido });
    renderer.render(card.inst.scene, card.inst.camera);
    card.ctx.clearRect(0, 0, pw, ph);
    card.ctx.drawImage(glCanvas, 0, 0, pw, ph);

    if (card.stage.dataset.sceneReady !== 'true') {
      card.stage.dataset.sceneReady = 'true';
    }
  }

  function renderVisibles() {
    if (contextLost || destruido) return;
    for (const card of tarjetas.values()) {
      if (card.visible) renderCard(card);
    }
  }

  function tick(now) {
    raf = 0;
    if (contextLost || suspendido || destruido || document.hidden || !hayAlgunaAnimando()) {
      return;
    }

    let dtSec = 0;
    if (prev !== null) {
      const dtMs = now - prev;
      dtSec = Math.min(dtMs, 100) / 1000;
      if (dprCap > 1.5 && dtMs > 30) {
        slowFrames += 1;
        if (slowFrames >= 12) {
          dprCap = 1.5;
          slowFrames = 0;
        }
      } else {
        slowFrames = 0;
      }
    }
    prev = now;

    // Cada figura visible avanza su propio reloj independiente (9, 12 y 14 s),
    // respetando el arranque escalonado único en escritorio (ARIA 0, ARIS +300 ms, FRIDAY +600 ms)
    for (const card of tarjetas.values()) {
      if (card.visible && card.tiempoFijo === null) {
        if (card.delayRestante > 0) {
          const sobra = dtSec - card.delayRestante;
          card.delayRestante = Math.max(0, card.delayRestante - dtSec);
          if (sobra > 0) {
            card.elapsed = (card.elapsed + sobra) % card.inst.duracion;
          }
        } else {
          card.elapsed = (card.elapsed + dtSec) % card.inst.duracion;
        }
      }
    }

    const minDelta = 1000 / (esMovil() ? 30 : 60) - 1;
    if (now - lastDraw >= minDelta) {
      renderVisibles();
      lastDraw = now;
    }
    raf = window.requestAnimationFrame(tick);
  }

  function syncLoop() {
    cancelarRaf();
    if (contextLost || suspendido || destruido || document.hidden || !hayAlgunaVisible()) return;
    if (esReducido() || estaPausado()) {
      renderVisibles();
      return;
    }
    if (hayAlgunaAnimando()) {
      raf = window.requestAnimationFrame(tick);
    }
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
    lastGlW = 0;
    lastGlH = 0;
    if (!suspendido) {
      renderVisibles();
      syncLoop();
    }
  }

  // Interacción independiente por tarjeta: clic/Enter/Espacio reinicia SOLO la suya y sigue en bucle;
  // en pausa o movimiento reducido resalta el recorrido completo de esa tarjeta sin animar.
  const triggerCleanups = [];
  for (const card of tarjetas.values()) {
    const btn = card.stage.closest('button.nivel-figura') || card.stage;

    const onActivate = () => {
      if (esReducido() || estaPausado()) {
        card.resaltarRecorrido = !card.resaltarRecorrido;
        card.stage.dataset.recorridoActivo = String(card.resaltarRecorrido);
        renderCard(card);
        return;
      }
      card.tiempoFijo = null;
      card.elapsed = 0;
      card.delayRestante = 0;
      card.arrancado = true;
      card.visible = true;
      renderCard(card, 0);
      syncLoop();
    };

    const onPointerMove = (e) => {
      if (typeof card.inst.setPointer !== 'function' || esReducido() || estaPausado()) return;
      const rect = card.stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      card.inst.setPointer(nx, ny, true);
    };

    const onPointerLeave = () => {
      if (typeof card.inst.setPointer === 'function') card.inst.setPointer(0, 0, false);
    };

    btn.addEventListener('click', onActivate);
    btn.addEventListener('pointermove', onPointerMove);
    btn.addEventListener('pointerleave', onPointerLeave);
    triggerCleanups.push(() => {
      btn.removeEventListener('click', onActivate);
      btn.removeEventListener('pointermove', onPointerMove);
      btn.removeEventListener('pointerleave', onPointerLeave);
    });
  }

  const io = new IntersectionObserver(
    (entries) => {
      const recienVisibles = [];
      for (const e of entries) {
        const key = e.target.dataset?.ocaScene;
        const card = tarjetas.get(key);
        if (!card) continue;
        const ratio = e.isIntersecting ? e.intersectionRatio : 0;
        const antes = card.visible;
        card.ratio = ratio;
        card.visible = ratio > UMBRAL_VISIBLE;
        if (card.visible && !antes) recienVisibles.push(card);
      }

      // Arranque escalonado SOLO la primera vez si entran varias juntas en escritorio (sin demora en móvil)
      const escalonar = !esMovil() && recienVisibles.filter((c) => !c.arrancado).length > 1;
      for (const card of recienVisibles) {
        if (!card.arrancado) {
          card.arrancado = true;
          card.delayRestante = escalonar ? (RETRASO_INICIAL_ESCRITORIO[card.key] || 0) : 0;
        }
        if (!contextLost && !suspendido) {
          renderCard(card);
        }
      }
      syncLoop();
    },
    { threshold: [0, 0.25, 0.5, 0.75] },
  );
  for (const card of tarjetas.values()) io.observe(card.stage);

  const ro = new ResizeObserver(() => {
    if (!contextLost && !suspendido) renderVisibles();
  });
  for (const card of tarjetas.values()) ro.observe(card.stage);

  const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  glCanvas.addEventListener('webglcontextlost', onContextLost);
  glCanvas.addEventListener('webglcontextrestored', onContextRestored);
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
    glCanvas.removeEventListener('webglcontextlost', onContextLost);
    glCanvas.removeEventListener('webglcontextrestored', onContextRestored);
    document.removeEventListener('visibilitychange', syncLoop);
    document.removeEventListener('oca-motion-change', syncLoop);
    reducedMq.removeEventListener('change', syncLoop);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    for (const card of tarjetas.values()) {
      if (card.canvas.parentNode) card.canvas.parentNode.removeChild(card.canvas);
    }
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
        renderVisibles();
        syncLoop();
      }
    }
  }

  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);

  const api = {
    canvas: glCanvas,
    renderer,
    instancias,
    destruir,
    ir(nombre, t) {
      const card = tarjetas.get(nombre);
      if (!card) return null;
      card.tiempoFijo = Number(t);
      card.elapsed = card.tiempoFijo % card.inst.duracion;
      renderCard(card, card.tiempoFijo);
      return { nombre, t: card.tiempoFijo, ready: card.stage.dataset.sceneReady === 'true' };
    },
    estado() {
      const relojes = {};
      for (const [k, card] of tarjetas.entries()) {
        relojes[k] = {
          visible: card.visible,
          elapsed: card.elapsed,
          duracion: card.inst.duracion,
          tiempoFijo: card.tiempoFijo,
          ready: card.stage.dataset.sceneReady === 'true',
        };
      }
      return {
        relojes,
        dprCap,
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
