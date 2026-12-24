import { readFileSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const docs = fileURLToPath(new URL('../docs/', import.meta.url));
const load = path => readFileSync(join(docs, path), 'utf8');
const brands = ['ARIA', 'ARIS', 'FRIDAY'];

test('los tres niveles se leen en orden ARIA -> ARIS -> FRIDAY con ejemplos, sin secciones redundantes', () => {
  const home = load('index.html');
  assert.deepEqual([...home.matchAll(/<strong class="nivel-nombre">(ARIA|ARIS|FRIDAY)<\/strong>/g)].map(m => m[1]), brands);
  assert.match(home, /¿Qué quiere <span class="niveles-acento">automatizar\?<\/span>/);
  assert.match(home, /Por ejemplo, ARIA registra los pedidos/);
  assert.match(home, /Por ejemplo, ARIS reúne en un sistema la cotización, la facturación y el despacho/);
  assert.match(home, /Por ejemplo, FRIDAY conecta los sistemas de ventas, inventario y contabilidad/);
  assert.match(home, /aria-label="Reproducir recorrido de ARIA"/);
  assert.match(home, /aria-label="Reproducir recorrido de ARIS"/);
  assert.match(home, /aria-label="Reproducir recorrido de FRIDAY"/);
  assert.doesNotMatch(home, /id="aria-showcase"|id="noticias"|Una presencia propia\./);
  assert.doesNotMatch(home, /href="[^"]*(?:servicios\/|eleven\/|aria\/|friday\/)|aria\.serviciosdeoca\.com/i);
  for (const path of ['aria', 'eleven', 'friday', 'servicios']) assert.equal(existsSync(join(docs, path)), false, path);
});

