// Ficha fija del Mac Studio. El slug de inventario no es el canal del player.
export const SCREEN = 'iphone14';
export const mayLogin = origin => origin === 'https://www.ainimation.studio';
export const STORE = 'https://api.admira.store';
const BRAIN = 'https://brain.digitalavatar.ai/control/';
export const endpoints = Object.freeze({
  now: STORE + '/signage/now?screen=' + SCREEN,
  cache: STORE + '/screen/cache?screen=' + SCREEN,
  shot: STORE + '/signage/shot?screen=' + SCREEN,
  list: BRAIN + 'playlist?screen=' + SCREEN,
  seen: BRAIN + 'seen?screen=' + SCREEN,
  send: BRAIN + 'cmd',
  access: BRAIN + 'audit?screen=' + SCREEN + '&limit=1',
});
export const stockId = id => typeof id === 'string' && /^(?:default:|stock-)?\d{12,14}-[a-z0-9_-]{2,64}$/i.test(id)
  ? id.replace(/^(?:default:|stock-)/i, '') : null;
export const folder = id => 'https://stock.admira.store/stock/' + stockId(id) + '/';
export function playlist(data) {
  if (!data?.ok || (data.screen && data.screen !== SCREEN) || !Array.isArray(data.items)) throw Error('Playlist no disponible');
  // No filtrar ni reordenar antes de goto-N. La posición la asigna iOS.
  return data.items.map((item, index) => ({
    index, id: stockId(item?.id), title: String(item?.title || 'Contenido ' + (index + 1)).slice(0,200),
    duration: Number(item?.dur) || 0
  }));
}
export function downloads(data) {
  const c = data?.cache;
  if (!data?.ok || data.screen !== SCREEN || !Array.isArray(c?.ready) || !Number.isInteger(c.total) || c.total < 0) return null;
  const ready = new Set(c.ready.map(stockId).filter(Boolean));
  return ready.size <= c.total ? {ready, total:c.total, at:c.at} : null;
}
export function signal(data, now = Date.now()) {
  const age = now - data?.lastSeen;
  if (data?.screen !== SCREEN || !data.ok || !Number.isFinite(age) || age < -30000 || age > 170000)
    return {online:false, state:'Sin señal'};
  const i = data.item;
  const base = {online:true, seen:data.lastSeen};
  if (data.standby) return {...base, state:'En espera'};
  if (!i || i.visible === false) return {...base, state:'Sin emisión visible'};
  const paused = i.playback?.paused ?? data.health?.paused;
  const fromStart = i.ts >= i.startedAt && i.startedAt > 0 ? (i.ts - i.startedAt) / 1000 : 0;
  const position = i.playback?.seconds ?? i.position ?? fromStart;
  const seconds = Math.max(0, Number(position) || 0) + (paused ? 0 : Math.max(age,0) / 1000);
  return {...base, state:paused ? 'En pausa' : 'En emisión', id:stockId(i.id),
    key: String(i.id) + '/' + i.startedAt, paused, seconds, title:String(i.title || 'Sin título'),
    kind:i.type, duration:Number(i.dur) || 0, audio:i.audio, h264:/\/asset-h264\.mp4(?:\?|$)/.test(i.url || '')};
}
export function sources(s) {
  if (!s?.id || !stockId(s.id)) return [];
  const dir = folder(s.id), original = STORE + '/stock/asset/' + s.id;
  if (s.kind === 'image') return [original, dir+'poster.jpg'];
  if (s.kind === 'audio') return [original];
  const standard = dir+'asset.mp4', compatible = dir+'asset-h264.mp4';
  return s.h264 ? [compatible, standard, original] : [standard, compatible, original];
}
export function command(action, item, refreshed) {
  if (action === 'choose') {
    const n = item?.index;
    if (!Number.isInteger(n) || n < 0 || n > 999 || !item.id || refreshed?.[n]?.id !== item.id)
      throw Error('La playlist ha cambiado. Selecciona de nuevo.');
    return 'goto-' + n;
  }
  if (!['prev','next','play','pause','toggle-mute','vol-up','vol-down','info-show','info-hide'].includes(action)) throw Error('Acción no disponible');
  return action;
}

export async function read(url, options = {}) {
  const r = await fetch(url, {cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(8500), ...options});
  if (!r.ok) {
    const message = r.status === 401 ? 'Vuelve a iniciar sesión para usar el mando.' :
      r.status === 403 ? 'Tu cuenta no tiene acceso al mando del iPhone 14.' : 'El servicio no responde (' + r.status + ').';
    throw Object.assign(Error(message), {status:r.status});
  }
  return r.json();
}

// Mismo control de acceso que /remotecontrol/ de Admira TV. La credencial se queda en memoria.
// No se usa la cola pública de órdenes. Solo el servicio de mando decide si permite una operación.
export async function checkAccess(token, get=read) {
  const data = await get(endpoints.access,{headers:{Authorization:'Bearer '+token}});
  const access = data.access || data;
  if (data.ok === false || !(access.role === 'admin' || (access.role === 'operator' &&
      (access.screens?.includes(SCREEN) || access.circuits?.includes(SCREEN)))))
    throw Error('Esta cuenta no puede controlar el iPhone 14.');
}
export async function send(token, action, item, get=read) {
  if (!token) throw Error('Inicia sesión para controlar el iPhone.');
  const fresh = action === 'choose' ? playlist(await get(endpoints.list)) : null;
  const cmd = command(action,item,fresh);
  const out = await get(endpoints.send,{method:'POST',
    headers:{Authorization:'Bearer '+token, 'Content-Type':'application/json'},
    body:JSON.stringify({screen:SCREEN, machine:SCREEN, circuit:SCREEN, cmd})});
  if (!out?.ok || !out.id) throw Error('El mando no ha confirmado el envío.');
  return out.id;
}
export function receipt(data,id) {
  if (!id || (data?.screen && data.screen !== SCREEN)) return null;
  const ack = Array.isArray(data?.seen) && data.seen.find(row=>row?.id===id && (!row.screen || row.screen===SCREEN));
  if (!ack) return null;
  return ['failed','ignored','executed'].includes(ack.result) ? ack.result : 'delivered';
}
