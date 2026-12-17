import test from 'node:test';
import assert from 'node:assert/strict';
import {piezaProtector,seguimiento,SCREEN_SAVER} from '../digital-twins/iphone-duo-fisico/protector.mjs';

const item={id:'stock-1797366295904-yrmie8',type:'video',ts:95000,startedAt:62000,title:'Apple-1'};
const d={ok:true,screen:SCREEN_SAVER,lastSeen:100000,item};
test('el salvapantallas utiliza el reloj del player y sigue la pausa',()=>{
  assert.equal(piezaProtector(d,102000).seconds,35);
  const p=piezaProtector({...d,item:{...item,playback:{paused:true,seconds:11}}},103000);
  assert.equal(p.seconds,11);assert.ok(p.paused);assert.equal(p.id,'1797366295904-yrmie8');
});
test('no se reproducen señales viejas, URLs externas, vídeos ocultos ni de otra pantalla',()=>{
  for(const x of [{screen:'iphone-duo'},{screen:'iphone14'},{standby:true},{lastSeen:8000},{item:null},
    {item:{...item,visible:false}},{item:{...item,id:'https://foo.org/a.mp4'}},{ok:false}])
    assert.equal(piezaProtector({...d,...x},105000),null);
});
test('sigue el salvapantallas sin emitir, ajusta segundos y descarga el vídeo al volver a Win95',async t=>{
  let actual={...d,lastSeen:Date.now()}, mounted=null, message='', time=actual.lastSeen;
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  t.mock.method(Date,'now',()=>time);
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    assert.equal(url,'https://api.admira.store/signage/now?screen=virtual-win95-iphone-duo');
    assert.equal(o.credentials,'omit');assert.ok(!o.body);return Response.json(actual);
  });
  const doc={hidden:false,addEventListener(){},createElement(tag){
    return {tagName:tag.toUpperCase(),currentTime:0,readyState:2,duration:300,paused:true,
      async play(){this.paused=false;},pause(){this.paused=true;},removeAttribute(){},remove(){mounted=null;}};
  }};
  globalThis.document=doc;t.after(()=>{delete globalThis.document;});
  const desktop={hidden:false};
  const follow=seguimiento({append(m){mounted=m;}},desktop,t=>{message=t;});
  follow(true);await tick();const video=mounted;
  video.onloadedmetadata();video.onloadeddata();
  assert.ok(desktop.hidden);assert.ok(video.muted);assert.match(message,/Apple-1/);
  assert.equal(video.currentTime,33);
  time+=3500;follow(true);await tick();assert.equal(mounted,video);assert.equal(video.currentTime,36.5);
  actual={...actual,standby:true};time+=3500;follow(true);await tick();
  assert.ok(!desktop.hidden);assert.equal(mounted,null);assert.ok(video.paused);
  actual={...actual,standby:false};time+=3500;follow(true);follow(false);await tick();assert.equal(mounted,null);
});
