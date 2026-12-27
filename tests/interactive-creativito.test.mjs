import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {template,validate} from '../assets/interactive-project.mjs';
import {playbackPiece} from '../assets/interactive-player.mjs';
import {STUDIO,trusted,acceptsPNG,designDraft,placement,addLink} from '../assets/creativito/design.mjs';

test('La escena, el idioma y el logo coinciden con Admira Studio a481ce97',()=>{
  const files = {
    'win95-asistente-escena.mjs':'65f5aa8346c8817a41ae7d9838c39da2fe752e3c9312ececad04d79174192fab',
    'idioma.mjs':'405d8daeb4ebaab31f6cecf09cc5df45779e86369685e683eb55a6724da74f7d',
    'admira-logo-retro.svg':'49c6df45f05b5bd0092cb6e7c50cd9a03c1c3dc534032fb5bd0bcfce10b055ff'
  };
  for (const [file,hash] of Object.entries(files))
    assert.equal(createHash('sha256').update(readFileSync(new URL('../assets/creativito/'+file,import.meta.url))).digest('hex'),hash);
});

test('El canal comprueba origen, identidad de ventana e identificador',()=>{
  const peer = {}, channel={peer,id:'abc'}, e={origin:STUDIO,source:peer,data:{id:'abc'}};
  assert.ok(trusted(e,channel));
  for (const changed of [{origin:STUDIO+'.invalid'},{origin:'null'},{source:{}},{data:{id:'previous'}}])
    assert.ok(!trusted({...e,...changed},channel));
  assert.ok(!trusted(e,null));
});

test('Se descartan otros tipos y tamaños antes de decodificar',()=>{
  const header = Buffer.from('89504e470d0a1a0a0000000d49484452000004b0000001e0','hex');
  const uri=()=>'data:image/png;base64,'+header.toString('base64');
  assert.equal(acceptsPNG(uri()),true);
  assert.equal(acceptsPNG(uri()+'a'.repeat(820000)),false);
  header.writeUInt32BE(50000,20);
  assert.equal(acceptsPNG(uri()),false);
  assert.equal(acceptsPNG('data:image/svg+xml;base64,QQ=='),false);
  assert.equal(acceptsPNG('https://example.test/x'),false);
});

test('La composición respeta proporción y límites, incluso en los extremos',()=>{
  for (const [w,h] of [[900,1600],[1600,900],[1200,1200]]) {
    for (const size of [5,64,100]) for (const p of [0,50,100]) {
      const [x,y,a,b]=placement(w,h,2.5,{size,x:p,y:p});
      assert.ok(x>=0 && y>=0 && x+a<=w && y+b<=h);
      assert.equal(a/b,2.5);
    }
  }
});

test('El borrador conserva inicio, navegación, maquetación y zonas. El dibujo puede enlazar otra pantalla',()=>{
  const p=template(),s=p.scenes[1];
  p.presentation='hotspots';
  s.image='data:image/png;base64,AA==';
  s.hotspots=[{label:'Inicio',x:0,y:0,w:8,h:9,target:p.start}];
  s.directorLayout={background:'#aa00aa'};
  const before=structuredClone(p);
  const draft=designDraft(p,s.id,'data:image/png;base64,AQ==','Admira');
  assert.deepEqual(p,before);
  assert.equal(draft.start,p.start);
  assert.deepEqual(draft.scenes[0],p.scenes[0]);
  assert.deepEqual(draft.scenes[1].buttons,s.buttons);
  assert.deepEqual(draft.scenes[1].directorLayout,s.directorLayout);
  assert.deepEqual(draft.scenes[1].hotspots,s.hotspots);
  assert.equal(addLink(draft,s.id,p.start,[0,0,50,50],'Inicio'),false);
  assert.equal(addLink(draft,s.id,p.start,[50,50,25,25],'Inicio'),true);
  const piece=playbackPiece(validate(draft));
  assert.ok(piece.piece.stageItems.some(i=>i.ariaLabel==='Inicio' && i.x===50 && i.y===50 && i.interactive));
  assert.deepEqual(p,before);
  assert.throws(()=>designDraft({...p,presentation:'cafeteria'},s.id,'',''));
});
