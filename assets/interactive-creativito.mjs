import {montarEscena} from './creativito/win95-asistente-escena.mjs';
import {traducir} from './creativito/idioma.mjs';
import {STUDIO,EDITORS,trusted,acceptsPNG,designDraft,compose,decode,addLink} from './creativito/design.mjs';

const ns = 'http://www.w3.org/2000/svg';
const demo = 'Dibuja el logo de Admira';
const demoPattern = /^(?:(?:dibuja(?:r)?|draw)\s+)?(?:(?:el|the)\s+)?(?:logo de admira|admira logo)[.!]?$/i;
const asset = path => new URL('./creativito/'+path,import.meta.url).href;
const svg = name => document.createElementNS(ns,name);

async function localLogo() {
  const response = await fetch(asset('admira-logo-retro.svg'));
  if (!response.ok) throw Error();
  const doc = new DOMParser().parseFromString(await response.text(),'image/svg+xml');
  const logo = svg('svg');
  logo.setAttribute('viewBox','0 0 119 25');
  for (const rect of doc.querySelectorAll('rect')) {
    const piece = svg('rect');
    for (const key of ['x','y','width','height']) piece.setAttribute(key,rect.getAttribute(key));
    piece.setAttribute('fill','#689840');
    logo.append(piece);
  }
  if (!logo.childElementCount) throw Error();
  logo.setAttribute('width','1190');
  logo.setAttribute('height','250');
  const src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(logo));
  logo.removeAttribute('width');
  logo.removeAttribute('height');
  return {img:await decode(src),logo};
}

function layout(t) {
  return `<link rel="stylesheet" href="${asset('workshop.css')}">
  <dialog aria-labelledby="name">
    <header><div><small>Admira Studio / ${t('Asistente creativo','Creative assistant')}</small>
      <h2 id="name">Creativito</h2></div>
      <button type="button" id="quiz">${t("Quiz de Stock","Stock quiz")}</button>
      <button id="close" aria-label="${t('Cerrar','Close')}">×</button></header>
    <main>
      <section>
        <form>
          <label class="step" for="brief">01 / ${t('¿Qué quieres diseñar?','What should I draw?')}</label>
          <textarea id="brief" rows="2" required maxlength="800" autofocus></textarea>
          <div class="row actions">
            <button type="submit" id="send"></button>
            <button type="button" id="example">${t('Probar logo de Admira','Try the Admira logo')}</button>
            <button type="button" id="cancel" hidden>${t('Cancelar espera','Stop waiting')}</button>
          </div>
        </form>
        <div id="asistf"><div class="asist-cara"></div></div>
        <p id="status" role="status" class="note"></p>
        <details><summary>${t('Cómo funciona','How it works')}</summary>
          <p>${t('El ejemplo se dibuja aquí. Para otro diseño se abre Admira Studio con tu encargo. Confirma con Diseñar y elige Usar en AInimation. El proyecto se queda en el editor.','The demo runs here. For another design, Admira Studio opens with your brief. Press Design and then Use in AInimation. Your project stays in the editor.')}</p>
          <p>${t('El dibujo y la imagen se guardan en una sola capa. Guarda una copia para conservar el original.','The drawing and the image are saved as one layer. Save a copy to keep the original.')}</p>
        </details>
      </section>
      <section>
        <label class="step" for="screen">02 / ${t('Pantalla de destino','Target screen')}</label>
        <select id="screen"></select>
        <div id="stage"><iframe title="${t('Prueba interactiva','Interactive preview')}" sandbox="allow-scripts"></iframe></div>
        <div class="adjust">${[['size',t('Tamaño','Size')],['x',t('Horizontal','Horizontal')],['y',t('Vertical','Vertical')]].map(([key,label]) =>
          `<label>${label}<output for="${key}"></output><input type="range" min="${key==='size'?5:0}" max="100" id="${key}"></label>`).join('')}</div>
        <label id="action" hidden>${t('Al tocar el dibujo','On tap')}<select id="link"></select></label>
      </section>
    </main>
    <footer><span class="notice" role="status"></span>
      <button id="copy" disabled>${t('Guardar como copia','Save a copy')}</button>
      <button id="apply" disabled>${t('Aplicar a pantalla','Apply to screen')}</button>
    </footer>
  </dialog>`;
}

