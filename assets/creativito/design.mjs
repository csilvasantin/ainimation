// Solo un PNG acotado viaja desde la ventana de Admira Studio. El proyecto no sale del editor.
export const STUDIO = 'https://admira.studio';
export const EDITORS = ['https://ainimation.studio','https://www.ainimation.studio'];
export function trusted(event, channel) {
  return !!channel?.peer && event.origin === STUDIO && event.source === channel.peer &&
    event.data?.id === channel.id;
}

export function acceptsPNG(data) {
  if (typeof data !== 'string' || data.length > 820000 ||
      !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  try {
    const header = atob(data.slice(22,54));
    const dim = i => [...header.slice(i,i+4)].reduce((v,b) => v*256+b.charCodeAt(0),0);
    return header.slice(12,16) === 'IHDR' && dim(16) === 1200 && dim(20)>0 && dim(20)<=800;
  } catch { return false; }
}

export function designDraft(project, id, image, alt) {
  const draft = structuredClone(project);
  if (draft.presentation === 'cafeteria') throw Error('Cafetería usa su propio catálogo.');
  const scene = draft.scenes.find(s => s.id === id);
  if (!scene) throw Error('Pantalla no disponible.');
  scene.image = image;
  scene.imageAlt = [scene.imageAlt,alt].filter(Boolean).join(' · ').slice(0,200);
  return draft;
}

// Con una foto preexistente se conserva su proporción exacta, también para las zonas táctiles.
// Las coordenadas describen el espacio libre. Incluso en los extremos cabe todo el dibujo.
export function placement(width,height,ratio,{size,x,y}) {
  const w = Math.min(width, height * ratio) * size / 100, h = w/ratio;
  return [(width-w)*x/100,(height-h)*y/100,w,h];
}

export function addLink(draft, id, target, box, label) {
  const scene = draft.scenes.find(s => s.id === id);
  if (!scene || draft.presentation !== 'hotspots' || !draft.scenes.some(s => s.id === target)) return false;
  const [x,y,w,h] = box;
  const zones = scene.hotspots ?? [];
  if (zones.length >= 24 || zones.some(z => z.x < x+w && z.x+z.w > x && z.y < y+h && z.y+z.h > y)) return false;
  scene.hotspots = [...zones,{label:label.slice(0,80),target,x,y,w:Math.min(w,100-x),h:Math.min(h,100-y)}];
  return true;
}

export async function decode(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

export function compose(orientation, background, drawing, ratio, settings) {
  const [w,h] = background ? [background.naturalWidth,background.naturalHeight] :
    ({portrait:[900,1600],landscape:[1600,900],square:[1200,1200]})[orientation];
  const canvas = document.createElement('canvas');
  for (const limit of [1920,1440,1080,800]) {
    const k = Math.min(1,limit/Math.max(w,h));
    canvas.width = Math.max(1,Math.round(w*k));
    canvas.height = Math.max(1,Math.round(h*k));
    const ctx = canvas.getContext('2d');
    if (background) ctx.drawImage(background,0,0,canvas.width,canvas.height);
    const rect = placement(canvas.width,canvas.height,ratio,settings);
    ctx.drawImage(drawing,...rect);
    const box = rect.map((value,i) => value*100/(i%2 ? canvas.height : canvas.width));
    for (const type of ['image/png','image/webp']) {
      const result = canvas.toDataURL(type,.91);
      if (result.startsWith('data:image/') && result.length <= 800000) return {image:result,box};
    }
  }
  throw Error('Imagen demasiado grande.');
}
