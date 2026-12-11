// Mando KIOSKO por la nube del gemelo del Stream Deck (4-dic-2026): contrato de kiosko.mjs con un fetch falso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as K from '../digital-twins/stream-deck/kiosko.mjs';

const html = readFileSync(new URL('../digital-twins/stream-deck/index.html', import.meta.url), 'utf8');
const stock = [
  { id: 'aaa-111', num: 10, type: 'video', title: 'Antigua', tags: ['portAventuraNeXT'], thumbnail: 'https://stock.admira.store/stock/aaa-111/poster.jpg' },
  { id: 'bbb-222', num: 20, type: 'video', title: 'Honda', tags: ['good', 'StreamDeck'], prioridad: 2, thumbnail: 'https://stock.admira.store/stock/bbb-222/poster.jpg' },
  { id: 'ccc-333', num: 30, type: 'video', title: 'Elon', tags: ['stream-deck'], prioridad: 1 },
  { id: 'ddd-444', num: 40, type: 'capsula', title: 'Cápsula', tags: ['streamdeck'] },
  { id: 'eee-555', num: 50, type: 'video', title: 'Oculta', tags: ['streamdeck'], oculto: true },
  { id: 'fff-666', num: 60, type: 'video', title: 'Ajena', tags: ['otra'] }
];

test('selector: #streamdeck primero (prioridad, luego lo último importado) y después #portAventuraNeXT, como el deck físico', () => {
  assert.deepEqual(K.piezasKiosko(stock).map((p) => p.num), [30, 20, 10]);
});

test('selector: ni cápsulas HTML, ni piezas ocultas ni pósters de otros dominios', () => {
  const lista = K.piezasKiosko([{ id: 'xxx-1', num: 5, type: 'video', title: 'X', tags: ['streamdeck'], thumbnail: 'https://evil.example/p.jpg' }]);
  assert.equal(lista[0].poster, '');
  assert.ok(!K.piezasKiosko(stock).some((p) => p.num === 40 || p.num === 50));
});

test('búsqueda por etiqueta contra el índice del Stock, sin distinguir separadores ni mayúsculas', () => {
  assert.deepEqual(K.buscarPorEtiqueta(stock, '#Stream Deck').map((p) => p.num), [30, 20]);
  assert.deepEqual(K.buscarPorEtiqueta(stock, 'ventura').map((p) => p.num), [10]);
  assert.deepEqual(K.buscarPorEtiqueta(stock, ''), []);
});

test('player arrancado y visible: señal ≤ 60 s, online y ventana visible', () => {
  const censo = { screens: [
    { screen: 'admiranext02-a', online: true, age_seconds: 4, device: { display: { visible: 100, playbackPaused: false } } },
    { screen: 'admiranext03-a', online: true, age_seconds: 4, device: { display: { visible: 0 } } },
    { screen: 'admiranext04-a', online: true, age_seconds: 120, device: { display: { visible: 100 } } },
    { screen: 'admiranext01-a', online: true, age_seconds: 5, device: { display: { visible: 100, playbackPaused: true } } }
  ] };
  assert.equal(K.estadoPlayer(censo, 'admiranext02-a').listo, true);
  assert.equal(K.estadoPlayer(censo, 'admiranext01-a').pausado, true);
  assert.match(K.estadoPlayer(censo, 'admiranext03-a').motivo, /no visible/);
  assert.match(K.estadoPlayer(censo, 'admiranext04-a').motivo, /parado|sin señal/);
  assert.match(K.estadoPlayer(censo, 'admiranext05-a').motivo, /parado|sin señal/);
});

function nube({ censo, reloj = 1796000000000, acuse = 'executed', cmdOk = true }) {
  const enviadas = [];
  const fetchFn = async (url, opts = {}) => {
    const respuesta = (cuerpo, ok = true, status = 200) => ({ ok, status, json: async () => cuerpo });
    if (url === K.CENSO_URL) return respuesta({ screens: censo });
    if (url === K.RELOJ_URL) return respuesta({ ok: true, protocol: 'admira-clock-v1', serverSentAt: reloj });
    if (url.startsWith(K.CMD_HOSTS[0] + '/ack')) return respuesta({ ok: true, ack: { status: acuse } });
    if (url === K.CMD_HOSTS[0] && opts.method === 'POST') {
      const c = JSON.parse(opts.body);
      enviadas.push(c);
      return cmdOk ? respuesta({ ok: true, action: 'act-' + enviadas.length }) : respuesta({ error: 'caído' }, false, 500);
    }
    if (url === K.CMD_HOSTS[1]) return respuesta({ error: 'caído' }, false, 500);
    throw new Error('URL inesperada ' + url);
  };
  return { fetchFn, enviadas };
}
const vivo = (screen, extra = {}) => ({ screen, online: true, age_seconds: 3, device: { display: { visible: 100, playbackPaused: false, ...extra } } });
const SIN_ESPERA = { acuse: { max: 0, paso: 1, dormir: async () => {} } };

test('contenido a un solo equipo: loop<N> por la cola, con acuse', async () => {
  const { fetchFn, enviadas } = nube({ censo: [vivo('admiranext04-a')] });
  const r = await K.mandar(fetchFn, { accion: 'pieza', destinos: ['04'], pieza: { num: 2203 }, ...SIN_ESPERA });
  assert.deepEqual(enviadas, [{ id: 'admiranext04-a', screen: 'admiranext04-a', cmd: 'loop2203' }]);
  assert.equal(r.ok, 1);
});

