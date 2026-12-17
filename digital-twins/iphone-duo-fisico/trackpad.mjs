// La clave solo existe en memoria. Win95 devuelve posiciones, nunca píxeles ni pulsaciones de teclado.
const enc=new TextEncoder(),aad=enc.encode('admira/iphone-duo/pad/v1');
export const clamp=n=>Math.min(1,Math.max(0,n));
export async function sessionKey(value){
  const code=value.replace(/[ -]/g,'').toUpperCase();
  if(!/^[A-HJ-NP-Z2-9]{16}$/.test(code)) throw Error('Código no válido');
  const bytes=await crypto.subtle.digest('SHA-256',enc.encode('DuoPad1/'+code));
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
}
export async function seal(key,message){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,enc.encode(message));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(box)));
}
export async function open(key,packet){
  const bytes=Uint8Array.from(atob(packet),v=>v.charCodeAt(0));
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:aad},key,bytes.slice(12));
  return new TextDecoder().decode(raw);
}
export function nav(dx,dy,button=0){
  if(Math.max(Math.abs(dx),Math.abs(dy))<.08)return button===2?'next':'togglepause';
  return Math.abs(dx)>Math.abs(dy)?(dx>0?'next':'prev'):(dy>0?'last':'first');
}
export function trackpad($,send,play){
  const cursor=$('padCursor'),form=$('padForm'),toggle=$('padToggle'),status=$('padStatus');
  let x=.5,y=.5,key=null,ok=false,seq=0,ack=0,last='',lastReply=0,until=0;
  let timeout,idle,motion,queue=Promise.resolve(),nextSend=0,active=false,tv=false,screen='',drag=false;
  const say=text=>{if(status.textContent!==text)status.textContent=text;};
  const paint=()=>{
    cursor.hidden=false;cursor.style.left=x*100+'%';cursor.style.top=y*100+'%';
    clearTimeout(idle);idle=setTimeout(()=>cursor.hidden=true,3200);
  };
  function close(reason){
    key=null;ok=false;ack=seq=0;last='';drag=false;active=false;
    clearTimeout(timeout);clearTimeout(motion);motion=null;
    cursor.hidden=true;toggle.textContent='Enlazar trackpad';form.hidden=true;form.reset();status.dataset.hint='0';say(reason);
  }
  function emit(kind,v=0){
    if(!key||(!ok&&kind!=='pair'))return;
    if(motion){clearTimeout(motion);motion=null;}
    const current=key,k=++seq,px=Math.round(x*10000),py=Math.round(y*10000);
    const msg=['cmd',k,Date.now()/1000,kind,px,py,v].join('|');
    queue=queue.then(async()=>{
      if(key!==current&&kind!=='end')return;
      const packet=await seal(current,msg);
      if(key===current||kind==='end')await send('pad',packet);
    }).catch(()=>{if(key===current)close('Sin conexión. Vuelve a enlazar.');});
    nextSend=Date.now()+360;
  }
  toggle.onclick=()=>{
    if(key){emit('end');close('Trackpad desvinculado');return;}
    form.hidden=!form.hidden;
    if(!form.hidden)$('padCode').focus();else form.reset();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    try{
      key=await sessionKey($('padCode').value);form.reset();form.hidden=true;
      toggle.textContent='Cancelar';say('Esperando al Duo…');emit('pair');
      timeout=setTimeout(()=>close('No se pudo enlazar. Genera otro código en el Duo.'),10000);
    }catch{say('Comprueba los 16 caracteres del código.');}
  };
  async function update(d,online){
    const was=screen;
    screen=!online||!d?.on||d.stopped?'':d.fullScreen?'full':d.source;
    tv=screen==='tv'||(screen==='win95'&&!!d.id&&!ok);
    if(was!==screen)close('');
    toggle.hidden=screen!=='win95';
    if(!screen||screen==='full'){say(!screen?'Trackpad sin señal':'El trackpad se usa en modo portátil');return;}
    if(!d.version?.split(' ').includes('pad3')){
      toggle.hidden=true;say('Actualiza la app del Duo para usar el puntero de Win95.');return;
    }
    if(!key){if(!status.textContent||status.dataset.hint==='1'||status.textContent.startsWith('Actualiza')){
      status.dataset.hint='1';say(tv?'Toca para pausar o desliza para cambiar de pieza.':'Pulsa ··· en el Duo para enlazar el puntero de Win95.');
    }return;}
    if(ok&&(Date.now()>until||!d.pad&&Date.now()-lastReply>5000)){close('El Duo ha cerrado el enlace.');return;}
    if(!d.pad||last===d.pad)return;
    const current=key;
    try{
      const data=await open(current,d.pad);
      const m=/^pos\|(\d+)\|(\d{1,5})\|(\d{1,5})$/.exec(data);
      if(!m||key!==current||Number(m[1])<ack||Number(m[1])>seq||Number(m[2])>10000||Number(m[3])>10000)return;
      last=d.pad;lastReply=Date.now();ack=Number(m[1]);
      if(!ok){
        if(!ack)return;
        clearTimeout(timeout);ok=true;until=Date.now()+1800000;toggle.textContent='Desenlazar';tv=false;
        status.dataset.hint='0';say('Enlazado · mira la pantalla del Duo para apuntar.');
      }
      if(ack===seq&&!active){x=Number(m[2])/10000;y=Number(m[3])/10000;paint();}
    }catch{ /* Un mensaje de otra sesión no puede mover el puntero. */ }
  }
  function event(kind,dx=0,dy=0,value=0,moved=false){
    if(!screen||screen==='full')return;
    if(kind==='middle'){if(!toggle.hidden)toggle.click();return;}
    if(tv){
      if(kind==='release')play(nav(dx,dy,value));
      return;
    }
    if(kind==='move'){
      x=clamp(x+dx);y=clamp(y+dy);paint();
      if(ok&&!motion)motion=setTimeout(()=>emit('move'),Math.max(0,nextSend-Date.now()));
    }
    if(!ok){
      if(kind==='release'&&!toggle.hidden){form.hidden=false;$('padCode').focus();}
      return;
    }
    if(kind==='start')active=true;
    if(kind==='hold'){drag=true;emit('down',1);}
    if(kind==='wheel')emit('wheel',value);
    if(kind==='release'||kind==='cancel'){
      active=false;
      if(drag)emit(kind==='cancel'?'cancel':'up');
      else if(kind==='release'&&!moved&&Math.max(Math.abs(dx),Math.abs(dy))<.035)emit('click',value===2?2:1);
      else if(kind==='release')emit('move');
      drag=false;
    }
  }
  return {event,update};
}
