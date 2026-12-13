// Xpaces · interfaz (13-dic-2026). Menú arriba, opciones a la derecha, avanzado a la izquierda y línea de órdenes abajo.
import { API, DEVICES, LOCATION_PRESETS, deviceById, buildCommand, liveGate, summarize, emptyXpace, placeDevice, removeDevice, setContent, parseXpace } from './core.mjs';

const $ = id => document.getElementById(id);
const KEY = 'xpaces:v1', CLI_KEY = 'xpaces:cli';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let xp = load();
let live = false;               // siempre arranca en simulación
let sel = null;                 // aparato seleccionado
const state = {};               // id → { now, status, binding, device, playlist, _err }
let timer = 0, locIndex = null;

function load() { try { return parseXpace(localStorage.getItem(KEY)); } catch { return emptyXpace(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(xp)); } catch {} }

// ── Línea de órdenes ──
function log(t) { const o = $('salida'); o.textContent += (o.textContent ? '\n' : '') + new Date().toLocaleTimeString('es-ES') + '  ' + t; o.scrollTop = o.scrollHeight; }
(function cli() {
  const MIN = 34, root = document.documentElement;
  let cfg = { h: 220, open: false };
  try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem(CLI_KEY) || '{}') }; } catch {}
  const apply = () => { root.style.setProperty('--cli-h', (cfg.open ? Math.max(MIN, cfg.h) : MIN) + 'px'); localStorage.setItem(CLI_KEY, JSON.stringify(cfg)); };
  apply();
  const g = $('grip');
  g.addEventListener('dblclick', () => { cfg.open = !cfg.open; apply(); });
  g.addEventListener('pointerdown', e => {
    g.setPointerCapture(e.pointerId);
    const move = ev => { const h = Math.min(window.innerHeight * 0.7, Math.max(MIN, window.innerHeight - ev.clientY)); cfg.h = h; cfg.open = h > MIN + 4; root.style.setProperty('--cli-h', h + 'px'); };
    const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); apply(); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up);
  });
  $('cliForm').addEventListener('submit', e => { e.preventDefault(); const v = $('cliIn').value.trim(); $('cliIn').value = ''; if (v) run(v); });
})();

const HELP = [
  'help · aparatos · ubicacion <id> · add <aparato> · rm <aparato> · estado [aparato]',
  'orden <aparato> <orden|contenido> [nº|#tag]  (p. ej. orden eink-sy11-ab content 2154)',
  'modo sim|vivo · export · clear',
].join('\n');
async function run(raw) {
  log('› ' + raw);
  const [c, ...a] = raw.split(/\s+/); const cmd = c.toLowerCase().replace(/^\//, '');
  try {
    if (cmd === 'help' || cmd === '?') return log(HELP);
    if (cmd === 'clear') { $('salida').textContent = ''; return; }
    if (cmd === 'aparatos') return log(DEVICES.map(d => d.id.padEnd(16) + d.name + ' · ' + ({ yes: 'control', carlos: 'control con permiso de Carlos', no: 'pendiente' })[d.live]).join('\n'));
    if (cmd === 'ubicacion') { if (!a[0]) return log(xp.location.id + ' · ' + xp.location.name); return setLocation({ id: a[0], name: a.slice(1).join(' ') || a[0] }); }
    if (cmd === 'add') { const d = deviceById(a[0]); if (!d) return log('aparato desconocido'); xp = placeDevice(xp, d.id, { x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.4 }); save(); render(); return refresh(d.id); }
    if (cmd === 'rm') { xp = removeDevice(xp, a[0]); if (sel === a[0]) sel = null; save(); render(); return; }
    if (cmd === 'estado') { const ids = a[0] ? [a[0]] : xp.devices.map(p => p.id); for (const id of ids) { await refresh(id); const s = summarize(id, state[id]); log(id + ' · ' + s.line + (s.showing ? ' · «' + s.showing.slice(0, 70) + '»' : '')); } return; }
    if (cmd === 'orden') { const arg = a[2] || ''; return send(a[0], a[1], { n: Number(arg), tag: arg }); }
    if (cmd === 'modo') return setLive(a[0] === 'vivo');
    if (cmd === 'export') return log(JSON.stringify(xp));
    log('orden desconocida · escribe help');
  } catch (e) { log('✗ ' + e.message); }
}

// ── Modo ──
function setLive(on) {
  if (on && !live && !confirm('Modo EN VIVO: las órdenes saldrán a los aparatos reales (cada una pide confirmación). ¿Seguro?')) return;
  live = !!on; const b = $('modo');
  b.textContent = live ? 'EN VIVO' : 'SIMULACIÓN'; b.className = 'modo ' + (live ? 'vivo' : 'sim'); b.setAttribute('aria-pressed', String(live));
  log('modo ' + (live ? 'EN VIVO' : 'simulación (nada sale de aquí)'));
  renderInspector();
}
$('modo').onclick = () => setLive(!live);

// ── Lectura del estado (solo GET) ──
async function getJSON(url) { const r = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now(), { cache: 'no-store' }); if (!r.ok && r.status !== 404) throw new Error('HTTP ' + r.status); return r.json(); }
async function refresh(id) {
  const d = deviceById(id); if (!d) return;
  const st = state[id] = state[id] || {};
  await Promise.all(d.state.map(async s => { try { st[s.key] = await getJSON(s.url); delete st['_err_' + s.key]; } catch (e) { st['_err_' + s.key] = e.message; } }));
  if (d.screen) { try { st._cola = await getJSON(API.cmd + '?id=' + encodeURIComponent(d.screen) + '&since=0'); } catch {} }
  renderTile(id); if (sel === id) renderInspector();
}
function refreshAll() { return Promise.all(xp.devices.map(p => refresh(p.id))); }
function schedule() { clearInterval(timer); const s = Number($('refresco').value); if (s > 0) timer = setInterval(refreshAll, s * 1000); }
$('refresco').onchange = schedule; $('leer').onclick = () => refreshAll().then(() => log('estado leído'));

