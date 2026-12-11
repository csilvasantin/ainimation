// Mando KIOSKO por la nube del gemelo del Stream Deck · 4-dic-2026.
// Cualquier navegador con internet manda órdenes al player kiosko (canal de admira.tv) de AdmiraNeXT 01–05 por la
// MISMA cola que usa el Stream Deck físico del 01 (previos.py): POST api.admira.store/locations/cmd. Sin mando local,
// sin puente del 01 y sin tokens: la cola es pública por diseño y el canal la sondea cada ≤1 s.
// Este módulo no toca el DOM: lo prueba tests/stream-deck-kiosko.test.mjs con un fetch falso.

export const CMD_HOSTS = ['https://api.admira.store/locations/cmd', 'https://brain.digitalavatar.ai/locations/cmd'];
export const CENSO_URL = 'https://api.admira.store/signage/screens';
export const STOCK_URL = 'https://stock.admira.store/stock/index.json';
export const RELOJ_URL = 'https://brain.digitalavatar.ai/sync/clock';
// Misma lista y mismas pantallas que `destinos` de previos.json (carrusel del Stream Deck, 01–05).
export const DESTINOS = [
  { id: '01', screen: 'admiranext01-a' }, { id: '02', screen: 'admiranext02-a' }, { id: '03', screen: 'admiranext03-a' },
  { id: '04', screen: 'admiranext04-a' }, { id: '05', screen: 'admiranext05-a' }
];
export const TODOS = 'todos';
export const ETIQUETA_DIRECTA = 'streamdeck';     // como el deck físico: lo etiquetado #streamdeck sale primero
export const ETIQUETAS_EXTRA = ['portaventuranext']; // y a continuación la selección PortAventuraNeXT
export const SEÑAL_MAX_S = 60;                    // «arrancado»: el player ha dado señal en el último minuto
export const ADELANTO_MS = 1500;                  // hora de salida común (envío a varios 01–05), igual que previos.py
const TIPOS = new Set(['video', 'animation', 'image', 'digital-twin', 'audio', 'music', 'locucion', 'interactive']);
// Lista cerrada de órdenes que puede emitir esta página (nada de texto libre hacia la cola).
export const ACCIONES = {
  anterior: 'prev', siguiente: 'next', reproducir: 'play', pausar: 'pause', silenciar: 'mute', sonido: 'unmute',
  'vol-mas': 'vol-up', 'vol-menos': 'vol-down', generico: 'generico'
};

