// Player único (assets/admira-player.mjs): un solo reproductor para lo que se publica
// desde Admira Director y un solo blindaje de quiosco para todos los reproductores.
// Los casos de navegador corren en Chrome sin ventana y se saltan si no hay navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PLAYER_JS, KIOSK_JS, EXT_JS, PLAYER_VERSION, playerDocument, withKiosk} from '../assets/admira-player.mjs';
import {playerHtml, template, validate} from '../assets/interactive-project.mjs';
import {playbackPiece, CREATOR_CSP, DEMO_NOTICE} from '../assets/interactive-player.mjs';
import {XPL_RUNTIME_JS, ADMINGO_JS} from '../assets/admira-runtime.mjs';
import {cafeteriaCatalog} from '../assets/interactive-cafeteria.mjs';
import {renderRuntimeModule} from '../scripts/build-player-runtime.mjs';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const runtime = read('assets/xpl-runtime.js');

test('los tres scripts del player son ES5 válido y autocontenido', () => {
  for (const [name, code] of Object.entries({PLAYER_JS, KIOSK_JS, EXT_JS})) {
    assert.doesNotThrow(() => new Function(code), name);
    assert.doesNotMatch(code, /=>|\bclass\b|\blet\b|\bconst\b|`/, `${name}: sin sintaxis moderna, los players de tienda no siempre la tienen`);
    assert.doesNotMatch(code, /ainimation\.studio|https?:\/\//, `${name}: no pide nada fuera de la pieza`);
  }
  assert.equal(PLAYER_VERSION, 'player-2');
  assert.ok(PLAYER_JS.includes(`version: "${PLAYER_VERSION}"`), 'la salud informa de la misma versión');
});

test('el publicador ya no lleva su propio reproductor: usa el player único', () => {
  const publish = read('assets/publish-xperiencia.js');
  assert.doesNotMatch(publish, /String\.raw`/, 'ningún reproductor embebido en el publicador');
  assert.match(publish, /import\("\.\/admira-player\.mjs\?v=player-2"\)/);
  assert.match(publish, /player\.playerDocument\(/);
  assert.match(publish, /idleReset: limitaReposo\(plan\.idleReset\)/);
  assert.match(publish, /\.\.\.\(plan\.kiosk === true \? \{ kiosk: true \} : \{\}\)/, 'sin la casilla no viaja un false que apague el modo táctil');
  assert.match(publish, /name="reposo"/);
  assert.match(publish, /name="quiosco"/);
});

test('playerDocument: blindaje antes que el player y nada que rompa el HTML', () => {
  const sep = String.fromCharCode(0x2028);
  const html = playerDocument({title: 'Menú <b> & "co"', runtime: 'var r = "</script>";', planJson: JSON.stringify({t: '</script>' + sep}), rulesJson: '[]'});
  assert.match(html, /<title>Menú &lt;b&gt; &amp; &quot;co&quot;<\/title>/);
  assert.ok(!html.includes(sep), 'separadores de línea escapados');
  assert.equal((html.match(/<\/script>/g) || []).length, 5, 'solo cierran los cinco scripts del documento');
  assert.ok(html.indexOf('ADMIRA_KIOSK') < html.indexOf('window.XPERIENCIA'), 'el blindaje arranca antes que el player');
  assert.match(html, /generator" content="AInimation Studio · Admira Director player-2"/);
  assert.doesNotMatch(html, /Content-Security-Policy/, 'sin csp, sin política: lo publicado por el Studio carga su media');
});

test('los motores del player viajan como texto y la copia del repo está al día', () => {
  assert.equal(read('assets/admira-runtime.mjs'), renderRuntimeModule(), 'ejecuta npm run build:runtime y commitéalo');
  assert.equal(XPL_RUNTIME_JS, runtime);
  assert.equal(ADMINGO_JS, read('assets/admingo.js'));
  assert.match(read('package.json'), /"stamp": "node scripts\/build-player-runtime\.mjs && /, 'el sello y la publicación en Pages lo regeneran');
  const preview = read('cloud-library/build-preview.mjs');
  assert.match(preview, /buildRuntime\(\)/, 'y el Worker de entregas antes de copiar');
  for (const name of ['admira-player.mjs', 'admira-runtime.mjs', 'interactive-player.mjs', 'interactive-plan.mjs']) assert.ok(preview.includes(`'${name}'`), name);
  assert.match(read('assets/interactive-player.mjs'), /from '\.\/admira-runtime\.mjs';/, 'sin ?v=: el service worker no congela un motor viejo');
});

test('el Creador de interactivos se reproduce con el player único, bajo su CSP', () => {
  const project = template();
  const html = playerHtml(project);
  assert.ok(html.includes(`Content-Security-Policy" content="${CREATOR_CSP}"`));
  assert.match(html, /generator" content="AInimation Studio · Admira Director player-2"/);
  for (const [name, code] of Object.entries({KIOSK_JS, PLAYER_JS, EXT_JS, XPL_RUNTIME_JS, ADMINGO_JS}))
    assert.ok(html.includes(code.trim().slice(0, 120)), `${name}: viaja dentro, el mismo y no una copia`);
  assert.equal((html.match(/<script\b/g) || []).length, 5, 'plan, reglas, blindaje, motores y player');
  assert.ok(html.indexOf('ADMIRA_KIOSK') < html.indexOf('window.XPERIENCIA'), 'el blindaje arranca antes que el player');
  assert.doesNotMatch(html, /src="https?:|fetch\(|sendBeacon|XMLHttpRequest/, 'nada sale de la pieza');
  const {piece, rules} = playbackPiece(project);
  assert.equal(piece.idleReset, project.resetSeconds, 'el reinicio del Creador es el volver al inicio del player');
  assert.ok(!('interactiveSource' in piece), 'la pieza no lleva el proyecto entero dentro');
  assert.match(piece.scripts.movie, /ir a marca "S1"/);
  const start = project.scenes.find((s) => s.id === project.start);
  const jump = rules.find((r) => r.when.conds[0].fact === 'click' && r.name === start.buttons[0].label);
  assert.deepEqual(jump.do.map((a) => a.id), ['goToMarker', 'stop']);
  assert.ok(piece.stageItems.filter((i) => i.id.endsWith('-background')).every((i) => i.type === 'rect-fill'), 'el fondo va debajo de la imagen');
  // La cafetería conserva su aplicación: el blindaje entra en su único script.
  const cafe = playerHtml({...project, presentation: 'cafeteria', cafeteria: cafeteriaCatalog()});
  assert.equal((cafe.match(/<script>/g) || []).length, 1);
  assert.match(cafe, /<script>try\{\n\(function \(\) \{\n  "use strict";\n  if \(window\.ADMIRA_KIOSK\)/, 'y va primero, protegido con try/catch');
  assert.match(withKiosk('<html></html>', {kiosk: true}), /XP_KIOSK_CONFIG=\{"kiosk":true\};/);
});

// Una foto apaisada con dos rectángulos de color en posiciones conocidas (en % de la foto).
async function photo(browser) {
  const page = await browser.newPage();
  const src = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 500;
    const g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, 800, 500);
    g.fillStyle = '#e22'; g.fillRect(96, 110, 128, 115); g.fillStyle = '#22e'; g.fillRect(560, 350, 160, 100);
    return c.toDataURL('image/png');
  });
  await page.close();
  return src;
}
function hotspotProject(image) {
  return validate({...template(), presentation: 'hotspots', start: 'a', scenes: [
    {id: 'a', title: 'Elige una categoría', body: '', image, buttons: [], hotspots: [
      {label: 'Rojo', target: 'b', x: 12, y: 22, w: 16, h: 23}, {label: 'Azul', target: 'b', x: 70, y: 70, w: 20, h: 20}]},
    {id: 'b', title: 'Segunda', body: 'Texto de apoyo', image, buttons: [], hotspots: [{label: 'Volver', target: 'a', x: 70, y: 70, w: 20, h: 20}]},
  ]});
}

/* ------------------------------------------------------------------ navegador */
const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
function piece(extra = {}) {
  const plan = {
    title: 'Prueba player', fps: 24, totalFrames: 120, durationSeconds: 30,
    stage: {w: 1920, h: 1080},
    markers: [{id: 'a', frame: 1, label: 'Inicio'}, {id: 'b', frame: 60, label: 'Carta'}],
    cast: [{name: 'Fondo', mediaType: 'image', src: TINY_PNG, startFrame: 1, durationFrames: 120, stageX: 10, stageY: 20, stageW: 30, stageH: 40}],
    stageItems: [
      {id: 'fade', type: 'rect-fill', spriteName: 'fade', x: 0, y: 0, w: 10, h: 10, startFrame: 1, durationFrames: 120,
        keyframes: [{frame: 1, x: 0, y: 0, w: 10, h: 10, opacity: 0, rotation: 0, easing: 'ease-in'}, {frame: 11, x: 40, y: 0, w: 10, h: 10, opacity: 1, rotation: 80}]},
      {id: 'go', type: 'rect-fill', spriteName: 'go', interactive: true, x: 50, y: 50, w: 20, h: 20, startFrame: 1, durationFrames: 120},
      {id: 'msg', type: 'text', spriteName: 'msg', text: 'Hola', x: 5, y: 80, w: 50, h: 10, startFrame: 1, durationFrames: 120},
    ],
    ...extra.plan,
  };
  const rules = extra.rules || [
    // Bucle de atracción: se queda quieta al arrancar hasta que alguien toca.
    {id: 'hold', enabled: true, when: {join: 'and', conds: [{fact: 'frame', op: '<', value: 50}]}, do: [{id: 'stop'}]},
    {id: 'tap-go', enabled: true, when: {join: 'and', conds: [{fact: 'click', value: 'go'}]}, do: [{id: 'goToMarker', value: 'Carta'}, {id: 'stop'}]},
  ];
  return playerDocument({title: plan.title, runtime: runtime + (extra.runtime || ''), planJson: JSON.stringify(plan), rulesJson: JSON.stringify(rules)});
}

async function browserOr(t) {
  let chromium; try { ({chromium} = await import('playwright')); } catch { t.skip('sin playwright'); return null; }
  const exe = ['/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
  try { return await chromium.launch(exe ? {executablePath: exe} : {}); } catch { t.skip('sin navegador'); return null; }
}
// Sirve el HTML desde una URL real: hace falta location.search (?kiosk=, ?reposo=) y sessionStorage.
async function open(browser, html, {query = '', touch = false, init} = {}) {
  const ctx = await browser.newContext({viewport: {width: 1280, height: 720}, hasTouch: touch, isMobile: false});
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('http://player.test/**', (route) => route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: html}));
  await page.goto('http://player.test/pieza/' + query);
  await page.waitForFunction(() => window.XPERIENCIA || window.ADMIRA_KIOSK);
  return {ctx, page, errors};
}

test('interpolación igual que el Studio: curva, opacidad, rotación y miembros sin keyframes', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    const {page, errors} = await open(browser, piece());
    const at6 = await page.evaluate(() => {
      window.XPERIENCIA.goToFrame(6);
      const fade = document.querySelectorAll('#stage .xp-item')[0];
      const img = document.querySelector('#stage img');
      return {left: fade.style.left, opacity: fade.style.opacity, transform: fade.style.transform,
        img: [img.style.left, img.style.top, img.style.width, img.style.height]};
    });
    // ease-in a mitad de tramo: t=0.5 → 0.25
    assert.equal(at6.left, '10%');
    assert.equal(at6.opacity, '0.25');
    assert.equal(at6.transform, 'rotate(20deg)');
    assert.deepEqual(at6.img, ['10%', '20%', '30%', '40%'], 'el Cast sin keyframes está donde se colocó (stageX/Y/W/H)');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('vuelve al inicio tras ?reposo= sin tocar, y solo si alguien tocó', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    const {page, errors} = await open(browser, piece(), {query: '?reposo=5', touch: true});
    assert.equal(await page.evaluate(() => window.XPERIENCIA.idleReset), 5);
    await page.waitForTimeout(400);
    assert.ok(await page.evaluate(() => window.XPERIENCIA.frame()) <= 2, 'quieta en el arranque');
    const box = await page.locator('[data-sprite="go"]').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => window.XPERIENCIA.frame() >= 60, null, {timeout: 3000});
    await page.waitForFunction(() => window.XPERIENCIA.health().resets === 1, null, {timeout: 8000});
    const h = await page.evaluate(() => ({frame: window.XPERIENCIA.frame(), ...window.XPERIENCIA.health()}));
    assert.ok(h.frame <= 2, 'ha vuelto al principio y espera otra vez');
    assert.equal(h.lastReset, 'reposo');
    await page.waitForTimeout(6000);
    assert.equal(await page.evaluate(() => window.XPERIENCIA.health().resets), 1, 'sin toques no se reinicia en bucle');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('un error no congela la pieza: el bucle sigue y el resto se pinta', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    // Un sprite de botón cuyo pintado revienta en cada fotograma.
    const html = piece({
      runtime: '\nwindow.XP_EXT={paint:function(){throw new Error("pintura rota")}};',
      plan: {stageItems: [
        {id: 'roto', type: 'button', spriteName: 'roto', text: 'x', x: 0, y: 0, w: 10, h: 10, startFrame: 1, durationFrames: 120},
        {id: 'msg', type: 'text', spriteName: 'msg', text: 'Sigo viva', x: 5, y: 80, w: 50, h: 10, startFrame: 1, durationFrames: 120},
      ]},
      rules: [],
    });
    const {page} = await open(browser, html);
    const f0 = await page.evaluate(() => window.XPERIENCIA.frame());
    await page.waitForTimeout(1500);
    const h = await page.evaluate(() => ({frame: window.XPERIENCIA.frame(), ...window.XPERIENCIA.health(),
      text: [...document.querySelectorAll('#stage .xp-item')].map((n) => n.textContent).join('|')}));
    assert.notEqual(h.frame, f0, 'el tiempo sigue corriendo');
    assert.ok(h.errors > 10, 'los errores se cuentan');
    assert.equal(h.recovered, 0, 'un error de pintado no reinicia la pieza');
    assert.match(h.text, /Sigo viva/);
  } finally { await browser.close(); }
});

test('error de lógica repetido: una recuperación por minuto, sin congelarse', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    // cartCount es un hecho real del quiosco: el player se lo pregunta a EXT, que aquí revienta.
    const {page} = await open(browser, piece({rules: [
      {id: 'siempre', enabled: true, when: {join: 'and', conds: [{fact: 'cartCount', op: '>', value: 0}]}, do: [{id: 'stop'}]},
    ], runtime: '\nwindow.XP_EXT={fact:function(id){if(id==="cartCount")throw new Error("regla rota")}};'}));
    await page.waitForTimeout(2500);
    const h = await page.evaluate(() => ({frame: window.XPERIENCIA.frame(), ...window.XPERIENCIA.health()}));
    assert.ok(h.errors >= 20, `errores de lógica contados (${h.errors})`);
    assert.equal(h.recovered, 1, 'una sola vuelta al inicio en el primer minuto');
    assert.equal(h.lastReset, 'errores');
    assert.ok(h.frame > 1, 'y el tiempo sigue');
  } finally { await browser.close(); }
});

const MOCKS = `
  window.__fs = [];
  Element.prototype.requestFullscreen = function (opts) { window.__fs.push(opts); return Promise.resolve(); };
  Object.defineProperty(navigator, 'wakeLock', {value: {request: function () {
    window.__wake = (window.__wake || 0) + 1;
    return Promise.resolve({addEventListener: function () {}});
  }}});`;

test('modo quiosco: pantalla completa al tocar, pantalla encendida, sin menú ni zoom', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    const {page} = await open(browser, piece(), {query: '?kiosk=1', touch: true, init: MOCKS});
    await page.touchscreen.tap(200, 200);
    await page.waitForFunction(() => window.ADMIRA_KIOSK.wakeLock === 'on');
    const k = await page.evaluate(() => {
      const ev = new MouseEvent('contextmenu', {bubbles: true, cancelable: true});
      document.querySelector('#stage').dispatchEvent(ev);
      return {mode: window.ADMIRA_KIOSK.mode, fs: window.__fs, ctx: ev.defaultPrevented, attr: document.documentElement.dataset.kiosk,
        touchAction: getComputedStyle(document.body).touchAction, health: window.XPERIENCIA.health()};
    });
    assert.equal(k.mode, 'kiosk');
    assert.equal(k.attr, 'kiosk');
    assert.deepEqual(k.fs, [{navigationUI: 'hide'}]);
    assert.equal(k.ctx, true, 'menú contextual bloqueado');
    assert.equal(k.touchAction, 'manipulation', 'sin zoom por doble toque');
    assert.equal(k.health.kiosk, 'kiosk');
    assert.equal(k.health.wakeLock, 'on');
  } finally { await browser.close(); }
});