// ── Órdenes ──
async function send(id, cmd, args = {}) {
  const d = deviceById(id); if (!d) return log('aparato desconocido: ' + id);
  const b = buildCommand(id, cmd, args);
  if (!b.ok) return log('✗ ' + d.name + ': ' + b.reason);
  const desc = b.request.method + ' ' + b.request.url + ' ' + JSON.stringify(b.request.body);
  const opt = d.content.find(o => o.value === cmd);
  if (opt) { xp = setContent(xp, id, { value: cmd, args, label: opt.label }); save(); }
  if (!live) { log('SIMULACIÓN · ' + d.name + ' · ' + desc); state[id] = state[id] || {}; state[id]._sim = (opt ? opt.label : cmd); renderTile(id); renderInspector(); return; }
  const gate = liveGate(id);
  if (!gate.allowed) return log('✗ en vivo bloqueado · ' + d.name + ': ' + gate.reason);
  const c = (d.commands.find(x => x.cmd === cmd) || {});
  if (!confirm((c.confirm ? '¡Ojo! ' : '') + 'Mandar a ' + d.name + ' (aparato real):\n' + (b.label || cmd) + '\n\n' + desc)) return log('cancelado');
  try {
    const r = await fetch(b.request.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b.request.body) });
    const j = await r.json().catch(() => ({}));
    log((r.ok && j.ok !== false ? '✓ ' : '✗ ') + d.name + ' · HTTP ' + r.status + ' · ' + JSON.stringify(j).slice(0, 200));
    setTimeout(() => refresh(id), 4000);
  } catch (e) { log('✗ ' + d.name + ' · sin red: ' + e.message); }
}

// ── Ubicación ──
function setLocation(loc) { xp = { ...xp, location: { id: loc.id, name: loc.name || loc.id }, name: 'Xpace ' + (loc.name || loc.id), updatedAt: Date.now() }; save(); render(); log('ubicación: ' + xp.location.name + ' (' + xp.location.id + ')'); }
function fillLocations() {
  const s = $('ubicacion'); const opts = [...LOCATION_PRESETS];
  if (!opts.some(o => o.id === xp.location.id)) opts.unshift(xp.location);
  s.innerHTML = opts.map(o => '<option value="' + esc(o.id) + '"' + (o.id === xp.location.id ? ' selected' : '') + '>' + esc(o.name) + '</option>').join('');
}
$('ubicacion').onchange = e => { const o = e.target.selectedOptions[0]; setLocation({ id: o.value, name: o.textContent }); };
let tBusca = 0;
$('buscaLoc').addEventListener('input', e => { clearTimeout(tBusca); const q = e.target.value.trim().toLowerCase(); tBusca = setTimeout(() => buscaLoc(q), 250); });
async function buscaLoc(q) {
  const ul = $('locRes'); if (q.length < 2) { ul.innerHTML = ''; return; }
  if (!locIndex) { ul.innerHTML = '<li class="dim">Cargando el registro…</li>'; try { const d = await getJSON(API.locations); locIndex = (d.locations || []).map(l => ({ id: l.id, name: l.name || l.id, kind: l.kind || '' })); } catch (e) { ul.innerHTML = '<li class="dim">No se pudo leer el registro: ' + esc(e.message) + '</li>'; return; } }
  const hits = locIndex.filter(l => (l.id + ' ' + l.name).toLowerCase().includes(q)).slice(0, 30);
  ul.innerHTML = hits.length ? hits.map(l => '<li data-id="' + esc(l.id) + '" data-name="' + esc(l.name) + '">' + esc(l.name) + '<small>' + esc(l.id) + ' · ' + esc(l.kind) + '</small></li>').join('') : '<li class="dim">Sin resultados en ' + locIndex.length + ' ubicaciones</li>';
}
$('locRes').addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (!li) return; setLocation({ id: li.dataset.id, name: li.dataset.name }); $('locRes').innerHTML = ''; $('buscaLoc').value = ''; });

