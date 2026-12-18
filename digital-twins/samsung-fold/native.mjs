// El ID del gemelo, el destino Android y el player web histórico son distintos.
export const CHANNEL = 'samsung-galaxy-fold-8-mupi';
const store = 'https://api.admira.store';
const stock = 'https://stock.admira.store/stock/';

export function nativeState(now, fleet, time = Date.now()) {
  const f = Array.isArray(fleet?.screens) && fleet.screens.find(s => s?.screen === CHANNEL);
  const own = now?.ok && now.screen === CHANNEL;
  const age = own && Number.isFinite(now.lastSeen) ? (time - now.lastSeen) / 1000 : Infinity;
  const recent = f && Number.isFinite(f.age_seconds) && f.age_seconds >= 0 && f.age_seconds <= 120;
  const fresh = age >= -5 && age <= 120;
  if (!fresh && !(recent && f.online === true)) return {label: own || f ? 'Sin señal reciente' : 'Señal no disponible'};
  const item = own && now.item;
  // El censo registra los bucles que /now agrupa. Una señal nueva con otra pieza invalida el previo anterior.
  const newer = recent && f.online === true && f.age_seconds < age;
  if (!item || now.standby || item.visible === false || (newer && (!f.showing_id || f.showing_id !== item.id)))
    return {label:'En línea · esperando la pieza del Fold8'};
  const id = String(item.id || '').replace(/^stock-/, '');
  const title = String(item.title || 'Contenido del Fold8').slice(0,160);
  if (!/^\d{12,14}-[a-z0-9_-]{2,64}$/i.test(id) || !['image','video'].includes(item.type))
    return {label: 'En línea · sin previo compatible', title};
  const paused = item.playback?.paused ?? now.device?.display?.playbackPaused ?? false;
  const base = Number(item.playback?.seconds ?? item.position) || 0;
  const seconds = Math.max(0, paused ? base : newer && age >= (item.dur || 120) ? f.age_seconds : base + age);
  return {id, label: paused ? 'En pausa' : 'En emisión', title, paused, seconds, kind:item.type,
    src: item.type === 'image' ? store + '/stock/asset/' + id : stock + id + '/asset.mp4'};
}

export function followAndroid({face, output, faceTexture, status, physical}) {
  const ctx = face.getContext('2d');
  let media, key, pending = false, timeout;
  function paint(source) {
    ctx.fillStyle = '#05080e';
    ctx.fillRect(0, 0, face.width, face.height);
    if (source) {
      const w = source.videoWidth || source.naturalWidth, h = source.videoHeight || source.naturalHeight;
      if (!w || !h) return;
      const scale = Math.min(face.width / w, face.height / h);
      ctx.drawImage(source, (face.width-w*scale)/2, (face.height-h*scale)/2, w*scale, h*scale);
    }
    output?.drawImage(face, 0, 0);
    faceTexture.needsUpdate = true;
  }
  function stop() {
    const old = media;
    media = null; key = null;
    if (old) { old.pause?.(); old.removeAttribute('src'); old.load?.(); }
    paint(null);
  }
  function update(s) {
    physical.textContent = 'Fold8 · Android · ' + s.label;
    status.textContent = s.title || 'Canal #fold8';
    if (!s.id) { stop(); return; }
    function sync() {
      if (media !== el || el.readyState < 1) return;
      const t = el.duration > 0 ? s.seconds % el.duration : s.seconds;
      if (Math.abs(el.currentTime - t) > 1.5) el.currentTime = t;
      if (s.paused) el.pause();
      else if (el.paused) el.play().catch(() => { if (media === el) physical.textContent = 'Fold8 · previo en pausa'; });
    }
    if (key !== s.src) {
      stop();
      key = s.src;
      media = document.createElement(s.kind === 'image' ? 'img' : 'video');
      const current = media;
      media.crossOrigin = 'anonymous';
      media.onerror = () => {
        if (media !== current) return;
        stop(); physical.textContent = 'Fold8 · ' + s.label + ' · previo no disponible';
      };
      if (s.kind === 'image') media.onload = () => { if (media === current) paint(current); };
      else {
        media.muted = true; media.playsInline = true; media.loop = true;
        media.onloadedmetadata = sync;
        media.onloadeddata = media.onseeked = () => { if (media === current) paint(current); };
      }
      media.src = s.src;
    }
    const el = media;
    if (s.kind === 'video') sync();
  }
  async function get(path) {
    try {
      const r = await fetch(store + path, {cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(6000)});
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }
  async function poll() {
    if (pending || document.hidden) return;
    clearTimeout(timeout);
    pending = true;
    try {
      const [now, fleet] = await Promise.all([get('/signage/now?screen=' + CHANNEL), get('/signage/screens')]);
      if (!document.hidden) update(nativeState(now, fleet));
    } finally {
      pending = false;
      if (!document.hidden) timeout = setTimeout(poll, 8000);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(timeout); media?.pause?.(); }
    else void poll();
  });
  void poll();
  let last = 0;
  return time => {
    if (!document.hidden && media?.readyState >= 2 && !media.paused && time-last > 40) {
      paint(media); last = time;
    }
  };
}
