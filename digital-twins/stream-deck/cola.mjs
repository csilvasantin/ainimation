// Cola de pulsaciones del Stream Deck XL de AdmiraNeXT01 (encargo #8378, 23-dic-2026).
// Lógica pura (sin DOM ni red) del gemelo: pase de admira.store, «solo local», posición de cada tecla,
// cuerpo de las órdenes y lectura del resultado de la cola. La red y el dibujo viven en index.html.
// Contrato de la API: admira.store/objeto/stream-deck/api (enlace, estado, face.png, cmd, cmd/<id>).

export const API = 'https://www.admira.store/objeto/stream-deck/api';
export const ORIGENES_PASE = ['https://www.admira.store', 'https://admira.store'];
export const TIPO_PASE = 'admira:streamdeck:pase';
export const CLAVE_PASE = 'admira.sd.pase';
export const COLS = 8, ROWS = 4;
export const ESTADO_MS = 1500;   // sondeo de /estado con pase
export const SONDEO_MS = 600;    // sondeo de /cmd/<id> tras una pulsación
export const ESPERA_MS = 12000;  // sin respuesta pasado este tiempo
export const MARGEN_PASE_MS = 30000;

// URL de la ventanita de admira.store que entrega el pase (pasa por Google si no hay sesión).
export const urlEnlace = (origen) => API + '/enlace?o=' + encodeURIComponent(origen);

// Pase válido: cadena no vacía y exp (segundos) a más de 30 s vista.
export function paseValido(g, ahora = Date.now()) {
  return !!g && typeof g.pase === 'string' && g.pase.length > 0 && Number(g.exp) * 1000 > ahora + MARGEN_PASE_MS;
}

// Lee el pase guardado en sessionStorage (o cualquier objeto con getItem). Devuelve {pase,exp} o null.
export function leerPase(storage, ahora = Date.now()) {
  try {
    const g = JSON.parse(storage.getItem(CLAVE_PASE) || 'null');
    return paseValido(g, ahora) ? { pase: g.pase, exp: Number(g.exp) } : null;
  } catch { return null; }
}

// Mensaje de la ventanita: solo de admira.store y con el tipo exacto. Devuelve {pase,exp,email} | {error} | null.
export function leerMensajePase(origin, data) {
  if (!ORIGENES_PASE.includes(origin) || !data || typeof data !== 'object' || data.type !== TIPO_PASE) return null;
  if (data.error) return { error: String(data.error).slice(0, 60) };
  if (typeof data.pase !== 'string' || !data.pase || !(Number(data.exp) > 0)) return { error: 'pase_invalido' };
  return { pase: data.pase, exp: Number(data.exp), email: typeof data.email === 'string' ? data.email : '' };
}

// «Solo local»: teclas que solo funcionan en Windows del 01 (Mostrar escritorio, Paint, Deshacer, apagado…).
// Si el puente manda «l» manda él; si no (puente antiguo), se deduce del uuid.
export function soloLocal(key) {
  if (!key || typeof key !== 'object') return false;
  if (typeof key.l === 'boolean') return key.l;
  const u = String(key.u || '').replace(/^com\.elgato\.streamdeck\./, '');
  return u.startsWith('system.hotkey') || u === 'system.open' || u === 'system.text';
}

