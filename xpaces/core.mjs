// Xpaces · núcleo sin DOM (13-dic-2026). Catálogo de los aparatos IoT reales, órdenes permitidas y modelo del Xpace.
// Todo lo que sale de aquí son descripciones de peticiones: quien decide si se envían (modo en vivo) o solo se
// registran (simulación) es la interfaz. No hay secretos: ninguna de estas APIs lleva clave desde el navegador.

export const API = {
  now: 'https://api.admira.store/signage/now?screen=',
  cmd: 'https://api.admira.store/locations/cmd',
  device: 'https://api.admira.store/locations/devices/',
  locations: 'https://api.admira.store/locations',
  playlist: 'https://admira.tv/api/playlist?screen=',
  wall: 'https://admira.tv/api/wall?group=',
  taza: 'https://playertaza.csilvasantin.workers.dev',
  stockIndex: 'https://stock.admira.store/stock/index.json',
};

// live: 'yes' se puede mandar en modo en vivo (con confirmación) · 'carlos' necesita el permiso de Carlos · 'no' no hay API.
export const DEVICES = [
  {
    id: 'eink-sy11-ab', kind: 'eink', icon: '▯', name: 'Tinta SY11-ab', sub: 'Pantalla pequeña de tinta · 480×800 BWRY',
    screen: 'eink-sy11-ab', live: 'yes',
    how: 'Puente del MacStudio (tv.admira.eink.player → AdmiraEinkBridge, BLE). Lee la cola /locations/cmd y late en /signage/now.',
    twin: '/digital-twins/eink-sy11-ab/',
    state: [{ key: 'now', url: API.now + 'eink-sy11-ab' }],
    content: [
      { value: 'follow', label: 'Espejo iPhone · Galleon (playlist «iPhone Pro Max»)', cmd: 'follow' },
      { value: 'follow-galleon', label: 'Solo piezas nuevas del Corsair o #eink', cmd: 'follow-galleon' },
      { value: 'content', label: 'Pieza fija del Stock (nº)', cmd: 'content-{n}', needs: 'n' },
      { value: 'follow-off', label: 'Dejar de seguir (se queda la última)', cmd: 'follow-off' },
    ],
    commands: [
      { cmd: 'refresh', label: 'Repintar' }, { cmd: 'standby', label: 'Pausar' },
      { cmd: 'resume', label: 'Reanudar' }, { cmd: 'content-clear', label: 'Dejar en blanco', confirm: true },
    ],
  },
  {
    id: 'taza', kind: 'mug', icon: '☕', name: 'Taza', sub: 'PixelMug · LED 32×16 (Bubble · CarlosGdG)',
    live: 'yes',
    how: 'Worker playertaza → cola GIF → puente Bubble del Mac Mini → taza. La asociación (store-binding) decide qué pantalla sigue.',
    twin: '/taza/',
    state: [{ key: 'status', url: API.taza + '/api/mug-status' }, { key: 'binding', url: API.taza + '/api/store-binding' }],
    content: [
      { value: 'canalkiosk-jardinets', label: 'Proyecto CanalKiosk Jardinets (canciones)', binding: 'canalkiosk-jardinets' },
      { value: 'starbucks-queue', label: 'Proyecto gestor de colas (pedidos)', binding: 'starbucks-queue' },
      { value: 'yarigai', label: 'Proyecto Yarigai', binding: 'yarigai' },
    ],
    commands: [],
    pending: ['Texto libre en la LED (/api/mug-status POST) pide la clave de editor: no se manda desde el navegador.'],
  },
  {
    id: 'fold8', kind: 'phone', icon: '▭', name: 'Galaxy Z Fold8', sub: 'Android · player nativo tv.admira.player',
    screen: 'samsung-galaxy-fold-8-mupi', live: 'carlos',
    how: 'Registrado en /locations/devices como samsung-galaxy-fold-8-mupi. El player Android sondea /locations/cmd cada 1,5 s.',
    state: [{ key: 'now', url: API.now + 'samsung-galaxy-fold-8-mupi' }, { key: 'device', url: API.device + 'samsung-galaxy-fold-8-mupi' },
      { key: 'playlist', url: API.playlist + 'samsung-galaxy-fold-8-mupi' }],
    content: [
      { value: 'programacion', label: 'Programación de la pantalla', cmd: 'tag-' },
      { value: 'tag', label: 'Etiqueta del Stock (#tag)', cmd: 'tag-{tag}', needs: 'tag' },
    ],
    commands: [
      { cmd: 'standby', label: 'Pantalla en reposo' }, { cmd: 'resume', label: 'Despertar' },
      { cmd: 'sonido-off', label: 'Silencio' }, { cmd: 'sonido-on', label: 'Sonido' },
    ],
    pending: ['El Fold 8 es personal: mandar órdenes reales necesita el permiso de Carlos en el chat.'],
  },
  {
    id: 'cargador-tinta', kind: 'charger', icon: '⌁', name: 'Cargador con tinta', sub: 'Cargador de móviles con pantalla de tinta',
    live: 'no', state: [], content: [], commands: [],
    how: 'No aparece en los repos, en /signage/screens ni en /locations/devices.',
    pending: ['Sin registro ni API de control: falta darlo de alta (id, puente y protocolo).'],
  },
];

