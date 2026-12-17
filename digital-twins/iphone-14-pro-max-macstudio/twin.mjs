// Los módulos hermanos comparten el sello que publica AInimation para los gemelos.
const version = new URL(import.meta.url).search;
const {mayLogin, checkAccess, downloads, endpoints, folder, playlist, read, receipt, send, signal} = await import('./channel.mjs'+version);
const {preview} = await import('./preview.mjs'+version);
const {screenTaps}=await import('./touch.mjs'+version);
const $=id=>document.getElementById(id);
let status=signal(null), items=[], inventory, model, credential='', busy=false;
let updated, previousRows='', httpError=false, querying=false, listing=false, generation=0;
const clock=n=>Number.isFinite(n) && n>=0 ? Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0') : '–:––';
function notice(text,error=false) {
  $('notice').textContent=text;$('notice').dataset.error=String(error);
}
const production=mayLogin(location.origin);
if(!production){
  $('connect').hidden=true;
  notice('Vista de prueba · El mando se activa en www.ainimation.studio.');
}
function available(){
  return production && status.online && !httpError && !busy;
}
function buttons() {
  for(const b of document.querySelectorAll('[data-cmd]')) {
    b.disabled=!available() || (b.dataset.cmd==='choose' && (!items[b.dataset.index]?.id || Number(b.dataset.index)>999));
  }
}
function progress(elapsed,duration) {
  $('elapsed').textContent=clock(duration ? Math.min(elapsed??0,duration) : elapsed);
  $('duration').textContent=clock(duration||null);
  $('hudTime').textContent=$('elapsed').textContent+' / '+$('duration').textContent;
  for(const bar of document.querySelectorAll('progress'))bar.value=duration ? Math.min(1,elapsed/duration) : 0;
}
function soundUI({available,enabled,volume}){
  for(const id of ['gain','hudGain','speaker','hudSpeaker'])$(id).disabled=!available;
  $('gain').value=$('hudGain').value=volume;
  $('gainLabel').textContent=volume+'%';
  $('speaker').setAttribute('aria-pressed',String(enabled));
  $('listenLabel').textContent=$('hudSpeaker').textContent=enabled?'Mute aquí':'Oír aquí';
  $('speaker').title=available?(enabled?'Silenciar el gemelo':'Escuchar el gemelo'):'El sonido requiere una emisión de vídeo o audio';
  $('waves').setAttribute('d',enabled?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6M22 9l-6 6');
}
const player=preview($('face'),t=>$('mirror').textContent=t,progress,()=>model?.refresh(),soundUI);
$('speaker').onclick=$('hudSpeaker').onclick=player.toggleSound;
$('gain').oninput=$('hudGain').oninput=e=>player.setSound(e.target.valueAsNumber);
let hideTimer, wide=false, pendingPanel;
$('orientation').onclick=()=>{
  taps.cancel();
  wide=!wide;
  $('view').classList.toggle('landscape',wide);
  $('orientation').textContent=wide?'Vertical':'Horizontal';
  $('orientation').setAttribute('aria-pressed',String(wide));
  $('dimensions').textContent=(wide?'932 × 430':'430 × 932')+' · iOS · 14 Pro Max';
  player.orient(wide);
  model?.orient(wide);
  arm();
};
function arm(){
  clearTimeout(hideTimer);
  if(!$('overlay').hidden && $('hudList').hidden)hideTimer=setTimeout(()=>panel(false),10000);
}
function listView(show){
  $('details').hidden=show;$('hudList').hidden=!show;
  $('caption').textContent=show?'Playlist':'Contenido en antena';
  $('close').textContent=show?'‹':'×';
  $('close').setAttribute('aria-label',$('close').title=show?'Volver al panel':'Cerrar panel');
  arm();
}
function panel(open){
  taps.cancel();
  const focused=$('card').contains(document.activeElement);
  $('overlay').hidden=!open;$('view').classList.toggle('open-panel',open);
  $('info').setAttribute('aria-expanded',String(open));
  $('info').textContent=open?'Cerrar panel':'Panel';
  listView(false);
  if(open)$('card').focus({preventScroll:true});
  else if(focused)$('info').focus({preventScroll:true});
}
// Doble clic, botón y cierre explícito actúan también en el móvil. El cierre por tiempo
// es local en cada extremo. No se reproduce un gesto antiguo al conectar el mando.
function mirrorPanel(open){
  panel(open);
  if(!credential){notice('Panel local · Activa el mando para mostrarlo en el iPhone.');return;}
  if(!status.online || httpError){notice('Panel local · El iPhone está sin señal.');return;}
  const cmd=open?'info-show':'info-hide';
  if(busy){pendingPanel=cmd;return;}
  run(cmd);
}
function back(){if($('hudList').hidden)mirrorPanel(false);else listView(false);}
$('info').onclick=()=>mirrorPanel($('overlay').hidden);
$('showList').onclick=()=>{listView(true);$('close').focus({preventScroll:true});};
$('close').onclick=back;
document.addEventListener('keydown',e=>{if(e.key==='Escape' && !$('overlay').hidden)back();});
for(const event of ['pointerdown','keydown','input'])$('card').addEventListener(event,arm);
const pauseOrPlay=()=>run(player.paused()?'play':'pause');
const taps=screenTaps(()=>{if($('overlay').hidden)pauseOrPlay();},()=>mirrorPanel($('overlay').hidden));
function gesture(cmd,event){
  if(cmd==='screen')return taps.tap(event);
  taps.cancel();
  if(cmd==='side')pauseOrPlay();else run(cmd);
}
$('face').onclick=e=>taps.tap(e);
$('card').onclick=e=>{
  if(!e.target.closest('button,input'))taps.tap(e);
};
import('./model.mjs'+version).then(({mount})=>{
  model=mount($('model'),$('face'),gesture);
  if(wide)model.orient(true);
  $('reset').hidden=$('flip').hidden=false;
  $('flip').onclick=()=>{panel(false);model.flip();};
  $('reset').onclick=()=>{panel(false);model.reset();};
  $('model').addEventListener('webglcontextlost',()=>{
    $('model').hidden=$('flip').hidden=$('reset').hidden=true;$('face').hidden=false;model=null;
  });
}).catch(()=>{
  $('model').hidden=true;$('face').hidden=false;
  $('face').title='Vista frontal · 3D no disponible en este navegador';
});
for(const id of ['live','shot']) $(id).onclick=()=>{
  for(const name of ['live','shot']) $(name).setAttribute('aria-pressed',String(name===id));
  player.setMode(id);
};
function rows() {
  const pos=items.findIndex(i=>i.id && i.id===status.id);
  $('index').textContent=items.length ? '('+(pos<0?'—':pos+1)+'/'+items.length+')' : '';
  $('hudItem').textContent='#iphone14 '+$('index').textContent;
  $('showList').disabled=!items.length;
  $('ready').textContent=inventory ? inventory.ready.size+'/'+inventory.total+' descargados' : 'Descargas —';
  $('ready').title=inventory?.at ? 'Último informe del iPhone · '+new Date(inventory.at).toLocaleString('es-ES') : '';
  const signature=JSON.stringify(items);
  if(previousRows!==signature) {
    previousRows=signature;
    const entries=items.map(item=>{
      const li=document.createElement('li'),b=document.createElement('button');
      b.type='button';b.className='piece';b.dataset.cmd='choose';b.dataset.index=item.index;
      const n=document.createElement('b'),img=new Image(),title=document.createElement('span'),time=document.createElement('small');
      n.textContent=String(item.index+1).padStart(2,'0');img.alt='';img.loading='lazy';
      if(item.id) img.src=folder(item.id)+'poster.jpg';
      img.onerror=()=>{img.hidden=true;};
      title.textContent=item.title;time.textContent=clock(item.duration||null);
      b.append(n,img,title,time);li.append(b);return li;
    });
    $('list').replaceChildren(...entries);
    $('hudList').replaceChildren(...entries.map(entry=>entry.cloneNode(true)));
  }
  for(const b of document.querySelectorAll('.piece')){
    const i=items[b.dataset.index];
    b.setAttribute('aria-current',String(i.index===pos));
    b.dataset.ready=String(!!inventory?.ready.has(i.id));
    b.title=i.title+(inventory?.ready.has(i.id)?' · Descargado':'');
  }
  buttons();
}
async function refreshList(){
  if(listing || document.hidden)return;
  listing=true;
  const [list,cache]=await Promise.allSettled([read(endpoints.list).then(playlist),read(endpoints.cache).then(downloads)]);
  inventory=cache.value;
  items=list.value || [];
  $('listNote').textContent=list.status==='rejected'?'Playlist no disponible. Reintentando…':items.length?'':'El player comunica una playlist vacía.';
  listing=false;rows();
}
async function refresh() {
  if(querying || document.hidden)return;
  querying=true;
  try {
    updated=await read(endpoints.now);
    httpError=false;
  } catch { httpError=true; }
  finally {querying=false;}
  if(document.hidden)return;
  status=signal(updated);
  player.update(status);
  $('state').textContent=httpError ? 'Reconectando…' : player.paused() ? 'En pausa' : status.state;
  $('state').dataset.online=String(!httpError && status.online);
  $('last').textContent=status.seen?'Señal · '+new Date(status.seen).toLocaleTimeString('es-ES'):'';
  $('title').textContent=status.title || (httpError?'Esperando al iPhone':status.state);
  $('title').title=status.title || '';
  const vol=status.audio?.volume, muted=status.audio?.muted;
  $('hudTitle').textContent=$('title').textContent;
  $('volume').textContent=muted?'':Number.isFinite(vol)?Math.round(vol)+'%':'';
  $('muteLabel').textContent=muted?'Activar':'Mute';
  $('hudMute').textContent=muted?'Oír iPhone':'Mute iPhone';
  $('mute').title=muted?'Activar sonido del iPhone':'Silenciar iPhone';
  $('mute').setAttribute('aria-pressed',String(!!muted));
  $('mute').setAttribute('aria-label',$('mute').title);
  $('sound').setAttribute('d',muted?'M16 9l6 6M22 9l-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14');
  player.tick();rows();
}
let sdk;
function signOut(){
  pendingPanel=null;generation++;credential='';$('connect').textContent='Activar mando';
  $('login').hidden=true;notice('Mando desconectado. El previo sigue activo.');
}
async function login() {
  if(!production)return;
  if(credential) {signOut();return;}
  if(!$('login').hidden) {$('login').hidden=true;$('connect').textContent='Activar mando';generation++;return;}
  const attempt=++generation;
  $('login').hidden=false;$('connect').textContent='Cancelar';
  notice('Identifícate con tu cuenta de Admira TV.');
  try {
    if(!window.google?.accounts?.id) {
      sdk ||= new Promise((resolve,reject)=>{
        const el=document.createElement('script');
        el.src='https://accounts.google.com/gsi/client?hl=es';el.async=true;
        el.onload=resolve;el.onerror=reject;document.head.append(el);
      });
      await sdk;
    }
    if(attempt!==generation)return;
    const id=window.google.accounts.id;
    id.initialize({client_id:'861856772040-e1ri6kpu6maagtb6crdfbb923hsaalgb.apps.googleusercontent.com',
      auto_select:false, callback:async response=>{
        if(attempt!==generation || !response?.credential)return;
        try{
          await checkAccess(response.credential);
          if(attempt!==generation)return;
          credential=response.credential;
          $('login').hidden=true;$('connect').textContent='Desconectar';
          notice('Mando activo · Elige una acción.');
        }catch(e){if(attempt===generation)notice(e.message,true);}
      }});
    $('login').replaceChildren();
    id.renderButton($('login'),{theme:'filled_black',size:'large',text:'signin_with',locale:'es'});
  } catch {
    sdk=null;signOut();notice('No se pudo abrir el acceso de Google. Vuelve a intentarlo.',true);
  }
}
$('connect').onclick=login;
document.querySelector('.workspace').addEventListener('click',e=>{
  const b=e.target.closest('button[data-cmd]');
  if(!b)return;
  taps.cancel();
  if(!credential || b.dataset.cmd==='choose')panel(false);
  run(b.dataset.cmd,items[b.dataset.index]);
});
async function run(action,item) {
  if(!available())return;
  if(!credential) {
    if($('login').hidden)await login();
    $('connect').scrollIntoView({block:'nearest'});
    return; // Al autenticar nunca se reenvía el gesto anterior.
  }
  const original=status.key;
  busy=true;buttons();notice('Enviando al iPhone…');
  try{
    const id=await send(credential,action,item);
    notice('Orden enviada · esperando al iPhone…');
    const end=Date.now()+24000;
    let result=null;
    do{
      await new Promise(resolve=>setTimeout(resolve,1400));
      try{result=receipt(await read(endpoints.seen+'&t='+Date.now()),id);}catch{}
      if(result)break; // En iOS 2.0 el acuse puede llevar solo el identificador.
    }while(Date.now()<end);
    if(result==='executed' || result==='delivered'){
      player.confirm(action,original);
      notice(result==='executed'?'Ejecutada por el iPhone.':'Entregada · ejecución sin confirmar.');
    }else if(result) notice('El player rechazó la orden.',true);
    else notice('Sin confirmación del iPhone. Comprueba la emisión.',true);
  }catch(e){
    if([401,403].includes(e.status))signOut();
    notice(e.message || 'No se confirmó el envío.',true);
  }finally{
    busy=false;buttons();refresh();
    if(action==='choose')refreshList();
    const deferred=pendingPanel;pendingPanel=null;
    if(deferred && credential && !document.hidden && (deferred==='info-show')===!$('overlay').hidden)run(deferred);
  }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){pendingPanel=null;taps.cancel();player.suspend();}
  else {refresh();refreshList();}
});
window.addEventListener('pagehide',signOut);
setInterval(refresh,3500);setInterval(refreshList,25000);
setInterval(()=>{if(!document.hidden)player.tick();},500);
refresh();refreshList();