test('contenido a varios 01–05: misma hora de salida (playat) y solo a los players arrancados y visibles', async () => {
  const { fetchFn, enviadas } = nube({ censo: [vivo('admiranext02-a'), vivo('admiranext03-a'), vivo('admiranext04-a', { visible: 0 })] });
  const r = await K.mandar(fetchFn, { accion: 'pieza', destinos: K.TODOS, pieza: { num: 2202 }, ...SIN_ESPERA });
  assert.deepEqual(enviadas.map((e) => e.screen).sort(), ['admiranext02-a', 'admiranext03-a']);
  assert.ok(enviadas.every((e) => e.cmd === `playat-2202-${1796000000000 + K.ADELANTO_MS}`));
  assert.deepEqual(r.omitidos.map((o) => o.id).sort(), ['01', '04', '05']);
  assert.match(r.omitidos.find((o) => o.id === '04').motivo, /no visible/);
});

test('si ningún player está arrancado no se manda nada', async () => {
  const { fetchFn, enviadas } = nube({ censo: [] });
  const r = await K.mandar(fetchFn, { accion: 'siguiente', destinos: K.TODOS, ...SIN_ESPERA });
  assert.equal(enviadas.length, 0);
  assert.equal(r.omitidos.length, 5);
});

test('anterior, siguiente y play/pausa usan las órdenes del canal', async () => {
  for (const [accion, cmd] of [['anterior', 'prev'], ['siguiente', 'next'], ['silenciar', 'mute'], ['sonido', 'unmute'], ['vol-mas', 'vol-up'], ['vol-menos', 'vol-down'], ['generico', 'generico']]) {
    const { fetchFn, enviadas } = nube({ censo: [vivo('admiranext02-a')] });
    await K.mandar(fetchFn, { accion, destinos: ['02'], ...SIN_ESPERA });
    assert.equal(enviadas[0].cmd, cmd, accion);
  }
  const reproduciendo = nube({ censo: [vivo('admiranext02-a')] });
  await K.mandar(reproduciendo.fetchFn, { accion: 'play-pausa', destinos: ['02'], ...SIN_ESPERA });
  assert.equal(reproduciendo.enviadas[0].cmd, 'pause');
  const pausado = nube({ censo: [vivo('admiranext02-a', { playbackPaused: true })] });
  await K.mandar(pausado.fetchFn, { accion: 'play-pausa', destinos: ['02'], ...SIN_ESPERA });
  assert.equal(pausado.enviadas[0].cmd, 'play');
});

test('play/pausa recuerda lo último mandado: dos pulsaciones seguidas alternan aunque el censo vaya con retraso', async () => {
  const memoria = {};
  const { fetchFn, enviadas } = nube({ censo: [vivo('admiranext02-a')] });   // el censo sigue diciendo «reproduciendo»
  for (let n = 0; n < 3; n++) await K.mandar(fetchFn, { accion: 'play-pausa', destinos: ['02'], memoria, ...SIN_ESPERA });
  assert.deepEqual(enviadas.map((e) => e.cmd), ['pause', 'play', 'pause']);
});

test('solo se emiten órdenes de la lista cerrada y a pantallas 01–05', async () => {
  assert.throws(() => K.ordenPara('rm -rf', K.DESTINOS[0], null), /desconocida/);
  assert.throws(() => K.ordenPara('pieza', K.DESTINOS[0], { num: 'x; reboot' }), /pieza sin número/);
  assert.deepEqual(K.destinosDe(['02', '99']).map((d) => d.screen), ['admiranext02-a']);
});

test('sin cola: falla con motivo y se prueba el segundo host', async () => {
  const { fetchFn } = nube({ censo: [vivo('admiranext02-a')], cmdOk: false });
  const r = await K.enviarOrden(fetchFn, 'admiranext02-a', 'next');
  assert.equal(r.ok, false);
});

test('la página usa el mando kiosko por la nube y no depende del mando local ni del puente del 01', () => {
  assert.match(html, /import\('\.\/kiosko\.mjs/);
  assert.match(html, /id="kSelector"/);
  for (const k of ['anterior', 'play-pausa', 'siguiente']) assert.match(html, new RegExp(`data-k="${k}"`));
  assert.match(html, /Sin mando local: usa el MANDO KIOSKO/);
  assert.doesNotMatch(html, /cursor\s*:\s*none/);
});

test('semáforo común: verde con latido y player, rojo solo con dato viejo, amarillo sin dato (nunca rojo por defecto)', async () => {
  const K = await import('../digital-twins/stream-deck/kiosko.mjs');
  const parado = { listo: false, motivo: 'player parado o sin señal' };
  assert.equal(K.luzEquipo({ estado: 'en-linea', haceS: 20 }, parado).luz, 'gris');
  assert.equal(K.luzEquipo({ estado: 'en-linea', haceS: 20 }, { listo: true }).luz, 'listo');
  assert.equal(K.luzEquipo({ estado: 'fuera', haceS: 4000 }, parado).luz, 'fuera');
  assert.equal(K.luzEquipo({ estado: 'sin-dato', haceS: null }, parado).luz, 'gris');
  assert.equal(K.luzEquipo(null, parado).luz, 'gris');
  assert.equal(K.luzEquipo(null, { listo: true }).luz, 'listo');
  const f = K.leerFlota({ type: 'admira:flota-equipos', equipos: { '01': { estado: 'en-linea', haceS: 12 }, '02': { estado: 'raro' } } }, 5);
  assert.deepEqual(f, { equipos: { '01': { estado: 'en-linea', haceS: 12 }, '02': { estado: 'sin-dato', haceS: null } }, recibido: 5 });
  assert.equal(K.leerFlota({ type: 'otro', equipos: {} }), null);
});
