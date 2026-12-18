import test from 'node:test';
import assert from 'node:assert/strict';
import {keysym,rectangle,position} from '../digital-twins/iphone-duo-fisico/ios.mjs';
test('consola del Duo: teclas de Linux y coordenadas limitadas',()=>{
  assert.equal(keysym('ArrowLeft'),65361);
  assert.equal(keysym('Enter'),65293);
  assert.equal(keysym('F12'),65481);
  assert.equal(keysym(' '),32);
  assert.equal(keysym('ñ'),241);
  assert.equal(keysym('Dead'),0);
  assert.equal(position(-4,333),0);
  assert.equal(position(200,401),16384);
  assert.equal(position(600,333),32767);
});
test('la consola recibe solo rectángulos RGB acotados, sin fiarse del relleno alfa',()=>{
  const data=new ArrayBuffer(16),v=new DataView(data);
  [640,480,639,479,1,1].forEach((n,i)=>v.setUint16(2*i,n));
  v.setUint8(12,245);
  assert.deepEqual([...rectangle(data).pixels],[245,0,0,255]);
  v.setUint16(4,640);assert.throws(()=>rectangle(data));
  v.setUint16(4,0);v.setUint16(8,2);assert.throws(()=>rectangle(data));
  assert.throws(()=>rectangle(data.slice(0,12)));
});

import {ownerSession,verifyHost} from '../digital-twins/iphone-duo-fisico/account.mjs';
import {generateKeyPairSync,sign,randomBytes,createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
test('la vista iOS no pide PIN ni escribe credenciales en el almacenamiento web',()=>{
  const read=f=>readFileSync(new URL('../digital-twins/iphone-duo-fisico/'+f,import.meta.url),'utf8');
  assert.doesNotMatch(read('index.html'),/iosCode|10 dígitos|código de enlace/);
  assert.doesNotMatch(read('account.mjs'),/localStorage|sessionStorage|document.cookie|fetch\(/);
  assert.match(read('ios.mjs'),/127\.0\.0\.1:49398\/duo\/account/);
});
test('el Mac demuestra que controla la clave del enlace antes de solicitar el acceso de Google',async()=>{
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const data='challenge|nonce|ios',spki=publicKey.export({format:'der',type:'spki'}).toString('base64');
  const signature=sign('sha256',Buffer.from(data),privateKey).toString('base64url');
  assert.equal(await verifyHost(data,signature,spki),true);
  assert.equal(await verifyHost(data+'x',signature,spki),false);
  assert.equal(await verifyHost(data,signature),false);
});
function mock(verified=true){
  const events=[];
  let parameters;
  const host={replaceChildren(){}},gsi={initialize(opts){parameters=opts;},renderButton(){},prompt(){},cancel(){}};
  const auth=ownerSession(host,async()=>gsi,async()=>verified);
  const login=()=>auth.begin(s=>events.push(s),()=>{});
  return {events,auth,login,params:()=>parameters};
}
const challenge='challenge duo-v2-'+'A'.repeat(43)+' ios '+'A'.repeat(342);
test('no se presenta la credencial ante un servicio local no reconocido',async()=>{
  const t=mock(false);
  await assert.rejects(t.login()(challenge),/host/);
  assert.equal(t.params(),undefined);assert.equal(t.events.length,1);
});
test('acceso por cuenta, prueba de sesión efímera y cierre',async()=>{
  const t=mock(),first=t.login();
  await first(challenge);
  assert.equal(t.params().nonce,'duo-v2-'+'A'.repeat(43));
  t.params().callback({credential:'mock'});
  assert.equal(t.events.pop(),'google mock');
  const key=randomBytes(32);
  const ok='ok ios '+(Math.floor(Date.now()/1000)+120)+' '+key.toString('base64url');
  assert.equal((await first(ok)).mode,'ios');
  assert.equal(t.auth.verified,true);
  t.auth.cancel();
  const next=t.login();
  const client=t.events.at(-1).slice(6);
  await next(challenge);
  const proof=createHmac('sha256',key).update(client+'|'+t.params().nonce+'|ios').digest('base64url');
  assert.equal(t.events.pop(),'resume '+proof);
  t.auth.forget();
  assert.equal(t.auth.verified,false);
  await assert.rejects(next(ok));
});
test('cerrar el panel invalida un inicio de sesión pendiente y una respuesta sin identificar',async()=>{
  const t=mock(),first=t.login();
  await first(challenge);t.auth.cancel();
  t.params().callback({credential:'mock'});
  assert.equal(t.events.length,1);
  await assert.rejects(t.login()('ios'));
  assert.equal(t.auth.verified,false);
});
