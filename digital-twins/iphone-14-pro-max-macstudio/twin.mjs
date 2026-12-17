// Los módulos hermanos comparten el sello que publica AInimation para los gemelos.
const version = new URL(import.meta.url).search;
const {mayLogin, checkAccess, downloads, endpoints, folder, playlist, read, receipt, send, signal} = await import('./channel.mjs'+version);
const {preview} = await import('./preview.mjs'+version);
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
  const bar=document.querySelector('progress');
  bar.value=duration ? Math.min(1,elapsed/duration) : 0;
}
const player=preview($('face'),t=>$('mirror').textContent=t,progress,()=>model?.refresh());
function gesture(cmd){
  run(cmd==='screen' ? (player.paused()?'play':'pause') : cmd);
}
$('face').onclick=()=>gesture('screen');
import('./model.mjs'+version).then(({mount})=>{
  model=mount($('model'),$('face'),gesture);
  $('reset').hidden=$('flip').hidden=false;
  $('flip').onclick=model.flip;$('reset').onclick=model.reset;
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
  }
  for(const b of $('list').querySelectorAll('button')){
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
  $('volume').textContent=muted?'Mute':Number.isFinite(vol)?Math.round(vol)+'%':'—';
  $('mute').title=muted?'Activar sonido':'Silenciar';
  $('mute').setAttribute('aria-label',$('mute').title);
  $('sound').setAttribute('d',muted?'M16 9l6 6M22 9l-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14');
  player.tick();rows();
}
let sdk;
function signOut(){
  generation++;credential='';$('connect').textContent='Activar mando';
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
document.querySelector('.panel').addEventListener('click',e=>{
  const b=e.target.closest('button[data-cmd]');
  if(b)run(b.dataset.cmd,items[b.dataset.index]);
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
      if(result && result!=='delivered')break;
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
  }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)player.suspend();
  else {refresh();refreshList();}
});
window.addEventListener('pagehide',signOut);
setInterval(refresh,3500);setInterval(refreshList,25000);
setInterval(()=>{if(!document.hidden)player.tick();},500);
refresh();refreshList();