export function openCreativito({project,selected,brief,preview,save,onQuiz}) {
  const en = document.documentElement.lang === 'en', t = (es,english) => en ? english : es;
  const host = document.createElement('div'), root = host.attachShadow({mode:'open'});
  host.id = 'creativeWorkshop';
  root.innerHTML = layout(t);
  document.body.append(host);
  const el = key => root.querySelector(key);
  const dialog = el('dialog'), input = el('#brief'), screen = el('#screen'), frame = el('iframe');
  const notice = el('.notice'), send = el('#send'), cancel = el('#cancel');
  const canvas = document.createElement('div');
  canvas.className = 'lienzo';
  const actor = montarEscena(el('.asist-cara'),canvas);
  if (en) traducir(el('#asistf'));
  const sliders = [...root.querySelectorAll('input[type=range]')];
  const example = t(demo,'Draw the Admira logo');
  const target = () => project.scenes.find(s => s.id === screen.value);
  const status = (text,error=false) => {
    el('#status').textContent = text;
    el('#status').dataset.error = String(error);
  };
  let art, candidate, pending, sequence = 0, renderId = 0, debounce;
  let cachedSource, cachedImage;
  function enable(enabled) {
    el('#apply').disabled = el('#copy').disabled = !enabled;
    for (const slider of sliders) slider.disabled = !art;
  }
  function bounds() {
    const hotspots = project.presentation === 'hotspots';
    // El título y el cuerpo de las tarjetas ocupan el primer 52%. Aprovecha el hueco bajo los botones.
    const bottom = 100-(58 + target().buttons.length*6.4);
    const ratio = ({portrait:9/16,landscape:16/9,square:1})[project.orientation];
    el('#size').value = hotspots ? 75 : Math.max(12, Math.min(64, (bottom-4)*(art?.ratio || 4)/ratio));
    el('#x').value = 50;
    el('#y').value = hotspots ? 50 : 96;
  }
  async function paint() {
    const ticket = ++renderId;
    clearTimeout(debounce);
    candidate = null;
    enable(false);
    const params = {};
    for (const slider of sliders) {
      params[slider.id] = Number(slider.value);
      slider.previousElementSibling.textContent = slider.value+'%';
    }
    const scene = target();
    if (project.presentation === 'cafeteria') {
      notice.textContent = t('La cafetería usa el catálogo. Abre un proyecto de pantallas para aplicar dibujos.','Cafeteria uses its own catalog. Open a screen project to apply drawings.');
      return;
    }
    try {
      let draft = project;
      if (art) {
        const original = scene.image;
        if (cachedSource !== original) {
          const image = original ? await decode(original) : null;
          if (ticket !== renderId) return;
          cachedSource = original;
          cachedImage = image;
        }
        const {image,box} = compose(project.orientation,cachedImage,art.img,art.ratio,params);
        draft = designDraft(project,scene.id,image,art.label);
        const link = el('#link');
        if (link.value && !addLink(draft,scene.id,link.value,box,link.selectedOptions[0].textContent)) {
          frame.srcdoc = preview({...draft,start:scene.id});
          notice.dataset.error = 'true';
          notice.textContent = t('Zona ocupada o límite de 24 zonas. Mueve el dibujo o quita el enlace.','Area occupied or 24-zone limit reached. Move the drawing or remove the link.');
          return;
        }
      }
      frame.srcdoc = preview({...draft,start:scene.id});
      notice.dataset.error = 'false';
      notice.textContent = scene.image && art
        ? t('El dibujo se unirá a la imagen actual.','The drawing will be merged with this image.')
        : t('Vista previa · sin guardar','Preview · unsaved');
      if (art) { candidate = draft; enable(true); }
    } catch {
      if (ticket !== renderId) return;
      frame.removeAttribute('srcdoc');
      notice.dataset.error = 'true';
      notice.textContent = t('No se pudo preparar la pantalla. Revisa la imagen y el proyecto.','Cannot prepare the screen. Check the image and project.');
    }
  }
  function disconnect() {
    clearInterval(pending?.timer);
    pending = null;
    cancel.hidden = true;
    send.disabled = false;
  }
  function clearDrawing() {
    sequence++; renderId++;
    disconnect();
    actor.fallo();
    canvas.replaceChildren();
    candidate = art = null;
    enable(false);
    paint();
  }
  function fail(message) {
    clearDrawing();
    status(message,true);
  }
  async function draw(src) {
    const turn = ++sequence;
    try {
      const {img,logo} = src ? {img:await decode(src)} : await localLogo();
      if (turn !== sequence) return;
      const drawing = logo || svg('svg');
      if (!logo) {
        drawing.setAttribute('viewBox',`0 0 ${img.naturalWidth} ${img.naturalHeight}`);
        const bitmap = svg('image');
        bitmap.setAttribute('width',img.naturalWidth);
        bitmap.setAttribute('height',img.naturalHeight);
        bitmap.setAttribute('href',src);
        drawing.append(bitmap);
      }
      art = {img,ratio:img.naturalWidth/img.naturalHeight,label:src?'Creativito':t('Logo de Admira','Admira logo')};
      canvas.replaceChildren(drawing);
      actor.dibujar(drawing,()=>{});
      bounds();
      await paint();
      if (turn !== sequence) return;
      status(src ? t('Dibujo recibido. Ajusta la posición y prueba los botones.','Drawing received. Adjust the position and try the buttons.')
        : t('Demo local de Admira. Ajusta el tamaño y prueba los botones.','Local Admira demo. Adjust the size and try the buttons.'));
      return true;
    } catch {
      if (turn === sequence) fail(t('No se pudo abrir el dibujo. Vuelve a intentarlo.','Could not load the drawing. Try again.'));
    }
  }
  function label() {
    el('#example').hidden = demoPattern.test(input.value.trim());
    send.textContent = demoPattern.test(input.value.trim()) ? t('Dibujar','Draw') : t('Abrir en Admira Studio ↗','Open in Admira Studio ↗');
  }
  function start() {
    const brief = input.value.trim();
    if (!brief || pending) { input.focus(); return; }
    clearDrawing();
    if (demoPattern.test(brief)) return draw();
    if (!EDITORS.includes(location.origin)) return fail(t('Abre el editor publicado de AInimation para conectar con Studio.','Open the published AInimation editor to connect to Studio.'));
    const id = crypto.randomUUID(), url = new URL('/creativito/',STUDIO);
    url.search = new URLSearchParams({ainimation:id,editor:location.host,lang:en?'en':'es'});
    const peer = window.open(url.href,'_blank');
    if (!peer) return fail(t('Permite abrir la pestaña de Admira Studio y vuelve a intentarlo.','Allow the Admira Studio tab and try again.'));
    pending = {id,peer,brief,since:Date.now()};
    cancel.hidden = false;
    send.disabled = true;
    actor.pensar();
    status(t('Abre sesión en Admira Studio y confirma el diseño allí.','Sign in to Admira Studio and confirm your design there.'));
    pending.timer = setInterval(()=>{
      if (peer.closed || Date.now()-pending.since > 300000)
        fail(t('Se perdió la conexión con Studio. Se conserva tu texto.','Studio disconnected. Your brief was kept.'));
    },1000);
  }
  async function receive(event) {
    if (!trusted(event,pending)) return;
    const {type,image} = event.data;
    const {id,peer,brief} = pending;
    if (type === 'creativito:ready' && !pending.sent) {
      pending.sent = true;
      peer.postMessage({type:'ain:brief',id,brief},STUDIO);
    } else if (type === 'creativito:connected' && pending.sent) {
      pending.connected = true;
      status(t('En Studio pulsa Diseñar y luego Usar en AInimation.','In Studio press Design, then Use in AInimation.'));
    } else if (type === 'creativito:drawing' && pending.connected) {
      disconnect();
      if (!acceptsPNG(image)) return fail(t('Imagen de Studio no válida.','Invalid Studio image.'));
      if (await draw(image)) peer.postMessage({type:'ain:accepted',id},STUDIO);
    }
  }
  window.addEventListener('message',receive);
  // El panel de Experto también escucha Escape en captura. Primero cierra la mesa modal.
  const escape = event => {
    if (event.key !== 'Escape' || event.isComposing || !dialog.open) return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  };
  window.addEventListener('keydown',escape,true);
  const signedOut = () => dialog.close();
  window.addEventListener('interactive-signed-out',signedOut);
  dialog.onclose = () => {
    disconnect();
    sequence++; renderId++;
    clearTimeout(debounce);
    actor.destruir();
    window.removeEventListener('message',receive);
    window.removeEventListener('keydown',escape,true);
    window.removeEventListener('interactive-signed-out',signedOut);
    host.remove();
  };
  el('#quiz').hidden = !onQuiz;
  el('#quiz').onclick = () => { dialog.close(); onQuiz(); };
  el('#close').onclick = () => dialog.close();
  el('form').onsubmit = event => {event.preventDefault();start();};
  cancel.onclick = () => fail(t('Espera cancelada. El encargo de Studio se gestiona en su pestaña.','Stopped waiting. Manage your Studio request in its tab.'));
  el('#example').onclick = () => {input.value = example;label();start();};
  input.oninput = () => {
    label();
    if (pending || art || candidate) clearDrawing();
    else sequence++;
    status(t('Revisa el encargo antes de enviarlo.','Review your brief before sending it.'));
  };
  for (const [i,s] of project.scenes.entries()) screen.add(new Option((i+1)+' · '+s.title,s.id));
  screen.value = selected;
  if (project.presentation === 'hotspots') {
    el('#action').hidden = false;
    const link = el('#link');
    link.add(new Option(t('Sin acción','No action'),''));
    for (const [i,s] of project.scenes.entries()) link.add(new Option((i+1)+' · '+s.title,s.id));
    link.onchange = paint;
  }
  screen.onchange = () => {el('#link').value='';bounds();paint();};
  el('#stage').style.setProperty('--ratio',({landscape:16/9,portrait:9/16,square:1})[project.orientation]);
  for (const slider of sliders) slider.oninput = () => {
    slider.previousElementSibling.textContent = slider.value+'%';
    candidate = null; renderId++;
    enable(false);
    clearTimeout(debounce);
    debounce = setTimeout(paint,90);
  };
  for (const key of ['copy','apply']) el('#'+key).onclick = () => {
    if (!candidate) return;
    const result = save(candidate,screen.value,key==='copy');
    if (result.ok) dialog.close();
    else { notice.dataset.error = 'true'; notice.textContent = result.error; }
  };
  input.value = brief || example;
  label(); bounds(); enable(false);
  dialog.showModal();
  input.select();
  if (demoPattern.test(input.value.trim())) start();
  else {
    paint();
    status(t('Revisa tu encargo. Solo el texto se enviará a Studio.','Review your brief. Only the text will be sent to Studio.'));
  }
}
