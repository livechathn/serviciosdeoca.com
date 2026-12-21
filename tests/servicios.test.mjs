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
  assert.match(home, /¿Cuál es su presupuesto\? Conversemos\./);
  assert.match(home, /<form\b[^>]*data-contact-form/);
});

test('cada servicio es HTML en español y ofrece volver o contactar', () => {
  routes.forEach((route, i) => {
    const page = load(`servicios/${route}/index.html`);
    assert.match(page, /<html lang="es"/);
    assert.match(page, new RegExp(`>${brands[i]}<`));
    assert.match(page, /href="\.\.\/\.\.\/"/);
    assert.match(page, /href="\.\.\/\.\.\/\#budget-contact"/);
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

test('los datos de contacto no pasan a la URL sin JavaScript', () => {
  assert.match(load('index.html'), /<form\b(?=[^>]*\bdata-contact-form)(?=[^>]*\bmethod="post")[^>]*>/);
});

test('el pie recupera los tres destinos sin competir con los servicios', () => {
  const footer = load('index.html').match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
  assert.ok(footer);
  assert.match(footer, /<nav aria-label="Explorar Servicios de Oca">/);
  assert.deepEqual([...footer.matchAll(/href="([^"]+)"/g)].map(m => m[1]), [
    'eleven/', 'https://aria.serviciosdeoca.com/', 'observatory/demo/',
  ]);
});

test('rutas locales válidas, sin promocionar instalador ni usar imágenes aparte del emblema', () => {
  for (const file of ['index.html', ...routes.map(r => `servicios/${r}/index.html`)]) {
    const html = load(file);
    assert.doesNotMatch(html, /(?:href|src)="[^"]*(?:friday|aria)\//i);
    for (const [, value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (file === 'index.html' && value === 'https://aria.serviciosdeoca.com/') continue;
      const isRootIcon = /^\/(?:favicon\.ico|assets\/(?:favicon\.svg|favicon-32\.png|apple-touch-icon\.png))$/.test(value);
      if (isRootIcon) {
        assert.ok(statSync(join(docs, value.slice(1))).isFile(), value);
        continue;
      }
      assert.doesNotMatch(value, /^(?:\/|https?:)/);
      const [path, fragment] = value.split('#');
      const target = resolve(docs, dirname(file), path.split('?')[0] || '');
      const actual = path ? (statSync(target).isDirectory() ? join(target, 'index.html') : target) : join(docs, file);
      assert.ok(statSync(actual).isFile(), value);
      if (fragment) assert.match(readFileSync(actual, 'utf8'), new RegExp(`id="${fragment}"`));
    }
    for (const m of html.matchAll(/<img\b[^>]*src="([^"]+)"/gi)) assert.match(m[1], /assets\/favicon\.svg$/);
  }
});
