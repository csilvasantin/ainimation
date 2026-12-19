import {fromDirector,toDirector} from './interactive-director-bridge.mjs?v=player-2';

async function poster(scene,i,orientation,sheet,fallback){
 if(!sheet)return fallback(scene,i,orientation,['#66f5da','#c2a1ff','#85ceff','#ffadcb'][i%4]);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const [w,h]=orientation==='portrait'?[720,1280]:orientation==='landscape'?[1280,720]:[900,900];
 canvas.width=w;canvas.height=h;
 const size=sheet.width/2,sw=size-6,dh=h*.53,sh=Math.min(sw,sw*dh/w);
 const sx=i%2*size+3,sy=Math.floor(i/2)*size+(size-sh)/2;
 ctx.drawImage(sheet,sx,sy,sw,sh,0,0,w,dh);
 const shade=ctx.createLinearGradient(0,0,0,dh);
 shade.addColorStop(0,'#100d0b00');shade.addColorStop(.52,'#100d0b06');shade.addColorStop(.82,'#100d0bc7');shade.addColorStop(1,'#100d0b');
 ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 return canvas.toDataURL('image/jpeg',.84);
}

export async function compose({work,cafe,layout,fallback,signal,tr,say,board,avatar,row,wait}){
 let sheet;
 if(cafe){
  const module=await import('./admirito-cafe-v1.mjs');
  sheet=new Image();sheet.src=module.default;await sheet.decode();signal.throwIfAborted();
 }
 work.admiritoVersion=1;

 for(const scene of work.scenes){
  scene.directorLayout=layout(scene,work.orientation);
  scene.image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2NkYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==';
 }
 const plan=toDirector({project:work}),source=plan.interactiveSource;
 const stage=document.createElement('div');stage.className='live';
 stage.style.aspectRatio=plan.stage.w+'/'+plan.stage.h;
 stage.style.maxWidth='min(100%,'+(55*plan.stage.w/plan.stage.h)+'vh)';
 const cursor=avatar.cloneNode(true);cursor.classList.add('cursor');
 const selection=document.createElement('div');selection.className='selection';
 board.replaceChildren(stage);stage.append(selection,cursor);
 const box=(el,b)=>Object.assign(el.style,{left:b.x+'%',top:b.y+'%',width:b.w+'%',height:b.h+'%'});
 for(const [i,scene] of work.scenes.entries()){
  signal.throwIfAborted();
  const bindings=source.bindings.filter(b=>b.scene===scene.id);
  const image=bindings.find(b=>b.key==='image');
  const items=bindings.filter(b=>!['background','image'].includes(b.key)).map(b=>plan.stageItems.find(o=>o.id===b.id));
  const targets=items.map(o=>({...o}));
  items.forEach(o=>{o.text='';o.color='transparent';if(o.interactive)plan.rules.find(r=>r.id==='rule-'+o.id).enabled=false;});
  stage.replaceChildren(selection,cursor);
  const select=async(id,b,task)=>{
   stage.dataset.selected=id;box(selection,b);
   cursor.style.left=(b.y<30?75:b.y<55?13:85)+'%';
   cursor.style.top=Math.max(2,b.y-8)+'%';
   say((i+1)+' / '+work.scenes.length+' · '+task);
   await wait(i?260:510);
  };
  await select(image.id,{x:1,y:1,w:98,h:37},tr('Componiendo imagen','Composing image')+' · '+scene.title);
  const src=await poster(scene,i,work.orientation,sheet,fallback);signal.throwIfAborted();
  plan.cast[image.castIndex].src=src;
  const img=new Image();img.src=src;img.alt=scene.title;stage.prepend(img);
  await wait(i?240:440);
  for(const [j,obj] of items.entries()){
   const goal=targets[j],button=j>=2;
   if(!goal.text&&!button)continue;
   const dest=button&&work.scenes.find(s=>s.id===scene.buttons[j-2].target);
   await select(obj.id,goal,button?tr('Enlazando con ','Linking to ')+dest.title:tr('Escribiendo ','Writing ')+goal.text.slice(0,32));
   Object.assign(obj,goal);
   if(button)plan.rules.find(r=>r.id==='rule-'+obj.id).enabled=true;
   if(cafe&&button)Object.assign(obj,{color:j===2?'#8ff5d7':'#f9eddb',textColor:'#21160e',radius:2});
   const el=document.createElement('div');el.className='sprite';el.dataset.stageItemId=obj.id;
   el.textContent=obj.text;box(el,obj);
   Object.assign(el.style,{color:obj.textColor,background:obj.color,fontSize:obj.fontSize+'cqw',borderRadius:obj.radius+'cqw',fontWeight:j===1?'400':'700'});
   stage.append(el);await wait(i?180:330);
  }
  row(img,scene,i);await wait(300);
 }
 return fromDirector(plan);
}

