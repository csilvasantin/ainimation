// El Creador de interactivos se reproduce con EL player de Admira Director
// (admira-player.mjs), el mismo de «Publicar → Xperiencia»: la pieza es el plan de
// Director que sale de directorPlan(), con su volver al inicio, su blindaje de
// quiosco y su salud. Lo que cambia respecto a editarlo en Director es solo cómo se
// reproduce (no se guarda nada de esto en el proyecto):
//   · el fondo de cada pantalla va DEBAJO de su imagen (en Director es un botón);
//   · la imagen se ve entera (fit contain) y sin el proyecto original dentro;
//   · las zonas táctiles se anclan a la imagen visible, sin texto encima, con nombre
//     accesible; en «zonas táctiles» el título va en una franja arriba y el aviso de
//     recreación en otra abajo, fuera de la foto.
// Síncrono y sin red: lo usan la vista previa, la descarga y el Worker de entregas.
import {directorPlan} from './interactive-plan.mjs?v=player-2';
import {playerDocument,EXT_JS} from './admira-player.mjs?v=player-2';
// Sin ?v=: es un fichero generado (npm run build:runtime) y el service worker solo
// congela los /assets/ con ?v=; así nunca se sirve un motor viejo.
import {XPL_RUNTIME_JS,ADMINGO_JS} from './admira-runtime.mjs';

export const CREATOR_CSP="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
export const DEMO_NOTICE='Recreación de referencia · pedidos, pagos y correo simulados.';
// Franjas de «zonas táctiles», en % del alto del Stage.
const HEAD=6,FOOT=3.5,BODY=9.5;
// Tamaño de letra (cqw = % del ancho del Stage) que cabe en una franja de alto `band`.
const fontFor=(stage,band,share,max)=>Math.min(max,Math.round(share*band*stage.h/stage.w*100)/100);

export function playbackPiece(project){
 const plan=directorPlan(project),stage=plan.stage,hotspots=project.presentation==='hotspots';
 let items=plan.stageItems.map(item=>({...item}));const cast=plan.cast.map(member=>({...member}));
 const byId=new Map(items.map(item=>[item.id,item])),drop=new Set();
 const bound=(i,key)=>plan.interactiveSource.bindings.find(b=>b.scene===project.scenes[i].id&&b.key===key);
 project.scenes.forEach((scene,i)=>{
  const item=key=>byId.get(bound(i,key)?.id);
  item('background').type='rect-fill';
  const image=bound(i,'image');if(!image)return;
  const member=cast[image.castIndex];member.fit='contain';member.alt=scene.imageAlt||scene.title;
  const zones=(scene.hotspots||[]).map((_,j)=>item('hotspot-'+j)).filter(Boolean);
  for(const zone of zones)Object.assign(zone,{anchor:image.castIndex,textColor:'transparent',ariaLabel:zone.text});
  if(!hotspots||scene.directorLayout)return;
  const body=(scene.body||'').trim()?BODY:0;
  Object.assign(item('title'),{x:3,y:.5,w:94,h:HEAD-1,fontSize:fontFor(stage,HEAD,.4,3),color:'transparent',textColor:'#ffffff',radius:0,align:'left'});
  if(body)Object.assign(item('body'),{x:3,y:100-FOOT-body,w:94,h:body-.5,fontSize:fontFor(stage,body,.2,2.2),color:'transparent',textColor:'#d5e2dc',radius:0,bold:false,align:'left'});
  else drop.add(item('body').id);
  Object.assign(member,{stageX:0,stageY:HEAD,stageW:100,stageH:100-HEAD-FOOT-body});
 });
 items=items.filter(item=>!drop.has(item.id));
 // El aviso va PRIMERO: por debajo de las zonas táctiles, nunca les quita un toque.
 if(hotspots)items.unshift({id:'interactive-demo-notice',type:'button',spriteName:'interactive-demo-notice',text:DEMO_NOTICE,startFrame:1,durationFrames:plan.totalFrames,interactive:false,x:3,y:100-FOOT+.25,w:94,h:FOOT-.5,fontSize:fontFor(stage,FOOT,.4,1.8),color:'transparent',textColor:'#b7c9c0',radius:0,bold:false,align:'left'});
 return {piece:{title:plan.title,fps:24,totalFrames:plan.totalFrames,markers:plan.markers,cast,stageItems:items,stage,scripts:plan.scripts,idleReset:project.resetSeconds},rules:plan.rules.filter(rule=>rule.enabled!==false)};
}

export function interactivePlayerHtml(project){
 const {piece,rules}=playbackPiece(project);
 return playerDocument({title:project.title,runtime:[XPL_RUNTIME_JS,ADMINGO_JS,EXT_JS].join('\n'),planJson:JSON.stringify(piece),rulesJson:JSON.stringify(rules),csp:CREATOR_CSP});
}
