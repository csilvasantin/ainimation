import {mountCafeEditor} from './interactive-cafeteria-editor.mjs?v=cafe-stock-picker-1';
import {cafeteriaCatalog} from './interactive-cafeteria.mjs?v=cafe-stock-1';
import {createDemoCopy} from './interactive-demo-project.mjs';
import {sortedImages,prepareImage,projectFromImages,appendProjectImages,MAX_IMAGES} from './interactive-image-import.mjs';
// Keep the new synchronization controls and their scope implementation together.
const cloudModule=new URL('./interactive-cloud.mjs',import.meta.url);
cloudModule.search=new URL(import.meta.url).search;
const {syncLibrary}=await import(cloudModule.href);
const conflictsModule=new URL('./interactive-conflicts.mjs',import.meta.url);conflictsModule.search=new URL(import.meta.url).search;
const {mountConflictComparison}=await import(conflictsModule.href);
const authModule=new URL('./interactive-auth.mjs',import.meta.url);authModule.search=new URL(import.meta.url).search;
const {mountGoogleAuth}=await import(authModule.href);
const directorWorkspaceModule=new URL('./interactive-director-workspace.mjs',import.meta.url);directorWorkspaceModule.search=new URL(import.meta.url).search;
const {mountDirectorWorkspace}=await import(directorWorkspaceModule.href);
import {prepareDirector,restoreDirectorWorkspace} from './interactive-director-bridge.mjs?v=player-2';
const deliveryModule=new URL('./interactive-delivery.mjs?v=five-touch-1',import.meta.url);deliveryModule.search=new URL(import.meta.url).search;
const {mountInteractiveDelivery}=await import(deliveryModule.href);
import {template,validate,playerHtml} from './interactive-project.mjs?v=quiz-1';
const libraryModule=new URL('./interactive-library.mjs',import.meta.url);libraryModule.search=new URL(import.meta.url).search;
const {loadLibrary,readLibrary,updateProject,createProject,openProject,duplicateProject,renameProject,LIBRARY_KEY}=await import(libraryModule.href);
const $=id=>document.getElementById(id),status=$('status');
let storage;try{storage=localStorage;}catch{}
const loaded=loadLibrary(storage);
let library=loaded.ok?loaded.data:null,activeId=library?.activeId,activeRecord=library?.projects.find(x=>x.id===activeId),revision=activeRecord?.revision;
let project=activeRecord?.project||template(),selected=project.start,dirty=false,directorWorkspace;
function announce(message,error=false){status.textContent=message;status.dataset.error=String(error);}
const current=()=>project.scenes.find(s=>s.id===selected);
function option(label,value){const n=document.createElement('option');n.textContent=label;n.value=value;return n;}
function targets(select,value){select.replaceChildren(...project.scenes.map(s=>option(s.title,s.id)));select.value=value;}
function updatePreview(){try{$('player').srcdoc=playerHtml(project);$('device').className='device '+project.orientation;}catch(e){announce(e.message,true);}}
function persist(){dirty=true;try{validate(project);}catch(e){announce(e.message+' El último proyecto válido se conserva.',true);return false;}const result=updateProject(storage,activeId,project,revision);if(result.ok){library=result.data;revision=library.projects.find(x=>x.id===activeId).revision;dirty=false;renderLibrary();if(cloudToken)$('cloudStatus').textContent='Cambios guardados en este navegador. Pulsa sincronizar para actualizarlos en la nube.';announce('Guardado en tu biblioteca · '+new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}));return true;}announce(result.error+' Usa «Guardar archivo» antes de recargar.',true);return false;}
function activate(result){if(!result.ok){announce(result.error,true);return false;}library=result.data;activeId=library.activeId;const record=library.projects.find(x=>x.id===activeId);revision=record.revision;project=structuredClone(record.project);selected=project.start;dirty=false;render();renderLibrary();return true;}
function renderLibrary(){const parent=$('libraryList');parent.replaceChildren();if(!library){const p=document.createElement('p');p.className='hint';p.textContent='La biblioteca no está disponible. Puedes seguir editando y descargar un archivo.';parent.append(p);return;}for(const record of library.projects){const card=document.createElement('article');card.className='library-card';card.dataset.active=String(record.id===activeId);const badge=document.createElement('span');badge.className='active-label';badge.textContent=record.id===activeId?'EDITANDO AHORA':'PROYECTO GUARDADO';const h=document.createElement('h3');h.textContent=record.project.title;const info=document.createElement('p');info.className='hint';info.textContent=record.project.scenes.length+' pantallas · '+({portrait:'Vertical',landscape:'Horizontal',square:'Cuadrado'}[record.project.orientation]);const actions=document.createElement('div');actions.className='tools';const open=document.createElement('button');open.textContent=record.id===activeId?'Abierto':'Abrir';open.setAttribute('aria-label','Abrir '+record.project.title);open.setAttribute('aria-current',String(record.id===activeId));open.onclick=()=>{if(dirty&&!persist())return;if(activate(openProject(storage,record.id)))announce('Proyecto recuperado: '+project.title);};const dup=document.createElement('button');dup.textContent='Duplicar';dup.setAttribute('aria-label','Duplicar '+record.project.title);dup.onclick=()=>{if(!persist())return;if(activate(duplicateProject(storage,record.id)))announce('Copia independiente creada: '+project.title);};const rename=document.createElement('button');rename.textContent='Renombrar';rename.setAttribute('aria-label','Renombrar '+record.project.title);rename.onclick=()=>{if(!persist())return;const fresh=library.projects.find(x=>x.id===record.id);renaming={id:record.id,revision:fresh.revision};$('renameTitle').value=fresh.project.title;$('renameError').textContent='';$('renameDialog').showModal();$('renameTitle').focus();};actions.append(open,dup,rename);card.append(badge,h,info,actions);parent.append(card);}}
let renaming;
$('renameCancel').onclick=()=>$('renameDialog').close();
$('renameForm').onsubmit=e=>{e.preventDefault();const result=renameProject(storage,renaming.id,$('renameTitle').value,renaming.revision);if(!result.ok){$('renameError').textContent=result.error;return;}library=result.data;if(renaming.id===activeId){const record=library.projects.find(x=>x.id===activeId);project=structuredClone(record.project);revision=record.revision;render();}renderLibrary();$('renameDialog').close();announce('Nombre guardado.');};

