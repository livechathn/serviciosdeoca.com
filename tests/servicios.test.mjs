import { readFileSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const docs = new URL('../docs/', import.meta.url).pathname;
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

test('el pie no promociona páginas despublicadas ni el demo FRIDAY', () => {
  const footer = load('index.html').match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
  assert.ok(footer);
  assert.doesNotMatch(footer, /<a\b/);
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