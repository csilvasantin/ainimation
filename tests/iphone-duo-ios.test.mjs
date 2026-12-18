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
