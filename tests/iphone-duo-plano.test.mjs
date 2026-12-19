import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { crearRespaldo } from '../digital-twins/iphone-duo-fisico/plano.mjs';
import { findSkin } from '../digital-twins/iphone-duo-fisico/skins.mjs';

function visor(conCamara){
  const {window}=new JSDOM('<div id="escena"><div class="css3d"><div id="camara"></div></div></div><p hidden></p><div id="panel"><iframe></iframe></div>');
  const doc=window.document;
  const host=doc.querySelector('#escena'),panel=doc.querySelector('#panel'),aviso=doc.querySelector('p');
  if(conCamara)doc.querySelector('#camara').append(panel);
  const acciones=[];
  const ctl=crearRespaldo({
    host,panel,aviso,filas:[[['fn','Fn'],['full','⤢'],['space',''],['updown'],['n']]],
    alPulsar:(...args)=>acciones.push(args),alPad:k=>acciones.push(k),
  });
  return {host,panel,aviso,ctl,acciones};
}

test('Sin WebGL monta el portátil y sigue el formato y carcasa confirmados',()=>{
  const {host,panel,aviso,ctl,acciones}=visor(false);
  ctl.mostrar('sin WebGL',{});
  assert.equal(panel.parentElement,host);
  assert.match(aviso.textContent,/portátil/);
  ctl.carcasa(findSkin('titanio01'));
  assert.equal(host.querySelector('.duo-marca').textContent,'Admira G4');
  const player=panel.querySelector('iframe').contentWindow;
  ctl.formato(true);
  assert.ok(host.classList.contains('duo-abierto'));
  assert.match(aviso.textContent,/Pantalla completa/);
  ctl.carcasa(findSkin('azul98'));
  ctl.formato(false);
  assert.ok(!host.classList.contains('duo-abierto'));
  assert.equal(host.querySelector('.duo-marca').textContent,'admira G3');
  assert.equal(panel.querySelector('iframe').contentWindow,player);
  assert.deepEqual(acciones,[]);
});

test('WebGL perdido y recuperado varias veces conserva la cámara, el iframe y un solo teclado',()=>{
  const {host,panel,aviso,ctl,acciones}=visor(true);
  const player=panel.querySelector('iframe').contentWindow;
  ctl.formato(true);
  ctl.carcasa(findSkin('naranja99'));
  assert.equal(host.querySelector('.duo-base'),null);
  for(let i=0;i<3;i++){
    ctl.mostrar('contexto perdido',{on:true});
    assert.equal(aviso.hidden,false);
    assert.match(aviso.textContent,/Pantalla completa/);
    ctl.recuperar();
    assert.equal(aviso.hidden,true);
    assert.ok(!host.classList.contains('sin-3d'));
  }
  ctl.formato(false);
  ctl.mostrar('contexto perdido',{on:true});
  assert.equal(host.querySelectorAll('.duo-base').length,1);
  assert.equal(host.querySelector('.duo-marca').textContent,'admira');
  assert.equal(host.querySelector('.css3d #panel iframe').contentWindow,player);
  for(const key of ['Fn','F12','Arriba','Abajo','N'])host.querySelector('[aria-label="'+key+'"]').click();
  assert.deepEqual(acciones,[['fn',null],['full',null],['up',null],['down',null],['n','n']]);
});

test('Desplegar el Duo cancela un gesto pendiente sin traducirlo a pausa',()=>{
  const {host,ctl,acciones}=visor(false);
  ctl.mostrar('sin WebGL',{});
  const pad=host.querySelector('.duo-pad');
  pad.setPointerCapture=()=>{};
  pad.hasPointerCapture=()=>false;
  pad.onpointerdown({pointerId:1,button:0,clientX:12,clientY:2,preventDefault(){}});
  ctl.formato(true);
  pad.onpointerup({pointerId:1,type:'pointerup'});
  assert.deepEqual(acciones,['start','cancel']);
});
