// Cola de pulsaciones del gemelo del Stream Deck XL (encargo #8378, 23-dic-2026): helpers puros de cola.mjs y
// comprobaciones estáticas de la página (login por ventanita, Bearer, /cmd, solo local, ES / EN, sin panel local).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../digital-twins/stream-deck/cola.mjs';

const html = readFileSync(new URL('../digital-twins/stream-deck/index.html', import.meta.url), 'utf8');
const AHORA = 1800000000000;

test('pase: válido solo con cadena y más de 30 s por delante', () => {
  assert.equal(C.paseValido({ pase: 'abc', exp: AHORA / 1000 + 60 }, AHORA), true);
  assert.equal(C.paseValido({ pase: 'abc', exp: AHORA / 1000 + 30 }, AHORA), false);
  assert.equal(C.paseValido({ pase: '', exp: AHORA / 1000 + 600 }, AHORA), false);
  assert.equal(C.paseValido(null, AHORA), false);
  const almacen = (v) => ({ getItem: (k) => (k === C.CLAVE_PASE ? v : null) });
  assert.deepEqual(C.leerPase(almacen(JSON.stringify({ pase: 'p', exp: AHORA / 1000 + 600 })), AHORA), { pase: 'p', exp: AHORA / 1000 + 600 });
  assert.equal(C.leerPase(almacen(JSON.stringify({ pase: 'p', exp: AHORA / 1000 })), AHORA), null);
  assert.equal(C.leerPase(almacen('{roto'), AHORA), null);
  assert.equal(C.CLAVE_PASE, 'admira.sd.pase');
});

test('mensaje de la ventanita: solo desde admira.store y con el tipo exacto', () => {
  const ok = { type: 'admira:streamdeck:pase', pase: 'p', exp: 99, email: 'x' };
  assert.deepEqual(C.leerMensajePase('https://www.admira.store', ok), { pase: 'p', exp: 99, email: 'x' });
  assert.deepEqual(C.leerMensajePase('https://admira.store', ok).pase, 'p');
  assert.equal(C.leerMensajePase('https://evil.example', ok), null);
  assert.equal(C.leerMensajePase('https://www.admira.store', { ...ok, type: 'otro' }), null);
  assert.deepEqual(C.leerMensajePase('https://www.admira.store', { type: 'admira:streamdeck:pase', error: 'read_only' }), { error: 'read_only' });
  assert.deepEqual(C.leerMensajePase('https://www.admira.store', { type: 'admira:streamdeck:pase', pase: 7 }), { error: 'pase_invalido' });
  assert.equal(C.urlEnlace('https://www.ainimation.studio'), 'https://www.admira.store/objeto/stream-deck/api/enlace?o=https%3A%2F%2Fwww.ainimation.studio');
});

test('solo local: manda «l» del puente; sin él se deduce del uuid', () => {
  assert.equal(C.soloLocal({ u: 'system.website', l: true }), true);
  assert.equal(C.soloLocal({ u: 'system.hotkey', l: false }), false);
  assert.equal(C.soloLocal({ u: 'system.hotkey' }), true);
  assert.equal(C.soloLocal({ u: 'system.hotkeyswitch' }), true);
  assert.equal(C.soloLocal({ u: 'system.open' }), true);
  assert.equal(C.soloLocal({ u: 'system.text' }), true);
  assert.equal(C.soloLocal({ u: 'com.elgato.streamdeck.system.open' }), true);
  assert.equal(C.soloLocal({ u: 'system.website' }), false);
  assert.equal(C.soloLocal({ u: 'profile.openchild' }), false);
  assert.equal(C.soloLocal(undefined), false);
});

test('posición: tecla 3D ↔ «col,fila» dentro de 8×4', () => {
  assert.equal(C.posDesdeTecla(3, 1), '3,1');
  assert.equal(C.posDesdeTecla(7, 3), '7,3');
  assert.equal(C.posDesdeTecla(8, 0), null);
  assert.equal(C.posDesdeTecla(0, 4), null);
  assert.equal(C.posDesdeTecla(-1, 0), null);
  assert.deepEqual(C.teclaDesdePos('3,1'), { col: 3, fila: 1 });
  assert.equal(C.teclaDesdePos('8,1'), null);
  assert.equal(C.teclaDesdePos('3,1;x'), null);
});

test('cuerpos de /cmd: pulsar con la página vista y confirmar; despertar sin tecla', () => {
  assert.deepEqual(C.cuerpoPulsar({ pageId: 'pg1' }, '3,1'), { pagina: 'pg1', col: 3, fila: 1, accion: 'pulsar', confirmar: false });
  assert.equal(C.cuerpoPulsar({ pageId: 'pg1' }, '2,0', true).confirmar, true);
  assert.equal(C.cuerpoPulsar(null, '3,1'), null);
  assert.equal(C.cuerpoPulsar({ pageId: 'pg1' }, '9,9'), null);
  assert.deepEqual(C.cuerpoDespertar({ pageId: 'pg1' }), { accion: 'despertar', confirmar: false, pagina: 'pg1' });
  assert.deepEqual(C.cuerpoDespertar(null), { accion: 'despertar', confirmar: false });
});

