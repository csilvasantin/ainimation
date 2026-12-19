import spokenClips from './admirito-spoken-v1.mjs';
import {toDirector,fromDirector} from './interactive-director-bridge.mjs?v=player-2';
import {playerHtml} from './interactive-project.mjs?v=player-2';
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const colors={negro:'#000000',azul:'#3668ed',verde:'#008354',menta:'#91f6cf',rosa:'#ffb2da',rojo:'#da3141',naranja:'#ff992b',dorado:'#ffd475',blanco:'#ffffff',violeta:'#8054de',turquesa:'#28e3d3',black:'#000000',blue:'#3668ed',green:'#008354',mint:'#91f6cf',pink:'#ffb2da',red:'#da3141',orange:'#ff992b',gold:'#ffd475',white:'#ffffff',purple:'#8054de',turquoise:'#28e3d3'};
const ink=c=>['#000000','#3668ed','#008354','#da3141','#8054de'].includes(c)?'#ffffff':'#1c1425';
export function understand(text,context=''){
 const chunks=text.trim().replace(/[.!?]+$/,'').split(/\s*(?:[,;]|\by\b|\band\b)\s+(?=(?:ahora |pon|cambi|añad|agreg|inclu|haz|deja|el fondo|los botones|set|change|add|make|turn|quita))/i);
 const edits=[];
 for(const raw of chunks){
  const q=clean(raw).replace(/^(?:admirito[ ,]*|por favor[ ,]*|ahora |y |and |now )+/,'');
  const color=q.match(/\b(negro|azul|verde|menta|rosa|rojo|naranja|dorado|blanco|violeta|turquesa|black|blue|green|mint|pink|red|orange|gold|white|purple|turquoise)(?:s|es)?\b/)?.[1];
  const target=/fondo|background/.test(q)?'background':/boton|button/.test(q)?'buttons':/titulo|title/.test(q)?'title':context;
  const title=raw.match(/(?:t[ií]tulo|title)\s+(?:a |por |to |que diga |de )?[«“"]?(.+?)["»”]?$/i);
  const rename=raw.match(/(?:cambia|sustituye|reemplaza|change|replace)\s+(?:el |la |los |las |the )?(?:bot[oó]n |button )?(.+?)\s+(?:por |a |with |to )(?:un |una |a )?(.+)/i);
  if(/^(?:quita|elimina|remove).*(?:oferta|offer)/.test(q))edits.push({kind:'offer',value:''});
  else if(/(?:anade|agrega|pon|incluye|add|set|cambia|change).*(?:oferta|promocion|offer)/.test(q)){
   const value=raw.replace(/^.*?(?:oferta|promoci[oó]n|offer)\s*(?:de |del |a |por |to |of )?[:«“"]?\s*/i,'').replace(/[»”"]$/,'');
   edits.push({kind:'offer',value:value||null});
  }else if(color&&['background','buttons','title'].includes(target)&&!/^¿|^(que|como|what|how)\b/.test(q))edits.push({kind:target,color:colors[color]});
  else if(title&&!/^(?:¿|que |what )/.test(q))edits.push({kind:'title',value:title[1]});
  else if(rename)edits.push({kind:'rename',name:rename[1],value:rename[2].replace(/^(?:capuchino|cappuccino|capuccino)$/i,'Cappuccino')});
  else if(/(?:mas grandes|bigger|larger|mas pequenos|smaller)/.test(q)&&['buttons','title'].includes(target))edits.push({kind:target,scale:/pequenos|smaller/.test(q)?.85:1.15});
  else if(context==='offer'&&q.length<=70)edits.push({kind:'offer',value:raw});
  else return [];
  context=edits.at(-1).kind;
 }
 return edits;
}
async function tint(src,color){
 const image=new Image();image.src=src;await image.decode();
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.width=image.width;canvas.height=image.height;ctx.drawImage(image,0,0);
 const gradient=ctx.createLinearGradient(0,canvas.height*.28,0,canvas.height*.405);
 gradient.addColorStop(0,color+'00');gradient.addColorStop(1,color);
 ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/jpeg',.9);
}
export async function edit(plan,op,tr){
 const src=plan.interactiveSource,home=src.project.start,targets=[];
 const pick=(id,key)=>plan.stageItems.find(o=>o.id===src.bindings.find(b=>b.scene===id&&b.key===key)?.id);
 function write(o,value){if(!o||!value||value.length>80)throw Error(tr('Usa un texto de 1 a 80 caracteres.','Use 1–80 characters.'));o.text=value;if(o.texts)o.texts.es=value;targets.push(o);}
 const items=src.bindings.filter(b=>op.kind==='buttons'?b.key.startsWith('button-'):b.key===op.kind);
 if(op.kind==='rename'){
  const same=s=>clean(s).replace(/^(?:el |los |the )/,'').replace(/s$/,'')===clean(op.name).replace(/s$/,'');
  const menu=fromDirector(plan).scenes.find(s=>s.id===home),i=menu.buttons.findIndex(b=>same(b.label)||(op.value==='Cappuccino'&&b.label==='Cappuccino'));
  if(i<0)throw Error(tr('Elige un botón del menú. ','Choose a menu button. ')+menu.buttons.map(b=>b.label).join(', '));
  const dest=menu.buttons[i].target;
  write(pick(home,'button-'+i),op.value);write(pick(dest,'title'),op.value);
  if(op.value==='Cappuccino'){
   write(pick(dest,'body'),tr('Espresso, leche caliente y espuma de leche.','Espresso, steamed milk and milk foam.'));
   const photo=id=>plan.cast[src.bindings.find(b=>b.scene===id&&b.key==='image')?.castIndex];
   if(photo(dest)&&photo(home)&&menu.buttons.some(b=>/caf[eé]|coffee/i.test(b.label)))photo(dest).src=photo(home).src;
  }
 }else if(op.kind==='offer'){
  write(pick(home,'body'),op.value?(tr('Oferta','Offer')+' · '+op.value):tr('Toca una opción','Choose an option'));
 }else if(op.value)write(pick(home,'title'),op.value);
 else for(const b of items){
  const o=pick(b.scene,b.key);
  if(op.scale)o.fontSize=Math.min(10,Math.max(1,o.fontSize*op.scale));
  else if(op.kind==='title')o.textColor=op.color;
  else if(op.kind==='buttons'){o.color=op.color;o.textColor=ink(op.color);}
  else{
   o.color=op.color;const member=plan.cast[src.bindings.find(x=>x.scene===b.scene&&x.key==='image')?.castIndex];
   if(member)member.src=await tint(member.src,op.color);
   for(const key of ['title','body'])pick(b.scene,key).textColor=ink(op.color);
  }
  targets.push(o);
 }
 if(!targets.length)throw Error(tr('No encuentro ese objeto.','Object not found.'));
 return targets;
}
export function chat({host,tr,read,commit,show,lock,signal,example=false}){
 const en=tr(false,true),lang=en?'en-US':'es-ES';
 const sample=tr('Cambia el café por un cappuccino, añade una oferta de café + cruasán y pon el fondo en negro','Change coffee to cappuccino, add an offer of coffee + croissant and set background black');
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`<style>
 *{box-sizing:border-box}section{font:14px/1.35 system-ui;color:#faf8ff;background:linear-gradient(150deg,#261e42,#101224);border:1px solid #6b5590;padding:13px;border-radius:16px;box-shadow:0 12px 30px #0003}
 header,form,footer{display:flex;align-items:center;gap:6px;flex-wrap:wrap}strong{flex:1;letter-spacing:.3px;color:#c5a8ff}
 button,input{color:inherit;background:#302843;border:1px solid #685982;border-radius:9px;padding:8px;font:inherit;cursor:pointer}button:disabled{opacity:.55;cursor:default}
 input{flex:1;min-width:115px;cursor:text;background:#0e1020}form button{background:#87f5dd;color:#101022;font-weight:700}
 article{max-height:134px;overflow:auto;margin:8px 0;scrollbar-width:thin}p{margin:6px 0;padding:7px 10px;border-radius:11px;background:#141528;color:#adf7ee;white-space:pre-wrap;overflow-wrap:anywhere}
 p.me{margin-left:20px;background:#49376f;color:white;text-align:right}
 footer{margin-top:7px;font-size:12px}small{display:block;color:#c7bddb;margin-top:7px}button:hover{border-color:cyan}
 </style><section><header><strong>✦ Admirito</strong><button id="speak"></button><button id="mic"></button></header>
 <article role="log" aria-live="polite"></article><form><input maxlength="320" required autocomplete="off"><button id="send"></button></form>
 <footer><button id="example"></button><button id="undo"></button><button id="help">?</button></footer><small></small></section>`;
 const $=q=>root.querySelector(q),mic=$('#mic'),voice=$('#speak'),log=$('article'),field=$('input'),undo=$('#undo'),demo=$('#example'),note=$('small');
 const Synth=window.speechSynthesis,Rec=window.SpeechRecognition||window.webkitSpeechRecognition;
 let spoken=false,listening=false,rec,busy=false,context='',previous='',history=[],speech;
 const help=tr('Puedo cambiar el título, renombrar botones, añadir una oferta o ajustar colores y tamaños. Prueba «Botones verdes» y luego «Ahora azules».','I can edit titles, rename buttons, add offers and change colors or sizes. Try “Green buttons”, then “Now blue”.');
 const audio=new Audio();
 let seq=0;
 function hush(){seq++;audio.pause();if(speech)Synth?.cancel();info();}
 function speak(text){
  if(!spoken||signal.aborted)return;
  hush();const id=seq;
  const fallback=()=>{
   if(!spoken||signal.aborted||id!==seq)return;
   const clip=/^(Soy|I am|I’m)/.test(text)?0:/^(Voy a|I will)/.test(text)?1:/^(Listo|Done).*Cappuccino.*(cruasán|croissant)/i.test(text)?2:/deshecho|undone/.test(text)?3:/Qué texto|offer say/.test(text)?4:/^(Listo|Done)/.test(text)?5:6;
   audio.src=spokenClips[en?'en':'es'][clip];
   audio.onplaying=()=>{note.textContent=tr('🔊 Admirito · Locución de respaldo','🔊 Admirito · Backup voice');};
   audio.onended=()=>{note.textContent=tr('Voz de respaldo · Respuestas breves.','Backup voice · Short replies.');};
   audio.play().catch(()=>{if(id===seq)note.textContent=tr('Pulsa Activar voz para escucharme.','Tap Voice on to listen.');});
  };
  if(!Synth||!Synth.getVoices().some(v=>v.lang.toLowerCase().startsWith(lang.slice(0,2))))return fallback();
  try{
   speech=new SpeechSynthesisUtterance(text);speech.lang=lang;
   speech.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))fallback();};
   Synth.speak(speech);
  }catch{fallback();}
 }
 function line(text,me=false){if(signal.aborted)return;const p=document.createElement('p');p.textContent=text;if(me)p.className='me';else speak(text);log.append(p);log.scrollTop=log.scrollHeight;}
 function labels(){
  voice.textContent=spoken?tr('Silenciar','Mute'):tr('🔊 Activar voz','🔊 Voice on');voice.disabled=false;voice.ariaPressed=String(spoken);
  mic.textContent=listening?tr('Detener','Stop'):tr('🎙 Hablar','🎙 Talk');mic.disabled=busy||!Rec;undo.disabled=busy||listening||!history.length;
  field.disabled=demo.disabled=$('#send').disabled=$('#help').disabled=busy||listening;
 }
 function info(){note.textContent=Rec?tr('El navegador puede procesar el dictado en línea.','Your browser may process voice online.'):tr('Este navegador no admite dictado. Escribe tu petición.','Dictation unavailable. Type your request.');}
 function stop(){hush();rec?.abort();}
 signal.addEventListener('abort',stop,{once:true});
 field.placeholder=tr('Pídeme un cambio…','Ask for a change…');field.ariaLabel=field.placeholder;
 $('#send').textContent=tr('Enviar','Send');demo.textContent=tr('▶ Demo con voz','▶ Voice demo');undo.textContent=tr('Deshacer','Undo');$('#help').ariaLabel=tr('Ayuda','Help');
 const intro=tr('Soy Admirito. ¿Qué cambiamos?','I’m Admirito. What shall we change?');
 line(intro);labels();info();
 voice.onclick=()=>{spoken=!spoken;labels();if(spoken)speak(log.querySelector('p:not(.me):last-child')?.textContent||intro);else hush();};
 mic.onclick=()=>{
  if(listening){rec.stop();return;}
  hush();
  try{
   spoken=true;rec=new Rec();rec.lang=lang;rec.continuous=false;rec.interimResults=false;
   rec.onresult=e=>{if(signal.aborted)return;listening=false;labels();run(e.results[0][0].transcript);};
   rec.onerror=()=>{if(!signal.aborted)note.textContent=tr('No he podido oírte. Comprueba el micrófono o escribe.','Check your microphone or type instead.');};
   rec.onend=()=>{listening=false;labels();};rec.start();listening=true;labels();info();
  }catch{listening=false;labels();note.textContent=tr('Micrófono no disponible.','Microphone unavailable.');}
 };
 async function run(raw){
  const text=raw.trim();if(!text||busy||signal.aborted)return;
  field.value='';line(text,true);const q=clean(text).replace(/[.!?]+$/,'');
  if(/^(hola|hello|hi|ayuda|help|¿?que puedes|what can)/.test(q)){line(help);return;}
  if(/^(¿?que (botones|opciones)|list buttons)/.test(q)){const p=fromDirector(read());line(p.scenes.find(s=>s.id===p.start).buttons.map(b=>b.label).join(' · '));return;}
  if(/^(gracias|thanks)$/.test(q)){line(tr('¡A ti!','Anytime!'));return;}
  const back=/^(deshaz|deshacer|undo|vuelve atras)/.test(q);
  if(back&&!history.length){line(tr('Todavía no hay cambios.','No changes yet.'));return;}
  if(/^(cancelar|cancel)$/.test(q)){context='';line(intro);return;}
  const ops=back?[]:understand(text,context);
  if(!back&&!ops.length){line(tr('No he aplicado cambios. ','No changes made. ')+help);return;}
  busy=true;labels();lock(true);
  try{
   const base=read(),key=JSON.stringify(fromDirector(base));
   if(previous&&previous!==key){history=[];if(back)throw Error(tr('Hay ediciones posteriores. Las he conservado.','Newer edits preserved.'));}
   const plan=back?structuredClone(history.at(-1)):structuredClone(base);
   let ask=false;
   for(const op of ops){
    if(op.kind==='offer'&&op.value===null){ask=true;continue;}
    const targets=await edit(plan,op,tr);signal.throwIfAborted();
    for(const obj of targets){await show(plan,obj);signal.throwIfAborted();}
   }
   const next=fromDirector(plan);
   if(JSON.stringify(fromDirector(read()))!==key)throw Error(tr('El proyecto ha cambiado. Repite la petición.','Project changed. Please retry.'));
   if(back||ops.some(o=>o.value!==null)){
    await commit(plan,next);
    if(back)history.pop();else{history.push(base);if(history.length>5)history.shift();}
    previous=JSON.stringify(fromDirector(read()));
   }
   context=ask?'offer':ops.at(-1)?.kind||'';
   line(back?tr('He deshecho el último cambio.','Last change undone.'):ask?tr('¿Qué texto pongo en la oferta?','What should the offer say?'):tr('Listo. ','Done. ')+ops.map(o=>o.value||({buttons:tr('Botones actualizados','Buttons updated'),background:tr('Fondo actualizado','Background updated'),title:tr('Título actualizado','Title updated'),offer:tr('Oferta retirada','Offer removed')})[o.kind]).join(' · '));
  }catch(e){if(!signal.aborted)line(e.message);}
  finally{if(!signal.aborted){busy=false;lock(false);labels();field.focus({preventScroll:true});}}
 }
 $('form').onsubmit=e=>{e.preventDefault();run(field.value);};
 demo.onclick=()=>{if(!busy){spoken=true;labels();speak(tr('Voy a preparar la oferta de cappuccino y cambiar el fondo.','I will prepare the cappuccino offer and change the background.'));}run(sample);};undo.onclick=()=>run(tr('Deshacer','Undo'));$('#help').onclick=()=>line(help);
 if(example)run(sample);
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function pointer(parent,avatar){
 const cursor=avatar?avatar.cloneNode(true):document.createElement('div'),ring=document.createElement('div');
 if(!avatar)cursor.innerHTML='<svg width="68" height="52" viewBox="0 0 86 66"><path fill="#daceff" stroke="#9971ed" stroke-width="3" d="M20 53a17 17 0 0 1-4-34A21 21 0 0 1 54 16a18 18 0 0 1 16 34Z"/><rect x="14" y="21" width="49" height="24" rx="12" fill="#18112e"/><path stroke="#78ffed" stroke-linecap="round" stroke-width="6" d="M30 30v6m16-6v6"/><path fill="#ffb5df" stroke="#311859" d="M60 40l23 13-12 2-6 10Z"/></svg>';
 cursor.style.cssText='position:fixed;pointer-events:none;z-index:100005;transition:left .35s,top .35s;left:50%;top:20%;margin:0;zoom:1;transform-origin:top left;scale:'+(avatar?'.42':'1');
 ring.style.cssText='position:fixed;z-index:100004;pointer-events:none;border:2px solid #61ffef;box-shadow:0 0 10px #8546fc';
 return {move(stage,o){
  if(!ring.isConnected)parent.append(ring,cursor);
  const r=stage.getBoundingClientRect(),x=r.x+r.width*o.x/100,y=r.y+r.height*o.y/100,w=r.width*o.w/100,h=r.height*o.h/100;
  Object.assign(ring.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  cursor.style.left=Math.max(0,x+w*(o.interactive?.82:.25)-42)+'px';cursor.style.top=Math.max(0,y-44)+'px';
 },clear(){cursor.remove();ring.remove();}};
}

export function previewChat({host,tr,get,set,preview,avatar,signal,controls,example}){
 const bot=pointer(host.parentElement,avatar);
 signal.addEventListener('abort',()=>{avatar.style.visibility='';bot.clear();},{once:true});
 chat({host,tr,signal,example,read:()=>toDirector({project:get()}),
  commit:(plan,p)=>set(p),
  lock(b){avatar.style.visibility=b?'hidden':'';controls.forEach(c=>c.disabled=b);if(!b){bot.clear();preview.srcdoc=playerHtml(get());}},
  async show(plan,o){
   const p=fromDirector(plan);p.start=plan.interactiveSource.bindings.find(b=>b.id===o.id).scene;
   bot.move(preview,o);await wait(340);signal.throwIfAborted();preview.srcdoc=playerHtml(p);await wait(540);
  }
 });
}
export function directorChat({toolbar,tr,trigger}){
 const host=document.createElement('div'),ctrl=new AbortController(),bot=pointer(document.body);
 host.style.cssText='position:fixed;z-index:100003;right:10px;top:70px;width:min(345px,94vw);max-height:80vh;overflow:auto';
 document.body.append(host);
 const stage=document.querySelector('.stage-canvas'),read=()=>window.currentPlan();
 const buttons=[...toolbar.querySelectorAll('button')].filter(b=>!b.disabled);
 window.addEventListener('pagehide',()=>ctrl.abort(),{once:true});
 chat({host,tr,signal:ctrl.signal,read,commit:plan=>window.saveFilmPlan(plan),
  lock(b){
   buttons.forEach(el=>el.disabled=b);window.ainTransport?.stop();
   if(!b){bot.clear();window.setSelectedStageTarget?.(null);window.renderFilmPlan(read());window.ainTransport?.setFrame(1);}
  },
  async show(plan,o){
   window.ainTransport?.setFrame(o.startFrame);window.setSelectedStageTarget?.({stageItemId:o.id});
   bot.move(stage,o);await wait(350);ctrl.signal.throwIfAborted();window.renderFilmPlan(plan);await wait(570);
  }
 });
 trigger.ariaExpanded='true';
 return ()=>{ctrl.abort();bot.clear();host.remove();trigger.ariaExpanded='false';};
}