export const LOCATION_PRESETS = [
  { id: 'lab-gran-de-gracia-51', name: 'Laboratorio AdmiraNeXT · Gran de Gràcia 51' },
  { id: 'jardinets', name: 'Jardinets' },
  { id: 'gracia', name: 'Gràcia' },
  { id: 'admiraxperience-planeta', name: 'AdmiraXperience · Planeta 7' },
  { id: 'sitges', name: 'Sitges' },
];

export const deviceById = id => DEVICES.find(d => d.id === id) || null;

const CMD_RE = /^[a-z0-9][a-z0-9_,+-]{0,60}$/;
const TAG_RE = /^[a-z0-9_]{1,40}$/;

// Describe la petición de una orden. Devuelve { ok, request } o { ok:false, reason }.
export function buildCommand(deviceId, cmd, args = {}) {
  const d = deviceById(deviceId);
  if (!d) return { ok: false, reason: 'aparato desconocido: ' + deviceId };
  if (d.live === 'no') return { ok: false, reason: (d.pending && d.pending[0]) || 'sin control remoto' };
  let c = String(cmd || '').trim().toLowerCase().replace(/^\//, '');
  const opt = d.content.find(o => o.value === c);
  if (opt && opt.binding) {
    return { ok: true, request: { method: 'POST', url: API.taza + '/api/store-binding', body: { storeId: opt.binding, screen: '' } }, label: opt.label };
  }
  if (opt && opt.cmd) {
    c = opt.cmd;
    if (opt.needs === 'n') {
      const n = Number(args.n);
      if (!Number.isSafeInteger(n) || n < 1 || n > 999999) return { ok: false, reason: 'falta el número de pieza del Stock' };
      c = c.replace('{n}', String(n));
    }
    if (opt.needs === 'tag') {
      const t = String(args.tag || '').replace(/^#/, '').toLowerCase();
      if (!TAG_RE.test(t)) return { ok: false, reason: 'etiqueta no válida (a-z, 0-9, _)' };
      c = c.replace('{tag}', t);
    }
  } else if (!d.commands.some(x => x.cmd === c)) {
    return { ok: false, reason: 'orden no admitida por ' + d.name + ': ' + c };
  }
  if (!d.screen || !CMD_RE.test(c)) return { ok: false, reason: 'orden no válida' };
  return { ok: true, request: { method: 'POST', url: API.cmd, body: { id: d.screen, screen: d.screen, cmd: c } }, label: opt ? opt.label : c };
}

// ¿Se puede mandar de verdad? (la simulación siempre se puede)
export function liveGate(deviceId) {
  const d = deviceById(deviceId);
  if (!d || d.live === 'no') return { allowed: false, reason: d ? (d.pending || [])[0] || 'sin API' : 'desconocido' };
  if (d.live === 'carlos') return { allowed: false, reason: (d.pending || [])[0] };
  return { allowed: true };
}

const ago = (ms, now) => {
  if (!ms) return 'nunca';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  return s < 90 ? 'hace ' + s + ' s' : s < 5400 ? 'hace ' + Math.round(s / 60) + ' min' : s < 172800 ? 'hace ' + Math.round(s / 3600) + ' h' : 'hace ' + Math.round(s / 86400) + ' d';
};

// Resume el estado leído (objeto { now, status, binding, device, playlist }) en una ficha común.
export function summarize(deviceId, st = {}, now = Date.now()) {
  const d = deviceById(deviceId);
  const out = { level: 'unknown', line: 'sin datos', showing: '', thumb: '', detail: [] };
  if (!d) return out;
  if (d.kind === 'charger') return { ...out, level: 'pending', line: 'pendiente de alta' };
  if (d.kind === 'eink' || d.kind === 'phone') {
    if (st._err_now && !st.now) return { ...out, level: 'unknown', line: 'no se pudo leer el estado (' + st._err_now + '; desde este dominio puede ser CORS)' };
    const n = st.now || {};
    const e = (n.device && n.device.eink) || {};
    const seen = n.lastSeen || 0;
    const fresh = seen && now - seen < 5 * 60 * 1000;
    out.showing = (n.item && n.item.title) || '';
    out.thumb = (n.item && (n.item.thumbnail || '')) || '';
    if (!seen) { out.level = 'off'; out.line = 'nunca ha latido en /signage/now'; }
    else if (!fresh) { out.level = 'off'; out.line = 'último latido ' + ago(seen, now); }
    else if (n.health && n.health.ok === false) { out.level = 'warn'; out.line = 'late ' + ago(seen, now) + ' · ' + String(n.health.error || 'error').slice(0, 80); }
    else { out.level = 'ok'; out.line = 'en línea · ' + ago(seen, now); }
    if (e.lastSendAt) out.detail.push('último envío a la tinta: ' + e.lastSendAt);
    if (Number.isFinite(e.sends)) out.detail.push('envíos: ' + e.sends);
    if (n.producer) out.detail.push('puente: ' + n.producer);
    if (n.device && n.device.software && n.device.software.playerVersion) out.detail.push(String(n.device.software.playerVersion).slice(0, 60));
    const dev = st.device || {};
    if (dev.element) out.detail.push('registro: ' + (dev.element.name || '') + ' · ubicación ' + ((dev.location && dev.location.id) || 'sin asignar'));
    const pl = st.playlist && st.playlist.draft;
    if (pl) out.detail.push('playlist «' + (pl.name || pl.playlist) + '» · ' + ((pl.items || []).length) + ' piezas');
    return out;
  }
  if (d.kind === 'mug') {
    const s = (st.status && st.status.status) || {};
    const b = (st.binding && st.binding.binding) || {};
    out.showing = s.text || '';
    out.thumb = (st.status && st.status.gif_url) || '';
    if (st._err_status && !st.status) return { ...out, line: 'no se pudo leer la taza (' + st._err_status + ')' };
    out.level = st.status ? 'ok' : 'unknown';
    out.line = st.status ? 'último texto ' + ago(s.ts, now) + (s.via ? ' · ' + s.via : '') : 'sin datos';
    if (b.storeId) out.detail.push('asociada a: ' + (b.name || b.storeId) + (b.screen ? ' · pantalla ' + b.screen : '') + (b.enabled ? '' : ' (desactivada)'));
    out.detail.push('la recepción física solo se confirma con cámara (el worker no sabe si la taza está encendida)');
    return out;
  }
  return out;
}

// ── Modelo del Xpace ──
export function emptyXpace(location = LOCATION_PRESETS[0]) {
  return { v: 1, name: 'Xpace ' + location.name, location: { id: location.id, name: location.name }, devices: [], updatedAt: 0 };
}
export function placeDevice(x, id, pos = {}) {
  if (!deviceById(id)) return x;
  const clamp = v => Math.min(0.95, Math.max(0.05, Number.isFinite(v) ? v : 0.5));
  const rest = x.devices.filter(p => p.id !== id);
  return { ...x, devices: [...rest, { id, x: clamp(pos.x), y: clamp(pos.y), content: (x.devices.find(p => p.id === id) || {}).content || null }], updatedAt: Date.now() };
}
export function removeDevice(x, id) { return { ...x, devices: x.devices.filter(p => p.id !== id), updatedAt: Date.now() }; }
export function setContent(x, id, content) {
  return { ...x, devices: x.devices.map(p => p.id === id ? { ...p, content } : p), updatedAt: Date.now() };
}
export function parseXpace(text) {
  const o = typeof text === 'string' ? JSON.parse(text) : text;
  if (!o || o.v !== 1 || !o.location || !Array.isArray(o.devices)) throw new Error('no es un Xpace v1');
  let x = { ...emptyXpace({ id: String(o.location.id || ''), name: String(o.location.name || o.location.id || '') }), name: String(o.name || '') };
  for (const p of o.devices) { x = placeDevice(x, p.id, p); if (p.content) x = setContent(x, p.id, p.content); }
  return x;
}
