// Xpaces: el núcleo no inventa APIs, no deja mandar a lo que no tiene control y la simulación es lo de arranque.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEVICES, buildCommand, liveGate, summarize, emptyXpace, placeDevice, removeDevice, setContent, parseXpace } from '../xpaces/core.mjs';

test('los cuatro aparatos pedidos están en el catálogo', () => {
  assert.deepEqual(DEVICES.map(d => d.id).sort(), ['eink-sy11-ab', 'fold8', 'taza']);
});

test('la tinta SY11-ab usa la cola real y valida el número de pieza', () => {
  const b = buildCommand('eink-sy11-ab', 'content', { n: 2154 });
  assert.equal(b.ok, true);
  assert.equal(b.request.url, 'https://api.admira.store/locations/cmd');
  assert.deepEqual(b.request.body, { id: 'eink-sy11-ab', screen: 'eink-sy11-ab', cmd: 'content-2154' });
  assert.equal(buildCommand('eink-sy11-ab', 'content', {}).ok, false);
  assert.equal(buildCommand('eink-sy11-ab', 'follow').request.body.cmd, 'follow');
  assert.equal(buildCommand('eink-sy11-ab', 'rm -rf').ok, false);
});

test('la taza solo cambia de proyecto por store-binding', () => {
  const b = buildCommand('taza', 'starbucks-queue');
  assert.equal(b.request.url, 'https://playertaza.csilvasantin.workers.dev/api/store-binding');
  assert.deepEqual(b.request.body, { storeId: 'starbucks-queue', screen: '' });
  assert.equal(buildCommand('taza', 'refresh').ok, false);
});

test('Fold 8: órdenes en vivo autorizadas por Carlos (13-dic-2026), siempre con confirmación en la interfaz', () => {
  assert.equal(buildCommand('fold8', 'tag', { tag: '#1985' }).request.body.cmd, 'tag-1985');
  assert.equal(buildCommand('fold8', 'tag', { tag: 'a b' }).ok, false);
  assert.equal(liveGate('fold8').allowed, true);
  assert.equal(buildCommand('fold8', 'standby').request.body.screen, 'samsung-galaxy-fold-8-mupi');
  assert.equal(liveGate('eink-sy11-ab').allowed, true);
});

test('el cargador con tinta ES la SY11-ab: un solo aparato, sin pendiente de alta', () => {
  assert.equal(DEVICES.some(d => d.id === 'cargador-tinta'), false);
  const d = DEVICES.find(x => x.id === 'eink-sy11-ab');
  assert.match(d.name, /Cargador con tinta/);
  assert.equal(d.live, 'yes');
  assert.equal(parseXpace({ v: 1, location: { id: 'a', name: 'a' }, devices: [{ id: 'cargador-tinta', x: 0.4, y: 0.4 }] }).devices[0].id, 'eink-sy11-ab');
});

test('resumen del estado: latido viejo, error de salud y nunca visto', () => {
  const now = 1_800_000_000_000;
  assert.equal(summarize('fold8', { now: { lastSeen: null } }, now).level, 'off');
  assert.equal(summarize('eink-sy11-ab', { now: { lastSeen: now - 60_000, health: { ok: false, error: 'x' }, item: { title: 'T' } } }, now).level, 'warn');
  assert.equal(summarize('eink-sy11-ab', { now: { lastSeen: now - 60_000, item: { title: 'T' } } }, now).showing, 'T');
  assert.match(summarize('eink-sy11-ab', { _err_now: 'Failed to fetch' }, now).line, /no se pudo leer/);
});

test('modelo del Xpace: poner, mover, asignar, quitar e ida y vuelta en JSON', () => {
  let x = emptyXpace();
  x = placeDevice(x, 'taza', { x: 2, y: -1 });
  assert.deepEqual([x.devices[0].x, x.devices[0].y], [0.95, 0.05]);
  x = placeDevice(x, 'nope');
  assert.equal(x.devices.length, 1);
  x = setContent(x, 'taza', { value: 'yarigai', label: 'Yarigai' });
  x = placeDevice(x, 'taza', { x: 0.5, y: 0.5 });
  assert.equal(x.devices[0].content.value, 'yarigai');
  const y = parseXpace(JSON.stringify(x));
  assert.equal(y.devices[0].content.value, 'yarigai');
  assert.equal(removeDevice(y, 'taza').devices.length, 0);
  assert.throws(() => parseXpace('{}'));
});

test('la página arranca en simulación y sigue el layout de Carlos', () => {
  const html = readFileSync(new URL('../xpaces/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../xpaces/app.mjs', import.meta.url), 'utf8');
  assert.match(html, /id="modo" class="modo sim"/);
  assert.match(app, /let live = false;/);
  const order = ['class="menu"', 'class="adv"', 'class="stage"', 'class="opts"', 'class="cli"'].map(s => html.indexOf(s));
  assert.ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])));
  assert.doesNotMatch(html + app, /pixeria|fal\.ai/i);
});