export async function direct(bar,status,tr){
 const plan=window.currentPlan(),stage=document.querySelector('.stage-canvas');
 if(!stage||!stage.clientWidth)throw Error(tr('Abre el escenario de Director.','Open the Director stage.'));
 fromDirector(plan);
 const before=localStorage.getItem('ainimation-film-plan');
 const bot=document.createElement('div'),ring=document.createElement('div');
 bot.style.cssText='position:fixed;pointer-events:none;z-index:100005;transition:left .44s,top .44s;left:50%;top:20%;filter:drop-shadow(0 3px 8px #6941cb)';
 bot.innerHTML='<svg width="86" height="66" viewBox="0 0 86 66"><path fill="#daceff" stroke="#9971ed" stroke-width="3" d="M20 53a17 17 0 0 1-4-34A21 21 0 0 1 54 16a18 18 0 0 1 16 34Z"/><rect x="14" y="21" width="49" height="24" rx="12" fill="#18112e"/><path stroke="#78ffed" stroke-linecap="round" stroke-width="6" d="M30 30v6m16-6v6"/><path fill="#ffb5df" stroke="#311859" d="M60 40l23 13-12 2-6 10Z"/></svg>';
 ring.style.cssText='position:fixed;z-index:100004;pointer-events:none;border:2px solid #61ffef;box-shadow:0 0 10px #8546fc';
 const stop=document.createElement('button');stop.textContent=tr('Cancelar','Cancel');
 let cancelled=false;stop.onclick=()=>cancelled=true;
 const buttons=[...bar.querySelectorAll('button')].filter(b=>!b.disabled);
 buttons.forEach(b=>b.disabled=true);bar.append(stop);document.body.append(bot,ring);
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const check=()=>{if(cancelled||before!==localStorage.getItem('ainimation-film-plan'))throw Error(tr('Montaje cancelado.','Edit cancelled.'));};
 try{
  window.ainTransport?.stop();stage.scrollIntoView({block:'center'});
  const mint=plan.stageItems.find(o=>o.interactive)?.color!=='#a1f4dd';
  for(const [i,s] of plan.interactiveSource.project.scenes.entries()){
   check();window.ainTransport?.setFrame(1+i*24);
   for(const binding of plan.interactiveSource.bindings.filter(b=>b.scene===s.id&&b.key!=='background')){
    check();const image=binding.key==='image',obj=plan.stageItems.find(o=>o.id===binding.id);
    window.setSelectedStageTarget?.(image?{castIndex:binding.castIndex,scope:'clip'}:{stageItemId:obj.id});
    const b=image?{x:0,y:0,w:100,h:38}:obj,r=stage.getBoundingClientRect();
    const x=r.x+b.x*r.width/100,y=r.y+b.y*r.height/100,w=b.w*r.width/100;
    Object.assign(ring.style,{left:x+'px',top:y+'px',width:w+'px',height:b.h*r.height/100+'px'});
    bot.style.left=Math.max(0,x+w*(image?.7:obj.interactive?.82:.15)-60)+'px';bot.style.top=Math.max(0,y-48)+'px';
    status.textContent=(i+1)+' / '+plan.markers.length+' · '+(image?tr('Seleccionando imagen','Selecting image'):obj.text);
    await pause(510);check();
    if(!image){
     if(obj.interactive){obj.color=mint?'#a1f4dd':'#ffdfae';obj.radius=mint?4:1;}
     else if(binding.key==='title')obj.textColor=mint?'#a1f4dd':'#ffdfae';
     else obj.textColor=mint?'#e1fff8':'#fff4e3';
    }
    window.renderFilmPlan(plan);await pause(310);
   }
  }
  check();fromDirector(plan);window.saveFilmPlan(plan);
  status.textContent=tr('Estilo aplicado. Puedes probar el recorrido.','Style applied. Test the journey.');
 }finally{
  bot.remove();ring.remove();stop.remove();buttons.forEach(b=>b.disabled=false);
  window.setSelectedStageTarget?.(null);window.renderFilmPlan(window.currentPlan());window.ainTransport?.setFrame(1);
 }
}