function projectFromMenu(title,lines,orientation,en=false){
 const name=title.trim();
 if(!name||name.length>80)throw Error(en?'Enter a project name (up to 80 characters).':'Escribe un nombre de hasta 80 caracteres.');
 const rows=lines.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 if(!rows.length||rows.length>6)throw Error(en?'Enter 1 to 6 options.':'Escribe entre 1 y 6 opciones.');
 const seen=new Set(),draft=template('blank');
 draft.title=name;draft.orientation=orientation;
 const menu={id:draft.start,title:name,body:en?'Choose an option':'Toca una opción',buttons:[]};
 draft.scenes=[menu];
 for(const row of rows){
  const split=row.indexOf('|');
  const label=(split<0?row:row.slice(0,split)).trim();
  const body=split<0?'':row.slice(split+1).trim();
  const key=label.normalize('NFC').toLowerCase();
  if(!label||label.length>80||body.length>500)throw Error(en?'Each option needs a label (up to 80 characters) and optional text (up to 500).':'Cada opción necesita un nombre de hasta 80 caracteres y admite un texto de hasta 500.');
  if(seen.has(key))throw Error((en?'Duplicate option: ':'Opción repetida: ')+label);
  seen.add(key);
  const id='opcion-'+seen.size;
  menu.buttons.push({label,target:id});
  draft.scenes.push({id,title:label,body,buttons:[{label:en?'Back to menu':'Volver al menú',target:menu.id}]});
 }
 return validate(draft);
}
function mountMenuCreator(){
 const trigger=document.createElement('button');
 trigger.type='button';trigger.id='createFromList';
 const translate=()=>{trigger.textContent=document.documentElement.lang==='en'?'+ Create from a list':'+ Crear desde una lista';};
 translate();
 new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 $('newProject').before(trigger);
 const dialog=document.createElement('dialog');
 dialog.id='menuCreator';dialog.setAttribute('aria-labelledby','menuHeading');
 dialog.style.width='min(32rem, 92vw)';
 document.body.append(dialog);
 trigger.onclick=()=>{
  const en=document.documentElement.lang==='en';
  dialog.innerHTML='<form><h2 id="menuHeading">'+(en?'Create from a list':'Crear desde una lista')+'</h2>'+
   '<label>'+(en?'Menu title':'Título del menú')+'<input name="menuName" maxlength="80" required autofocus></label>'+
   '<label>'+(en?'Screen format':'Formato de pantalla')+'<select name="screenFormat"><option value="portrait">'+(en?'Portrait':'Vertical')+' · 9:16</option><option value="landscape">'+(en?'Landscape':'Horizontal')+' · 16:9</option><option value="square">'+(en?'Square':'Cuadrado')+' · 1:1</option></select></label>'+
   '<label>'+(en?'Options · one per line (1–6)':'Opciones · una por línea (1–6)')+'<textarea name="choices" rows="6" required aria-describedby="choiceHelp"></textarea></label>'+
   '<p class="hint" id="choiceHelp">'+(en?'Use | to add text to each screen. Each has a back button.':'Usa | para añadir texto a cada pantalla. Todas tendrán un botón de vuelta.')+'</p>'+
   '<p role="alert"></p><div class="tools"><button type="button">'+(en?'Cancel':'Cancelar')+'</button><button type="submit" class="primary"></button></div></form>';
  const form=dialog.querySelector('form'),{menuName,screenFormat,choices}=form.elements;
  const submit=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');
  menuName.placeholder=en?'Tap and choose':'Toca y Elige';
  screenFormat.value=project.orientation;
  choices.placeholder=en?'Offers | See this week’s deals\nNew arrivals\nDirections':'Ofertas | Descubre las ofertas de la semana\nNovedades\nCómo llegar';
  function refresh(){
   const count=choices.value.split(/\r?\n/).filter(line=>line.trim()).length;
   submit.textContent=count>0&&count<=6?(en?'Create '+(count+1)+' screens':'Crear '+(count+1)+' pantallas'):(en?'Create project':'Crear proyecto');
   error.textContent='';
  }
  refresh();form.oninput=refresh;
  form.querySelector('[type=button]').onclick=()=>dialog.close();
  form.onsubmit=event=>{
   event.preventDefault();
   try{
    const next=projectFromMenu(menuName.value,choices.value,screenFormat.value,en);
    if(dirty&&!persist()){error.textContent=status.textContent;return;}
    if(!activate(createProject(storage,next))){error.textContent=status.textContent;return;}
    dialog.close();
    announce(en?'Menu created in your library.':'Menú creado en tu biblioteca.');
    $('sceneTitle').focus();
   }catch(e){error.textContent=e.message;}
  };
  dialog.showModal();
 };
}
mountMenuCreator();

