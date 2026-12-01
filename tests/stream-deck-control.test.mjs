// La vista pública consulta el espejo. El control exige autorizar el panel local.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../digital-twins/stream-deck/index.html', import.meta.url), 'utf8');

test('el gemelo conserva la consulta pública y limita el control al panel local autorizado', () => {
  assert.doesNotMatch(html, /lanzadera\/|api\/pulsar|control\/admiradesk\/api/);
  for (const m of html.matchAll(/fetch\(([^,)]+)/g)) assert.match(m[1], /LIVE_URL|ESTADO_URL/);
  assert.match(html, /e.origin!==MANDO_LOCAL\|\|e.source!==ventanaXL/);
  // Desde #191/#192 la página visible (perfil o sala Terminator) decide qué teclas se pueden pulsar, y la pulsación
  // lleva la revisión del mando para que una doble pulsación no se cuele.
  assert.match(html, /visible\.habilitadas\.includes\(pos\)/);
  assert.match(html, /pedirXL\(sala\?'terminator':'pulsar',\{\s*pos,revision:sala\?\.revision\|\|visible\.revision,revisionMando:visible\.terminator\?\.revision\s*\}\)/);
});

test('AdmiraDesk reutiliza el modelo 3D y el control pasa por su ventana autenticada', () => {
  assert.match(html, /href="https:\/\/www\.admira\.store\/control\/admiradesk\/\?vista=3d"/);
  assert.match(html, /parent!==window && new URLSearchParams\(location.search\)/);
  assert.match(html, /origin!==ORIGEN_ADMIRA\|\|source!==parent/);
  assert.match(html, /parent.postMessage\(\{type:'admiradesk:press',pos,huella:caraAdmira\},ORIGEN_ADMIRA\)/);
  assert.match(html, /if\(!admiraIntegrado\)\{vivo\(\);return;\}/);
});