// Tecla del gemelo → clave «col,fila» del estado.
export function posDesdeTecla(col, row) {
  const c = Number(col), r = Number(row);
  if (!Number.isInteger(c) || !Number.isInteger(r) || c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
  return c + ',' + r;
}
// «col,fila» → {col, fila} o null.
export function teclaDesdePos(pos) {
  const m = /^([0-7]),([0-3])$/.exec(String(pos || ''));
  return m ? { col: Number(m[1]), fila: Number(m[2]) } : null;
}

// Cuerpo de POST /cmd para pulsar una tecla de la página que se está viendo.
export function cuerpoPulsar(estado, pos, confirmar = false) {
  const t = teclaDesdePos(pos);
  if (!t || !estado || estado.pageId == null) return null;
  return { pagina: estado.pageId, col: t.col, fila: t.fila, accion: 'pulsar', confirmar: !!confirmar };
}
// Cuerpo de POST /cmd para despertar el deck en REPOSO.
export function cuerpoDespertar(estado) {
  const c = { accion: 'despertar', confirmar: false };
  if (estado && estado.pageId != null) c.pagina = estado.pageId;
  return c;
}

// Textos ES / EN. t(clave, en) devuelve el del idioma.
export const TEXTOS = {
  entrar: ['Iniciar sesión para ver y pulsar el Stream Deck', 'Sign in to view and press the Stream Deck'],
  salir: ['Cerrar sesión', 'Sign out'],
  abriendo: ['Inicia sesión en la ventana de admira.store…', 'Sign in in the admira.store window…'],
  popupBloqueado: ['Permite las ventanas emergentes para iniciar sesión.', 'Allow pop-ups to sign in.'],
  soloLectura: ['Tu cuenta de admira.store es de solo lectura: no puede pulsar teclas.', 'Your admira.store account is read-only: it cannot press keys.'],
  sesionCaducada: ['La sesión caducó: vuelve a iniciar sesión.', 'Your session expired: sign in again.'],
  sinSesion: ['Sin sesión · foto fija', 'Signed out · still photo'],
  conSesion: ['Sesión iniciada', 'Signed in'],
  entraPrimero: ['Inicia sesión para pulsar las teclas.', 'Sign in to press the keys.'],
  confirmarLocal: ['Esta tecla solo funciona en el PC del 01 (Windows). ¿Ejecutarla igualmente en remoto?',
    'This key only works on the 01 PC (Windows). Run it remotely anyway?'],
  despertar: ['Despertar', 'Wake'],
  sinPagina: ['Aún no hay estado del deck: espera un momento.', 'No deck state yet: wait a moment.'],
  ocupado: ['Esa tecla aún espera respuesta…', 'That key is still waiting for an answer…'],
  enviada: ['Pulsación en cola', 'Press queued'],
  soloLocalTitulo: ['Solo local (Windows del 01)', 'Local only (01 Windows PC)'],
  vacia: ['Sin acción', 'No action'],
  panel: ['TECLAS · NUBE', 'KEYS · CLOUD']
};
export const t = (clave, en = false) => (TEXTOS[clave] || [clave, clave])[en ? 1 : 0];

// Idioma como site-language.js: elección guardada, ?lang=, preferencia guardada, idioma del navegador.
export function idioma({ search = '', storage = null, navLang = '' } = {}) {
  const ok = (v) => v === 'es' || v === 'en';
  const leer = (k) => { try { return storage ? storage.getItem(k) : null; } catch { return null; } };
  const elegido = leer('ainimation:language-choice'); if (ok(elegido)) return elegido;
  const pedido = new URLSearchParams(search).get('lang'); if (ok(pedido)) return pedido;
  for (const k of ['ain_lang', 'ainimation:ui:language', 'ain-lang']) { const v = leer(k); if (ok(v)) return v; }
  return /^es/i.test(navLang || '') ? 'es' : 'en';
}

// Resultado de una orden de la cola tras «ms» desde la pulsación.
// Devuelve {fin, clase:'pend'|'ok'|'mal'|'aviso'|'gris', es, en}.
export function siguienteEstado(orden, ms = 0) {
  const e = orden && orden.estado;
  const det = orden && orden.detalle ? String(orden.detalle) : '';
  if (e === 'executed') return { fin: true, clase: 'ok', es: 'Ejecutada en el deck', en: 'Executed on the deck' };
  if (e === 'failed') return { fin: true, clase: 'mal', es: 'Falló' + (det ? ': ' + det : ''), en: 'Failed' + (det ? ': ' + det : '') };
  if (e === 'blocked') {
    return det === 'solo_local'
      ? { fin: true, clase: 'aviso', es: 'Bloqueada: tecla solo local (Windows del 01)', en: 'Blocked: local-only key (01 Windows PC)' }
      : { fin: true, clase: 'aviso', es: 'Bloqueada' + (det ? ': ' + det : ''), en: 'Blocked' + (det ? ': ' + det : '') };
  }
  if (e === 'caducado' || ms >= ESPERA_MS) return { fin: true, clase: 'gris', es: 'Sin respuesta del deck', en: 'No answer from the deck' };
  if (e === 'entregado') return { fin: false, clase: 'pend', es: 'Entregada al 01…', en: 'Delivered to the 01…' };
  return { fin: false, clase: 'pend', es: 'En cola…', en: 'Queued…' };
}

// Rótulo corto de la tecla para la retícula: título, etiqueta de estado o acción.
const NOMBRES = { 'system.hotkey': ['Atajo', 'Hotkey'], 'system.open': ['Abrir', 'Open'], 'system.website': ['Web', 'Web'],
  'system.multimedia': ['Multimedia', 'Media'], 'system.text': ['Texto', 'Text'], 'profile.openchild': ['Carpeta', 'Folder'],
  'profile.backtoparent': ['Volver', 'Back'], 'page.next': ['Pág. →', 'Page →'], 'page.previous': ['← Pág.', '← Page'] };
export function rotuloTecla(key, en = false) {
  if (!key || typeof key !== 'object') return '';
  const titulo = String(key.t || '').replace(/\s+/g, ' ').trim();
  if (titulo) return titulo.slice(0, 40);
  if (key.e) return String(key.e).slice(0, 40);
  const u = String(key.u || '').replace(/^com\.elgato\.streamdeck\./, '');
  const n = NOMBRES[u] || NOMBRES[Object.keys(NOMBRES).find((k) => u.startsWith(k + '.')) || ''];
  return n ? n[en ? 1 : 0] : String(key.n || '').slice(0, 40);
}
