import test from 'node:test';
import assert from 'node:assert/strict';
import {accionDeTecla,admiteProtector,destino,navegarLocal} from '../digital-twins/iphone-duo-fisico/playlist.mjs';
import {desdeTapa} from '../digital-twins/iphone-duo-fisico/protector.mjs';
import {readFileSync} from 'node:fs';
const twin=readFileSync(new URL('../digital-twins/iphone-duo-fisico/twin.mjs',import.meta.url),'utf8');

test('Las flechas y espacio llegan al mando antes de que Win95 descarte las teclas restantes',()=>{
  assert.ok(twin.indexOf('const orden=accionDeTecla(k)')<twin.indexOf("if(st.win95 && !['q','escape']"));
  for(const [k,v] of Object.entries({up:'first',down:'last',left:'prev',right:'next',p:'prev',n:'next',space:'togglepause'})){
    assert.equal(accionDeTecla(k),v);
    assert.equal(accionDeTecla(k,true),null);
  }
  assert.equal(accionDeTecla('constructor'),null);
});
test('Lista circular, con una pieza y vacía',()=>{
  assert.equal(destino('prev',0,8),7);
  assert.equal(destino('next',7,8),0);
  assert.equal(destino('last',0,8),7);
  assert.equal(destino('first',3,8),0);
  for(const x of ['prev','next','first','last']){
    assert.equal(destino(x,0,1),0);
    assert.equal(destino(x,0,0),-1);
  }
});
test('El previo en pausa reanuda antes de ir a la pieza',async()=>{
  for(const [a,i] of [['first',0],['last',7],['prev',2],['next',4]]){
    const cmds=[];
    assert.ok(await navegarLocal(a,async cmd=>{
      cmds.push(cmd);
      return {ok:true,state:{paused:true,cur:3,items:Array(8)}};
    }));
    assert.deepEqual(cmds,['state','resume','goto '+i]);
  }
});
test('En Win95 manda el reloj del Duo, solo si está emitiendo',()=>{
  const d={source:'win95',on:true,id:'default:1795546027731-quqtz1',time:18,paused:true,version:'1.0 flechas2 c100'};
  assert.ok(admiteProtector(d));assert.ok(!admiteProtector({version:'1.0 c100'}));
  assert.equal(desdeTapa(d,5000).seconds,18);
  const resumed=desdeTapa({...d,paused:false},5000);
  assert.equal(resumed.seconds,23);assert.equal(desdeTapa(d,0).key,resumed.key);
  for(const change of [{source:'tv'},{stopped:true},{id:''},{id:'../file'},{on:false}])assert.equal(desdeTapa({...d,...change},5),null);
  assert.equal(desdeTapa(d,30000),null);
});
test('Al saltar de pieza ignora el reloj anterior solo durante el primer latido',()=>{
  const d={source:'win95',on:true,id:'default:1795546027731-quqtz1',time:48,seq:7};
  const p=desdeTapa(d,0);
  const cambio={...d,id:'default:1797366295904-yrmie8',seq:8};
  const q=desdeTapa(cambio,400,p);
  assert.equal(q.seconds,.4);
  assert.equal(desdeTapa(cambio,1700,q).seconds,1.7);
  assert.equal(desdeTapa({...cambio,seq:9,time:2},200,q).seconds,2.2);
  assert.equal(desdeTapa({...cambio,paused:true,time:6},400,p).seconds,6);
});
