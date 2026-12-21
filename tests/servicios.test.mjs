import { readFileSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const docs = new URL('../docs/', import.meta.url).pathname;
const load = path => readFileSync(join(docs, path), 'utf8');
const routes = ['edificios', 'casa', 'flujos'];
const brands = ['FRIDAY', 'ARIA', 'ARIS'];

test('portada enlaza los servicios en el orden aprobado', () => {
  const home = load('index.html');
  assert.deepEqual([...home.matchAll(/href="servicios\/([^/]+)\/"/g)].map(m => m[1]), routes);
  assert.doesNotMatch(home, /Trabajamos con expertos locales|incendios/i);
});

test('cada servicio es HTML en español y ofrece volver', () => {
  routes.forEach((route, i) => {
    const page = load(`servicios/${route}/index.html`);
    assert.match(page, /<html lang="es"/);
    assert.match(page, new RegExp(`>${brands[i]}<`));
    assert.match(page, /href="\.\.\/\.\.\/"/);
    assert.doesNotMatch(page, /#budget-contact/);
  });
});

test('edificios se centra en automatización e integración con IA', () => {
  const page = load('servicios/edificios/index.html');
  assert.match(page, /Automatización de edificios e integración con IA/);
  assert.match(page, /CCTV.*control de acceso.*iluminación.*HVAC/i);
  assert.doesNotMatch(page, /incendios/i);
});

test('el enlace existente desde Eleven llega a la tarjeta residencial de ARIA', () => {
  assert.match(load('eleven/index.html'), /href="\.\.\/#aria"/);
  assert.match(load('index.html'), /<a\b(?=[^>]*\bid="aria")(?=[^>]*\bhref="servicios\/casa\/")[^>]*>/);
});

test('restaura fondo y showcase sin formulario apagado ni precios', () => {
  const home = load('index.html');
  assert.match(home, /<div class="oca-solar" aria-hidden="true"><canvas class="oca-glyph-fireball">/);
  for (const asset of ['sophie-oca-fireball-v2.js', 'sophie-oca-rain-v1.css', 'CODEX-oca-aria-v1.css', 'sophie-monochrome-v1.css', 'sophie-eleven-v1.css', 'aria-showcase/showcase.css', 'aria-showcase/presence.js', 'sophie-ouija-mvp-v01.webp']) assert.ok(home.includes(asset), asset);
  assert.match(home, /id="aria-showcase"/);
  assert.doesNotMatch(home, /<form\b|#budget-contact|contact\.(?:css|js)|package-offers|<style\b|\bstyle=/i);
  assert.match(home, /script-src 'self'/);
  assert.match(home, /style-src 'self'/);
  assert.doesNotMatch(home, /unsafe-(?:inline|eval)/);
});

test('el pie recupera los tres destinos sin competir con los servicios', () => {
  const footer = load('index.html').match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
  assert.ok(footer);
  assert.match(footer, /<nav aria-label="Explorar Servicios de Oca">/);
  assert.deepEqual([...footer.matchAll(/href="([^"]+)"/g)].map(m => m[1]), [
    'eleven/', 'https://aria.serviciosdeoca.com/', 'observatory/demo/',
  ]);
});

test('el fondo limita trabajo en móvil y permite congelar ambos lienzos', () => {
  const home = load('index.html');
  const vortex = load('assets/sophie-oca-fireball-v2.js');
  const presence = load('assets/aria-showcase/presence.js');
  assert.match(home, /<button class="oca-motion"[^>]*aria-pressed="false"/);
  assert.match(vortex, /compact\.matches \? 300 : particles\.length/);
  assert.match(vortex, /1000 \/ \(compact\.matches \? 30 : 60\)/);
  for (const script of [vortex, presence]) {
    assert.match(script, /prefers-reduced-motion: reduce/);
    assert.match(script, /oca-motion-change/);
  }
});

test('rutas locales válidas, y recursos del sitio existentes', () => {
  for (const file of ['index.html', ...routes.map(r => `servicios/${r}/index.html`)]) {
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