// ── Paleta y suelo (arrastrar y soltar) ──
const TAG = { yes: ['control', ''], carlos: ['permiso Carlos', 'carlos'], no: ['pendiente', 'no'] };
function renderPalette() {
  $('paleta').innerHTML = DEVICES.map(d => '<li draggable="true" tabindex="0" data-id="' + d.id + '" class="' + (xp.devices.some(p => p.id === d.id) ? 'puesto' : '') + '"><span class="i">' + d.icon + '</span><span>' + esc(d.name) + '<small>' + esc(d.sub) + '</small></span><span class="tag ' + TAG[d.live][1] + '">' + TAG[d.live][0] + '</span></li>').join('');
}
$('paleta').addEventListener('dragstart', e => { const li = e.target.closest('li[data-id]'); if (li) { e.dataTransfer.setData('text/plain', li.dataset.id); e.dataTransfer.effectAllowed = 'copy'; } });
$('paleta').addEventListener('keydown', e => { const li = e.target.closest('li[data-id]'); if (li && e.key === 'Enter') run('add ' + li.dataset.id); });
$('paleta').addEventListener('dblclick', e => { const li = e.target.closest('li[data-id]'); if (li) run('add ' + li.dataset.id); });
const suelo = $('suelo');
suelo.addEventListener('dragover', e => { e.preventDefault(); suelo.classList.add('over'); });
suelo.addEventListener('dragleave', () => suelo.classList.remove('over'));
suelo.addEventListener('drop', e => {
  e.preventDefault(); suelo.classList.remove('over');
  const id = e.dataTransfer.getData('text/plain'); if (!deviceById(id)) return;
  const r = suelo.getBoundingClientRect();
  xp = placeDevice(xp, id, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }); save();
  sel = id; render(); log('+ ' + deviceById(id).name + ' en ' + xp.location.name); refresh(id);
});
suelo.addEventListener('pointerdown', e => {
  const t = e.target.closest('.tile'); if (!t) return;
  const id = t.dataset.id; sel = id; renderSelection(); renderInspector();
  const r = suelo.getBoundingClientRect(); let moved = false;
  t.setPointerCapture(e.pointerId);
  const move = ev => { moved = true; t.style.left = ((ev.clientX - r.left) / r.width * 100) + '%'; t.style.top = ((ev.clientY - r.top) / r.height * 100) + '%'; };
  const up = ev => { t.removeEventListener('pointermove', move); t.removeEventListener('pointerup', up); if (moved) { xp = placeDevice(xp, id, { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height }); save(); render(); } };
  t.addEventListener('pointermove', move); t.addEventListener('pointerup', up);
});

function tileHTML(p) {
  const d = deviceById(p.id), s = summarize(p.id, state[p.id]), sim = state[p.id] && state[p.id]._sim;
  return '<div class="h"><span class="i">' + d.icon + '</span>' + esc(d.name) + '<span class="dot ' + s.level + '" title="' + esc(s.line) + '"></span></div>' +
    '<div class="s">' + esc(s.line) + '</div>' +
    (s.showing ? '<div class="show" title="' + esc(s.showing) + '">▶ ' + esc(s.showing) + '</div>' : '') +
    (p.content ? '<div class="s">contenido: ' + esc(p.content.label) + (live ? '' : sim ? ' (simulado)' : '') + '</div>' : '') +
    (s.thumb ? '<img alt="" loading="lazy" src="' + esc(s.thumb) + '">' : '');
}
function renderTile(id) {
  const p = xp.devices.find(q => q.id === id); const el = suelo.querySelector('.tile[data-id="' + id + '"]');
  if (p && el) el.innerHTML = tileHTML(p);
}
function renderSelection() { suelo.querySelectorAll('.tile').forEach(t => t.classList.toggle('sel', t.dataset.id === sel)); }
function render() {
  $('locName').textContent = xp.location.name; $('locId').textContent = xp.location.id;
  fillLocations(); renderPalette();
  suelo.querySelectorAll('.tile').forEach(t => t.remove());
  $('hint').hidden = xp.devices.length > 0;
  for (const p of xp.devices) {
    const d = deviceById(p.id); const el = document.createElement('div');
    el.className = 'tile ' + d.kind; el.dataset.id = p.id; el.style.left = (p.x * 100) + '%'; el.style.top = (p.y * 100) + '%';
    el.innerHTML = tileHTML(p); suelo.appendChild(el);
  }
  renderSelection(); renderInspector();
}

