// Creador de interactivos → plan de Director. Función pura, sin dependencias: la usan el
// puente con el Studio (interactive-director-bridge.mjs, para editar en Director) y el
// reproductor del Creador (interactive-player.mjs), en el navegador, en Node y en el Worker.
// Recibe un proyecto YA validado; la presentación «cafeteria» tiene su propio camino.
const box=(x,y,w,h,fontSize=4)=>({x,y,w,h,fontSize,color:'transparent',textColor:'#ffffff',radius:0});
export function directorPlan(project,record={}){
 const bindings=[],items=[],cast=[],markers=project.scenes.map((s,i)=>({id:'interactive-scene-'+i,label:'S'+(i+1),frame:1+i*24})),rules=[];
 const sprite=(scene,index,key,value,style,interactive=false,target)=>{const id='interactive-'+index+'-'+key,item={id,type:'button',spriteName:id,text:value,startFrame:markers[index].frame,durationFrames:24,interactive,...style};items.push(item);bindings.push({scene:scene.id,key,id,original:structuredClone(item)});if(target)rules.push({id:'rule-'+id,name:value||key,enabled:true,when:{join:'and',conds:[{fact:'click',value:id}]},do:[{id:'goToMarker',value:markers[project.scenes.findIndex(s=>s.id===target)].label},{id:'stop'}]});};
 project.scenes.forEach((scene,i)=>{
  const layout=scene.directorLayout||{};sprite(scene,i,'background','',{...box(0,0,100,100),color:layout.background||'#102621'},false);
  sprite(scene,i,'title',scene.title,{...box(6,8,88,18,7),...layout.title});sprite(scene,i,'body',scene.body,{...box(6,32,88,20,4),...layout.body});
  if(scene.image){const id='interactive-image-'+i,member={name:scene.title+' · Imagen',role:'Imported',type:'Reference frame',mediaType:'image',fileName:'interactive-'+i+'.png',src:scene.image,imported:true,onStage:true,startFrame:markers[i].frame,durationFrames:24,stageX:0,stageY:0,stageW:100,stageH:100};cast.push(member);bindings.push({scene:scene.id,key:'image',id,castIndex:cast.length-1,original:structuredClone(member)});}
  scene.buttons.forEach((b,j)=>sprite(scene,i,'button-'+j,b.label,{...box(8,58+j*6.4,84,6,4),color:project.color,textColor:'#102621',radius:1,...layout.buttons?.[j]},true,b.target));
  if(project.presentation==='hotspots')for(const [j,h] of (scene.hotspots||[]).entries())sprite(scene,i,'hotspot-'+j,h.label,{...box(h.x,h.y,h.w,h.h,2),color:'transparent',textColor:'#ffffff'},true,h.target);
  rules.push({id:'stop-'+i,name:'Esperar toque · '+scene.title,enabled:true,when:{join:'and',conds:[{fact:'markerReached',value:markers[i].label}]},do:[{id:'stop'}]});
 });
 return {title:project.title,format:project.orientation==='portrait'?'Vertical':project.orientation==='square'?'Square':'Landscape',duration:'90 segundos',genre:'Interactivo',tone:'Claro',protagonist:'Usuario',world:project.title,logline:'Edición de un interactivo existente',cast,stageItems:items,markers,rules,scenes:project.scenes.map((s,i)=>({number:i+1,beat:s.title,act:'Interactivo',scene:s.body,behavior:'interactive',startFrame:markers[i].frame,length:24,visualPrompt:'',videoPrompt:''})),stage:project.orientation==='portrait'?{w:1080,h:1920}:project.orientation==='landscape'?{w:1920,h:1080}:{w:1080,h:1080},totalFrames:project.scenes.length*24,scripts:{movie:'al empezar la película\n ir a marca "'+markers[project.scenes.findIndex(s=>s.id===project.start)].label+'"\nfin\nal salir del fotograma\n quedarse\nfin',frames:{},sprites:{}},interactiveSource:{version:1,id:record.id,revision:record.revision,project,bindings}};
}
