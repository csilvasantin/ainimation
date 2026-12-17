import test from 'node:test';
import assert from 'node:assert/strict';
import {screenTaps} from '../digital-twins/iphone-14-pro-max-macstudio/touch.mjs';
import {preview} from '../digital-twins/iphone-14-pro-max-macstudio/preview.mjs';

test('doble toque cercano abre y cierra sin mandar pausa, toque único solo una vez',()=>{
  let pending=null, single=0, open=false;
  const taps=screenTaps(()=>single++,()=>open=!open,{
    setTimeout(cb){pending=cb;return 1;},clearTimeout(){pending=null;}
  });
  const a={clientX:10,clientY:20}, b={clientX:15,clientY:24};
  taps.tap(a);taps.tap(b);assert.ok(open);assert.equal(pending,null);
  taps.tap(b);taps.tap(a);assert.ok(!open);assert.equal(single,0);
  taps.tap(a);taps.cancel();assert.equal(pending,null);
  taps.tap(a);taps.tap({...b,clientX:80});pending();assert.equal(single,1);assert.ok(!open);
});
function setup(t){
  const created=[], face={getContext:()=>({fillRect(){},drawImage(){}})};
  const document={hidden:false,createElement(name){
    const elem={tagName:name.toUpperCase(),paused:true,readyState:2,currentTime:0,
      play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){},load(){}};
    created.push(elem);return elem;
  }};
  for(const [k,v] of Object.entries({document,Image:class {},requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{configurable:true,value:v});
    t.after(()=>{if(old)Object.defineProperty(globalThis,k,old);else delete globalThis[k];});
  }
  let sound;
  const p=preview(face,()=>{},()=>{},()=>{},s=>sound=s);
  const show=(key,kind='video',paused=false)=>{
    p.update({id:'1797441672182-h352bk',key,online:true,kind,paused,seconds:10});
    const el=created.at(-1);el.onloadedmetadata?.();return el;
  };
  return {p,show,sound:()=>sound};
}
test('una sola fuente, volumen y mute locales independientes, pausa, cambio de pieza y captura', t=>{
  const {p,show,sound}=setup(t);
  const first=show('a');assert.ok(first.muted);p.toggleSound();
  assert.ok(!first.muted);p.setSound(25);assert.equal(first.volume,.25);
  p.confirm('pause','a');assert.ok(first.paused);p.toggleSound();p.toggleSound();assert.ok(first.paused);
  p.confirm('play','a');assert.ok(!first.paused);
  const second=show('b','audio');assert.ok(first.paused);assert.ok(!second.muted);assert.equal(second.volume,.25);
  assert.match(second.src,/\/stock\/asset\/1797441672182-h352bk$/);
  p.setSound(0);assert.ok(second.muted);p.toggleSound();assert.equal(second.volume,.25);
  show('c','image');assert.ok(second.paused);assert.ok(!sound().available);
  const last=show('d');assert.ok(!last.muted);p.suspend();assert.ok(last.paused);
  p.update({online:false});p.setMode('shot');assert.ok(!sound().available);
  p.setMode('live');assert.ok(show('e').muted);
});
test('si el navegador rechaza el sonido se recupera el vídeo en silencio',async t=>{
  const {p,show,sound}=setup(t);
  const el=show('a');
  el.play=()=>el.muted?Promise.resolve():Promise.reject({name:'NotAllowedError'});
  p.toggleSound();await Promise.resolve();assert.ok(el.muted);assert.ok(!sound().enabled);
});
