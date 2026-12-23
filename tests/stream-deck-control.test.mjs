// Control del gemelo del Stream Deck XL (encargo #8378, 23-dic-2026): ver y pulsar pasa por el pase de admira.store y
// su cola; ya no existe el panel local del 01. AdmiraDesk sigue reutilizando el modelo 3D por su ventana autenticada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../digital-twins/stream-deck/index.html', import.meta.url), 'utf8');

test('un único canal de red, con pase: todo fetch va por api() hacia admira.store/objeto/stream-deck/api', () => {
  assert.doesNotMatch(html, /lanzadera\/|api\/pulsar|control\/admiradesk\/api/);
  const fetches = [...html.matchAll(/\bfetch\(/g)];
  assert.equal(fetches.length, 1, 'solo el helper api() llama a fetch');
  assert.match(html, /function api\(url,init=\{\}\)\{\s*return fetch\(url,\{\.\.\.init,cache:'no-store',headers:\{\.\.\.\(init\.headers\|\|\{\}\),Authorization:'Bearer '\+pase\}\}\);/);
  for (const m of html.matchAll(/\bapi\(([^,)]+)/g)) {
    if (m[1] === 'url') continue;
    assert.match(m[1], /^(ESTADO_URL|LIVE_URL|CMD_URL)/, m[1]);
  }
  assert.match(html, /const ESTADO_URL=C\.API\+'\/estado', LIVE_URL=C\.API\+'\/face\.png', CMD_URL=C\.API\+'\/cmd';/);
});

test('sin panel local ni MessagePort del 01', () => {
  assert.doesNotMatch(html, /MANDO_LOCAL|puertoXL|pedirXL|conectarXL|admira-stream-deck-control/);
});

test('AdmiraDesk reutiliza el modelo 3D y el control pasa por su ventana autenticada', () => {
  assert.match(html, /href="https:\/\/www\.admira\.store\/control\/admiradesk\/\?vista=3d"/);
  assert.match(html, /parent!==window && new URLSearchParams\(location.search\)/);
  assert.match(html, /origin!==ORIGEN_ADMIRA\|\|source!==parent/);
  assert.match(html, /parent.postMessage\(\{type:'admiradesk:press',pos,huella:caraAdmira\},ORIGEN_ADMIRA\)/);
  assert.match(html, /if\(!admiraIntegrado\)\{arrancar\(\);return;\}/);
});
