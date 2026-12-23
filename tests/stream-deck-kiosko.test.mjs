// El antiguo «MANDO KIOSKO · NUBE» (lista fija de órdenes de player hacia la cola pública api.admira.store/locations/cmd)
// se sustituye (encargo #8378, 23-dic-2026) por la retícula TECLAS EN LA NUBE: las 32 teclas reales del deck (8×4), con
// sus títulos y candados, que pulsan por la cola autenticada de admira.store como la cara 3D. Aquí se comprueba el cambio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const html = readFileSync(new URL('digital-twins/stream-deck/index.html', raiz), 'utf8');

test('sin mando kiosko: ni kiosko.mjs, ni su lista fija de órdenes, ni la cola pública sin sesión', () => {
  assert.equal(existsSync(new URL('digital-twins/stream-deck/kiosko.mjs', raiz)), false);
  assert.doesNotMatch(html, /kiosko\.mjs|cargarKiosko|id="kiosko"|MANDO KIOSKO/);
  assert.doesNotMatch(html, /locations\/cmd|api\.admira\.store/);
  for (const k of ['anterior', 'play-pausa', 'siguiente', 'generico']) assert.doesNotMatch(html, new RegExp(`data-k="${k}"`));
  assert.doesNotMatch(html, /Sin mando local: usa el MANDO KIOSKO/);
});

test('una retícula 8×4 que refleja el deck: 32 botones fila a fila con título, candado y la cara como fondo', () => {
  assert.match(html, /<section class="hud panel teclas tsinsesion" id="teclasPanel"/);
  assert.match(html, /<div class="tgrid" id="tgrid" role="group"/);
  assert.match(html, /\.tgrid\{display:grid;grid-template-columns:repeat\(8,minmax\(0,1fr\)\)/);
  assert.match(html, /for\(let fila=0;fila<ROWS;fila\+\+\)for\(let col=0;col<COLS;col\+\+\)\{/);
  assert.match(html, /b\.addEventListener\('click',\(\)=>pulsarTecla\(pos\)\)/);
  assert.match(html, /C\.rotuloTecla\(m,EN\)/);
  assert.match(html, /i\.textContent='🔒'/);
  assert.match(html, /b\.style\.backgroundImage=`url\("\$\{caraUrl\}"\)`/);
});

test('táctil: sin depender del hover y con objetivos grandes en móvil / Fold', () => {
  assert.match(html, /touch-action:manipulation/);
  assert.match(html, /@media\(max-width:800px\)\{\.teclas\{top:auto;bottom:8px;left:8px;right:8px;width:auto;min-width:0;max-height:48vh\}\.tgrid button\{aspect-ratio:auto;min-height:40px\}/);
  assert.match(html, /\.tbtn\{[^}]*min-height:44px/);
  assert.doesNotMatch(html, /cursor\s*:\s*none/);
});