// ── Inspector (derecha) y avanzado (izquierda) ──
function renderInspector() {
  const box = $('inspector');
  if (!sel || !xp.devices.some(p => p.id === sel)) { box.className = 'inspector dim'; box.textContent = 'Pulsa un aparato del Xpace.'; $('fuentes').innerHTML = '<li class="dim">Elige un aparato.</li>'; $('raw').textContent = '—'; $('cola').textContent = '—'; return; }
  const d = deviceById(sel), p = xp.devices.find(q => q.id === sel), s = summarize(sel, state[sel]), gate = liveGate(sel);
  box.className = 'inspector';
  let h = '<div class="t">' + d.icon + ' ' + esc(d.name) + '</div><div class="how">' + esc(d.how) + '</div><div>' + esc(s.line) + '</div>';
  if (s.detail.length) h += '<ul>' + s.detail.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
  if (d.content.length) {
    h += '<label>Contenido / playlist<select id="insCont">' + d.content.map(o => '<option value="' + o.value + '"' + (p.content && p.content.value === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('') + '</select></label>' +
      '<input id="insArg" placeholder="nº de pieza o #etiqueta" hidden><button type="button" id="insAsig">Asignar</button>';
  }
  if (d.commands.length) h += '<div class="row">' + d.commands.map(c => '<button type="button" data-cmd="' + c.cmd + '">' + esc(c.label) + '</button>').join('') + '</div>';
  if (live && !gate.allowed) h += '<div class="pend">En vivo bloqueado: ' + esc(gate.reason) + '</div>';
  if (d.note) h += '<div class="how">' + esc(d.note) + '</div>';
  (d.pending || []).forEach(x => { if (!(live && x === gate.reason)) h += '<div class="pend">Pendiente: ' + esc(x) + '</div>'; });
  if (d.twin) h += '<a href="' + d.twin + '" target="_blank" rel="noopener">Abrir su gemelo / panel ↗</a>';
  h += '<button type="button" id="insQuitar">Quitar del Xpace</button>';
  box.innerHTML = h;
  const sc = $('insCont'), arg = $('insArg');
  const needs = () => { const o = d.content.find(x => x.value === sc.value); arg.hidden = !(o && o.needs); arg.placeholder = o && o.needs === 'n' ? 'nº de pieza del Stock' : '#etiqueta'; };
  if (sc) { sc.onchange = needs; needs(); $('insAsig').onclick = () => send(sel, sc.value, { n: Number(arg.value.trim()), tag: arg.value.trim() }); }
  box.querySelectorAll('[data-cmd]').forEach(b => b.onclick = () => send(sel, b.dataset.cmd));
  $('insQuitar').onclick = () => run('rm ' + sel);
  $('fuentes').innerHTML = d.state.length ? d.state.map(x => '<li>GET ' + esc(x.url) + '</li>').join('') + (d.screen ? '<li>POST ' + esc(API.cmd) + ' {screen:"' + esc(d.screen) + '"}</li>' : '') : '<li class="dim">Sin fuentes: aparato sin registrar.</li>';
  const st = state[sel] || {}; const raw = {}; Object.keys(st).filter(k => !k.startsWith('_')).forEach(k => raw[k] = st[k]);
  $('raw').textContent = Object.keys(raw).length ? JSON.stringify(raw, (k, v) => k === 'ip' ? undefined : v, 2).slice(0, 6000) : '—';
  const cola = st._cola && (st._cola.commands || []).slice(-1)[0];
  $('cola').textContent = cola ? JSON.stringify(cola, null, 1) : (d.screen ? 'cola vacía' : '—');
}

// ── Menú ──
document.querySelector('.menu').addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'nuevo' && confirm('¿Empezar un Xpace vacío en ' + xp.location.name + '?')) { xp = emptyXpace(xp.location); sel = null; save(); render(); }
  if (a.dataset.act === 'exportar') { const blob = new Blob([JSON.stringify(xp, null, 2)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = (xp.location.id || 'xpace') + '.xpace.json'; l.click(); URL.revokeObjectURL(u); log('exportado ' + l.download); }
  if (a.dataset.act === 'ayuda') { e.preventDefault(); $('ayuda').showModal(); }
});
$('importar').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { xp = parseXpace(await f.text()); sel = null; save(); render(); refreshAll(); log('importado ' + f.name); } catch (err) { log('✗ ' + err.message); } e.target.value = ''; };

render(); schedule(); refreshAll();
log('Xpaces listo · simulación · escribe help');