$('newProject').onclick=()=>{if(!persist())return;if(activate(createProject(storage,template('blank'))))announce('Nuevo proyecto creado. El anterior sigue en tu biblioteca.');};
window.addEventListener('storage',e=>{if(e.key!==LIBRARY_KEY||directorWorkspace?.ownsStorageEvent(e))return;const latest=readLibrary(storage);if(latest.ok){library=latest.data;renderLibrary();}announce('La biblioteca ha cambiado en otra pestaña. Guarda un archivo si tienes cambios y recarga antes de seguir.',true);});
function quizList(){
 const isQuiz=!!project.quiz, en=document.documentElement.lang==='en';
 const editor=$('sceneName').closest('.editor');
 editor.classList.toggle('quiz-mode',isQuiz);
 $('add').hidden=isQuiz;
 $('start').disabled=isQuiz;
 if(!isQuiz)return false;
 const ol=$('scenes');
 ol.replaceChildren();
 $('scenesHeading').textContent=en?'02 / QUESTIONS':'02 / PREGUNTAS';
 let panel=$('quizPanel');
 if(!panel){
   panel=document.createElement('section');
   panel.id='quizPanel';
   editor.prepend(panel);
 }
 const meta=document.createElement('p'), title=document.createElement('h2'), summary=document.createElement('p'), edit=document.createElement('button');
 meta.className='eyebrow';
 meta.textContent='Creativito / Stock #'+project.quiz.video.num+(project.quiz.capsule?' · Cuñao #'+project.quiz.capsule:'');
 title.textContent=project.quiz.video.title;
 const questions=project.scenes.filter(s=>/^q\d+$/.test(s.id));
 summary.textContent=questions.length+(en?' questions · Answers and score':' preguntas · Respuestas y puntuación');
 edit.id='editQuiz';
 edit.textContent=en?'Edit quiz':'Editar quiz';
 edit.onclick=()=>openQuiz('',true);
 panel.replaceChildren(meta,title,summary,edit);
 for(const [index,q] of questions.entries()){
   const li=document.createElement('li'),b=document.createElement('button'),n=document.createElement('span');
   n.className='number';n.textContent=String(index+1).padStart(2,'0');
   b.append(n,q.title);
   b.onclick=()=>openQuiz('',true,index);
   li.append(b);ol.append(li);
 }
 return true;
}
function list(){if(quizList())return;const ol=$('scenes');ol.replaceChildren();project.scenes.forEach((s,i)=>{const li=document.createElement('li'),b=document.createElement('button'),num=document.createElement('span'),name=document.createElement('span');num.className='number';num.textContent=String(i+1).padStart(2,'0');name.textContent=s.title;b.append(num,name);b.setAttribute('aria-current',String(s.id===selected));b.onclick=()=>{selected=s.id;render();};li.append(b);ol.append(li);});targets($('start'),project.start);$('remove').disabled=project.scenes.length===1||selected===project.start;$('add').disabled=project.scenes.length>=MAX_IMAGES;}
function changed(){persist();list();updatePreview();}
function renderButtons(){const parent=$('buttons');parent.replaceChildren();current().buttons.forEach((button,i)=>{const row=document.createElement('div');row.className='button-row';const l=document.createElement('label');l.textContent='Texto del botón '+(i+1);const input=document.createElement('input');input.maxLength=80;input.value=button.label;input.addEventListener('input',()=>{button.label=input.value;changed();});l.append(input);const dest=document.createElement('label');dest.textContent='Ir a pantalla';const select=document.createElement('select');targets(select,button.target);select.onchange=()=>{button.target=select.value;changed();};dest.append(select);const remove=document.createElement('button');remove.className='quiet';remove.textContent='Quitar botón';remove.onclick=()=>{current().buttons.splice(i,1);changed();renderButtons();};row.append(l,dest,remove);parent.append(row);});$('addButton').disabled=current().buttons.length>=6;}
function renderHotspots(){const parent=$('hotspots');parent.replaceChildren();(current().hotspots||[]).forEach((zone,i)=>{const row=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Zona '+(i+1);row.append(legend);const label=document.createElement('label'),input=document.createElement('input');label.textContent='Nombre accesible';input.value=zone.label;input.maxLength=80;input.onchange=()=>{zone.label=input.value;changed();};label.append(input);row.append(label);const dest=document.createElement('label'),select=document.createElement('select');dest.textContent='Destino';targets(select,zone.target);select.onchange=()=>{zone.target=select.value;changed();};dest.append(select);row.append(dest);const coords=document.createElement('div');coords.className='hotspot-coordinates';for(const [key,name]of [['x','Izquierda'],['y','Arriba'],['w','Ancho'],['h','Alto']]){const l=document.createElement('label'),n=document.createElement('input');l.textContent=name+' %';n.type='number';n.min=key==='w'||key==='h'?'0.1':'0';n.max='100';n.step='0.1';n.value=zone[key];n.onchange=()=>{zone[key]=Number(n.value);changed();};l.append(n);coords.append(l);}row.append(coords);const remove=document.createElement('button');remove.textContent='Quitar zona';remove.onclick=()=>{current().hotspots.splice(i,1);changed();renderHotspots();};row.append(remove);parent.append(row);});$('addHotspot').disabled=!current().image||(current().hotspots?.length||0)>=24;}
$('addHotspot').onclick=()=>{(current().hotspots??=[]).push({label:'Nueva zona',target:project.start,x:10,y:10,w:20,h:15});project.presentation='hotspots';changed();renderHotspots();};
$('presentation').onchange=()=>{project.presentation=$('presentation').value;if(project.presentation==='cafeteria'&&!project.cafeteria)project.cafeteria=cafeteriaCatalog();changed();renderCafeCatalog();};
$('expandPlayer').onclick=()=>{const html=playerHtml(project);$('expandedPlayer').showModal();requestAnimationFrame(()=>{$('largePlayer').srcdoc=html;});};
$('closeExpandedPlayer').onclick=()=>{$('expandedPlayer').close();$('largePlayer').srcdoc='';};
function renderCafeCatalog(){const native=project.presentation==='cafeteria',panel=$('cafeCatalog');panel.hidden=!native;panel.parentElement.classList.toggle('native-cafeteria',native);$('scenesHeading').textContent=native?'02 / REFERENCIAS':'02 / PANTALLAS';if(native)mountCafeEditor($('catalogProducts'),project.cafeteria,changed,document.documentElement.lang);}
function render(){for(const k of ['title','orientation','color','resetSeconds'])$(k).value=project[k];if(!$('resetSeconds').value)$('resetSeconds').append(option(project.resetSeconds+' segundos',String(project.resetSeconds)));$('resetSeconds').value=String(project.resetSeconds);$('sceneName').textContent=current().title;$('sceneTitle').value=current().title;$('body').value=current().body;$('presentation').value=project.presentation||'cards';renderCafeCatalog();list();renderButtons();renderHotspots();updatePreview();renderReferenceMedia();}
for(const k of ['title','orientation','color','resetSeconds'])$(k).addEventListener(k==='title'?'input':'change',()=>{project[k]=k==='resetSeconds'?Number($(k).value):$(k).value;changed();});
$('sceneTitle').oninput=()=>{current().title=$('sceneTitle').value;$('sceneName').textContent=current().title;changed();};$('sceneTitle').onchange=renderButtons;
$('body').oninput=()=>{current().body=$('body').value;changed();};
$('start').onchange=()=>{project.start=$('start').value;changed();};
$('add').onclick=()=>{const id='pantalla-'+crypto.randomUUID();project.scenes.push({id,title:'Nueva pantalla',body:'Cuenta qué ocurre aquí.',buttons:[{label:'Volver al inicio',target:project.start}]});selected=id;changed();render();};
$('remove').onclick=()=>{const inbound=project.scenes.filter(s=>s.id!==selected&&[...s.buttons,...s.hotspots||[]].some(b=>b.target===selected));if(inbound.length){announce('Antes de eliminar, cambia los botones que llegan desde: '+inbound.map(s=>s.title).join(', ')+'.',true);return;}project.scenes=project.scenes.filter(s=>s.id!==selected);selected=project.start;changed();render();};
$('addButton').onclick=()=>{current().buttons.push({label:'Nuevo botón',target:project.start});changed();renderButtons();};
$('restart').onclick=updatePreview;
function download(name,type,content){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function filename(){return(project.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')||'interactivo').slice(0,60);}
$('json').onclick=()=>{try{const data=validate(project);download(filename()+'.json','application/json',JSON.stringify(data,null,2));announce('Archivo del proyecto preparado para descargar.');}catch(e){announce(e.message,true);}};
$('html').onclick=()=>{try{download(filename()+'.html','text/html',playerHtml(project));announce(project.quiz?'Quiz HTML preparado. Para ver el vídeo de Stock hace falta conexión.':'Interactivo HTML preparado: sin conexión, pedidos ni pagos reales.');}catch(e){announce(e.message,true);}};
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{const file=$('file').files[0];if(!file)return;try{if(file.size>24000000)throw Error('El proyecto supera el límite de 24 MB.');const next=validate(JSON.parse(await file.text()));if(!persist())return;if(activate(createProject(storage,next)))announce('Proyecto importado como una entrada nueva. El anterior se conserva.');}catch(e){announce('No se ha abierto el archivo: '+e.message+' Tu proyecto actual se conserva.',true);}finally{$('file').value='';}};
function confirmReplace(kind='plantilla'){return new Promise(resolve=>{const dialog=$('confirm');$('confirmTitle').textContent=kind==='proyecto'?'¿Abrir este proyecto?':'¿Crear desde una plantilla?';$('confirmAction').textContent=kind==='proyecto'?'Abrir proyecto':'Crear proyecto';dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue==='replace'),{once:true});dialog.showModal();});}
for(const [id,kind]of[['cafe','cafe'],['blank','blank']])$(id).onclick=async()=>{if(!await confirmReplace())return;if(!persist())return;if(activate(createProject(storage,template(kind))))announce('Proyecto creado desde la plantilla. El anterior se conserva.');};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
render();renderLibrary();announce(loaded.ok?'Biblioteca recuperada · '+library.projects.length+' proyecto(s) · '+project.title:loaded.error,!loaded.ok);

$('sceneImage').onchange=async()=>{const file=$('sceneImage').files[0],targetScene=current();if(!file)return;try{if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>600000)throw Error('Usa PNG, JPG o WebP de hasta 600 KB.');const value=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});if(!project.scenes.includes(targetScene))throw Error('La pantalla cambió durante la carga. Selecciona la imagen de nuevo.');targetScene.image=value;changed();}catch(e){announce(e.message,true);}finally{$('sceneImage').value='';}};
$('removeImage').onclick=()=>{if(current().hotspots?.length){announce('Quita primero las zonas táctiles de esta imagen.',true);return;}delete current().image;changed();};
// Endpoint is a reviewed deployment setting, never a URL supplied by a query parameter.
const cloudEndpoint=document.querySelector('meta[name="interactive-cloud-endpoint"]')?.content;
let cloudToken;
const provenanceModule=new URL('./interactive-provenance.mjs',import.meta.url);provenanceModule.search=new URL(import.meta.url).search;
const {mountDeviceNaming}=await import(provenanceModule.href);
mountDeviceNaming({status:$('cloudStatus'),storage});
const conflictComparison=mountConflictComparison({status:$('cloudStatus'),storage,endpoint:cloudEndpoint,onOpen:id=>{
 if(dirty||preparingImages||stagedImages.length)throw Error('Guarda o completa los cambios pendientes antes de abrir otra versión.');
 if(!activate(openProject(storage,id)))throw Error('No se ha podido abrir la versión. Tus proyectos se conservan.');
 announce('Versión abierta. La otra versión sigue en tu biblioteca.');
}});

async function runCloudSync(mode){
 if(!cloudToken)return;
 if(mode==='pull'&&(dirty||preparingImages||stagedImages.length)){$('cloudStatus').textContent='Guarda o completa los cambios pendientes antes de recuperar la biblioteca.';return;}
 if(mode!=='pull'&&dirty&&!persist())return;
 for(const id of ['cloudSync','cloudPull','cloudProjectSync'])$(id).disabled=true;
 let conflictPreserved=false;
 const conflictNotice='Conflicto detectado. Se han conservado ambas versiones: la de la nube y una «copia de este equipo» con tus cambios.';
 try{
  const options={...(mode==='pull'?{upload:false}:mode==='project'?{projectId:activeId}:{}),onConflicts:pairs=>{conflictPreserved=true;conflictComparison.remember(pairs);}};
  const data=await syncLibrary(storage,cloudEndpoint,cloudToken,fetch,options);
  if(dirty){$('cloudStatus').textContent=(conflictPreserved?conflictNotice+' ':'')+'La operación terminó. Tus cambios pendientes siguen en el editor; guárdalos en un archivo antes de recuperar la biblioteca.';return;}
  activate({ok:true,data});
  $('cloudStatus').textContent=conflictPreserved?conflictNotice:mode==='pull'?'Biblioteca recuperada de tu cuenta Google. Los proyectos locales se conservan.':mode==='project'?'Proyecto sincronizado con tu cuenta Google.':'Biblioteca sincronizada. Inicia sesión con esta misma cuenta en el otro dispositivo.';
 }catch(e){$('cloudStatus').textContent=(conflictPreserved?conflictNotice+' ':'')+e.message;}
 finally{for(const id of ['cloudSync','cloudPull','cloudProjectSync'])$(id).disabled=!cloudToken;}
}
$('cloudSync').onclick=()=>runCloudSync('all');
$('cloudPull').onclick=()=>runCloudSync('pull');
$('cloudProjectSync').onclick=()=>runCloudSync('project');
const cloudAuth=mountGoogleAuth({endpoint:cloudEndpoint,onVerified:token=>{cloudToken=token;window.dispatchEvent(new Event('interactive-authenticated'));},onSignedOut:()=>{cloudToken=null;window.dispatchEvent(new Event('interactive-signed-out'));}});
$('cloudLogout').onclick=()=>cloudAuth.signOut();

let stagedImages=[],stagedReferences=[],preparingImages=false;let appendTarget=null;const referencePreviews=new Map();
function renderImageImport(){const list=$('imagesList');list.replaceChildren();stagedImages.forEach((item,index)=>{const li=document.createElement('li'),img=document.createElement('img'),name=document.createElement('span'),actions=document.createElement('div');img.src=item.data;img.alt='Vista previa de '+item.name;name.textContent=String(index+1).padStart(2,'0')+' · '+item.name;actions.className='tools';for(const [label,delta]of [['Subir',-1],['Bajar',1]]){const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-label',label+' '+item.name);b.disabled=preparingImages||index+delta<0||index+delta>=stagedImages.length;b.onclick=()=>{[stagedImages[index],stagedImages[index+delta]]=[stagedImages[index+delta],stagedImages[index]];renderImageImport();};actions.append(b);}const remove=document.createElement('button');remove.textContent='Quitar';remove.disabled=preparingImages;remove.onclick=()=>{stagedImages.splice(index,1);renderImageImport();};actions.append(remove);li.append(img,name,actions);list.append(li);});for(const ref of stagedReferences){const li=document.createElement('li'),video=document.createElement('video'),caption=document.createElement('span');video.controls=true;video.preload='metadata';video.style.maxWidth='100%';video.src=referencePreviews.get(ref.id)||'';caption.textContent='Vídeo de referencia · '+ref.name;li.append(video,caption);list.append(li);}$('imagesCreate').disabled=$('imagesDownload').disabled=preparingImages||!stagedImages.length;$('imagesAppend').disabled=!!project.quiz||preparingImages||!stagedImages.length;$('imagesAppend').textContent='Añadir a «'+project.title+'»';$('imagesFiles').disabled=preparingImages;$('imagesCancel').disabled=preparingImages;}
$('uploadImages').onclick=()=>{renderImageImport();$('imagesStatus').textContent=stagedImages.length?stagedImages.length+' imágenes listas. Revisa el orden antes de crear el proyecto.':'Las imágenes se ordenan por nombre: 01, 02… 18. Puedes cambiar el orden aquí.';appendTarget={id:activeId,revision};$('imagesDialog').showModal();};
$('imagesCancel').onclick=()=>$('imagesDialog').close();
$('imagesDialog').addEventListener('cancel',e=>{if(preparingImages)e.preventDefault();});
$('imagesFiles').onchange=async()=>{const files=sortedImages($('imagesFiles').files);if(!files.length)return;if(files.length+stagedImages.length>MAX_IMAGES){$('imagesStatus').textContent='Máximo 60 imágenes. No se ha añadido ninguna; tu selección anterior se conserva.';$('imagesFiles').value='';return;}preparingImages=true;renderImageImport();const prepared=[];try{for(let i=0;i<files.length;i++){$('imagesStatus').textContent='Preparando '+(i+1)+' de '+files.length+' · '+files[i].name;prepared.push(await prepareImage(files[i]));}stagedImages.push(...prepared);$('imagesStatus').textContent=stagedImages.length+' imágenes listas. Revisa el orden y la legibilidad antes de crear el proyecto.';}catch(e){$('imagesStatus').textContent=e.message+' No se ha añadido este lote; la selección anterior y tus proyectos se conservan.';}finally{preparingImages=false;$('imagesFiles').value='';renderImageImport();}};
$('imagesCreate').onclick=()=>{if(preparingImages||!stagedImages.length)return;try{const next=projectFromImages(stagedImages,$('imagesProjectTitle').value);if(stagedReferences.length)next.referenceAssets=structuredClone(stagedReferences);if(!persist()){$('imagesStatus').textContent='Primero guarda los cambios del proyecto actual. La selección de imágenes se conserva.';return;}const result=createProject(storage,next);if(!result.ok){$('imagesStatus').textContent=result.error+' La selección se conserva. Puedes guardar una copia del proyecto y volver a intentarlo.';return;}activate(result);stagedImages=[];stagedReferences=[];$('imagesDialog').close();announce('Proyecto nuevo creado con '+next.scenes.length+' imágenes. Los anteriores se conservan.');if(cloudToken)$('cloudStatus').textContent='Nuevo proyecto guardado en este navegador. Pulsa sincronizar para recuperarlo en tus dispositivos.';}catch(e){$('imagesStatus').textContent=e.message;}};
$('imagesDownload').onclick=()=>{try{const next=projectFromImages(stagedImages,$('imagesProjectTitle').value);if(stagedReferences.length)next.referenceAssets=structuredClone(stagedReferences);download('interactivo-imagenes.json','application/json',JSON.stringify(next,null,2));}catch(e){$('imagesStatus').textContent=e.message;}};

window.addEventListener('beforeunload',e=>{if(preparingImages||stagedImages.length){e.preventDefault();e.returnValue='';}});

let telegramPairToken,telegramBusy=false;
async function telegramCall(path,options={}){if(!cloudToken||!cloudEndpoint)throw Error('Inicia sesión con Google desde Cuenta / Idioma antes de vincular Telegram.');const r=await fetch(cloudEndpoint+'/telegram'+path,{...options,headers:{authorization:'Bearer '+cloudToken,'content-type':'application/json'}});if(!r.ok){const data=await r.json();throw Error(data.error||'No se puede conectar con Telegram.');}return r;}
async function refreshTelegram(){try{const state=await(await telegramCall('/status')).json();$('telegramPair').disabled=!state.enabled||state.linked;$('telegramStatus').textContent=!state.enabled?'La conexión está preparada. Falta disponer del bot de pruebas para activarla.':state.linked?'Telegram vinculado a tu cuenta. Puedes enviar archivos y revisar las subidas.':'Vincula tu Telegram y confirma aquí la cuenta que lo utilizará.';if(!state.enabled)return;const data=await(await telegramCall('/batches')).json();$('telegramBatches').replaceChildren();for(const batch of data.batches){const card=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p'),b=document.createElement('button');card.className='library-card';h.textContent=batch.title;p.textContent=batch.count+' archivos · '+(batch.status==='ready'?'Lista para revisar':'Subida abierta');b.textContent='Revisar subida';b.disabled=batch.status!=='ready'||!batch.count;b.onclick=()=>reviewTelegramBatch(batch.id);card.append(h,p,b);$('telegramBatches').append(card);}}catch(e){$('telegramPair').disabled=true;$('telegramStatus').textContent=e.message;}}
$('telegramOpen').onclick=()=>{$('telegramDialog').showModal();refreshTelegram();};
$('telegramClose').onclick=()=>{if(!telegramBusy)$('telegramDialog').close();};$('telegramDialog').addEventListener('cancel',e=>{if(telegramBusy)e.preventDefault();});
$('telegramRefresh').onclick=refreshTelegram;
$('telegramPair').onclick=async()=>{try{const result=await(await telegramCall('/pair',{method:'POST'})).json();telegramPairToken=result.token;$('telegramLink').href=result.url;$('telegramLink').hidden=false;$('telegramCheck').hidden=false;$('telegramConfirm').hidden=true;$('telegramStatus').textContent='Abre el bot de pruebas desde este enlace. Después vuelve y comprueba la vinculación. El enlace caduca en 10 minutos.';}catch(e){$('telegramStatus').textContent=e.message;}};
async function checkTelegram(confirm=false){try{const result=await(await telegramCall('/pair',{method:'PUT',body:JSON.stringify({token:telegramPairToken,confirm})})).json();if(result.linked){telegramPairToken=null;$('telegramCheck').hidden=$('telegramConfirm').hidden=$('telegramLink').hidden=true;await refreshTelegram();return;}if(result.pending){$('telegramStatus').textContent='Todavía no has abierto el enlace en Telegram. Abre el bot y pulsa Iniciar.';return;}$('telegramStatus').textContent='Telegram solicita vincular: '+result.name+' (ID '+result.tgUser+'). Confirma solo si es tu cuenta.';$('telegramConfirm').hidden=false;}catch(e){$('telegramStatus').textContent=e.message;}}
$('telegramCheck').onclick=()=>checkTelegram();$('telegramConfirm').onclick=()=>checkTelegram(true);
async function reviewTelegramBatch(id){if(telegramBusy)return;telegramBusy=true;$('telegramClose').disabled=true;try{const batch=await(await telegramCall('/batches/'+encodeURIComponent(id))).json();if(batch.status!=='ready'||!batch.files.length||batch.files.length>MAX_IMAGES)throw Error('Este lote todavía no está listo.');if(stagedImages.length)throw Error('Ya tienes imágenes pendientes en Subir imágenes. Crea ese proyecto o quítalas antes de importar otro lote.');const prepared=[],references=[],ordered=sortedImages(batch.files);if(!ordered.some(x=>x.mime.startsWith('image/')))throw Error('Este lote solo contiene vídeos de referencia. Añade un lote con las imágenes para crear las pantallas.');for(let i=0;i<ordered.length;i++){const item=ordered[i];if(item.mime.startsWith('video/')){references.push({id:item.id,name:item.name,mime:item.mime,size:item.size,sha256:item.sha256});continue;}$('telegramStatus').textContent='Recuperando archivo '+(i+1)+' de '+ordered.length+' · '+item.name;const bytes=await(await telegramCall('/files/'+item.id)).arrayBuffer();const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');if(digest!==item.sha256)throw Error('El archivo no coincide con su original. Vuelve a intentarlo.');if(item.mime.startsWith('video/')){references.push({id:item.id,name:item.name,mime:item.mime,size:item.size,sha256:item.sha256});referencePreviews.set(item.id,URL.createObjectURL(new Blob([bytes],{type:item.mime})));continue;}prepared.push({...await prepareImage(new File([bytes],item.name,{type:item.mime})),sourceAssetId:item.id});}stagedImages=prepared;stagedReferences=references;appendTarget={id:activeId,revision};$('imagesProjectTitle').value=batch.title;$('telegramDialog').close();renderImageImport();$('imagesStatus').textContent=prepared.length+' imágenes y '+references.length+' vídeos de referencia comprobados. Los vídeos originales quedan en el lote privado y sus referencias se guardan con el proyecto. Revisa el orden antes de crear el proyecto nuevo.';$('imagesDialog').showModal();}catch(e){$('telegramStatus').textContent=e.message;}finally{telegramBusy=false;$('telegramClose').disabled=false;}}

$('imagesAppend').onclick=()=>{try{if(preparingImages||!stagedImages.length||!appendTarget||appendTarget.id!==activeId||appendTarget.revision!==revision||dirty)throw Error('El proyecto cambió durante la revisión. Vuelve a abrir la subida antes de añadir archivos.');const next=appendProjectImages(project,stagedImages,stagedReferences);const result=updateProject(storage,activeId,next,revision);if(!activate(result))return;stagedImages=[];stagedReferences=[];appendTarget=null;$('imagesDialog').close();announce('Archivos combinados sin duplicados. Los otros proyectos se conservan.');if(cloudToken)$('cloudStatus').textContent='Proyecto ampliado en este navegador. Pulsa sincronizar para guardarlo en la nube.';}catch(e){$('imagesStatus').textContent=e.message;}};

function renderReferenceMedia(){const panel=$('referenceMedia');if(!panel)return;panel.replaceChildren();for(const ref of project.referenceAssets||[]){const card=document.createElement('article'),name=document.createElement('h3'),button=document.createElement('button'),message=document.createElement('p');name.textContent='Vídeo de referencia · '+ref.name;button.textContent='Ver vídeo';button.onclick=async()=>{button.disabled=true;try{message.textContent='Preparando vídeo privado…';const access=await(await telegramCall('/preview/'+encodeURIComponent(ref.id),{method:'POST'})).json();const video=document.createElement('video');video.controls=true;video.preload='metadata';video.style.width='100%';video.src=cloudEndpoint+'/telegram/play/'+encodeURIComponent(ref.id)+'?ticket='+encodeURIComponent(access.ticket);video.onerror=()=>{message.textContent='No se pudo reproducir. Pulsa Ver vídeo para volver a intentarlo.';video.remove();button.hidden=false;button.disabled=false;};card.append(video);message.textContent='Referencia privada. No se incorpora a la exportación HTML.';button.hidden=true;}catch(e){message.textContent=e.message;button.disabled=false;}};card.append(name,button,message);panel.append(card);}}

const createDemoButton=$('createDemoProject');
createDemoButton.disabled=false;
createDemoButton.onclick=()=>{
  if(createDemoButton.disabled||!$('interactiveDemo').open)return;
  createDemoButton.disabled=true;
  const result=createDemoCopy(storage,{hasUnsavedWork:dirty||preparingImages||stagedImages.length>0});
  if(!result.ok){$('demoCreateStatus').textContent=result.error;createDemoButton.disabled=false;return;}
  activate(result);
  $('demoCreateStatus').textContent='';
  $('interactiveDemo').close();
  window.dispatchEvent(new Event('interactive-demo-created'));
  const url=new URL(location.href);url.searchParams.delete('demo');history.replaceState(null,'',url);
  announce('Copia editable creada: '+project.title+'. Tus proyectos anteriores se conservan.');
  if(cloudToken)$('cloudStatus').textContent='Copia guardada en este navegador. Pulsa sincronizar para recuperarla en tus dispositivos.';
  const workspace=document.querySelector('.workspace');workspace.tabIndex=-1;workspace.focus({preventScroll:true});workspace.scrollIntoView({block:'start'});
  createDemoButton.disabled=false;
};
mountInteractiveDelivery({button:$('sendXpacio'),historyButton:$('deliveryHistory'),storage,endpoint:cloudEndpoint,getState:()=>{
 if(dirty||preparingImages||stagedImages.length)throw Error('Guarda o completa los cambios pendientes antes de enviar.');
 const latest=readLibrary(storage),record=latest.data?.projects.find(r=>r.id===activeId);
 if(!latest.ok||!record||record.revision!==revision)throw Error('El proyecto cambió en otra pestaña. Recupéralo antes de enviarlo.');
 return{id:activeId,revision,project:structuredClone(project),token:cloudToken};
}});

if($('director'))directorWorkspace=mountDirectorWorkspace({button:$('director'),prepare:()=>{
 if(project.quiz)throw Error('Usa «Editar quiz» para modificar las preguntas.');
 if(preparingImages||stagedImages.length||dirty&&!persist())throw Error('Completa y guarda los cambios antes de abrir Director.');
 const latest=readLibrary(storage),record=latest.data?.projects.find(r=>r.id===activeId);
 if(!latest.ok||record?.revision!==revision)throw Error('El proyecto cambió en otra pestaña. Recupéralo antes de abrir Director.');
 return prepareDirector(storage,activeId);
},onCancel:plan=>restoreDirectorWorkspace(storage,plan),onReturn:({id,revision:returnedRevision})=>{
 const latest=readLibrary(storage),record=latest.data?.projects.find(r=>r.id===id);
 if(!latest.ok||dirty||id!==activeId||record?.revision!==returnedRevision)throw Error('El proyecto cambió durante el retorno. El trabajo de Director se conserva; recupera la biblioteca antes de seguir.');
 activate({ok:true,data:{...latest.data,activeId:id}});announce('Cambios de Director recuperados. Tu sesión del Creador se conserva.');
 if(cloudToken)$('cloudStatus').textContent='Cuenta verificada. Cambios de Director recuperados; ya puedes sincronizar y enviar.';
},onError:error=>announce(error.message,true)});

// Catalogue edits keep their own identity in the project, across reloads and cloud saves.
const stockBridge=await import('./admira-roundtrip.mjs?v=roundtrip-1');
const saveToAdmira=document.createElement('button');saveToAdmira.type='button';saveToAdmira.className='primary';saveToAdmira.textContent='Guardar nueva versión en Admira';
$('html').parentElement.append(saveToAdmira);
const formatPackage=document.createElement('button');formatPackage.type='button';formatPackage.textContent='Preparar paquete horizontal, vertical y táctil…';
$('html').parentElement.append(formatPackage);
formatPackage.onclick=async()=>{try{const module=await import('./admira-format-package.mjs?v=package-1');await module.openFormatPackage({getPlan:()=>validate(project),build:async plan=>({exportedHtml:playerHtml(plan),dropped:[]})});}catch(error){announce(error.message,true);}};

saveToAdmira.onclick=async()=>{
 if(!persist())return;
 saveToAdmira.disabled=true;
 let review=null;
 try{
  const snapshot=validate(project),editorProject=await stockBridge.portableProject(snapshot,'interactive');
  const {inspectStructured,openPublicationReview}=await import('./admira-preflight.mjs?v=preflight-1');
  review=await openPublicationReview({snapshot,getCurrent:()=>project,inspection:inspectStructured(snapshot),kind:'interactive',makePreview:async()=>({html:playerHtml(snapshot)})});
  if(!review)return;
  const html=review.artifact.html,base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(new Blob([html],{type:'text/html'}));});
  review.setStatus('Publicando el interactivo en Admira…');
  announce('Guardando nueva versión en el catálogo de Admira…');
  const response=await fetch('https://api.admira.store/stock/publish',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(120000),body:JSON.stringify({type:'animation',motor:'ainimation',mime:'text/html',title:snapshot.title,base64,editorProject,...(snapshot.admiraEdit?.id?{externalRef:snapshot.admiraEdit.id}:{})})});
  const result=await response.json();if(!response.ok)throw Error(result.error||'No se ha podido guardar en Admira.');
  const href=stockBridge.catalogueVersion(snapshot.admiraEdit,result);
  review.close();
  if(JSON.stringify(project)!==JSON.stringify(snapshot)){announce('Versión publicada. Hay cambios posteriores sin publicar; tu proyecto sigue abierto.');const a=document.createElement('a');a.href=href;a.textContent='Ver la versión guardada en Admira';status.append(' ',a);return;}
  window.location.assign(href);
 }catch(error){review?.fail(error.message);announce(error.message+' Tu proyecto sigue en la biblioteca; puedes reintentar.',true);}
 finally{saveToAdmira.disabled=false;}
};
const stockParams=new URLSearchParams(location.search);
if(stockParams.get('admiraEditable')==='interactive'){
 try{
  const context=stockBridge.editContext(stockParams),source=await stockBridge.readEditorProject(context?.id);
  if(source.kind!=='interactive')throw Error('Este proyecto necesita Director.');
  const next=validate(source.plan);next.admiraEdit=context;
  if(!persist())throw Error('Guarda el proyecto actual antes de abrir la versión de Admira.');
  if(!activate(createProject(storage,next)))throw Error('No se ha podido abrir la versión de Admira.');
  history.replaceState({},'',location.pathname+'?project='+encodeURIComponent(activeId));
  announce('Versión de Admira abierta. Guarda para crear una nueva versión vinculada al original.');
 }catch(error){announce(error.message,true);saveToAdmira.disabled=true;}
}


// Admirito · Multimedia Creator. Isolated draft until the user chooses Save.
function mcOutline(brief,en){
 const q=brief.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const presets=[
 [/caf[eé]|coffee|barista|cafeter|latte|desayuno/,['Tu pausa','Cafés|Elige entre espresso, cortado o café con leche.','Bebidas frías|Prueba el café con hielo o un té frío.','Para acompañar|Combina tu bebida con una tostada o un cruasán.'],['Coffee break','Coffee|Try an espresso, cortado or latte.','Cold drinks|Cool off with iced coffee or tea.','Bakery|Pair your drink with toast or a croissant.']],
 [/hotel|alojamiento|huesped/,['Bienvenido al hotel','Habitaciones|Compara las opciones en recepción.','Servicios|Consulta la disponibilidad de desayuno y consigna.','Explora la zona|Pide en recepción una ruta para recorrer el barrio.'],['Welcome to the hotel','Rooms|Compare room options at reception.','Services|Ask about breakfast and luggage storage.','Explore|Pick up a local walking route at reception.']],
 [/tienda|shop|retail|moda|store/,['Descubre la tienda','Novedades|Explora los últimos artículos de la colección.','Ofertas|Consulta las promociones vigentes en tienda.','Ayuda|Pide ayuda al equipo para localizar un producto.'],['Explore the store','New arrivals|Explore the latest collection.','Offers|Check current promotions in store.','Help|Ask the team to find an item.']],
 [/museo|museum|exposicion/,['Explora el museo','Colección|Empieza por las obras de la colección permanente.','Exposiciones|Descubre las muestras temporales.','Visitas|Pregunta por los próximos recorridos guiados.'],['Explore the museum','Collection|Start with the permanent collection.','Exhibitions|Explore temporary shows.','Tours|Ask about upcoming guided tours.']]
 ];
 const preset=presets.find(([re])=>re.test(q));
 const parts=brief.split(/[:\n]/),subject=parts.shift().replace(/^.*?(?:para (?:una? |el |la )?|for (?:a |an |the ))/i,'').trim().slice(0,65);
 const title=brief.match(/["“«]([^"”»]{1,65})["”»]/)?.[1]||subject||'Admira';
 const explicit=parts.join('\n').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean);
 if(explicit.length)return [title,...explicit];
 if(preset)return [brief.match(/["“«]([^"”»]{1,65})["”»]/)?.[1]||preset[en?2:1][0],...preset[en?2:1].slice(1)];
 throw Error(en?'Add a colon and list your options, e.g. Gallery: Artists, Works, Tours.':'Añade dos puntos y las opciones. Por ejemplo, Galería: Artistas, Obras, Visitas.');
}
async function mcPlan(brief,orientation,en,signal,say){
 const parse=([title,...rows])=>projectFromMenu(title,rows.join('\n'),orientation,en);
 const lang=en?'en':'es',api=globalThis.LanguageModel;
 const options={expectedInputs:[{type:'text',languages:[lang]}],expectedOutputs:[{type:'text',languages:[lang]}]};
 let session;
 if(api && !/[:\n]/.test(brief)){
  try{
   const availability=await api.availability(options);
   if(availability==='available'){
    signal.throwIfAborted();say(en?'Writing with on-device AI…':'Escribiendo con IA local…');
    session=await api.create({...options,signal});
    const raw=await session.prompt('Create a touchscreen menu in '+(en?'English':'Spanish')+'. Output JSON only: {"title":"short heading","options":[{"label":"short button","text":"one useful sentence"}]}. 2 to 4 distinct choices, labels under 24 characters, sentences under 100 characters. No invented prices, claims, hours or contact data. Brief: '+brief,{signal});
    const data=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1));
    if(typeof data.title!=='string'||!Array.isArray(data.options)||data.options.length<2)throw Error();
    const rows=data.options.map(o=>{
     if(typeof o.label!=='string'||typeof o.text!=='string'||!o.text.trim()||/[|\r\n]/.test(o.label+o.text)||o.label.length>30||o.text.length>125)throw Error();
     return o.label+'|'+o.text;
    });
    return {draft:parse([data.title,...rows]),mode:en?'On-device AI':'IA local'};
   }
  }catch{signal.throwIfAborted();}finally{session?.destroy?.();}
 }
 signal.throwIfAborted();
 return {draft:parse(mcOutline(brief,en)),mode:/[:\n]/.test(brief)?(en?'Your list':'Tu lista'):(en?'Local template':'Plantilla local')};
}
function mcPoster(scene,i,orientation,color){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const [w,h]=orientation==='portrait'?[540,960]:orientation==='landscape'?[960,540]:[720,720];
 canvas.width=w;canvas.height=h;
 const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#1c1c38');grad.addColorStop(1,'#080d19');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 ctx.save();ctx.translate(w*.5,h*.215);ctx.scale(h/540,h/540);
 function disk(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.16;disk(0,0,89,color);ctx.globalAlpha=1;
 ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,0,116,52,-.32,0,Math.PI*2);ctx.stroke();
 disk(-103,34,5,color);disk(96,-49,3,'#fff');disk(73,56,4,color);
 const label=scene.title.toLowerCase();
 const symbol=/caf|coffee|pausa|break/.test(label)?'☕':/fría|cold/.test(label)?'🧊':/acompa|bakery/.test(label)?'🥐':/hotel|room|habitac/.test(label)?'🏨':/tienda|store|offer|oferta/.test(label)?'🛍️':/visita|tour|explor/.test(label)?'🧭':/muse|colecci|collection/.test(label)?'🏛️':['✦','◈','✺','✧','◉','❖','✳'][i];
 ctx.fillStyle=color;ctx.font='72px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(symbol,0,-1);
 ctx.restore();return canvas.toDataURL('image/png');
}
function mcLayout(scene,orientation){
 const horizontal=orientation==='landscape',n=scene.buttons.length;
 const block=(y,h,fontSize)=>({x:5,y,w:90,h,fontSize});
 const step=Math.min(11,37/n);
 return {background:'#080d19',title:block(39,10,Math.min(horizontal?3.9:6, (horizontal?100:125)/scene.title.length)),body:block(49,10,horizontal?1.95:3.3),buttons:scene.buttons.map((_,j)=>({x:11,y:61+j*step,w:78,h:step-1.3,fontSize:horizontal?2.1:3.6,radius:1.6}))};
}
function mountMultimediaCreator(){
 const trigger=document.createElement('button');trigger.type='button';trigger.textContent='✦ Admirito · Multimedia Creator';
 trigger.style.cssText='background:linear-gradient(115deg,#492878,#15385b);color:white;border:1px solid #ba9aff;white-space:normal';
 $('createFromList').before(trigger);
 const host=document.createElement('div');document.body.append(host);
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`<style>
 *{box-sizing:border-box}dialog{color:#f7f5ff;background:#111124;border:1px solid #514668;border-radius:22px;width:min(890px,95vw);max-height:94dvh;padding:0;overflow:auto;font:15px/1.45 system-ui;box-shadow:0 40px 120px #0009}dialog::backdrop{background:#040411c9;backdrop-filter:blur(5px)}
 header,footer,.row{display:flex;gap:12px;align-items:center;justify-content:space-between}header{padding:18px 24px;border-bottom:1px solid #ffffff20}header strong{font-size:18px}small{color:#c4a4ff;display:block;font:600 11px/1.5 monospace;letter-spacing:1.6px}
 main{display:grid;grid-template-columns:1fr 1fr}section{padding:22px;min-width:0}aside{background:radial-gradient(ellipse at 50% 25%,#382960,transparent 58%),#0a0a17;padding:22px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:320px}
 button,textarea,select{font:inherit;color:inherit;border:1px solid #5b536f;background:#201e35;border-radius:10px;padding:10px 13px}button{cursor:pointer;font-weight:600}button:hover{border-color:#72ecff}button:disabled{opacity:.5;cursor:default}button:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #7af6ea;outline-offset:3px}
 .go{background:#bc9aff;color:#160f28;border:0}#save{background:#78f3dc;color:#0b2427;border:0;width:100%;margin-top:14px}
 textarea{display:block;width:100%;resize:vertical;min-height:92px;margin:9px 0;background:#0d0e20}select{max-width:100%;min-width:0}footer{margin-top:15px;flex-wrap:wrap}
 p{margin:8px 0;color:#c5c2dc;font-size:13px}#status{color:#91f9eb;min-height:22px;font-size:14px}#err{color:#ffb7bb}
 ol{padding:0;margin:6px 0;list-style:none}li{display:flex;align-items:center;gap:9px;padding:6px 0;border-bottom:1px solid #ffffff15;font-size:13px;overflow-wrap:anywhere}li img{width:44px;height:40px;object-fit:cover;border-radius:5px}li span{flex:1}
 .mascot{position:relative;width:158px;height:117px;margin:8px auto 16px;filter:drop-shadow(0 10px 18px #9562ff45)}
 .cloud,.cloud:before,.cloud:after{position:absolute;background:linear-gradient(145deg,#fff,#b4a3ff 70%,#7553c9);border-radius:80px}
 .cloud{width:144px;height:65px;bottom:9px;left:6px;box-shadow:inset 0 -7px 10px #7951db}
 .cloud:before,.cloud:after{content:'';width:78px;height:78px;left:25px;top:-35px;background:#ece9ff}.cloud:after{width:57px;height:57px;left:77px;top:-19px;background:#d8d1ff}
 .visor{position:absolute;left:29px;top:50px;width:98px;height:45px;border:3px solid #9179ed;border-radius:25px;background:#12102a;display:flex;align-items:center;justify-content:center;gap:21px;box-shadow:0 3px 1px #fff9}
 .visor i{background:#63fff0;width:11px;height:19px;border-radius:8px;box-shadow:0 0 11px #74fcff;animation:blink 4s infinite}
 .slate{position:absolute;right:4px;bottom:0;background:#292341;border:2px solid #ffa7db;border-radius:4px;width:43px;height:32px;transform:rotate(-12deg);color:#ffc4e5;text-align:center;padding-top:5px;font-size:13px}
 .slate:before{content:'';position:absolute;left:-2px;top:-5px;width:43px;height:8px;transform-origin:left bottom;background:repeating-linear-gradient(120deg,#ff96ce 0 7px,#1c1834 7px 13px);border-radius:2px}
 .busy .slate:before{animation:clap .9s infinite}.busy .mascot{animation:float 1.4s ease-in-out infinite alternate}.busy .visor i{animation:scan 1.2s ease-in-out infinite alternate}
 @keyframes clap{50%{transform:rotate(-27deg)}}@keyframes float{to{transform:translateY(-7px) rotate(4deg)}}@keyframes blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.08)}}@keyframes scan{from{transform:translateX(-9px)}to{transform:translateX(10px)}}
 #board{width:100%;text-align:center}#board img,iframe{border:0;display:block;width:100%;max-height:51vh;object-fit:contain;margin:auto}#board img{height:245px}#board strong{display:block;margin-top:8px;overflow-wrap:anywhere}
 #board iframe{border-radius:9px}#board:empty{display:none}.ready .mascot,.busy .mascot{zoom:.67;margin:0 auto 15px}
 @media(max-width:680px){main{grid-template-columns:1fr}aside{grid-row:1;min-height:0;padding:14px}section{padding:16px}.mascot{zoom:.72;margin:0 auto}#board img{height:130px}#board iframe{max-height:40vh}.ready .mascot{display:none}header{padding:12px 16px}}
 @media(prefers-reduced-motion:reduce){*,:before{animation:none!important}}
 form+button,form+button+button{margin-top:12px;font-size:13px}
 .live{position:relative;container-type:inline-size;margin:auto;background:#100d0b;box-shadow:0 10px 30px #0006}
 #board .live img{width:100%;height:100%;position:absolute;inset:0}
 .sprite,.selection{position:absolute;display:grid;place-items:center;overflow:hidden;overflow-wrap:anywhere;line-height:1.15}
 .selection{z-index:3;outline:2px solid #6affec;box-shadow:0 0 15px #8e6dff88;transition:all .22s}
 .selection:before{content:'';position:absolute;inset:0;border:2px dashed #fff6}
 .busy aside:has(.live)>.mascot{display:none}
 .busy .live .cursor{position:absolute;z-index:5;zoom:1;scale:.47;transform-origin:top left;margin:-32px 0 0 -35px;transition:left .35s ease,top .35s ease;left:45%;top:10%;pointer-events:none}
 li img{object-position:center 15%}
 @media(prefers-reduced-motion:reduce){.busy .live .cursor,.selection{transition:none}}
 </style><dialog aria-labelledby="mcTitle"><header><div><small>ADMIRITO</small><strong id="mcTitle">Multimedia Creator</strong></div><button id="close">×</button></header>
 <main><section><form><label><b id="question"></b><textarea required maxlength="600" rows="3"></textarea></label>
 <p id="help"></p><footer><select id="format"><option value="portrait">9:16</option><option value="landscape">16:9</option><option value="square">1:1</option></select><button class="go"></button></footer></form>
 <p id="status" role="status"></p><ol></ol><p id="err" role="alert"></p><button id="save" hidden></button></section>
 <aside><div class="mascot" aria-hidden="true"><div class="cloud"></div><div class="visor"><i></i><i></i></div><div class="slate">▶</div></div><div id="board"></div></aside></main></dialog>`;
 const find=s=>root.querySelector(s),dialog=find('dialog'),board=find('#board'),form=find('form'),go=find('.go'),save=find('#save'),list=find('ol'),input=find('textarea'),format=find('select');
 let controller,draft,en,fast=false;
 const demo=document.createElement('button'),skip=document.createElement('button');
 demo.type=skip.type='button';form.after(demo,skip);skip.hidden=true;
 demo.onclick=()=>{input.value=input.placeholder;format.value='portrait';form.requestSubmit();};
 skip.onclick=()=>{fast=true;skip.disabled=true;};
 const tr=(es,eng)=>en?eng:es;
 const say=text=>find('#status').textContent=text;
 const conversation=document.createElement('div');conversation.style.marginTop='10px';save.before(conversation);
 let autoTalk=new URLSearchParams(location.search).get('voz')==='1';
 function reset(){demo.disabled=save.disabled=false;conversation.replaceChildren();list.hidden=false;find('#help').hidden=false;fast=false;demo.hidden=skip.disabled=false;skip.hidden=true;controller?.abort();controller=null;draft=null;dialog.className='';list.replaceChildren();board.replaceChildren();save.hidden=true;find('#err').textContent='';say('');go.disabled=input.disabled=format.disabled=false;}
 trigger.onclick=()=>{
  reset();en=document.documentElement.lang==='en';
  find('#question').textContent=tr('¿Qué interactivo quieres crear?','What would you like to create?');
  find('#close').ariaLabel=tr('Cerrar y descartar borrador','Close and discard draft');
  find('#help').textContent=tr('IA local si está disponible. También puedes usar plantillas de cafetería, hotel, tienda o museo, o escribir «Título: opción, opción».','On-device AI when available. Try a café, hotel, shop or museum template, or type “Title: option, option”.');
  demo.textContent=tr('▶ Ver demo de cafetería','▶ Café demo');skip.textContent=tr('Ir al resultado','Skip to result');
  input.placeholder=tr('Crea un interactivo para una cafetería','Create an interactive for a coffee shop');
  format.ariaLabel=tr('Formato','Format');format.value=project.orientation;go.textContent=tr('Crear con Admirito','Create with Admirito');
  save.textContent=tr('Guardar y editar','Save and edit');dialog.showModal();input.focus();
 };
 find('#close').onclick=()=>dialog.close();dialog.onclose=reset;
 form.oninput=()=>{if(draft)reset();find('#err').textContent='';};
 form.onsubmit=async event=>{
  event.preventDefault();if(go.disabled)return;
  reset();const brief=input.value.trim();
  if(!brief){input.focus();return;}
  controller=new AbortController();const {signal}=controller;
  go.disabled=input.disabled=format.disabled=true;dialog.className='busy';demo.hidden=true;skip.hidden=false;
  say(tr('Preparando el recorrido…','Planning the journey…'));
  try{
   const cafe=/^(crea un interactivo para una cafetería|create an interactive for a coffee shop)[.!]?$/i.test(brief);
   const result=cafe?{draft:projectFromMenu(...[mcOutline(brief,en)[0],mcOutline(brief,en).slice(1).join('\n'),format.value,en]),mode:tr('Cafetería','Café')}:await mcPlan(brief,format.value,en,signal,say);
   signal.throwIfAborted();const work=result.draft;work.color='#83f5dd';
   const {compose}=await import('./admirito-live-v1.mjs');signal.throwIfAborted();
   const valid=await compose({work,cafe,layout:mcLayout,fallback:mcPoster,signal,tr,say,board,avatar:find('aside > .mascot'),
    wait:async ms=>{await new Promise(r=>setTimeout(r,fast?5:ms));signal.throwIfAborted();},
    row(img,scene,i){
     const row=document.createElement('li'),label=document.createElement('span');
     label.textContent=scene.title;row.append(img.cloneNode(),label,document.createTextNode(i?'↩ '+tr('Menú','Menu'):scene.buttons.length+' '+tr('opciones','options')));list.append(row);
    }});
   signal.throwIfAborted();
   const preview=document.createElement('iframe');preview.title=tr('Prueba el interactivo','Test the interactive');preview.setAttribute('sandbox','allow-scripts');
   preview.style.aspectRatio={portrait:'9 / 16',square:'1',landscape:'16 / 9'}[work.orientation];
   preview.style.maxWidth=work.orientation==='portrait'?'min(27vh, 100%)':'100%';
   preview.srcdoc=playerHtml(valid);board.replaceChildren(preview);
   draft=valid;dialog.className='ready';save.hidden=false;
   say(result.mode+' · '+tr('Prueba los botones antes de guardar.','Try the buttons before saving.'));
   const {previewChat}=await import('./admirito-dialog-v2.mjs');signal.throwIfAborted();
   const panel=document.createElement('div');conversation.append(panel);list.hidden=true;find('#help').hidden=true;
   previewChat({host:panel,tr,get:()=>draft,set:p=>{draft=p;},preview,avatar:find('aside > .mascot'),signal,controls:[go,save,input,format,demo],example:cafe&&autoTalk});
   autoTalk=false;
  }catch(e){if(!signal.aborted){reset();find('#err').textContent=e.message;}}
  finally{if(!signal.aborted){if(!save.disabled)go.disabled=input.disabled=format.disabled=false;dialog.classList.remove('busy');skip.hidden=true;demo.hidden=false;}}
 };
 save.onclick=()=>{
  if(!draft)return;
  if((dirty&&!persist())||!activate(createProject(storage,draft))){find('#err').textContent=status.textContent;return;}
  dialog.close();announce(tr('Interactivo de Admirito guardado en tu biblioteca.','Admirito interactive saved in your library.'));$('sceneTitle').focus();
 };
 if(new URLSearchParams(location.search).get('admirito')==='cafe') {trigger.click();demo.click();}
}
mountMultimediaCreator();

// Creativito trabaja sobre una copia de la pantalla. Las escrituras pasan por la
// biblioteca habitual para respetar la cuota y la revisión de otras pestañas.
let quizOpening=false;
async function openQuiz(query='',editing=false,index=0){
 if(quizOpening||$('stockQuiz'))return;
 quizOpening=true;
 const en=document.documentElement.lang==='en';
 try{
   const url=new URL('./creativito/quiz-editor.mjs',import.meta.url);
   url.search=new URL(import.meta.url).search;
   const {openStockQuiz}=await import(url.href);
   const id=activeId,rev=revision,original=JSON.stringify(project);
   openStockQuiz({existing:editing?validate(project):null,query,preview:playerHtml,index,
     save(draft,copy){
       if(activeId!==id||revision!==rev||original!==JSON.stringify(project))
         return {ok:false,error:en?'Project changed. Reopen Creativito.':'El proyecto cambió. Vuelve a abrir Creativito.'};
       if(dirty)return {ok:false,error:en?'Save pending edits first.':'Guarda primero los cambios pendientes.'};
       const result=copy?createProject(storage,draft):updateProject(storage,id,draft,rev);
       if(!result.ok)return result;
       activate(result);
       if(cloudToken)$('cloudStatus').textContent=en?'Saved locally. Sync to update the cloud.':'Guardado aquí. Sincroniza para actualizar la nube.';
       announce(en?'Quiz saved in your library.':'Quiz guardado en la biblioteca.');
       return {ok:true};
     }
   });
 }catch(e){
   $('stockQuiz')?.remove();
   announce((en?'Could not open quiz. ':'No se pudo abrir el quiz. ')+e.message,true);
 }finally{quizOpening=false;}
}
function mountCreativito(){
 const launch = document.createElement('button');
 launch.type='button'; launch.id='openCreativito'; launch.textContent='✎ Creativito';
 launch.style.cssText='background:#dac3ff;color:#261f36;border-color:#dac3ff;font-weight:700';
 const quiz=document.createElement('button');
 quiz.id='openStockQuiz';
 quiz.type='button';
 quiz.onclick=()=>openQuiz();
 $('createFromList').before(launch,quiz);
 const inline=launch.cloneNode(true);
 inline.id='sceneCreativito';
 $('sceneImage').closest('label').before(inline);
 const en=()=>document.documentElement.lang==='en';
 const translate=()=>{quiz.textContent=en()?'Stock quiz':'Quiz de Stock';inline.textContent=en()?'✎ Design with Creativito':'✎ Diseñar con Creativito';};
 translate();
 new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 let loading=false;
 async function open(brief=''){
   if(loading || $('creativeWorkshop') || $('stockQuiz'))return;
   const command=String(brief||'').trim().match(/^quizz?(?:\s+(.+))?$/i);
   if(command)return openQuiz(command[1]||'');
   if(project.quiz)return openQuiz('',true);
   loading=true;
   try {
     const url=new URL('./interactive-creativito.mjs',import.meta.url);
     url.search=new URL(import.meta.url).search;
     const {openCreativito}=await import(url.href);
     const original=JSON.stringify(project), id=activeId, rev=revision;
     openCreativito({project:validate(project),selected,brief,preview:playerHtml,onQuiz:()=>openQuiz(),
       save(draft,target,copy){
         if(activeId!==id||revision!==rev||original!==JSON.stringify(project))
           return {ok:false,error:en()?'Project changed. Reopen Creativito.':'El proyecto cambió. Vuelve a abrir Creativito.'};
         if(copy && dirty)return {ok:false,error:en()?'Save pending edits first.':'Guarda primero los cambios pendientes.'};
         const result=copy?createProject(storage,{...draft,title:draft.title.slice(0,67).trimEnd()+' · Creativito'}):updateProject(storage,id,draft,rev);
         if(!result.ok)return result;
         activate(result);
         selected=target;
         render();
         if(cloudToken)$('cloudStatus').textContent=en()?'Saved locally. Sync to update the cloud.':'Guardado aquí. Sincroniza para actualizar la nube.';
         announce(copy?(en()?'Copy saved in your library.':'Copia guardada en la biblioteca.'):(en()?'Drawing applied to the selected screen.':'Dibujo aplicado a la pantalla elegida.'));
         return {ok:true};
       }
     });
   } catch(e) {
     $('creativeWorkshop')?.remove();
     announce((en()?'Could not open Creativito. ':'No se pudo abrir Creativito. ')+e.message,true);
   } finally { loading=false; }
 }
 launch.onclick=inline.onclick=()=>open();
 document.addEventListener('interactive-creativito',event=>open(event.detail));
 const params=new URLSearchParams(location.search);
 const mode=params.get('creativito');
 if(mode==='1'||mode==='quiz'){
   // Mismo acceso local que «Entrar en vista previa». Nunca inicia sesión ni envía encargos.
   const show=()=>{if(document.body.dataset.stage==='entry')$('enterPreview').click();if(mode==='quiz')openQuiz((params.get('stock')||'').slice(0,800));else open();};
   if(document.readyState==='complete')show();
   else window.addEventListener('load',show,{once:true});
 }
}
mountCreativito();
