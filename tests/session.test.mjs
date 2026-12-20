import assert from 'node:assert/strict';
import { test } from 'node:test';
import session from '../docs/assets/observatory-v03/session.js';

const root = 'https://oca.test/';
const fallback = 'observatory/';
const safe = value => session.safeNext(value, root, fallback);

for (const path of ['LOGIN/', 'aria/', 'friday/install.sh', 'auth-guard.js', '%2F%2Fevil.com']) {
  test(`safeNext descarta ${path}`, () => {
    assert.equal(safe(path), `${root}${fallback}`);
  });
}

test('safeNext acepta Observatorio y sus subrutas', () => {
  for (const path of ['observatory/', 'observatory/demo/', 'observatory/demo-2', 'OBSERVATORY/demo/']) {
    assert.equal(safe(path), `${root}${path}`);
  }
  const scopedRoot = `${root}site/`;
  assert.equal(session.safeNext('observatory/demo/', scopedRoot, fallback), `${scopedRoot}observatory/demo/`);
  assert.equal(session.safeNext('/observatory/demo/', scopedRoot, fallback), `${scopedRoot}${fallback}`);
});

test('safeNext rechaza separadores, otros orígenes, credenciales, query y fragmento', () => {
  for (const value of [
    'observatory\\demo/', 'https://other.test/observatory/demo/',
    'https://example:example@oca.test/observatory/demo/',
    'observatory/demo/?vista=1', 'observatory/demo/#panel',
    'observatory/demo/?', 'observatory/demo/#',
  ]) {
    assert.equal(safe(value), `${root}${fallback}`, value);
  }
  assert.equal(safe(null), `${root}${fallback}`);
});
