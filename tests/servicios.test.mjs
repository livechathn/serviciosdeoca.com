import { readFileSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const docs = fileURLToPath(new URL('../docs/', import.meta.url));
const load = path => readFileSync(join(docs, path), 'utf8');
const brands = ['FRIDAY', 'ARIA', 'ARIS'];

test('los tres servicios se leen en portada, sin páginas públicas separadas', () => {
  const home = load('index.html');
  assert.deepEqual([...home.matchAll(/<strong>(FRIDAY|ARIA|ARIS)<\/strong>/g)].map(m => m[1]), brands);
  assert.match(home, /Edificios inteligentes y automatización empresarial/);
  assert.doesNotMatch(home, /href="[^"]*(?:servicios\/|eleven\/|aria\/|friday\/)|aria\.serviciosdeoca\.com/i);
  for (const path of ['aria','eleven','friday','servicios']) assert.equal(existsSync(join(docs,path)), false, path);
});

test('el hero conserva el texto y clases de la portada histórica sin los CTA retirados', () => {
  const hero = load('index.html').match(/<section class="hero">[\s\S]*?<\/section>/)?.[0];
  assert.ok(hero);
  assert.match(hero, /<h1 class="logo glitch-text" data-text="SERVICIOS DE OCA">SERVICIOS DE OCA<\/h1>/);
  assert.match(hero, /Su propia inteligencia\. Sus propias reglas\./);
  assert.match(hero, /Custom ARIA · Implementación \+ mantenimiento · BYO API keys/);
  assert.doesNotMatch(hero, /<a\b|hero-copy|#budget-contact/);
});

test('restaura fondo y showcase sin formulario apagado, sin precios y sin fotos en portada', () => {
  const home = load('index.html');
  assert.match(home, /<div class="oca-solar" aria-hidden="true"><canvas class="oca-glyph-fireball">/);
  for (const asset of ['sophie-oca-fireball-v2.js', 'sophie-oca-rain-v1.css', 'CODEX-oca-aria-v1.css', 'sophie-monochrome-v1.css', 'sophie-eleven-v1.css', 'aria-showcase/showcase.css', 'aria-showcase/presence.js', 'oca-escenas/escenas.css', 'oca-escenas/motor.js']) assert.ok(home.includes(asset), asset);
  assert.doesNotMatch(home, /sophie-eleven-01-trono-frio\.png|sophie-ouija-mvp-v01\.webp/);
  assert.match(home, /data-oca-scene="aris"/);
  assert.match(home, /data-oca-scene="friday"/);
  assert.match(home, /id="aria-showcase"/);
  assert.doesNotMatch(home, /<form\b|#budget-contact|contact\.(?:css|js)|package-offers|<style\b|\bstyle=/i);
  assert.match(home, /script-src 'self'/);
  assert.match(home, /style-src 'self'/);
  assert.doesNotMatch(home, /unsafe-(?:inline|eval)/);
});

test('el pie no promociona páginas despublicadas ni el demo FRIDAY', () => {
  const footer = load('index.html').match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
  assert.ok(footer);
  assert.doesNotMatch(footer, /<a\b/);
});

test('el fondo limita trabajo en móvil y permite congelar todos los lienzos', () => {
  const home = load('index.html');
  const vortex = load('assets/sophie-oca-fireball-v2.js');
  const presence = load('assets/aria-showcase/presence.js');
  const motor = load('assets/oca-escenas/motor.js');
  assert.match(home, /<button class="oca-motion"[^>]*aria-pressed="false"/);
  assert.match(vortex, /compact\.matches \? 300 : particles\.length/);
  assert.match(vortex, /1000 \/ \(compact\.matches \? 30 : 60\)/);
  assert.match(motor, /\.\.\/vendor\/three-0\.160\.1\.module\.mjs/);
  assert.doesNotMatch(motor, /https?:\/\//i);
  assert.match(motor, /IntersectionObserver/);
  assert.match(motor, /new THREE\.WebGLRenderer/);
  assert.equal((motor.match(/new THREE\.WebGLRenderer/g) || []).length, 1, 'Un solo motor WebGLRenderer compartido');
  for (const script of [vortex, presence, motor]) {
    assert.match(script, /prefers-reduced-motion: reduce/);
    assert.match(script, /oca-motion-change/);
  }
});

test('rutas locales válidas, y recursos del sitio existentes', () => {
  for (const file of ['index.html','login/index.html']) {
    const html = load(file);
    assert.doesNotMatch(html, /(?:href|src)="[^"]*(?:friday|aria)\//i);
    for (const [, value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (file === 'index.html' && value === 'https://aria.serviciosdeoca.com/') continue;
      assert.doesNotMatch(value, /^https?:/);
      const [path, fragment] = value.split('#');
      const target = value.startsWith('/') ? resolve(docs, '.' + path.split('?')[0]) : resolve(docs, dirname(file), path.split('?')[0] || '');
      const actual = path ? (statSync(target).isDirectory() ? join(target, 'index.html') : target) : join(docs, file);
      assert.ok(statSync(actual).isFile(), value);
      if (fragment) assert.match(readFileSync(actual, 'utf8'), new RegExp(`id="${fragment}"`));
    }
    assert.doesNotMatch(html, /#budget-contact|contact\.(?:css|js)/);
  }
});

test('login restaura el ser flotante con presence.js sin tocar CSP ni lógica de acceso', () => {
  const login = load('login/index.html');
  assert.match(login, /<body\b[^>]*data-world="friday"[^>]*data-presence="aria"/);
  assert.match(login, /<canvas class="presence-canvas"><\/canvas>/);
  assert.match(login, /src="\.\.\/assets\/aria-showcase\/presence\.js"/);
  assert.match(login, /src="\.\.\/assets\/observatory-v03\/login-presence\.js"/);
  assert.match(login, /href="\.\.\/assets\/observatory-v03\/login-presence\.css"/);
  for (const id of ['login-form', 'credentials-fields', 'username', 'password', 'otp-fields', 'otp', 'submit', 'status', 'change-account', 'resend']) {
    assert.match(login, new RegExp(`id="${id}"`), id);
  }
  assert.match(login, /connect-src 'self' https:\/\/sar1a\.serviciosdeoca\.com; script-src 'self'; style-src 'self'/);
  const lpJs = load('assets/observatory-v03/login-presence.js');
  assert.doesNotMatch(lpJs, /\bfetch\s*\(|XMLHttpRequest|SiteSession|ObservatoryConfig/);
});

test('motor.js recupera pérdida de WebGL (incluso en pausa), soporta Atrás/bfcache y llama mesh.dispose()', async () => {
  const { iniciarMotorEscenas } = await import('../docs/assets/oca-escenas/motor.js');

  const listeners = { win: new Map(), doc: new Map(), canvas: new Map() };
  const addL = (map, ev, fn) => {
    if (!map.has(ev)) map.set(ev, new Set());
    map.get(ev).add(fn);
  };
  const remL = (map, ev, fn) => map.get(ev)?.delete(fn);
  const emitL = (map, ev, payload) => {
    for (const fn of [...(map.get(ev) || [])]) fn(payload);
  };

  let paused = false;
  let rafId = 0;
  let activeRaf = 0;
  let renders = 0;
  let meshDisposes = 0;
  let rendererDisposes = 0;
  let ioDisconnected = false;
  let roDisconnected = false;
  let ioCb = null;
  let roCb = null;

  const makeEl = (sceneName) => ({
    dataset: sceneName ? { ocaScene: sceneName } : {},
    parentNode: null,
    children: [],
    className: '',
    setAttribute() {},
    removeAttribute(k) {
      if (k === 'data-scene-ready') delete this.dataset.sceneReady;
    },
    appendChild(ch) {
      ch.parentNode = this;
      this.children.push(ch);
    },
    removeChild(ch) {
      ch.parentNode = null;
      this.children = this.children.filter((c) => c !== ch);
    },
    getBoundingClientRect: () => ({ width: 800, height: 480 }),
    addEventListener: (ev, fn) => addL(listeners.canvas, ev, fn),
    removeEventListener: (ev, fn) => remL(listeners.canvas, ev, fn),
    getContext: () => ({ clearRect() {}, fillText() {}, fillStyle: '', font: '', textAlign: '', textBaseline: '' }),
  });

  const stageAris = makeEl('aris');
  const stageFriday = makeEl('friday');
  const glCanvas = makeEl(null);

  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    IntersectionObserver: globalThis.IntersectionObserver,
    ResizeObserver: globalThis.ResizeObserver,
  };

  globalThis.window = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: () => {
      activeRaf++;
      return ++rafId;
    },
    cancelAnimationFrame: () => {
      activeRaf = Math.max(0, activeRaf - 1);
    },
    addEventListener: (ev, fn) => addL(listeners.win, ev, fn),
    removeEventListener: (ev, fn) => remL(listeners.win, ev, fn),
  };
  globalThis.document = {
    hidden: false,
    documentElement: { hasAttribute: (a) => a === 'data-oca-paused' && paused },
    querySelectorAll: () => [stageAris, stageFriday],
    createElement: () => makeEl(null),
    addEventListener: (ev, fn) => addL(listeners.doc, ev, fn),
    removeEventListener: (ev, fn) => remL(listeners.doc, ev, fn),
  };
  globalThis.IntersectionObserver = class {
    constructor(cb) { ioCb = cb; }
    observe() {}
    disconnect() { ioDisconnected = true; }
  };
  globalThis.ResizeObserver = class {
    constructor(cb) { roCb = cb; }
    observe() {}
    disconnect() { roDisconnected = true; }
  };

  class DummyGeo {
    setAttribute() {}
    setFromPoints() { return this; }
    getAttribute() { return { setX() {}, setXYZ() {}, needsUpdate: false }; }
    dispose() {}
  }
  const mockTHREE = {
    Scene: class { add() {} },
    Group: class {
      constructor() { this.position = { set() {}, x: 0, y: 0 }; this.rotation = { y: 0 }; this.scale = { setScalar() {} }; }
      add() {}
    },
    PerspectiveCamera: class {
      constructor() { this.position = { set() {}, z: 0 }; }
      lookAt() {}
      updateProjectionMatrix() {}
    },
    FogExp2: class {},
    PlaneGeometry: DummyGeo,
    BufferGeometry: DummyGeo,
    InstancedBufferAttribute: class {},
    Float32BufferAttribute: class {},
    ShaderMaterial: class { dispose() {} },
    LineBasicMaterial: class { dispose() {} },
    LineSegments: class {},
    Line: class { constructor() { this.position = { set() {}, x: 0 }; this.rotation = { z: 0 }; this.scale = { setScalar() {} }; } },
    Vector3: class {},
    Color: class {
      constructor() { this.r = 1; this.g = 1; this.b = 1; }
      copy() { return this; }
      lerp() { return this; }
    },
    Object3D: class {
      constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { setScalar() {} }; this.matrix = {}; }
      updateMatrix() {}
    },
    CanvasTexture: class { dispose() {} },
    LinearFilter: 1,
    AdditiveBlending: 2,
    InstancedMesh: class {
      constructor() { this.instanceMatrix = { needsUpdate: false }; }
      setMatrixAt() {}
      dispose() { meshDisposes++; }
    },
    WebGLRenderer: class {
      constructor() { this.domElement = glCanvas; }
      setPixelRatio() {}
      setSize() {}
      render() { renders++; }
      dispose() { rendererDisposes++; }
    },
  };

  try {
    const ctrl = await iniciarMotorEscenas({ threeModule: mockTHREE });
    assert.ok(ctrl);
    ioCb([{ target: stageFriday, isIntersecting: true, intersectionRatio: 0.8 }]);
    assert.equal(stageFriday.dataset.sceneReady, 'true');
    assert.ok(renders >= 1);

    // 1) Pérdida de contexto tras montar: quita sceneReady, previene default y bloquea render en resize
    let prevented = false;
    emitL(listeners.canvas, 'webglcontextlost', { preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(stageFriday.dataset.sceneReady, undefined);
    const rendersBeforeResize = renders;
    roCb();
    assert.equal(renders, rendersBeforeResize, 'resize no debe renderizar con contexto perdido');
    assert.equal(stageFriday.dataset.sceneReady, undefined);

    // Restauración en pausa («Pausar animación»): repinta un cuadro, oculta respaldo y NO arranca RAF
    paused = true;
    activeRaf = 0;
    emitL(listeners.canvas, 'webglcontextrestored');
    assert.ok(renders > rendersBeforeResize, 'webglcontextrestored debe repintar incluso en pausa');
    assert.equal(stageFriday.dataset.sceneReady, 'true');
    assert.equal(activeRaf, 0, 'en pausa no debe arrancar bucle RAF tras restaurar');

    // 2) Ida y vuelta con Atrás (bfcache: pagehide persisted=true -> pageshow persisted=true)
    paused = false;
    emitL(listeners.doc, 'oca-motion-change');
    assert.equal(activeRaf, 1);
    emitL(listeners.win, 'pagehide', { persisted: true });
    assert.equal(activeRaf, 0);
    assert.equal(meshDisposes, 0, 'pagehide persisted no debe destruir escenas');
    assert.equal(rendererDisposes, 0);
    assert.equal(ioDisconnected, false);
    assert.equal(roDisconnected, false);

    const rendersBeforeReturn = renders;
    emitL(listeners.win, 'pageshow', { persisted: true });
    assert.ok(renders > rendersBeforeReturn, 'pageshow persisted debe repintar');
    assert.equal(activeRaf, 1, 'pageshow persisted debe reanudar bucle si no está pausado');

    // 3) Salida definitiva (persisted=false): libera InstancedMesh de ambas escenas y renderer
    emitL(listeners.win, 'pagehide', { persisted: false });
    assert.equal(meshDisposes, 2, 'debe llamar mesh.dispose() en ARIS y FRIDAY');
    assert.equal(rendererDisposes, 1);
    assert.equal(ioDisconnected, true);
    assert.equal(roDisconnected, true);
  } finally {
    globalThis.window = prev.window;
    globalThis.document = prev.document;
    globalThis.IntersectionObserver = prev.IntersectionObserver;
    globalThis.ResizeObserver = prev.ResizeObserver;
  }

  // Verificar bfcache en login-presence.js y presence.js
  const lpJs = load('assets/observatory-v03/login-presence.js');
  const presJs = load('assets/aria-showcase/presence.js');
  assert.match(lpJs, /event\s*&&\s*event\.persisted/);
  assert.match(lpJs, /pageshow/);
  assert.match(presJs, /pagehide/);
  assert.match(presJs, /pageshow/);
});