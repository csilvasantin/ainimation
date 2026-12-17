// El Duo conserva la fuente "win95" incluso durante el salvapantallas de la tapa.
// Solo el propio Win95 abre esta pantalla virtual. El gemelo es exclusivamente lector.
export const SCREEN_SAVER='virtual-win95-iphone-duo';
const STORE='https://api.admira.store';
const NOW=STORE+'/signage/now?screen='+SCREEN_SAVER;
const MAX_AGE=78000; // latido de canal.html cada 60 s además de cada cambio de medio

export function piezaProtector(d,at=Date.now()){
  const i=d?.item;
  if(!d?.ok || d.screen!==SCREEN_SAVER || d.standby || !i || i.visible===false ||
    !Number.isFinite(d.lastSeen) || at-d.lastSeen>MAX_AGE || at-d.lastSeen < -3000)return null;
  const id=/^(?:stock-|default:)?(\d{12,14}-[a-z0-9_-]{2,64})$/i.exec(i.id)?.[1];
  if(!id)return null;
  const type=['video','animation'].includes(i.type)?'video':i.type==='image'?'image':'poster';
  const start=i.startedAt>0 && i.ts>=i.startedAt ? (i.ts-i.startedAt)/1000:0;
  const paused=i.playback?.paused===true || d.health?.paused===true;
  const t=Number.isFinite(i.playback?.seconds)?i.playback.seconds:start;
  return {id,type,title:String(i.title||'#iphoneDuo').slice(0,160),paused,
    key:[type,id,i.startedAt].join('/'),expires:d.lastSeen+MAX_AGE,
    seconds:Math.max(0,t+(paused?0:Math.max(0,at-d.lastSeen)/1000)),
    h264:/\/asset-h264\.mp4(?:\?|$)/.test(i.url||'')};
}

// En la app actualizada la propia tapa envía la pieza y el reloj, también en pausa.
// Mantener la misma clave durante los latidos evita descargar o reiniciar el vídeo.
export function desdeTapa(d,age,previous=null){
  const id=/^(?:stock-|default:)?(\d{12,14}-[a-z0-9_-]{2,64})$/i.exec(d?.id)?.[1];
  if(!id||!d.on||d.source!=='win95'||d.stopped||age>=30000)return null;
  const paused=!!d.paused;
  // Al cambiar de pieza el primer latido puede traer todavía el reloj de la anterior.
  const key='duo/'+id;
  const cambio=!!previous && previous.key!==key;
  const transicion=!paused && (cambio || (previous?.transicion && previous.seq===d.seq));
  return {id,type:'video',key,paused,title:d.title||'#iphoneDuo',seq:d.seq,transicion,
    seconds:Math.max(0,(transicion?0:(d.time||0))+(paused?0:age/1000)),expires:Date.now()+30000-age};
}

export function seguimiento(host,desktop,notify){
  let active=false,nativo=false,epoch=0,previous=null,elem,loading=false,last=0;
  function clear(){
    if(elem){
      elem.onerror=elem.onloadedmetadata=elem.onplaying=elem.onload=null;
      elem.pause?.();elem.removeAttribute('src');elem.load?.();elem.remove();elem=null;
    }
    previous=null;desktop.hidden=false;
  }
  function align(p){
    if(elem?.tagName!=='VIDEO'||elem.readyState<1)return;
    const dest=Math.min(p.seconds,Math.max(0,(elem.duration||Infinity)-.05));
    if(!elem.seeking && Math.abs(elem.currentTime-dest)>.9)elem.currentTime=dest;
    if(document.hidden||p.paused)elem.pause();
    else if(elem.paused&&!elem.ended)elem.play().catch(()=>{if(previous===p)notify('Activa el vídeo del navegador');});
  }
  function display(p){
    if(!p){clear();notify('Win95 · sin señal del salvapantallas');return;}
    if(p.key===previous?.key){
      previous=p;align(p);return;
    }
    clear();previous=p;
    const dir='https://stock.admira.store/stock/'+p.id+'/', original=STORE+'/stock/asset/'+p.id;
    const urls=p.type==='video'?[dir+'asset.mp4',dir+'asset-h264.mp4',original]:
      p.type==='image'?[original,dir+'poster.jpg']:[dir+'poster.jpg'];
    if(p.h264 && p.type==='video')[urls[0],urls[1]]=[urls[1],urls[0]];
    const m=elem=document.createElement(p.type==='video'?'video':'img');
    notify('Salvapantallas · cargando '+p.title);
    m.className='protector-media';
    const ready=()=>{
      if(m!==elem)return;
      desktop.hidden=true;
      notify((p.type==='poster'?'Carátula':'Salvapantallas')+' · '+previous.title);
    };
    if(p.type==='video'){
      m.playsInline=true;m.defaultMuted=m.muted=true;
      m.onloadedmetadata=()=>{if(elem===m)align(previous);};
      m.onloadeddata=ready;m.onplaying=ready;
    }else {m.onload=ready;m.alt=p.title;}
    m.onerror=()=>{
      if(elem!==m)return;
      if(urls.length)m.src=urls.shift();
      else {clear();notify('Salvapantallas · previo no disponible');}
    };
    host.append(m);m.src=urls.shift();
  }
  async function poll(){
    if(!active || nativo || loading || document.hidden)return;
    const request=epoch;
    loading=true;
    try{
      const response=await fetch(NOW,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5500)});
      if(!response.ok)throw Error();
      const p=piezaProtector(await response.json());
      if(request===epoch)display(p);
    }catch{
      if(request===epoch && (!previous||Date.now()>previous.expires)){
        clear();notify('Win95 · esperando señal del salvapantallas');
      }
    }finally{if(request===epoch)loading=false;}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)elem?.pause?.();else if(!nativo)poll();});
  return (enabled,duo=null,age=0)=>{
    if(active!==enabled||nativo!==!!duo){
      nativo=!!duo;
      active=enabled;epoch++;loading=false;last=0;
      if(!active){clear();return;}
      notify('Win95 · consultando el salvapantallas…');
    }
    if(active && nativo){
      const p=desdeTapa(duo,age,previous);
      if(!p){clear();notify('Win95 · escritorio');return;}
      display(p);return;
    }
    if(active && Date.now()-last>2200){last=Date.now();poll();}
  };
}
