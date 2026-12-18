// Pantalla de iOS por USB o ventana elegida. Solo la consola de UTM admite eventos RFB.
// El canal local nunca transporta eventos de Linux a la API de Admira.
const loop='ws://127.0.0.1:49398/duo';
const special={Backspace:0xff08,Tab:0xff09,Enter:0xff0d,Escape:0xff1b,Delete:0xffff,
  Home:0xff50,End:0xff57,ArrowLeft:0xff51,ArrowUp:0xff52,ArrowRight:0xff53,ArrowDown:0xff54,
  PageUp:0xff55,PageDown:0xff56,Insert:0xff63,Shift:0xffe1,Control:0xffe3,Alt:0xffe9,Meta:0xffeb};
export function keysym(key){
  if(Object.hasOwn(special,key))return special[key];
  if(/^F(?:[1-9]|1[012])$/.test(key))return 0xffbd+Number(key.slice(1));
  if(Array.from(key).length!==1)return 0;
  let p=key.codePointAt(0);return p<32?0:p<=255?p:0x1000000+p;
}
export function position(v,size){
  return Math.round(32767*Math.max(0,Math.min(1,v/Math.max(1,size-1))));
}
export function rectangle(data){
  if(data.byteLength<16)throw Error('Datos incompletos');
  const head=new DataView(data);
  const [w,h,x,y,a,b]=[0,2,4,6,8,10].map(i=>head.getUint16(i));
  if(!a||!b||w>4096||h>4096||w*h>8400000||x+a>w||y+b>h||12+4*a*b!==data.byteLength)throw Error('Rectángulo inválido');
  const pixels=new Uint8ClampedArray(data,12);
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
  return {w,h,x,y,a,b,pixels};
}
export function iosView($,refresh){
  const page=document.querySelector('.duo-page'),stage=$('iosStage'),box=$('iosBox'),btn=$('modoIOS');
  const canvas=$('iosCanvas'),video=$('iosVideo'),fit=$('iosFit'),empty=$('iosEmpty');
  const status=$('iosStatus'),code=$('iosCode'),form=$('iosForm'),submit=$('iosSubmit'),quick=$('iosQuick'),zoom=$('iosZoom');
  const ctx=canvas.getContext('2d',{alpha:false});
  let ws=null,stream=null,source='',live=false,player=false,timer,epoch=0,held=0,point=[0,0],busy=false;
  const keys=new Map();
  const ask='Conecta el iPhone por USB y desbloquéalo.';
  const send=msg=>{if(source==='utm'&&live&&ws?.readyState===1)ws.send(msg);};
  function release(){
    for(const key of keys.values())send('k 0 '+key);
    keys.clear();
    if(held)send('p '+point.join(' ')+' 0');
    held=0;
  }
  function size(){
    const el=source==='window'?video:canvas;
    const w=el.videoWidth||el.width,h=el.videoHeight||el.height;
    if(!live||!w||!h)return;
    const scale=Math.min((fit.clientWidth-38)/w,(fit.clientHeight-38)/h);
    if(scale<=0)return;
    el.style.width=Math.floor(scale*w)+'px';el.style.height=Math.floor(scale*h)+'px';
  }
  new ResizeObserver(size).observe(fit);
  video.onresize=size;
  function setPlayer(value){
    player=!!(value&&live&&source!=='utm');
    page.classList.toggle('iosPlayer',player);
  }
  function close(msg=''){
    ++epoch;release();clearTimeout(timer);
    const old=ws;ws=null;old?.close();
    stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;
    canvas.width=canvas.height=1;
    source='';player=live=busy=false;
    setPlayer(false);page.classList.remove('iosUTM','iosOn');
    canvas.hidden=video.hidden=true;empty.hidden=false;
    if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});
    const open=!!msg;
    box.hidden=stage.hidden=!open;page.classList.toggle('ios',open);
    btn.setAttribute('aria-pressed',String(open));
    status.textContent=msg;submit.disabled=quick.disabled=false;zoom.disabled=true;
    $('iosTitle').textContent='Pantalla del Duo';$('iosSource').textContent='iPhone Duo';
    $('iosExit').textContent='Volver al 3D';form.reset();form.hidden=$('iosHelp').hidden=false;
    refresh();
  }
  btn.onclick=()=>{if(!stage.hidden){close();return;}close(ask);code.focus({preventScroll:true});};
  $('iosExit').onclick=()=>close();
  zoom.hidden=!document.fullscreenEnabled;
  zoom.onclick=()=>{(document.fullscreenElement===stage?document.exitFullscreen():stage.requestFullscreen()).catch(()=>{status.textContent='Pantalla completa no disponible.';});};
  document.addEventListener('fullscreenchange',()=>{zoom.textContent=document.fullscreenElement===stage?'Reducir':'Ampliar';});
  function ready(){
    if(live)return;
    live=true;clearTimeout(timer);
    const vm=source==='utm';
    page.classList.add('iosOn');page.classList.toggle('iosUTM',vm);
    form.hidden=$('iosHelp').hidden=empty.hidden=true;
    video.hidden=source!=='window';canvas.hidden=!video.hidden;
    $('iosSource').textContent=vm?'Omarchy · UTM SE':source==='window'?'Ventana compartida':'iPhone Duo · USB';
    $('iosTitle').textContent=vm?'Omarchy en el Duo':'iOS en directo';
    status.textContent=vm?'Haz clic en la pantalla para usar el teclado y el ratón. Pulsa Tab para salir.':
      'Maneja iOS en el teléfono. Cuando la app Admira está conectada, también puedes usar el mando de reproducción.';
    $('iosExit').textContent='Desconectar';zoom.disabled=false;
    if(vm)canvas.focus({preventScroll:true});
    code.blur();size();refresh();
  }
  function resize(w,h){
    if(w===canvas.width&&h===canvas.height)return;
    canvas.width=w;canvas.height=h;size();
  }
  async function message(sock,data){
    if(ws!==sock)return;
    if(!source&&['utm','ios'].includes(data)){
      source=data;status.textContent='Esperando la primera imagen del Duo…';return;
    }
    if(!(data instanceof ArrayBuffer))throw Error();
    if(source==='utm'){
      const {w,h,x,y,a,b,pixels}=rectangle(data);
      resize(w,h);
      ctx.putImageData(new ImageData(pixels,a,b),x,y);
    }else if(source==='ios'&&data.byteLength<=5000000){
      if(busy)return;
      busy=true;
      const frame=await createImageBitmap(new Blob([data],{type:'image/jpeg'}));
      try{
        if(ws!==sock)return;
        busy=false;resize(frame.width,frame.height);ctx.drawImage(frame,0,0);
      }finally{frame.close();}
    }else throw Error();
    ready();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    let pin=code.value.replace(/ /g,'');form.reset();
    if(!/^\d{10}$/.test(pin)){status.textContent='Introduce los 10 dígitos que muestra el Mac.';return;}
    if(ws||stream||submit.disabled)return;
    submit.disabled=quick.disabled=true;status.textContent='Conectando por USB…';
    try{ws=new WebSocket(loop);}catch{close('El navegador ha bloqueado el enlace local.');return;}
    const sock=ws;sock.binaryType='arraybuffer';
    timer=setTimeout(()=>{if(sock===ws)close('Sin imagen. Comprueba el cable y los permisos del Mac.');},30000);
    sock.onopen=()=>{if(sock===ws){sock.send(pin);pin='';}};
    sock.onclose=()=>{if(sock===ws)close(live?'Enlace cerrado. Para volver a conectar, genera otro código.':'Comprueba el código, el enlace USB y el permiso de red local del navegador.');};
    sock.onmessage=e=>message(sock,e.data).catch(()=>{if(sock===ws)close('Error al recibir la imagen del Duo.');});
  };
  if(navigator.mediaDevices?.getDisplayMedia)$('iosAlternative').hidden=false;
  quick.onclick=async()=>{
    if(ws||stream||submit.disabled)return;
    const token=++epoch;
    submit.disabled=quick.disabled=true;
    try{
      const media=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'window'},audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude'});
      const track=media.getVideoTracks()[0];
      if(epoch!==token||track?.getSettings().displaySurface!=='window'){
        media.getTracks().forEach(t=>t.stop());
        if(epoch===token)close('Elige solo la ventana del Duo en QuickTime.');
        return;
      }
      stream=media;source='window';
      track.onended=()=>{if(stream===media)close('Ventana desconectada.');};
      video.srcObject=media;await video.play();
      if(epoch===token)ready();
    }catch{if(epoch===token)close('No se compartió la ventana del Duo.');}
  };
  function pointer(e){
    const r=canvas.getBoundingClientRect();
    point=[position(e.clientX-r.left-canvas.clientLeft,canvas.clientWidth),position(e.clientY-r.top-canvas.clientTop,canvas.clientHeight)];
    return point.join(' ');
  }
  for(const name of ['pointermove','pointerdown','pointerup']){
    canvas.addEventListener(name,e=>{
      if(!live||source!=='utm'||!e.isPrimary)return;
      e.preventDefault();
      if(name==='pointerdown'){canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);}
      const n=e.buttons;held=(n&1)|((n&2)<<1)|((n&4)>>1);
      send('p '+pointer(e)+' '+held);
    });
  }
  canvas.oncontextmenu=e=>{if(source==='utm')e.preventDefault();};
  canvas.onwheel=e=>{if(live&&source==='utm'&&e.deltaY){e.preventDefault();send('w '+pointer(e)+' '+Math.sign(e.deltaY));}};
  canvas.onpointercancel=canvas.onblur=release;
  canvas.onkeydown=e=>{
    if(!live||source!=='utm'||e.metaKey||e.key==='Tab'||e.isComposing)return;
    const sym=keysym(e.key);
    if(!sym)return;
    e.preventDefault();e.stopPropagation();
    if(!keys.has(e.code)){keys.set(e.code,sym);send('k 1 '+sym);}
  };
  canvas.onkeyup=e=>{
    if(keys.has(e.code)){e.preventDefault();send('k 0 '+keys.get(e.code));keys.delete(e.code);}
  };
  window.addEventListener('blur',release);
  window.addEventListener('pagehide',()=>{if(!stage.hidden)close();});
  return {close,setPlayer,get open(){return !stage.hidden;},get player(){return player;}};
}