test('el hero conserva el texto y clases de la portada histórica sin los CTA retirados', () => {
  const hero = load('index.html').match(/<section class="hero">[\s\S]*?<\/section>/)?.[0];
  assert.ok(hero);
  assert.match(hero, /<h1 class="logo glitch-text" data-text="SERVICIOS DE&nbsp;OCA">SERVICIOS DE&nbsp;OCA<\/h1>/);
  assert.match(hero, /Su propia inteligencia\. Sus propias reglas\./);
  assert.match(hero, /Custom ARIA · Implementación \+ mantenimiento · BYO API keys/);
  assert.doesNotMatch(hero, /<a\b|hero-copy|#budget-contact/);
});

test('restaura fondo y niveles sin formulario apagado, sin precios y sin fotos en portada', () => {
  const home = load('index.html');
  assert.match(home, /<div class="oca-solar" aria-hidden="true"><canvas class="oca-glyph-fireball">/);
  for (const asset of ['sophie-oca-fireball-v2.js', 'sophie-oca-rain-v1.css', 'CODEX-oca-aria-v1.css', 'sophie-monochrome-v1.css', 'sophie-eleven-v1.css', 'oca-escenas/escenas.css', 'oca-escenas/motor.js']) {
    assert.ok(home.includes(asset), asset);
  }
  assert.doesNotMatch(home, /sophie-eleven-01-trono-frio\.png|sophie-ouija-mvp-v01\.webp/);
  assert.match(home, /data-oca-scene="aria"/);
  assert.match(home, /data-oca-scene="aris"/);
  assert.match(home, /data-oca-scene="friday"/);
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
  for (const file of ['index.html', 'login/index.html']) {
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

test('motor.js anima las 3 tarjetas visibles con 1 WebGL, relojes independientes (9/12/14 s), recuperación y bfcache', async () => {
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
  let rafQueue = new Map();
  let renders = 0;
  let drawImages = 0;
  let meshDisposes = 0;
  let rendererDisposes = 0;
  let ioDisconnected = false;
  let roDisconnected = false;
  let ioCb = null;
  let roCb = null;

  const makeEl = (sceneName) => {
    const elListeners = new Map();
    return {
      dataset: sceneName ? { ocaScene: sceneName } : {},
      parentNode: null,
      children: [],
      className: '',
      width: 0,
      height: 0,
      closest() { return this; },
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
      getBoundingClientRect: () => ({ width: 360, height: 310, left: 0, top: 0 }),
      addEventListener: (ev, fn) => {
        if (!sceneName) addL(listeners.canvas, ev, fn);
        else addL(elListeners, ev, fn);
      },
      removeEventListener: (ev, fn) => {
        if (!sceneName) remL(listeners.canvas, ev, fn);
        else remL(elListeners, ev, fn);
      },
      emitClick: () => emitL(elListeners, 'click'),
      getContext: () => ({
        clearRect() {},
        drawImage() { drawImages++; },
        fillText() {},
        fillStyle: '',
        font: '',
        textAlign: '',
        textBaseline: '',
      }),
    };
  };

  const stageAria = makeEl('aria');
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
    devicePixelRatio: 2,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: (cb) => {
      const id = ++rafId;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id) => {
      rafQueue.delete(id);
    },
    addEventListener: (ev, fn) => addL(listeners.win, ev, fn),
    removeEventListener: (ev, fn) => remL(listeners.win, ev, fn),
  };
  globalThis.document = {
    hidden: false,
    documentElement: { hasAttribute: (a) => a === 'data-oca-paused' && paused },
    querySelectorAll: () => [stageAria, stageAris, stageFriday],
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

  const runRaf = (now) => {
    const cbs = [...rafQueue.values()];
    rafQueue.clear();
    cbs.forEach((cb) => cb(now));
  };

  class DummyGeo {
    constructor() { this.attributes = { position: { needsUpdate: false } }; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setFromPoints() { return this; }
    setIndex() {}
    setDrawRange() {}
    getAttribute() { return { setX() {}, setXYZ() {}, needsUpdate: false }; }
    dispose() {}
  }
  const mockTHREE = {
    Scene: class { add() {} },
    Group: class {
      constructor() { this.position = { set() {}, x: 0, y: 0 }; this.rotation = { y: 0 }; this.scale = { setScalar() {} }; }
      add() {}
    },
    OrthographicCamera: class {
      constructor() { this.position = { set() {}, z: 0 }; }
      lookAt() {}
      updateProjectionMatrix() {}
    },
    PlaneGeometry: DummyGeo,
    BoxGeometry: DummyGeo,
    BufferGeometry: DummyGeo,
    BufferAttribute: class {},
    InstancedBufferAttribute: class {},
    Float32BufferAttribute: class {},
    ShaderMaterial: class { dispose() {} },
    MeshBasicMaterial: class { dispose() {} },
    Mesh: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { setScalar() {}, set() {} }; this.visible = false; } },
    PointsMaterial: class { dispose() {} },
    Points: class {},
    LineBasicMaterial: class { dispose() {} },
    LineSegments: class {},
    Line: class { constructor() { this.visible = true; this.rotation = { set() {} }; } },
    Vector3: class {
      constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
      set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
      normalize() { return this; }
    },
    Quaternion: class {
      setFromRotationMatrix() { return this; }
      setFromEuler() { return this; }
      copy() { return this; }
      slerp() { return this; }
    },
    Matrix4: class { lookAt() { return this; } },
    Euler: class { set() { return this; } },
    Color: class {
      constructor() { this.r = 1; this.g = 1; this.b = 1; }
      copy() { return this; }
      lerp() { return this; }
    },
    Object3D: class {
      constructor() {
        this.position = { set() {} };
        this.rotation = { set() {}, setFromQuaternion() {}, x: 0, y: 0 };
        this.quaternion = { copy() {} };
        this.scale = { setScalar() {}, set() {} };
        this.matrix = {};
      }
      updateMatrix() {}
    },
    CanvasTexture: class { dispose() {} },
    LinearFilter: 1,
    LinearMipmapLinearFilter: 2,
    NormalBlending: 1,
    DoubleSide: 2,
    InstancedMesh: class {
      constructor() { this.instanceMatrix = { needsUpdate: false }; }
      setMatrixAt() {}
      dispose() { meshDisposes++; }
    },
    WebGLRenderer: class {
      constructor() {
        this.domElement = glCanvas;
        this.capabilities = { getMaxAnisotropy: () => 8 };
      }
      setPixelRatio() {}
      setSize() {}
      render() { renders++; }
      dispose() { rendererDisposes++; }
    },
  };

  try {
    const ctrl = await iniciarMotorEscenas({ threeModule: mockTHREE });
    assert.ok(ctrl);

    // 1) Las tres tarjetas visibles juntas en escritorio: primer cuadro visible desde el inicio
    // y arranque escalonado único (ARIA 0, ARIS +300 ms, FRIDAY +600 ms)
    ioCb([
      { target: stageAria, isIntersecting: true, intersectionRatio: 0.9 },
      { target: stageAris, isIntersecting: true, intersectionRatio: 0.9 },
      { target: stageFriday, isIntersecting: true, intersectionRatio: 0.9 },
    ]);
    assert.equal(stageAria.dataset.sceneReady, 'true');
    assert.equal(stageAris.dataset.sceneReady, 'true');
    assert.equal(stageFriday.dataset.sceneReady, 'true');
    assert.ok(drawImages >= 3);

    // Avanzar 200 ms (pasos de 100 ms): ARIA ya avanza, ARIS (+300 ms) y FRIDAY (+600 ms) siguen en 0
    runRaf(100);
    runRaf(200);
    runRaf(300);
    const eEsc1 = ctrl.estado().relojes;
    assert.ok(eEsc1.aria.elapsed > 0.15);
    assert.equal(eEsc1.aris.elapsed, 0);
    assert.equal(eEsc1.friday.elapsed, 0);

    // Avanzar otros 200 ms (400 ms totales): ARIA y ARIS avanzan, FRIDAY aún espera
    runRaf(400);
    runRaf(500);
    const eEsc2 = ctrl.estado().relojes;
    assert.ok(eEsc2.aris.elapsed > 0.05);
    assert.equal(eEsc2.friday.elapsed, 0);

    // Avanzar otros 300 ms (700 ms totales): las tres avanzan con relojes independientes
    runRaf(600);
    runRaf(700);
    runRaf(800);
    const e1 = ctrl.estado().relojes;
    assert.ok(e1.aria.elapsed > 0 && e1.aris.elapsed > 0 && e1.friday.elapsed > 0);
    const friAntes = e1.friday.elapsed;

    ioCb([{ target: stageFriday, isIntersecting: false, intersectionRatio: 0 }]);
    runRaf(860);
    runRaf(920);
    const e2 = ctrl.estado().relojes;
    assert.ok(e2.aria.elapsed > e1.aria.elapsed);
    assert.ok(e2.aris.elapsed > e1.aris.elapsed);
    assert.equal(e2.friday.elapsed, friAntes, 'reloj de FRIDAY no debe avanzar fuera de pantalla');

    // Clic en ARIS reinicia SOLO el reloj de ARIS, sin tocar ARIA
    const ariaAntesClick = e2.aria.elapsed;
    stageAris.emitClick();
    const e3 = ctrl.estado().relojes;
    assert.equal(e3.aris.elapsed, 0);
    assert.equal(e3.aria.elapsed, ariaAntesClick);

    // Volver a mostrar FRIDAY para pruebas de pérdida de contexto y pausa
    ioCb([{ target: stageFriday, isIntersecting: true, intersectionRatio: 0.8 }]);

    // 2) Pérdida de contexto tras montar: quita sceneReady en las 3 y bloquea render en resize
    let prevented = false;
    emitL(listeners.canvas, 'webglcontextlost', { preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(stageAria.dataset.sceneReady, undefined);
    assert.equal(stageAris.dataset.sceneReady, undefined);
    assert.equal(stageFriday.dataset.sceneReady, undefined);
    const rendersBeforeResize = renders;
    roCb();
    assert.equal(renders, rendersBeforeResize, 'resize no debe renderizar con contexto perdido');

    // Restauración en pausa («Pausar animación»): repinta las 3 visibles en su cuadro quieto y NO arranca RAF
    paused = true;
    rafQueue.clear();
    emitL(listeners.canvas, 'webglcontextrestored');
    assert.ok(renders >= rendersBeforeResize + 3, 'webglcontextrestored debe repintar las 3 tarjetas incluso en pausa');
    assert.equal(stageAria.dataset.sceneReady, 'true');
    assert.equal(stageAris.dataset.sceneReady, 'true');
    assert.equal(stageFriday.dataset.sceneReady, 'true');
    assert.equal(rafQueue.size, 0, 'en pausa no debe arrancar bucle RAF tras restaurar');

    // 3) Ida y vuelta con Atrás (bfcache: pagehide persisted=true -> pageshow persisted=true)
    paused = false;
    emitL(listeners.doc, 'oca-motion-change');
    assert.equal(rafQueue.size, 1);
    emitL(listeners.win, 'pagehide', { persisted: true });
    assert.equal(rafQueue.size, 0);
    assert.equal(meshDisposes, 0, 'pagehide persisted no debe destruir escenas');
    assert.equal(rendererDisposes, 0);
    assert.equal(ioDisconnected, false);
    assert.equal(roDisconnected, false);

    const rendersBeforeReturn = renders;
    emitL(listeners.win, 'pageshow', { persisted: true });
    assert.ok(renders >= rendersBeforeReturn + 3, 'pageshow persisted debe repintar las 3 tarjetas');
    assert.equal(rafQueue.size, 1, 'pageshow persisted debe reanudar bucle si no está pausado');

    // Control determinista de fotograma ir(clave, t) en las 3
    for (const [k, tVal] of [['aria', 5.5], ['aris', 6.0], ['friday', 10.0]]) {
      const snap = ctrl.ir(k, tVal);
      assert.equal(snap.t, tVal);
      assert.equal(snap.ready, true);
    }

    // 4) Salida definitiva (persisted=false): libera InstancedMesh de ARIA, ARIS y FRIDAY + renderer
    emitL(listeners.win, 'pagehide', { persisted: false });
    assert.equal(meshDisposes, 3, 'debe llamar mesh.dispose() en ARIA, ARIS y FRIDAY');
    assert.equal(rendererDisposes, 1);
    assert.equal(ioDisconnected, true);
    assert.equal(roDisconnected, true);
  } finally {
    globalThis.window = prev.window;
    globalThis.document = prev.document;
    globalThis.IntersectionObserver = prev.IntersectionObserver;
    globalThis.ResizeObserver = prev.ResizeObserver;
  }

  const lpJs = load('assets/observatory-v03/login-presence.js');
  const presJs = load('assets/aria-showcase/presence.js');
  assert.match(lpJs, /event\s*&&\s*event\.persisted/);
  assert.match(lpJs, /pageshow/);
  assert.match(presJs, /pagehide/);
  assert.match(presJs, /pageshow/);
});

test('ARIS 12 s: conservación de glifos, 4 casas contables, glitch vivo, encaje medio hexágono y cierre <2 px', async () => {
  const { evaluarEstadoAris, ARIS_DURACION, ARIS_TOTAL_GLIFOS } = await import('../docs/assets/oca-escenas/aris.js');
  assert.equal(ARIS_DURACION, 12);
  assert.equal(ARIS_TOTAL_GLIFOS, 320);

  const s0 = evaluarEstadoAris(0.5);
  assert.equal(s0.fase, 'respira');
  assert.equal(s0.hexMix, 1);
  assert.equal(s0.pedidoProg, 0);

  const sDesf = evaluarEstadoAris(2.0);
  assert.equal(sDesf.fase, 'desfase_casas');
  assert.ok(sDesf.casasProg[1] > sDesf.casasProg[4], 'las franjas deben salir a destiempo');

  // 2.8 s vs 3.5 s deben diferir por el glitch espacial de las casas
  const s28 = evaluarEstadoAris(2.8);
  const s35 = evaluarEstadoAris(3.5);
  assert.equal(s35.fase, 'contar_casas');
  assert.notDeepEqual(s28.tironLateral, s35.tironLateral, '2.8 s y 3.5 s deben mostrar desfase vivo');
  for (const f of [1, 2, 3, 4]) {
    assert.ok(s35.techoPitched[f] > 0.95, `casa ${f} debe tener techo a dos aguas en 3.5 s`);
    assert.ok(s35.puertaCasa[f] > 0.95, `casa ${f} debe mostrar puerta en 3.5 s`);
  }
  assert.equal(s35.techoPitched[0], 0, 'el núcleo central no debe tener techo (solo 4 casas)');

  const sMedioHex = evaluarEstadoAris(5.55);
  assert.equal(sMedioHex.fase, 'apilado_encaje');
  assert.equal(sMedioHex.techoPitched[1], 0, 'el techo del piso 1 ya debe haberse aplanado');
  assert.ok(sMedioHex.offsetMedioHex > 0.15, 'la última casa llega desplazada medio hexágono');

  const sEncaje = evaluarEstadoAris(6.0);
  assert.equal(sEncaje.fase, 'pedido_eje');
  assert.equal(sEncaje.offsetMedioHex, 0, 'en 6.0 s la última casa ya encajó');
  assert.equal(sEncaje.ejeAlineado, 1, 'las cinco ventanas forman un solo eje en 6.0 s');

  // 3 entregas con reposo de 180 ms cada una (6.45–6.63, 7.12–7.30, 7.82–8.00)
  const sDwell1a = evaluarEstadoAris(6.48);
  const sDwell1b = evaluarEstadoAris(6.6);
  assert.equal(sDwell1a.pedidoProg, 0.25);
  assert.equal(sDwell1b.pedidoProg, 0.25);
  assert.equal(sDwell1b.estaciones[0], 1, 'estación 1 (cotizar) encendida tras primera entrega');

  const sDwell2a = evaluarEstadoAris(7.15);
  const sDwell2b = evaluarEstadoAris(7.28);
  assert.equal(sDwell2a.pedidoProg, 0.5);
  assert.equal(sDwell2b.pedidoProg, 0.5);
  assert.equal(sDwell2b.estaciones[1], 1, 'estación 2 (facturar) encendida tras segunda entrega');

  const sQuieto = evaluarEstadoAris(9.0);
  assert.equal(sQuieto.fase, 'quietud');
  assert.deepEqual(sQuieto.estaciones, [1, 1, 1], 'las tres estaciones conservan su brillo hasta 10 s');
  assert.equal(sQuieto.pedidoProg, 1);

  // Regreso directo edificio -> esfera, corona primero (piso 4 avanza antes que piso 0)
  const sRetMid = evaluarEstadoAris(10.6);
  assert.equal(sRetMid.fase, 'regreso');
  assert.ok(sRetMid.regresoPorPiso[4] > sRetMid.regresoPorPiso[0], 'corona (piso 4) sale antes que la base');

  const sRegreso = evaluarEstadoAris(11.95);
  assert.equal(sRegreso.fase, 'regreso');
  assert.ok(sRegreso.hexMix > 0.95, 'al cerrar el ciclo de 12 s regresa al ser hexagonal');

  // Continuidad real 12 -> 0 en las 320 celdas: proyectado a 300×240, ningún glifo se mueve > 2 px
  const { construirEscenaAris } = await import('../docs/assets/oca-escenas/aris.js');
  const posPorCuadro = (t) => {
    const coords = new Array(ARIS_TOTAL_GLIFOS);
    class DummyGeo2 {
      constructor() { this.attributes = { position: { needsUpdate: false } }; }
      setAttribute(k, v) { this.attributes[k] = v; }
      setFromPoints() { return this; }
      getAttribute() { return { setX() {}, setXYZ() {}, needsUpdate: false }; }
      dispose() {}
    }
    const mockT = {
      Scene: class { add() {} },
      Group: class {
        constructor() { this.position = { set() {} }; this.rotation = { y: 0 }; this.scale = { setScalar() {} }; this.visible = true; }
        add() {}
      },
      OrthographicCamera: class { constructor() { this.position = { set() {} }; } lookAt() {} updateProjectionMatrix() {} },
      PlaneGeometry: DummyGeo2,
      BufferGeometry: DummyGeo2,
      BufferAttribute: class {},
      InstancedBufferAttribute: class {},
      Float32BufferAttribute: class {},
      ShaderMaterial: class { dispose() {} },
      PointsMaterial: class { dispose() {} },
      Points: class {},
      LineBasicMaterial: class { dispose() {} },
      LineSegments: class {},
      Line: class { constructor() { this.visible = true; this.rotation = { set() {} }; } },
      Vector3: class {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        normalize() { return this; }
      },
      Quaternion: class { setFromRotationMatrix() { return this; } setFromEuler() { return this; } copy() { return this; } slerp() { return this; } },
      Matrix4: class { lookAt() { return this; } },
      Euler: class { set() { return this; } },
      Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } copy() { return this; } lerp() { return this; } },
      Object3D: class {
        constructor() {
          this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
          this.rotation = { set() {}, setFromQuaternion() {}, x: 0, y: 0 };
          this.quaternion = { copy() {} };
          this.scale = { setScalar() {}, set() {} };
          this.matrix = {};
        }
        updateMatrix() { this.matrix = [this.position.x, this.position.y, this.position.z]; }
      },
      NormalBlending: 1,
      DoubleSide: 2,
      InstancedMesh: class {
        constructor() { this.instanceMatrix = { needsUpdate: false }; }
        setMatrixAt(i, m) { coords[i] = m.slice(); }
        dispose() {}
      },
    };
    const inst = construirEscenaAris(mockT, {}, false);
    inst.update(t);
    inst.dispose();
    return coords;
  };

  const dt = 1 / 30;
  const pLast = posPorCuadro(ARIS_DURACION - dt);
  const pZero = posPorCuadro(0);
  const pExact12 = posPorCuadro(ARIS_DURACION);
  // Escala en píxeles para viewport 300×240 con halfHBase = 2.32 -> 240 / (2 * 2.32) ≈ 51.72 px/unidad
  const pxPerUnit = 240 / (2 * 2.32);
  const distPx = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * pxPerUnit;
  const maxExact = Math.max(...pZero.map((p, i) => distPx(p, pExact12[i])));
  const maxWrapPx = Math.max(...pZero.map((p, i) => distPx(p, pLast[i])));
  assert.ok(maxExact < 1e-6, `t=12 debe ser idéntico a t=0 (diff=${maxExact})`);
  assert.ok(maxWrapPx < 2.0, `Ningún glifo debe moverse > 2 px entre el último cuadro y el primero (max=${maxWrapPx.toFixed(3)} px)`);

  // Verificar encuadre NDC de TODAS las esquinas de glifos en los 12 s (24 fps = 288 cuadros) a 300×240:
  // ninguna esquina pasa de 0.97 en |X| ni en |Y| (versión congelada 6c88add: top = halfH + 0.12, bottom = -halfH + 0.12)
  const camPos = [10, 8.165, 10];
  const camTarget = [0, -0.18, 0];
  const fwd = [camTarget[0] - camPos[0], camTarget[1] - camPos[1], camTarget[2] - camPos[2]];
  const fLen = Math.hypot(...fwd);
  const fN = fwd.map((v) => v / fLen);
  const rightRaw = [fN[1] * 0 - fN[2] * 1, fN[2] * 0 - fN[0] * 0, fN[0] * 1 - fN[1] * 0];
  const rLen = Math.hypot(...rightRaw);
  const rN = rightRaw.map((v) => v / rLen);
  const uN = [rN[1] * fN[2] - rN[2] * fN[1], rN[2] * fN[0] - rN[0] * fN[2], rN[0] * fN[1] - rN[1] * fN[0]];
  const halfH = 2.32;
  const shiftY = 0.12;
  const halfW = halfH * (300 / 240);
  const cornerMargin = 0.11;

  let minYndc = Infinity;
  let maxYndc = -Infinity;
  let maxAbsXndc = 0;
  for (let frame = 0; frame < 288; frame++) {
    const t = frame / 24;
    const pts = posPorCuadro(t);
    for (const p of pts) {
      const dx = p[0] - camTarget[0];
      const dy = p[1] - camTarget[1];
      const dz = p[2] - camTarget[2];
      const xCam = dx * rN[0] + dy * rN[1] + dz * rN[2];
      const yCam = dx * uN[0] + dy * uN[1] + dz * uN[2];
      const xNdcHi = (Math.abs(xCam) + cornerMargin) / halfW;
      const yNdcTop = (yCam + cornerMargin - shiftY) / halfH;
      const yNdcBot = (yCam - cornerMargin - shiftY) / halfH;
      if (yNdcBot < minYndc) minYndc = yNdcBot;
      if (yNdcTop > maxYndc) maxYndc = yNdcTop;
      if (xNdcHi > maxAbsXndc) maxAbsXndc = xNdcHi;
    }
  }
  assert.ok(minYndc >= -0.97, `Alguna esquina pasa de -0.97 abajo: min yNDC = ${minYndc.toFixed(4)}`);
  assert.ok(maxYndc <= 0.97, `Alguna esquina pasa de +0.97 arriba: max yNDC = ${maxYndc.toFixed(4)}`);
  assert.ok(maxAbsXndc <= 0.97, `Alguna esquina pasa de 0.97 en X NDC: max |xNDC| = ${maxAbsXndc.toFixed(4)}`);

  // Confirmar que las tejas de cada faldón comparten la misma normal (inclinación en Y, no giro en Z)
  const arisSrc = load('assets/oca-escenas/aris.js');
  assert.match(arisSrc, /eArch\.set\(rxArch,\s*c\.ry\s*\+\s*pitchTilt,\s*c\.rz\)/);
  assert.match(arisSrc, /camera\.top\s*=\s*halfHBase\s*\+\s*shiftY/);
  assert.match(arisSrc, /camera\.bottom\s*=\s*-halfHBase\s*\+\s*shiftY/);
});

test('ARIA 9 s: pliegue sin glitch, frontón cerrado, alero asentado, cierre <2 px y esquinas <=0.97', async () => {
  const { evaluarEstadoAria, construirEscenaAria, ARIA_DURACION, ARIA_TOTAL_GLIFOS } = await import('../docs/assets/oca-escenas/aria.js');
  assert.equal(ARIA_DURACION, 9);
  assert.equal(ARIA_TOTAL_GLIFOS, 172);

  assert.equal(evaluarEstadoAria(0.5).fase, 'respira');
  const sPliegue = evaluarEstadoAria(2.7);
  assert.equal(sPliegue.fase, 'pliegue');
  assert.ok(sPliegue.plieguePared > sPliegue.pliegueTechoB, 'última arista del tejado cierra al final sobre la λ');
  assert.equal(evaluarEstadoAria(4.2).fase, 'recorrido');
  const sQuieta = evaluarEstadoAria(6.0);
  assert.equal(sQuieta.fase, 'quietud');
  assert.equal(sQuieta.ventanaEncendida, 1);
  assert.equal(evaluarEstadoAria(8.5).fase, 'regreso');

  const posPorCuadro = (t) => {
    const coords = new Array(ARIA_TOTAL_GLIFOS);
    class DummyGeoA {
      constructor() { this.attributes = { position: { needsUpdate: false } }; }
      setAttribute(k, v) { this.attributes[k] = v; }
      setFromPoints() { return this; }
      getAttribute() { return { setX() {}, setXYZ() {}, needsUpdate: false }; }
      dispose() {}
    }
    const mockT = {
      Scene: class { add() {} },
      Group: class {
        constructor() { this.position = { set() {} }; this.rotation = { y: 0 }; this.scale = { setScalar() {} }; this.visible = true; }
        add() {}
      },
      OrthographicCamera: class { constructor() { this.position = { set() {} }; } lookAt() {} updateProjectionMatrix() {} },
      PlaneGeometry: DummyGeoA,
      BoxGeometry: DummyGeoA,
      BufferGeometry: DummyGeoA,
      InstancedBufferAttribute: class {},
      Float32BufferAttribute: class {},
      ShaderMaterial: class { dispose() {} },
      MeshBasicMaterial: class { dispose() {} },
      Mesh: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { setScalar() {}, set() {} }; this.visible = false; } },
      PointsMaterial: class { dispose() {} },
      Points: class {},
      LineBasicMaterial: class { dispose() {} },
      Line: class { constructor() { this.visible = true; this.rotation = { set() {} }; } },
      Vector3: class {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        normalize() { return this; }
      },
      Quaternion: class { setFromRotationMatrix() { return this; } setFromEuler() { return this; } copy() { return this; } slerp() { return this; } },
      Matrix4: class { lookAt() { return this; } },
      Euler: class { set() { return this; } },
      Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } copy() { return this; } lerp() { return this; } },
      Object3D: class {
        constructor() {
          this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
          this.rotation = { set() {}, setFromQuaternion() {}, x: 0, y: 0 };
          this.quaternion = { copy() {} };
          this.scale = { setScalar() {}, set() {} };
          this.matrix = {};
        }
        updateMatrix() { this.matrix = [this.position.x, this.position.y, this.position.z]; }
      },
      NormalBlending: 1,
      DoubleSide: 2,
      InstancedMesh: class {
        constructor() { this.instanceMatrix = { needsUpdate: false }; }
        setMatrixAt(i, m) { coords[i] = m.slice(); }
        dispose() {}
      },
    };
    const inst = construirEscenaAria(mockT, {}, false);
    inst.update(t);
    inst.dispose();
    return coords;
  };

  const dt = 1 / 30;
  const pLast = posPorCuadro(ARIA_DURACION - dt);
  const pZero = posPorCuadro(0);
  const pExact = posPorCuadro(ARIA_DURACION);
  const pxPerUnit = 240 / (2 * 2.32);
  const distPx = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * pxPerUnit;
  assert.ok(Math.max(...pZero.map((p, i) => distPx(p, pExact[i]))) < 1e-6);
  const maxWrapPx = Math.max(...pZero.map((p, i) => distPx(p, pLast[i])));
  assert.ok(maxWrapPx < 2.0, `ARIA cierre 9->0 > 2 px: ${maxWrapPx.toFixed(3)} px`);

  // Encuadre NDC <= 0.97 en los 9 s (216 cuadros a 24 fps, 300×240)
  const camPos = [10, 8.165, 10];
  const camTarget = [0, -0.1, 0];
  const fwd = [camTarget[0] - camPos[0], camTarget[1] - camPos[1], camTarget[2] - camPos[2]];
  const fLen = Math.hypot(...fwd);
  const fN = fwd.map((v) => v / fLen);
  const rRaw = [fN[1] * 0 - fN[2] * 1, 0, fN[0] * 1 - fN[1] * 0];
  const rLen = Math.hypot(...rRaw);
  const rN = rRaw.map((v) => v / rLen);
  const uN = [rN[1] * fN[2] - rN[2] * fN[1], rN[2] * fN[0] - rN[0] * fN[2], rN[0] * fN[1] - rN[1] * fN[0]];
  const halfH = 2.32;
  const halfW = halfH * (300 / 240);
  let maxY = 0;
  let maxX = 0;
  for (let frame = 0; frame < 216; frame++) {
    const pts = posPorCuadro(frame / 24);
    for (const p of pts) {
      const dx = p[0] - camTarget[0];
      const dy = p[1] - camTarget[1];
      const dz = p[2] - camTarget[2];
      const xNdc = (Math.abs(dx * rN[0] + dy * rN[1] + dz * rN[2]) + 0.11) / halfW;
      const yNdc = (Math.abs(dx * uN[0] + dy * uN[1] + dz * uN[2]) + 0.11) / halfH;
      if (yNdc > maxY) maxY = yNdc;
      if (xNdc > maxX) maxX = xNdc;
    }
  }
  assert.ok(maxY <= 0.97, `ARIA esquina > 0.97 en Y NDC: ${maxY.toFixed(4)}`);
  assert.ok(maxX <= 0.97, `ARIA esquina > 0.97 en X NDC: ${maxX.toFixed(4)}`);
});

