import {validate} from './interactive-project.mjs?v=player-2';
import {readLibrary,updateProject} from './interactive-library.mjs';
import {directorPlan} from './interactive-plan.mjs?v=player-2';
const FILM='ainimation-film-plan',MARKERS='ainimation-timeline-markers';
const spriteText=(item,binding)=>item.texts?.es!==undefined&&item.texts.es!==binding.original.text?item.texts.es:item.text;
export function toDirector(record){
 const project=validate(record.project);if(project.presentation==='cafeteria')return cafeToDirector(record,project);
 return directorPlan(project,record);
}
export function fromDirector(plan){
 const source=plan?.interactiveSource;if(source?.version!==1)throw Error('No hay un interactivo vinculado.');
 if(source.kind==='cafeteria')return cafeFromDirector(plan,source);
 const project=validate(source.project),sceneForMarker=new Map((plan.markers||[]).map(m=>[m.label,source.project.scenes[Number(m.id?.replace('interactive-scene-',''))]?.id]));
 const expected=toDirector({id:source.id,revision:source.revision,project});
 if(JSON.stringify(plan.scripts)!==JSON.stringify(expected.scripts)||(plan.cast||[]).length!==expected.cast.length||plan.rules?.length!==expected.rules.length)throw Error('Conserva los scripts, reglas adicionales y nuevos miembros en el proyecto Director. El retorno admite el diseño y los saltos de las pantallas vinculadas.');
 if((plan.stageItems||[]).some(item=>!source.bindings.some(b=>b.id===item.id)))throw Error('Hay sprites nuevos sin vincular. Conserva el proyecto Director; añade las pantallas y los botones desde el Creador antes de afinarlos aquí.');
 const styles=new Map();
 for(const binding of source.bindings){const scene=project.scenes.find(s=>s.id===binding.scene);if(binding.key==='image'){const member=plan.cast?.[binding.castIndex];if(!member||member.name!==binding.original.name)throw Error('La imagen vinculada cambió de identidad. Recupera el Cast antes de guardar.');if(['stageX','stageY','stageW','stageH','startFrame','durationFrames','onStage'].some(k=>member[k]!==binding.original[k])||member.keyframes?.length)throw Error('El retorno conserva la imagen completa y fija. Guarda sus animaciones y recortes como proyecto Director.');scene.image=member.src;continue;}
  const item=plan.stageItems.find(x=>x.id===binding.id);if(!item)throw Error('Falta un sprite vinculado. Recupera el elemento antes de guardar.');if(item.startFrame!==binding.original.startFrame||item.durationFrames!==binding.original.durationFrames)throw Error('Los tramos de cada pantalla deben conservarse para volver al interactivo. Guarda los cambios de tiempo como proyecto Director.');if(item.keyframes?.length>1)throw Error('Guarda la animación en Director; el retorno actual conserva un diseño fijo por pantalla.');
  const style=Object.fromEntries(['x','y','w','h','fontSize','color','textColor','radius'].map(k=>[k,item[k]]));
  const original=Object.fromEntries(Object.keys(style).map(k=>[k,binding.original[k]]));
  if(binding.key==='background'&&['x','y','w','h','text'].some(k=>item[k]!==binding.original[k]))throw Error('El fondo debe cubrir la pantalla completa.');
  if(binding.key.startsWith('hotspot-')&&['fontSize','color','textColor','radius'].some(k=>item[k]!==binding.original[k]))throw Error('Las zonas táctiles conservan su aspecto; puedes cambiar su texto, tamaño, posición y destino.');
  if(!binding.key.startsWith('hotspot-')&&JSON.stringify(style)!==JSON.stringify(original)){if(!styles.has(scene.id))styles.set(scene.id,structuredClone(scene.directorLayout||{}));const layout=styles.get(scene.id);if(binding.key==='background')layout.background=item.color;else if(binding.key.startsWith('button-')){layout.buttons||=[];layout.buttons[Number(binding.key.slice(7))]=style;}else if(!binding.key.startsWith('hotspot-'))layout[binding.key]=style;}
  if(item.type!==binding.original.type||item.spriteName!==binding.original.spriteName||(item.rotation||0)!==0||(item.opacity??1)!==1||item.keyframes?.length)throw Error('El retorno actual conserva sprites fijos, sin giro ni transparencia. Guarda esos efectos como proyecto Director.');
  if(binding.key==='title')scene.title=spriteText(item,binding);else if(binding.key==='body')scene.body=spriteText(item,binding);
  else if(binding.key.startsWith('button-')||binding.key.startsWith('hotspot-')){const hotspot=binding.key.startsWith('hotspot-'),index=Number(binding.key.split('-')[1]),target=(hotspot?scene.hotspots:scene.buttons)[index],rule=plan.rules?.find(r=>r.id==='rule-'+binding.id),jump=rule?.do?.find(a=>a.id==='goToMarker');const id=jump&&sceneForMarker.get(jump.value);if(!id||rule.enabled===false||!item.interactive||rule.when?.conds?.length!==1||rule.when.conds[0].fact!=='click'||rule.when.conds[0].value!==item.id||rule.do.length!==2||rule.do[1].id!=='stop')throw Error('Cada botón necesita una regla activa hacia una marca de pantalla existente, seguida de detener.');target.label=spriteText(item,binding);target.target=id;if(hotspot)for(const k of ['x','y','w','h'])target[k]=item[k];}
 }
 for(const [id,style] of styles){for(const binding of source.bindings.filter(b=>b.scene===id&&b.key!=='image'&&!b.key.startsWith('hotspot-'))){const item=plan.stageItems.find(x=>x.id===binding.id),value=Object.fromEntries(['x','y','w','h','fontSize','color','textColor','radius'].map(k=>[k,item[k]]));if(binding.key==='background')style.background=item.color;else if(binding.key.startsWith('button-')){style.buttons||=[];style.buttons[Number(binding.key.slice(7))]=value;}else style[binding.key]=value;}project.scenes.find(s=>s.id===id).directorLayout=style;}
 project.title=plan.title;return validate(project);
}
export function prepareDirector(storage,id){
 const library=readLibrary(storage);if(!library.ok)throw Error(library.error);const record=library.data.projects.find(r=>r.id===id);if(!record)throw Error('El interactivo ya no está en esta biblioteca.');
 const plan=toDirector(record),key='ainimation:director:recovery:'+crypto.randomUUID(),previous={film:storage.getItem(FILM),markers:storage.getItem(MARKERS)};storage.setItem(key,JSON.stringify(previous));plan.interactiveSource.recoveryKey=key;
 try{storage.setItem(FILM,JSON.stringify(plan));storage.setItem(MARKERS,JSON.stringify(plan.markers));}catch(error){for(const [name,value] of [[FILM,previous.film],[MARKERS,previous.markers]])if(value===null)storage.removeItem(name);else storage.setItem(name,value);throw error;}return plan;
}
export function saveDirectorInteractive(storage,plan){const project=fromDirector(plan),result=updateProject(storage,plan.interactiveSource.id,project,plan.interactiveSource.revision);if(!result.ok)throw Error(result.error);const record=result.data.projects.find(r=>r.id===plan.interactiveSource.id);const fresh=toDirector(record);fresh.interactiveSource.recoveryKey=plan.interactiveSource.recoveryKey;return {project,plan:fresh};}
export function restoreDirectorWorkspace(storage,plan){const key=plan?.interactiveSource?.recoveryKey,raw=key&&storage.getItem(key);if(!raw)throw Error('No se encontró la copia anterior de Director. Conserva este proyecto antes de salir.');const previous=JSON.parse(raw);for(const [name,value] of [[FILM,previous.film],[MARKERS,previous.markers]])if(value===null)storage.removeItem(name);else storage.setItem(name,value);}

