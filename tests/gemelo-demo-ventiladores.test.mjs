// Gemelos AdmiraNeXT01/05 dentro de la Demo Ventiladores de admira.live (Carlos, 10-dic-2026: «vemos los cambios en el
// ordenador digital y vemos el real»): ?embed=1 deja solo el 3D y la tira; la ventana Win95 manda por postMessage la
// escena que envía a los ventiladores reales y el gemelo la enseña como vista previa (nunca manda nada al PC real).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

for (const m of ['01', '05']) {
  const h = leer(`digital-twins/admiranext${m}/index.html`);
  test(`gemelo AdmiraNeXT${m}: acepta la escena de la Demo Ventiladores solo de admira.live y solo como vista`, () => {
    assert.match(h, new RegExp(`const MAQ_GEMELO='${m}';`));
    assert.match(h, /d\.type!=='admira:gemelo:escena'\|\|!ORIGENES_DEMO\.test\(ev\.origin\)/);
    assert.match(h, /if\(d\.maquina&&d\.maquina!==MAQ_GEMELO\)return;/);
    const re = new RegExp(h.match(/const ORIGENES_DEMO=\/(.+)\/;/)[1]);
    for (const o of ['https://www.admira.live', 'https://admira.live', 'https://a700192e.admira-live.pages.dev', 'http://127.0.0.1:8896', 'http://localhost']) assert.ok(re.test(o), o);
    for (const o of ['https://evil.com', 'https://www.admira.live.evil.com', 'http://www.admira.live', 'https://admira-live.pages.dev.evil.com']) assert.ok(!re.test(o), o);
    // solo pinta: la vista previa no pasa por api() ni por apiReal()
    const bloque = h.slice(h.indexOf("addEventListener('message',ev=>{\n  const d=ev.data;"), h.indexOf("if(EMBED){"));
    assert.ok(bloque.length > 100);
    assert.doesNotMatch(bloque, /api\(|apiReal\(|fetch\(/);
    // ids saneados (como el superordenador) y escena null = ver lo real
    assert.match(h, /\/\^\[A-Za-z0-9-\]\{1,80\}\$\/\.test\(id\)/);
    assert.match(h, /PREVIA=\(e&&e\.modo==='independiente'&&e\.ids&&typeof e\.ids==='object'\)\?/);
    // la vista previa manda en la textura y se retira sola cuando el PC real informa la misma escena
    assert.match(h, /function escenaVista\(\)\{return PREVIA\|\|\(SIM&&simInforme\?\.escena\)\|\|escena\|\|\{\};\}/);
    assert.doesNotMatch(h, /\(SIM&&simInforme\?\.escena\)\|\|escena\|\|\{\};const/);
    assert.match(h, /previaAlcanzada\(escenaInformada\);/);
    assert.match(h, /if\(dibujaSim\(\)\)\{const tex=new THREE\.CanvasTexture/);
    // ?embed=1: sin barra, sin paneles
    assert.match(h, /html\.embed \.twin-navigation,html\.embed \.hud\.panel,html\.embed \.hud\.detalle\{display:none!important\}/);
    assert.match(h, /type:tipo\|\|'admira:gemelo:estado'/);
  });
}

for (const m of ['01','05']) {
  test('Comparación por ventilador en '+m, () => {
    const html=leer(`digital-twins/admiranext${m}/index.html`);
    const src=html.slice(html.indexOf('function pintarComparacion'),html.indexOf('function pintarPrevia'));
    const pintar=new Function('PREVIA','document','saneaIds','piezaTxt','real',src+';pintarComparacion(real)');
    const fila={dataset:{comparacion:'1'}};
    const comparar=(real,previa={ids:{1:['A']}})=>pintar(previa,{querySelectorAll:()=>[fila]},ids=>ids||{},id=>id,real);
    comparar({modo:'independiente',ids:{1:['B']}});
    assert.equal(fila.textContent,'Pedido: A\nPC: B');
    comparar({modo:'independiente',ids:{1:['A']}});
    assert.equal(fila.dataset.estado,'igual');
    comparar(null);
    assert.equal(fila.textContent,'Pedido: A\nPC: Sin informe');
    comparar(null,null);
    assert.equal(fila.hidden,true);
    assert.match(html,/escenaInformada=on&&inf\.escena\?inf\.escena:null/);
  });
}