const compacta = (t) => String(t ?? '').replace(/^#/, '').replace(/[\s_\-]+/g, '').toLowerCase();

export function destinosDe(sel) {
  if (sel === TODOS) return DESTINOS.slice();
  const ids = Array.isArray(sel) ? sel : [sel];
  return DESTINOS.filter((d) => ids.includes(d.id));
}

// Selector de contenidos: el Stock de admira.studio (índice de stock.admira.store). #streamdeck primero (prioridad,
// y a igualdad lo último importado), luego #portAventuraNeXT; el mismo orden y los mismos filtros que previos.py.
export function piezasKiosko(stock, { directa = ETIQUETA_DIRECTA, extra = ETIQUETAS_EXTRA } = {}) {
  const lista = Array.isArray(stock) ? stock : (stock && stock.items) || [];
  const valida = (i) => i && typeof i === 'object' && !i.oculto && /^[A-Za-z0-9][A-Za-z0-9-]{2,59}$/.test(String(i.id || ''))
    && Number.isInteger(Number(i.num)) && Number(i.num) >= 1 && TIPOS.has(i.type);
  const con = (i, tag) => Array.isArray(i.tags) && i.tags.some((t) => compacta(t) === compacta(tag));
  const salida = new Map();
  const meter = (i) => { if (!salida.has(i.id)) salida.set(i.id, ficha(i)); };
  const prioridad = (i) => (Number.isInteger(i.prioridad) && i.prioridad >= 0 && i.prioridad <= 9 ? i.prioridad : 2);
  lista.filter((i) => valida(i) && con(i, directa))
    .sort((a, b) => String(b.id).localeCompare(String(a.id))).sort((a, b) => prioridad(a) - prioridad(b)).forEach(meter);
  for (const tag of extra) lista.filter((i) => valida(i) && con(i, tag)).forEach(meter);
  return [...salida.values()];
}

function ficha(i) {
  return { id: String(i.id), num: Number(i.num), titulo: String(i.title || i.id).replace(/\s+/g, ' ').trim().slice(0, 120),
    tipo: i.type, poster: posterSeguro(i.thumbnail) || posterSeguro(i.poster) };
}
const posterSeguro = (u) => {
  try { const x = new URL(String(u || '')); return x.protocol === 'https:' && /(^|\.)admira\.store$/.test(x.hostname) ? x.href : ''; }
  catch { return ''; }
};

// La búsqueda por etiqueta va SIEMPRE contra el Stock de admira.studio (el índice vivo, nunca una copia local).
export function buscarPorEtiqueta(stock, consulta, limite = 60) {
  const q = compacta(consulta);
  if (!q) return [];
  const lista = Array.isArray(stock) ? stock : (stock && stock.items) || [];
  return lista
    .filter((i) => i && !i.oculto && TIPOS.has(i.type) && Number.isInteger(Number(i.num)) && Number(i.num) >= 1
      && /^[A-Za-z0-9][A-Za-z0-9-]{2,59}$/.test(String(i.id || '')) && Array.isArray(i.tags) && i.tags.some((t) => compacta(t).includes(q)))
    .sort((a, b) => String(b.id).localeCompare(String(a.id))).slice(0, limite).map(ficha);
}

// «Arrancado y visible»: el censo de admira.tv dice que el player late (≤60 s) y que su ventana se ve (visible > 0).
// `memoria`: lo último que ESTA página mandó (pause/play) por pantalla. El censo tarda en enterarse de una pausa
// (la telemetría del player va cada pocos segundos), y sin esto dos pulsaciones seguidas de Play/Pausa mandarían «pause» dos veces.
export const MEMORIA_MS = 90000;
export function estadoPlayer(censo, screen, memoria = null, ahora = Date.now()) {
  const lista = Array.isArray(censo) ? censo : (censo && censo.screens) || [];
  const p = lista.find((x) => x && x.screen === screen);
  if (!p || !p.online || !(Number(p.age_seconds) < SEÑAL_MAX_S)) return { listo: false, motivo: 'player parado o sin señal', pausado: false };
  const d = (p.device && p.device.display) || {};
  if (!(Number(d.visible) > 0)) return { listo: false, motivo: 'player no visible', pausado: false };
  let pausado = d.playbackPaused === true;
  const m = memoria && memoria[screen];
  if (m && ahora - m.ts < MEMORIA_MS) pausado = m.pausado;
  return { listo: true, motivo: '', pausado, pieza: p.showing_id || '' };
}

// Semáforo común (Carlos, 11-dic-2026): verde = equipo con latido reciente Y player emitiendo; rojo = fuera de línea (hay dato y es
// viejo); amarillo = zona gris o sin dato. Nunca verde ni rojo por defecto. Si Win95 (admira.live) manda el latido de la
// flota, manda ese latido por equipo: el mismo del «Mando · Flota Terminator» y de su tabla Equipo/Estado.
export const ORIGENES_FLOTA = ['https://www.admira.live', 'https://admira.live'];
export const FLOTA_MAX_MS = 90000;
export function leerFlota(data, ahora = Date.now()) {
  if (!data || data.type !== 'admira:flota-equipos' || !data.equipos || typeof data.equipos !== 'object') return null;
  const equipos = {};
  for (const d of DESTINOS) {
    const e = data.equipos[d.id];
    if (!e || typeof e !== 'object') continue;
    const estado = ['en-linea', 'fuera', 'sin-dato'].includes(e.estado) ? e.estado : 'sin-dato';
    const n = e.haceS == null ? NaN : Number(e.haceS);
    equipos[d.id] = { estado, haceS: Number.isFinite(n) ? Math.max(0, Math.round(n)) : null };
  }
  return { equipos, recibido: ahora };
}
const hace = (s) => (s == null ? '' : s < 60 ? ` (hace ${s} s)` : s < 3600 ? ` (hace ${Math.round(s / 60)} min)` : ` (hace ${Math.round(s / 3600)} h)`);
// → { luz: 'listo' (verde) | 'gris' (amarillo) | 'fuera' (rojo), texto }. eq = latido del equipo que manda Win95, o null.
export function luzEquipo(eq, p, censoLeido = true) {
  const player = p && p.listo ? 'player admira.tv arrancado y visible'
    : censoLeido ? 'player admira.tv: ' + ((p && p.motivo) || 'sin dato') : 'censo de players sin leer';
  if (eq) {
    // verde solo si el equipo late Y su player emite; si late sin player, amarillo (Carlos 11-dic-2026)
    if (eq.estado === 'en-linea') return p && p.listo ? { luz: 'listo', texto: 'equipo activo' + hace(eq.haceS) + ' · ' + player }
      : { luz: 'gris', texto: 'equipo activo' + hace(eq.haceS) + ' pero sin player · ' + player };
    if (eq.estado === 'fuera') return { luz: 'fuera', texto: 'fuera de línea' + hace(eq.haceS) + ' · ' + player };
    return { luz: 'gris', texto: 'sin dato del equipo · ' + player };
  }
  if (p && p.listo) return { luz: 'listo', texto: player };
  return { luz: 'gris', texto: 'zona gris: sin latido del equipo en esta vista · ' + player };
}

const JSON_POST = { 'Content-Type': 'application/json' };
export async function enviarOrden(fetchFn, screen, cmd) {
  const cuerpo = JSON.stringify({ id: screen, screen, cmd });
  let fallo = 'sin respuesta';
  for (const host of CMD_HOSTS) {
    try {
      const r = await fetchFn(host, { method: 'POST', headers: JSON_POST, body: cuerpo, cache: 'no-store' });
      const j = await r.json();
      if (r.ok && j && j.ok) return { ok: true, screen, cmd, action: j.action || '' };
      fallo = (j && j.error) || 'HTTP ' + r.status;
    } catch (e) { fallo = String(e && e.message || e).slice(0, 80); }
  }
  return { ok: false, screen, cmd, error: fallo };
}

// El player acusa recibo al ejecutar (executed|failed|ignored); se espera hasta `max` ms.
export async function esperarAcuse(fetchFn, screen, action, { max = 9000, paso = 1000, dormir = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (!action) return 'sin acuse';
  for (let t = 0; t <= max; t += paso) {
    try {
      const r = await fetchFn(`${CMD_HOSTS[0]}/ack?id=${encodeURIComponent(screen)}&action=${encodeURIComponent(action)}`, { cache: 'no-store' });
      const j = await r.json();
      if (j && j.ack && j.ack.status) return j.ack.status;
    } catch { /* se reintenta */ }
    await dormir(paso);
  }
  return 'sin acuse';
}

export async function relojCompartido(fetchFn) {
  try {
    const r = await fetchFn(RELOJ_URL, { cache: 'no-store' });
    const j = await r.json();
    if (j && j.ok && j.protocol === 'admira-clock-v1' && Number.isSafeInteger(j.serverSentAt)) return j.serverSentAt;
  } catch { /* sin reloj: cada player arranca a su ritmo */ }
  return null;
}

// Orquesta una pulsación: comprueba cada player, manda solo a los que están arrancados y visibles, espera el acuse.
//   accion: 'pieza' (con `pieza`), o una clave de ACCIONES, o 'play-pausa' (alterna según el estado de cada player).
export async function mandar(fetchFn, { accion, destinos, pieza, onEstado = () => {}, acuse = {}, memoria = null }) {
  const objetivo = destinosDe(destinos);
  if (!objetivo.length) return { enviados: [], omitidos: [], ok: 0, total: 0 };
  let censo = [];
  try { censo = ((await (await fetchFn(CENSO_URL, { cache: 'no-store' })).json()).screens) || []; } catch { censo = []; }
  const listos = [], omitidos = [];
  for (const d of objetivo) {
    const e = estadoPlayer(censo, d.screen, memoria);
    (e.listo ? listos : omitidos).push({ ...d, estado: e, motivo: e.motivo });
  }
  let comandos = listos.map((d) => [d, ordenPara(accion, d, pieza, listos)]);
  if (accion === 'pieza' && listos.length > 1) {          // varios 01–05 a la vez: una sola hora de salida (playat)
    const ahora = await relojCompartido(fetchFn);
    if (ahora != null) comandos = listos.map((d) => [d, `playat-${pieza.num}-${ahora + ADELANTO_MS}`]);
  }
  const enviados = await Promise.all(comandos.map(async ([d, cmd]) => {
    const r = await enviarOrden(fetchFn, d.screen, cmd);
    onEstado(d, r.ok ? 'enviada' : 'error');
    const estado = r.ok ? await esperarAcuse(fetchFn, d.screen, r.action, acuse) : 'error: ' + r.error;
    onEstado(d, estado);
    if (memoria && estado === 'executed') {
      if (cmd === 'pause' || cmd === 'play') memoria[d.screen] = { pausado: cmd === 'pause', ts: Date.now() };
      else if (accion === 'pieza' || accion === 'generico') delete memoria[d.screen];
    }
    return { id: d.id, screen: d.screen, cmd, estado };
  }));
  return { enviados, omitidos, ok: enviados.filter((e) => e.estado === 'executed').length, total: objetivo.length };
}

export function ordenPara(accion, d, pieza, listos = []) {
  if (accion === 'pieza') {
    if (!pieza || !Number.isInteger(pieza.num) || pieza.num < 1) throw new Error('pieza sin número');
    return `loop${pieza.num}`;                             // como el deck: la pieza se repite hasta nueva orden o «genérico»
  }
  if (accion === 'play-pausa') {
    // un solo player: alterna según su estado; varios: si alguno está reproduciendo se pausan todos, si no se reanudan
    const hayReproduciendo = listos.some((x) => !x.estado.pausado);
    return hayReproduciendo ? 'pause' : 'play';
  }
  const cmd = ACCIONES[accion];
  if (!cmd) throw new Error('acción desconocida: ' + accion);
  return cmd;
}
