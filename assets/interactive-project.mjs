import {readQuestions,quizHtml} from './interactive-quiz.mjs';
import {validateCafeteria,cafeteriaHtml} from './interactive-cafeteria.mjs?v=cafe-stock-1';
// El blindaje de quiosco es el del player único: el mismo para todo lo que se publica.
import {withKiosk} from './admira-player.mjs?v=player-2';
import {interactivePlayerHtml} from './interactive-player.mjs?v=player-2';
export const KEY='ainimation:interactive:draft:v1';
const text=(v,max=300)=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
export function validate(p){
 if(!p||p.format!=='ainimation-interactive'||p.version!==1)throw Error('Este archivo no es un proyecto interactivo compatible (versión 1).');
 if(!text(p.title,80)||!['portrait','landscape','square'].includes(p.orientation)||!/^#[\da-f]{6}$/i.test(p.color))throw Error('Revisa el nombre, el formato y el color del proyecto.');
 if(!Number.isInteger(p.resetSeconds)||p.resetSeconds<10||p.resetSeconds>300)throw Error('El reinicio debe estar entre 10 y 300 segundos.');
 if(!Array.isArray(p.scenes)||!p.scenes.length||p.scenes.length>60)throw Error('El proyecto debe tener entre 1 y 60 pantallas.');
 if(p.referenceAssets!==undefined&&(!Array.isArray(p.referenceAssets)||p.referenceAssets.length>60||p.referenceAssets.some(a=>!a||!/^[-a-f0-9]{36}$/.test(a.id)||!text(a.name,160)||!['video/mp4','video/webm','video/quicktime'].includes(a.mime)||!Number.isSafeInteger(a.size)||a.size<8||a.size>20000000||!/^([a-f0-9]{64})$/.test(a.sha256))))throw Error('Referencias de vídeo no compatibles.');
 if(p.presentation!==undefined&&!['cards','hotspots','cafeteria'].includes(p.presentation))throw Error('Presentación no compatible.');
 if(p.presentation==='cafeteria')validateCafeteria(p.cafeteria);
 for(const scene of p.scenes){const layout=scene.directorLayout;if(layout===undefined)continue;if(!layout||typeof layout!=='object'||Array.isArray(layout)||layout.background!==undefined&&!/^#[a-f0-9]{6}$/i.test(layout.background)||layout.buttons!==undefined&&(!Array.isArray(layout.buttons)||layout.buttons.length>6))throw Error('Diseño de Director no válido.');for(const value of [layout.title,layout.body,...(layout.buttons||[])]){if(value==null)continue;if(typeof value!=='object'||!['x','y','w','h','fontSize','radius'].every(k=>value[k]===undefined||Number.isFinite(value[k]))||['x','y','w','h'].some(k=>!Number.isFinite(value[k]))||value.x<0||value.y<0||value.w<=0||value.h<=0||value.x+value.w>100||value.y+value.h>100||value.fontSize!==undefined&&(value.fontSize<=0||value.fontSize>30)||value.radius!==undefined&&(value.radius<0||value.radius>50)||['color','textColor'].some(k=>value[k]!==undefined&&value[k]!=='transparent'&&!/^#[a-f0-9]{6}$/i.test(value[k])))throw Error('Revisa la posición, el tamaño y los colores del diseño en Director.');}}
 const ids=new Set();
 for(const s of p.scenes){if(!text(s.id,80)||ids.has(s.id)||!text(s.title,100)||text(s.body??'',500)===null||!Array.isArray(s.buttons)||s.buttons.length>6)throw Error('Revisa las pantallas y sus textos (máximo 6 botones por pantalla).');if(s.image!==undefined&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.image)||s.image.length>820000))throw Error("Imagen no compatible o demasiado grande.");ids.add(s.id);}
 if(!ids.has(p.start))throw Error('La pantalla inicial no existe.');
 for(const s of p.scenes){if(s.hotspots!==undefined&&(!Array.isArray(s.hotspots)||s.hotspots.length>24||s.hotspots.some(h=>!h||!text(h.label,80)||!ids.has(h.target)||!['x','y','w','h'].every(k=>Number.isFinite(h[k]))||h.x<0||h.y<0||h.w<=0||h.h<=0||h.x+h.w>100||h.y+h.h>100)))throw Error('Revisa las zonas táctiles: deben quedar dentro de la imagen y tener un destino existente.');if(s.hotspots?.length&&!s.image)throw Error('Las zonas táctiles necesitan una imagen.');}
 for(const s of p.scenes)for(const b of s.buttons)if(!text(b.label,80)||!ids.has(b.target))throw Error('Cada botón necesita un texto y una pantalla de destino existente.');
 if(p.quiz!==undefined)readQuestions(p);
 return structuredClone(p);
}
export function template(kind='cafe'){
 const base={format:'ainimation-interactive',version:1,title:kind==='cafe'?'Mi cafetería':'Mi interactivo',orientation:'portrait',color:'#b8ee77',resetSeconds:30,start:'bienvenida',scenes:kind==='cafe'?[
 {id:'bienvenida',title:'Tu pausa empieza aquí',body:'Elige tu café y descubre algo para acompañarlo.',buttons:[{label:'Ver la carta',target:'carta'}]},
 {id:'carta',title:'¿Qué te apetece?',body:'Una elección para cada momento del día.',buttons:[{label:'Café caliente',target:'caliente'},{label:'Algo fresco',target:'frio'}]},
 {id:'caliente',title:'Un café con calma',body:'Latte · Cappuccino · Espresso\nPreparado a tu gusto.',buttons:[{label:'Lo quiero',target:'final'},{label:'Volver a la carta',target:'carta'}]},
 {id:'frio',title:'Una pausa refrescante',body:'Café con hielo · Té frío\nTu momento, a tu manera.',buttons:[{label:'Lo quiero',target:'final'},{label:'Volver a la carta',target:'carta'}]},
 {id:'final',title:'¡Buena elección!',body:'Acércate a la barra para hacer tu pedido.\nEsta es una demostración: no se envía ninguna comanda.',buttons:[{label:'Empezar de nuevo',target:'bienvenida'}]}
 ]:[{id:'bienvenida',title:'Bienvenido',body:'Toca para descubrir más.',buttons:[{label:'Descubrir',target:'final'}]},{id:'final',title:'Tu siguiente paso',body:'Personaliza esta pantalla y su acción.',buttons:[{label:'Volver al inicio',target:'bienvenida'}]}]};return base;
}
export function readDraft(storage){try{const raw=storage.getItem(KEY);return raw?{project:validate(JSON.parse(raw)),blocked:false}:{project:null,blocked:false};}catch{return{project:null,blocked:true};}}
export function saveDraft(storage,p){try{const before=readDraft(storage);if(before.blocked)return false;storage.setItem(KEY,JSON.stringify(validate(p)));return true;}catch{return false;}}
// La vista previa, la descarga y las entregas se reproducen con EL player de Admira
// Director (interactive-player.mjs → admira-player.mjs), el mismo de «Publicar →
// Xperiencia». La cafetería conserva su aplicación propia, con el mismo blindaje.
export function playerHtml(input){
 const p=validate(input);
 if(p.quiz)return withKiosk(quizHtml(p));
 return p.presentation==='cafeteria'?withKiosk(cafeteriaHtml(p)):interactivePlayerHtml(p);
}
