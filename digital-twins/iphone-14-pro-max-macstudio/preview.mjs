const {folder, endpoints, read, sources, stockId} = await import('./channel.mjs'+new URL(import.meta.url).search);

export function preview(face, report, onTime, refreshed, onSound=()=>{}) {
  const ctx=face.getContext('2d',{alpha:false});
  let media, signal, mode='live', key='', pending=false, fetched=0, captured=0;
  let previous=-1, position=0, sampled=0, pauseAt=null, adjustment=0, frame;
  // Solo la fuente que dibujamos puede sonar. El audio del teléfono se controla aparte.
  let listening=false, volume=50, remembered=50;
  function playable(){return media?.tagName==='VIDEO' || media?.tagName==='AUDIO';}
  function sound(){
    const available=playable();
    if(available) {
      media.volume=volume/100;
      media.muted=!listening;
    }
    onSound({available, volume, enabled:available && listening});
  }
  function play(){
    const current=media, audible=!current.muted;
    current.play().catch(e=>{
      if(media!==current || e.name!=='NotAllowedError' || document.hidden || pauseAt!==null)return;
      if(audible && listening){
        listening=false;sound();
        current.play().catch(()=>{if(media===current)report('Pulsa Vídeo para iniciar el previo');});
        report('Pulsa Oír aquí para activar el sonido');
      }else if(!audible)report('Pulsa Vídeo para iniciar el previo');
    });
  }
  function setSound(level){
    if(!playable() || !Number.isFinite(level))return;
    volume=Math.round(Math.max(0,Math.min(100,level)));
    if(volume)remembered=volume;
    listening=volume>0;sound();
    if(listening && pauseAt===null && !document.hidden)play();
  }
  let painted;
  function paint(source) {
    painted=source;
    ctx.fillStyle='#030406'; ctx.fillRect(0,0,face.width,face.height);
    if(source) {
      const w=source.videoWidth || source.naturalWidth,h=source.videoHeight || source.naturalHeight;
      if(w && h) {
        const scale=Math.min(face.width/w,face.height/h);
        ctx.drawImage(source,(face.width-w*scale)/2,(face.height-h*scale)/2,w*scale,h*scale);
      }
    }
    refreshed();
  }
  function stop(){
    cancelAnimationFrame(frame);
    if(media) {
      media.onerror=media.onload=media.onloadedmetadata=media.onplaying=media.onloadeddata=null;
      media.pause?.();media.removeAttribute('src');media.load?.();media=null;
    }
    key='';previous=-1;sound();paint();
  }
  function desired(){
    return pauseAt ?? Math.max(0,position+adjustment+(performance.now()-sampled)/1000);
  }
  function sync(){
    if(!playable() || media.readyState<1 || mode!=='live') return;
    const t=Math.min(desired(),Math.max(0,(media.duration||Infinity)-.05));
    if(!media.seeking && Math.abs(media.currentTime-t)>(pauseAt===null ? .95 : .12))media.currentTime=t;
    if(document.hidden || pauseAt!==null) media.pause();
    else if(media.paused && !media.ended) play();
  }
  function draw(){
    if(!media || media.tagName!=='VIDEO')return;
    if(media.readyState>=2 && previous!==media.currentTime) {
      paint(media);previous=media.currentTime;
    }
    frame=requestAnimationFrame(draw);
  }
  async function capture(){
    if(pending || !signal?.online || document.hidden)return;
    pending=true;
    try{
      const meta=await read(endpoints.shot+'&meta=1&t='+Date.now());
      if(mode!=='shot' || !signal?.online)return;
      if(!meta?.ok || !Number.isFinite(meta.ts)) throw Error();
      const label='Captura · '+new Date(meta.ts).toLocaleTimeString('es-ES')+
        (meta.itemId && stockId(meta.itemId)!==signal.id ? ' · pieza anterior' : '');
      if(meta.ts===captured && key==='shot'){report(label);return;}
      const image=new Image();image.crossOrigin='anonymous';
      image.src=endpoints.shot+'&t='+meta.ts;
      await image.decode();
      if(mode!=='shot' || !signal?.online)return;
      captured=meta.ts;key='shot';paint(image);report(label);
    }catch{if(mode==='shot')report(key==='shot'?'Última captura · '+new Date(captured).toLocaleTimeString('es-ES'):'Captura no disponible');}
    finally{pending=false;}
  }
  function load(s) {
    stop();key=s.key;
    const files=sources(s);
    report('Cargando previo…');
    const element=media=document.createElement(s.kind==='image'?'img':s.kind==='audio'?'audio':'video');
    element.crossOrigin='anonymous';
    element.onerror=()=>{
      if(media!==element)return;
      if(files.length) element.src=files.shift();
      else {stop();report('Sin vídeo · prueba Captura');}
    };
    if(playable()){
      element.defaultMuted=!listening;element.playsInline=true;sound();
      element.onloadedmetadata=sync;
      element.onplaying=()=>report(s.kind==='audio'?'Audio sincronizado':'Vídeo sincronizado');
      element.onloadeddata=()=>{if(media===element && pauseAt!==null)report('Previo en pausa');};
      if(s.kind==='audio'){
        const poster=new Image();poster.crossOrigin='anonymous';
        poster.onload=()=>{if(media===element)paint(poster);};
        poster.src=folder(s.id)+'poster.jpg';
      }else draw();
    }else element.onload=()=>{paint(element);report('Imagen del player');};
    element.src=files.shift();
  }
  function update(s) {
    const changed=s.key!==signal?.key;
    if(changed || typeof s.paused==='boolean') {
      adjustment=0;pauseAt=s.paused ? s.seconds : null;
    }
    signal=s;position=s.seconds || 0;sampled=performance.now();
    if(!s.online || document.hidden){stop();report('Sin previo');return;}
    if(mode==='shot'){
      if(!key || performance.now()-fetched>8000) {fetched=performance.now();capture();}
      return;
    }
    if(!s.id) {stop();report('Sin vídeo visible');return;}
    if(key!==s.key) load(s);
    else sync();
  }
  return {
    update, setSound,
    orient(wide){
      face.width=wide?932:430;face.height=wide?430:932;
      paint(painted);
    },
    toggleSound(){
      if(!playable())return;
      if(listening){listening=false;sound();}
      else setSound(volume||remembered);
    },
    setMode(next) {
      if(next==='shot')listening=false;
      mode=next;stop();report(next==='shot'?'Buscando captura…':'Cargando previo…');
      if(signal)update({...signal,seconds:pauseAt ?? position+(performance.now()-sampled)/1000});
    },
    // iOS 2.0 no siempre incluye paused en el latido. Solo congelamos al recibir un acuse.
    confirm(cmd,original) {
      if(!signal?.key || signal.key!==original)return;
      if(cmd==='pause' && pauseAt===null){pauseAt=desired();if(mode==='live')report('Previo en pausa');}
      if(cmd==='play' && pauseAt!==null){
        adjustment=pauseAt-position-(performance.now()-sampled)/1000;pauseAt=null;
      }
      sync();
    },
    paused:()=>pauseAt!==null,
    tick:()=>onTime(signal?.id?desired():null,signal?.duration),
    suspend:()=>{media?.pause?.();}
  };
}