test('resultado de la cola: executed verde, failed rojo, blocked ámbar (solo_local), caducado o 12 s gris', () => {
  assert.deepEqual([C.siguienteEstado({ estado: 'pendiente' }, 600).fin, C.siguienteEstado({ estado: 'pendiente' }, 600).clase], [false, 'pend']);
  assert.equal(C.siguienteEstado({ estado: 'entregado' }, 1200).fin, false);
  assert.equal(C.siguienteEstado({ estado: 'executed' }, 1200).clase, 'ok');
  assert.equal(C.siguienteEstado({ estado: 'failed', detalle: 'x' }, 1200).clase, 'mal');
  const b = C.siguienteEstado({ estado: 'blocked', detalle: 'solo_local' }, 1200);
  assert.equal(b.clase, 'aviso');
  assert.match(b.es, /solo local/);
  assert.match(b.en, /local-only/);
  assert.equal(C.siguienteEstado({ estado: 'caducado' }, 1200).clase, 'gris');
  assert.equal(C.siguienteEstado(null, C.ESPERA_MS).clase, 'gris');
  assert.match(C.siguienteEstado(null, C.ESPERA_MS).es, /Sin respuesta/);
  assert.equal(C.SONDEO_MS, 600);
  assert.ok(C.ESTADO_MS <= 1500);
});

test('rótulo e idioma', () => {
  assert.equal(C.rotuloTecla({ t: ' Hola\nmundo ', u: 'system.website' }), 'Hola mundo');
  assert.equal(C.rotuloTecla({ t: '', e: 'Cenicienta' }), 'Cenicienta');
  assert.equal(C.rotuloTecla({ u: 'profile.openchild' }, true), 'Folder');
  assert.equal(C.rotuloTecla(undefined), '');
  assert.equal(C.idioma({ search: '?lang=en', navLang: 'es-ES' }), 'en');
  assert.equal(C.idioma({ navLang: 'es-ES' }), 'es');
  assert.equal(C.idioma({ navLang: 'fr-FR' }), 'en');
  assert.equal(C.idioma({ search: '?lang=en', storage: { getItem: (k) => (k === 'ainimation:language-choice' ? 'es' : null) } }), 'es');
  assert.equal(C.t('entrar'), 'Iniciar sesión para ver y pulsar el Stream Deck');
  assert.equal(C.t('entrar', true), 'Sign in to view and press the Stream Deck');
});

test('página: sin panel local del 01 (127.0.0.1 / 18742)', () => {
  assert.doesNotMatch(html, /127\.0\.0\.1/);
  assert.doesNotMatch(html, /18742/);
  assert.doesNotMatch(html, /Pulsar teclas desde este PC/);
});

test('página: login por la ventanita /objeto/stream-deck/api/enlace, solo desde admira.store', () => {
  assert.match(html, /import \* as C from "\.\/cola\.mjs/);
  const cola = readFileSync(new URL('../digital-twins/stream-deck/cola.mjs', import.meta.url), 'utf8');
  assert.match(cola, /'https:\/\/www\.admira\.store\/objeto\/stream-deck\/api'/);
  assert.match(cola, /API \+ '\/enlace\?o='/);
  assert.match(html, /window\.open\(C\.urlEnlace\(location\.origin\),'admira-sd-enlace','width=520,height=640'\)/);
  assert.match(html, /C\.leerMensajePase\(ev\.origin,ev\.data\)/);
  assert.match(html, /sessionStorage\.setItem\(C\.CLAVE_PASE/);
});

test('página: Bearer en estado, cara y cmd; POST a /cmd; 401 suelta el pase; sin pase no se sondea', () => {
  assert.match(html, /Authorization:'Bearer '\+pase/);
  assert.match(html, /api\(ESTADO_URL\+'\?t='\+Date\.now\(\)\)/);
  assert.match(html, /api\(LIVE_URL\+'\?t='\+Date\.now\(\),\{headers:h\}\)/);
  assert.match(html, /h\['If-None-Match'\]=liveEtag/);
  assert.match(html, /api\(CMD_URL,\{method:'POST',headers:\{'Content-Type':'application\/json'\},body:JSON\.stringify\(cuerpo\)\}\)/);
  assert.match(html, /api\(CMD_URL\+'\/'\+encodeURIComponent\(j\.id\)\)/);
  assert.match(html, /r\.status===401\)\{soltarPase/);
  assert.match(html, /if\(!paseVigente\(\)\)return;\s*const yo=\+\+sondeo;/);
  assert.match(html, /setTimeout\(\(\)=>vivo\(yo\),C\.ESTADO_MS\)/);
});

test('página: solo local con candado y confirm(); confirmar:true solo si se acepta; blocked y despertar', () => {
  assert.match(html, /if\(C\.soloLocal\(m\)\)\{\s*if\(!confirm\(C\.t\('confirmarLocal',EN\)\)\)return;\s*confirmar=true;/);
  assert.match(html, /C\.cuerpoPulsar\(ultimoEstado,pos,confirmar\)/);
  assert.match(html, /k\.userData\.lock\.visible=C\.soloLocal/);
  assert.match(html, /C\.siguienteEstado\(orden,Date\.now\(\)-t0\)/);
  assert.match(html, /C\.cuerpoDespertar\(ultimoEstado\)/);
  assert.match(html, /id="despertarSD"/);
  const cola = readFileSync(new URL('../digital-twins/stream-deck/cola.mjs', import.meta.url), 'utf8');
  assert.match(cola, /'blocked'/);
  assert.match(cola, /solo_local/);
  assert.match(cola, /Esta tecla solo funciona en el PC del 01 \(Windows\)\. ¿Ejecutarla igualmente en remoto\?/);
});

test('página: botón de sesión en ES y EN, y la cara 3D pulsa por la misma ruta', () => {
  assert.match(html, /id="entrarSD" data-en="Sign in to view and press the Stream Deck">Iniciar sesión para ver y pulsar el Stream Deck</);
  assert.match(html, /if\(k\)pulsarTecla\(C\.posDesdeTecla\(k\.userData\.col,k\.userData\.row\)\)/);
});