test('FRIDAY 14 s: 9 torres al tresbolillo (>=60% silueta visible), mapa continuo, cierre <2 px y esquinas <=0.97', async () => {
  const { evaluarEstadoFriday, construirEscenaFriday, FRIDAY_DURACION, FRIDAY_TOTAL_GLIFOS, FRIDAY_TORRES } = await import('../docs/assets/oca-escenas/friday.js');
  assert.equal(FRIDAY_DURACION, 14);
  assert.equal(FRIDAY_TORRES.length, 9);
  assert.equal(FRIDAY_TOTAL_GLIFOS, 490);

  assert.equal(evaluarEstadoFriday(1.0).fase, 'respira');
  assert.equal(evaluarEstadoFriday(3.0).fase, 'mapa');
  const sOla = evaluarEstadoFriday(5.2);
  assert.equal(sOla.fase, 'ola_ciudad');
  assert.ok(sOla.crecimientoPorAnillo[0] > sOla.crecimientoPorAnillo[2], 'torre central crece antes que las exteriores');
  const sCon = evaluarEstadoFriday(8.0);
  assert.equal(sCon.fase, 'conexiones');
  assert.ok(sCon.arcos[0] > 0.9 && sCon.arcos[1] > 0.4);
  const sQuieta = evaluarEstadoFriday(10.0);
  assert.equal(sQuieta.fase, 'quietud');
  assert.deepEqual(sQuieta.arcos, [1, 1, 1]);
  assert.deepEqual(sQuieta.grupos, [1, 1, 1]);
  const sRet = evaluarEstadoFriday(11.3);
  assert.equal(sRet.fase, 'regreso');
  assert.deepEqual(sRet.arcos, [0, 0, 0], 'arcos se recogen antes del regreso');

  // Prueba de núcleos opacos: en todo el ciclo de 14 s, la altura del núcleo NUNCA supera los glifos ya aterrizados
  for (let frame = 0; frame < 336; frame++) {
    const st = evaluarEstadoFriday(frame / 24);
    for (let ring = 0; ring < 3; ring++) {
      const fCore = st.nucleoPorAnillo[ring];
      const pGrow = st.crecimientoPorAnillo[ring];
      assert.ok(fCore <= pGrow + 1e-6, `Núcleo anillo ${ring} supera glifos en t=${st.t.toFixed(2)}`);
      if (fCore > 0) {
        assert.ok(pGrow >= 0.88, `Núcleo anillo ${ring} visible antes de aterrizar glifos (pGrow=${pGrow.toFixed(3)})`);
      }
      if (st.enRegreso && pGrow <= 0.94) {
        assert.equal(fCore, 0, `Núcleo anillo ${ring} sigue visible al despegar la piel en t=${st.t.toFixed(2)}`);
      }
    }
  }

  // Verificar escalonamiento local por distancia a la base de la torre (sin franjas horizontales)
  const fridaySrc = load('assets/oca-escenas/friday.js');
  assert.match(fridaySrc, /c\.rNorm/);
  assert.match(fridaySrc, /crearCintaArcoCamara/);

  // Prueba geométrica de silueta visible (>= 60 % en cada una de las 9 torres al tresbolillo)
  const floorH = 0.28;
  const groundY = -1.28;
  const rectDeTorre = (tr) => {
    const wScreen = tr.halfW * Math.SQRT2;
    const yBase = groundY - tr.q * 0.52;
    const yTop = groundY + tr.floors * floorH - tr.q * 0.52;
    return { id: tr.id, q: tr.q, x0: tr.s - wScreen, x1: tr.s + wScreen, y0: yBase, y1: yTop };
  };
  const rects = FRIDAY_TORRES.map(rectDeTorre);
  for (const r of rects) {
    const frente = rects.filter((o) => o.q > r.q + 0.05);
    const cols = 20;
    const rows = 20;
    let visibles = 0;
    for (let ix = 0; ix < cols; ix++) {
      const px = r.x0 + ((ix + 0.5) / cols) * (r.x1 - r.x0);
      for (let iy = 0; iy < rows; iy++) {
        const py = r.y0 + ((iy + 0.5) / rows) * (r.y1 - r.y0);
        const tapado = frente.some((o) => px >= o.x0 && px <= o.x1 && py >= o.y0 && py <= o.y1);
        if (!tapado) visibles++;
      }
    }
    const ratio = visibles / (cols * rows);
    assert.ok(ratio >= 0.6, `Torre ${r.id} solo tiene ${(ratio * 100).toFixed(1)} % visible (mínimo 60 %)`);
  }

  let coordsBuf = new Array(FRIDAY_TOTAL_GLIFOS);
  class DummyGeoF {
    constructor() { this.attributes = { position: { needsUpdate: false } }; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setFromPoints() { return this; }
    setIndex() {}
    setDrawRange() {}
    getAttribute() { return { setX() {}, setXYZ() {}, needsUpdate: false }; }
    dispose() {}
  }
  const mockTF = {
    Scene: class { add() {} },
    Group: class {
      constructor() { this.position = { set() {} }; this.rotation = { y: 0 }; this.scale = { setScalar() {} }; this.visible = true; }
      add() {}
    },
    OrthographicCamera: class { constructor() { this.position = { set() {} }; } lookAt() {} updateProjectionMatrix() {} },
    PlaneGeometry: DummyGeoF,
    BoxGeometry: DummyGeoF,
    BufferGeometry: DummyGeoF,
    BufferAttribute: class {},
    InstancedBufferAttribute: class {},
    Float32BufferAttribute: class {},
    ShaderMaterial: class { dispose() {} },
    MeshBasicMaterial: class { dispose() {} },
    Mesh: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { setScalar() {}, set() {} }; this.visible = false; } },
    PointsMaterial: class { dispose() {} },
    Points: class {},
    LineBasicMaterial: class { dispose() {} },
    Line: class { constructor() { this.visible = true; this.rotation = { set() {} }; } },
    Vector3: class {
      constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
      set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
      normalize() { return this; }
    },
    Quaternion: class { setFromRotationMatrix() { return this; } setFromEuler() { return this; } copy() { return this; } slerp() { return this; } },
    Matrix4: class { lookAt() { return this; } },
    Euler: class { set() { return this; } },
    Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } copy() { return this; } lerp() { return this; } },
    Object3D: class {
      constructor() {
        this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
        this.rotation = { set() {}, setFromQuaternion() {}, x: 0, y: 0 };
        this.quaternion = { copy() {} };
        this.scale = { setScalar() {}, set() {} };
        this.matrix = {};
      }
      updateMatrix() { this.matrix = [this.position.x, this.position.y, this.position.z]; }
    },
    NormalBlending: 1,
    DoubleSide: 2,
    InstancedMesh: class {
      constructor() { this.instanceMatrix = { needsUpdate: false }; }
      setMatrixAt(i, m) { coordsBuf[i] = m.slice(); }
      dispose() {}
    },
  };
  const instF = construirEscenaFriday(mockTF, {}, false);
  const posPorCuadro = (t) => {
    coordsBuf = new Array(FRIDAY_TOTAL_GLIFOS);
    instF.update(t);
    return coordsBuf;
  };

  const dt = 1 / 30;
  const pLast = posPorCuadro(FRIDAY_DURACION - dt);
  const pZero = posPorCuadro(0);
  const pExact = posPorCuadro(FRIDAY_DURACION);
  const pxPerUnit = 240 / (2 * 2.32);
  const distPx = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * pxPerUnit;
  assert.ok(Math.max(...pZero.map((p, i) => distPx(p, pExact[i]))) < 1e-6);
  const maxWrapPx = Math.max(...pZero.map((p, i) => distPx(p, pLast[i])));
  assert.ok(maxWrapPx < 2.0, `FRIDAY cierre 14->0 > 2 px: ${maxWrapPx.toFixed(3)} px`);

  // Encuadre NDC <= 0.97 en los 14 s (336 cuadros a 24 fps, 300×240)
  const camPos = [10, 8.165, 10];
  const camTarget = [0, -0.14, 0];
  const fwd = [camTarget[0] - camPos[0], camTarget[1] - camPos[1], camTarget[2] - camPos[2]];
  const fLen = Math.hypot(...fwd);
  const fN = fwd.map((v) => v / fLen);
  const rRaw = [fN[1] * 0 - fN[2] * 1, 0, fN[0] * 1 - fN[1] * 0];
  const rLen = Math.hypot(...rRaw);
  const rN = rRaw.map((v) => v / rLen);
  const uN = [rN[1] * fN[2] - rN[2] * fN[1], rN[2] * fN[0] - rN[0] * fN[2], rN[0] * fN[1] - rN[1] * fN[0]];
  const halfH = 2.32;
  const shiftY = -0.06;
  const halfW = halfH * (300 / 240);
  let minY = Infinity;
  let maxY = -Infinity;
  let maxX = 0;
  for (let frame = 0; frame < 336; frame++) {
    const pts = posPorCuadro(frame / 24);
    for (const p of pts) {
      const dx = p[0] - camTarget[0];
      const dy = p[1] - camTarget[1];
      const dz = p[2] - camTarget[2];
      const xNdc = (Math.abs(dx * rN[0] + dy * rN[1] + dz * rN[2]) + 0.09) / halfW;
      const yTop = (dx * uN[0] + dy * uN[1] + dz * uN[2] + 0.09 - shiftY) / halfH;
      const yBot = (dx * uN[0] + dy * uN[1] + dz * uN[2] - 0.09 - shiftY) / halfH;
      if (yBot < minY) minY = yBot;
      if (yTop > maxY) maxY = yTop;
      if (xNdc > maxX) maxX = xNdc;
    }
  }
  assert.ok(minY >= -0.97, `FRIDAY esquina < -0.97 abajo: ${minY.toFixed(4)}`);
  assert.ok(maxY <= 0.97, `FRIDAY esquina > +0.97 arriba: ${maxY.toFixed(4)}`);
  assert.ok(maxX <= 0.97, `FRIDAY esquina > 0.97 en X NDC: ${maxX.toFixed(4)}`);

  // Prueba de continuidad del mapa (sin cortes blancos horizontales de lado a lado en 4.2, 4.6 y 12.0 s)
  for (const tCheck of [4.2, 4.6, 12.0]) {
    const pts = posPorCuadro(tCheck);
    const ys = pts.map((p) => {
      const dx = p[0] - camTarget[0];
      const dy = p[1] - camTarget[1];
      const dz = p[2] - camTarget[2];
      return (dx * uN[0] + dy * uN[1] + dz * uN[2] - shiftY) / halfH;
    });
    const yLo = Math.min(...ys);
    const yHi = Math.max(...ys);
    const bandas = 10;
    for (let b = 0; b < bandas; b++) {
      const b0 = yLo + (b / bandas) * (yHi - yLo);
      const b1 = yLo + ((b + 1) / bandas) * (yHi - yLo);
      const count = ys.filter((y) => y >= b0 && y <= b1).length;
      assert.ok(count > 0, `Corte horizontal vacío en FRIDAY t=${tCheck} s, banda ${b}/${bandas}`);
    }
  }
});