function cafeToDirector(record,project){
 const item={id:'interactive-cafeteria',type:'kiosk',view:'cafeteria',spriteName:'cafeteria',x:0,y:0,w:100,h:100,startFrame:1,durationFrames:24};
 return {title:project.title,format:project.orientation==='portrait'?'Vertical':project.orientation==='square'?'Square':'Landscape',duration:'90 segundos',genre:'Interactivo',tone:'Claro',protagonist:'Usuario',world:project.title,logline:'Catálogo y cesta de cafetería',treatment:'Edita categorías, productos, opciones y cesta. Prueba el recorrido y guarda para volver al Creador.',theme:'Catálogo y pedido de prueba',pipeline:{image:'Se conservan las referencias originales.',video:'Recorrido táctil con productos, opciones y cesta.',music:'Sin música añadida.',voice:'Sin voz añadida.'},cast:[],stageItems:[item],markers:[{id:'interactive-cafe',label:'CAFETERIA',frame:1}],rules:[],scenes:[{number:1,beat:'Catálogo y cesta',act:'Interactivo',scene:'Catálogo, opciones y cesta táctiles',behavior:'interactive',startFrame:1,length:24}],stage:project.orientation==='portrait'?{w:1080,h:1920}:project.orientation==='landscape'?{w:1920,h:1080}:{w:1080,h:1080},totalFrames:24,scripts:{movie:'al salir del fotograma\n quedarse\nfin',frames:{},sprites:{}},cafeteria:structuredClone(project.cafeteria),resetSeconds:project.resetSeconds,interactiveSource:{version:1,kind:'cafeteria',id:record.id,revision:record.revision,project}};
}
function ordered(value){return Array.isArray(value)?value.map(ordered):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,ordered(value[k])])):value;}
function cafeFromDirector(plan,source){
 const project=validate(source.project),expected=cafeToDirector({id:source.id,revision:source.revision},project);
 for(const key of ['scripts','rules','cast','markers','stageItems','stage'])if(JSON.stringify(ordered(plan[key]))!==JSON.stringify(ordered(expected[key])))throw Error('Conserva el sprite de cafetería, sus marcas y sus scripts. Usa Catálogo y cesta para editar el interactivo; guarda las animaciones adicionales como película Director.');
 if(plan.menu)throw Error('La carta genérica de quiosco es distinta de esta cafetería. Usa Catálogo y cesta para conservar sus opciones.');
 project.title=plan.title;project.cafeteria=structuredClone(plan.cafeteria);project.resetSeconds=plan.resetSeconds;return validate(project);
}