test('el blindaje se decide solo: táctil → touch, escritorio y ?kiosk=0 → off', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    const touch = await open(browser, piece(), {touch: true, init: MOCKS});
    await touch.page.touchscreen.tap(100, 100);
    const a = await touch.page.evaluate(() => ({mode: window.ADMIRA_KIOSK.mode, fs: window.__fs.length, wake: window.__wake || 0}));
    assert.deepEqual(a, {mode: 'touch', fs: 0, wake: a.wake}, 'en táctil: blindado pero sin forzar pantalla completa');
    assert.ok(a.wake >= 1, 'pantalla siempre encendida');
    const desk = await open(browser, piece(), {init: MOCKS});
    assert.equal(await desk.page.evaluate(() => window.ADMIRA_KIOSK.mode), 'off');
    const off = await open(browser, piece({plan: {kiosk: true}}), {query: '?kiosk=0', touch: true, init: MOCKS});
    assert.equal(await off.page.evaluate(() => window.ADMIRA_KIOSK.mode), 'off', '?kiosk=0 manda sobre el plan');
    const planned = await open(browser, piece({plan: {kiosk: true}}), {init: MOCKS});
    assert.equal(await planned.page.evaluate(() => window.ADMIRA_KIOSK.mode), 'kiosk', 'plan.kiosk lo activa sin parámetro');
  } finally { await browser.close(); }
});

test('el reproductor del Creador sigue navegando con el blindaje puesto', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    const project = template();
    const {page, errors} = await open(browser, playerHtml(project), {touch: true, init: MOCKS});
    const first = project.scenes.find((s) => s.id === project.start);
    const shown = () => page.evaluate(() => [...document.querySelectorAll('.xp-item')].filter((n) => n.style.display !== 'none').map((n) => n.textContent));
    await page.waitForFunction((title) => [...document.querySelectorAll('.xp-item')].some((n) => n.style.display !== 'none' && n.textContent === title), first.title);
    assert.equal(await page.evaluate(() => window.ADMIRA_KIOSK.mode), 'touch');
    assert.equal(await page.evaluate(() => window.XPERIENCIA.idleReset), project.resetSeconds);
    await page.getByRole('button', {name: first.buttons[0].label}).tap();
    const target = project.scenes.find((s) => s.id === first.buttons[0].target);
    await page.waitForFunction((title) => [...document.querySelectorAll('.xp-item')].some((n) => n.style.display !== 'none' && n.textContent === title), target.title);
    assert.ok(!(await shown()).includes(first.title), 'la pantalla anterior se ha ido');
    // Teclado: Tab hasta el primer botón y Enter = tocarlo.
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('role')), 'button');
    const label = await page.evaluate(() => document.activeElement.textContent);
    await page.keyboard.press('Enter');
    const next = project.scenes.find((s) => s.id === target.buttons.find((b) => b.label === label).target);
    await page.waitForFunction((title) => [...document.querySelectorAll('.xp-item')].some((n) => n.style.display !== 'none' && n.textContent === title), next.title);
    // El texto de un botón queda centrado: el pintado no pisa el display flex del sprite.
    assert.deepEqual(await page.evaluate(() => [...new Set([...document.querySelectorAll('.xp-btn')].filter((n) => n.style.display !== 'none').map((n) => getComputedStyle(n).display))]), ['flex']);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('zonas táctiles: ancladas a la foto en cualquier formato, accesibles y sin tapar nada', {timeout: 60000}, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  try {
    const project = hotspotProject(await photo(browser));
    const {piece} = playbackPiece(project);
    assert.ok(piece.stageItems[0].text === DEMO_NOTICE, 'el aviso va primero: por debajo de las zonas');
    for (const viewport of [{width: 540, height: 960}, {width: 1280, height: 720}]) {
      const html = playerHtml(project);
      const ctx = await browser.newContext({viewport});
      const page = await ctx.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.route('http://player.test/**', (route) => route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: html}));
      await page.goto('http://player.test/pieza/?zonas=1');
      await page.waitForFunction(() => window.XPERIENCIA && document.querySelector('img.xp-item').naturalWidth);
      await page.waitForTimeout(150);
      const m = await page.evaluate(() => {
        const im = document.querySelector('img.xp-item'), b = im.getBoundingClientRect(), a = im.naturalWidth / im.naturalHeight;
        let w = b.width, h = b.height; if (a > w / h) h = w / a; else w = h * a;
        const cx = b.left + (b.width - w) / 2, cy = b.top + (b.height - h) / 2, r = (v) => Math.round(v * 10) / 10;
        return {alt: im.alt, fit: getComputedStyle(im).objectFit,
          zones: [...document.querySelectorAll('[data-sprite]')].filter((n) => n.style.display !== 'none').map((n) => {
            const z = n.getBoundingClientRect();
            return {name: n.getAttribute('aria-label'), role: n.getAttribute('role'), tab: n.tabIndex, color: getComputedStyle(n).color, outline: getComputedStyle(n).outlineStyle,
              box: [r((z.left - cx) / w * 100), r((z.top - cy) / h * 100), r(z.width / w * 100), r(z.height / h * 100)]};
          })};
      });
      assert.equal(m.alt, 'Elige una categoría');
      assert.equal(m.fit, 'contain', 'la foto se ve entera');
      assert.deepEqual(m.zones.map((z) => [z.name, z.role, z.tab, z.box]), [['Rojo', 'button', 0, [12, 22, 16, 23]], ['Azul', 'button', 0, [70, 70, 20, 20]]], `zonas exactas sobre la foto en ${viewport.width}×${viewport.height}`);
      assert.ok(m.zones.every((z) => z.color === 'rgba(0, 0, 0, 0)' && z.outline === 'dashed'), 'sin texto encima; ?zonas=1 las dibuja');
      await page.getByRole('button', {name: 'Rojo'}).click();
      await page.waitForFunction(() => [...document.querySelectorAll('.xp-item')].some((n) => n.style.display !== 'none' && n.textContent === 'Segunda'));
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); }
});
