import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {catalog,generateQuestions,isStockVideo,searchVideos,MAX_QUESTIONS} from '../assets/creativito/quiz-stock.mjs';
import {makeQuiz,readQuestions} from '../assets/interactive-quiz.mjs';
import {validate,playerHtml} from '../assets/interactive-project.mjs';
import {loadLibrary,createProject,updateProject,readLibrary} from '../assets/interactive-library.mjs';

const facts=['El videoclip se rodó en Barcelona.', 'El grupo se formó en 1991.'];
const script=JSON.stringify({origen:'musicologo-cunao',artista:'Nubes',titulo:'La lluvia',escenas:facts.map(texto=>({texto}))});
const video={type:'video',id:'auto-nube',num:104,url:'https://stock.admira.store/stock/auto-nube/asset.mp4?v=22',
  title:'¿Sabías que…? · Nubes – La lluvia',comment:script.slice(0,87)+'…',tags:['vertical','gris']};
const capsule={type:'capsula',num:103,title:video.title,comment:script};
const videos=catalog([video,capsule]);
const questions=generateQuestions(facts,videos);
const draft=()=>makeQuiz({...videos[0],questions,title:'¿Sabías que…?'});

test('Cuñao une el vídeo con la cápsula por título y comentario truncado en cualquier orden',()=>{
  assert.equal(videos.length,1);
  assert.deepEqual(catalog([capsule,video]),videos);
  assert.deepEqual(videos[0].data.facts,facts);
  assert.equal(videos[0].capsule,103);
  assert.equal(videos[0].orientation,'portrait');
  assert.equal(videos[0].video.title,'Nubes – La lluvia');
});
test('evita falsos emparejamientos y conserva la opción manual',()=>{
  for(const other of [[capsule,{...capsule,num:102}],[{...capsule,title:'Otro'}],[{...capsule,comment:'{}'}],[{...capsule,private:true}],[{...capsule,comment:script.replace('Nubes','Viento')}]]){
    const [item]=catalog([video,...other]);
    assert.equal(item.capsule,undefined);
    assert.equal(item.data,undefined);
  }
  assert.equal(catalog([{...video,comment:''},capsule])[0].data,undefined);
  assert.deepEqual(catalog([{...video,comment:script}])[0].data.facts,facts);
  assert.equal(catalog([{...video,oculto:true},capsule]).length,0);
  assert.deepEqual(generateQuestions(['Texto sin dato identificable']),[]);
});
test('Stock encuentra enlaces de Studio y del vídeo, número, identificador y etiquetas',()=>{
  for(const query of ['104','#104','auto-nube','nubes gris','Cuñao','musicoLogo','https://admira.studio/stock?highlight=auto-nube',video.url]){
    assert.deepEqual(searchVideos(videos,query),videos,query);
  }
  for(const query of ['#105','https://otro.com/stock?id=auto-nube','https://admira.studio/stock','otras nubes','https://stock.admira.store/no-match']){
    assert.deepEqual(searchVideos(videos,query),[]);
  }
});
test('solo acepta ficheros de vídeo del directorio del recurso en Stock',()=>{
  assert.ok(isStockVideo(video));
  for(const url of ['javascript:alert(1)','https://example.com/stock/auto-nube/asset.mp4',
    video.url.replace('auto-nube','otro'), video.url.replace('mp4','mjs'),video.url+'&secret=abc',video.url.replace('https','http')]){
    assert.equal(isStockVideo({...video,url}),false);
    const p=draft();p.quiz.video.url=url;assert.throws(()=>playerHtml(p));
  }
});
test('las respuestas salen del guion, con tres opciones distintas y una explicación',()=>{
  assert.equal(questions.length,2);
  assert.deepEqual(questions.map(q=>q.options[q.correct]),['Barcelona','1991']);
  for(const q of questions){
    assert.ok(q.fact.includes(q.options[q.correct]));
    assert.equal(new Set(q.options).size,3);
    assert.ok(!q.clue.includes(q.options[q.correct]));
  }
  assert.equal(generateQuestions(Array.from({length:10},(_,i)=>'La feria se inauguró en '+(1990+i))).length,MAX_QUESTIONS);
  assert.equal(generateQuestions(['El museo abrió en 2000.'])[0].clue,'El museo abrió en ____.');
});
test('el recorrido nativo valida, exporta y vuelve a abrir las mismas preguntas',()=>{
  const p=validate(draft());
  assert.deepEqual(readQuestions(JSON.parse(JSON.stringify(p))),questions);
  assert.equal(p.quiz.capsule,103);
  assert.deepEqual(p.scenes.map(s=>s.id),['intro','q1','yes1','no1','q2','yes2','no2','score']);
  assert.ok(playerHtml(p).includes('Volver a jugar'));
});
test('el quiz rechaza preguntas incompletas, respuestas duplicadas y enlaces dañados',()=>{
  for(const change of [
    p=>p.scenes[1].buttons[0].label=p.scenes[1].buttons[1].label,
    p=>p.scenes[1].buttons.forEach(b=>b.target='yes1'),
    p=>p.scenes[3].buttons[0].target='intro',
    p=>p.scenes[2].body='',p=>p.quiz.version=2,p=>p.quiz.lang='bad',
    p=>p.quiz.capsule=-1,p=>p.color='</style>',p=>p.start='score'
  ]){const p=draft();change(p);assert.throws(()=>validate(p));}
});
test('el reproductor trata el contenido de Stock y los cambios del usuario como texto',()=>{
  const p=draft();p.title=p.quiz.video.title='</script><img src=x onerror=alert(1)>';
  const dom=new JSDOM(playerHtml(p));
  assert.equal(dom.window.document.querySelectorAll('img,video').length,0);
  assert.equal(JSON.parse(dom.window.document.querySelector('#payload').textContent).title,p.title);
  dom.window.close();
});
test('el quiz se guarda aparte y respeta conflictos en otra pestaña',()=>{
  const db=new Map(),storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
  const original=loadLibrary(storage).data.projects[0];
  const data=createProject(storage,draft()).data;
  assert.equal(data.projects.length,2);
  const created=data.projects.find(r=>r.id===data.activeId);
  assert.deepEqual(data.projects.find(r=>r.id===original.id),original);
  assert.ok(updateProject(storage,created.id,{...draft(),title:'Otro'},created.revision).ok);
  assert.equal(updateProject(storage,created.id,draft(),created.revision).ok,false);
  const reopened=readLibrary(storage).data.projects.find(r=>r.id===created.id).project;
  assert.equal(reopened.title,'Otro');
  assert.deepEqual(readQuestions(reopened),questions);
});
test('jugar sin vídeo puntúa una vez por pregunta, muestra el dato y vuelve al inicio',()=>{
  const dom=new JSDOM(playerHtml(draft()),{runScripts:'outside-only'});
  const {window}=dom, doc=window.document;
  try{
    window.eval(doc.scripts[1].textContent);
    assert.equal(doc.querySelector('video'),null);
    doc.querySelector('.primary').click();
    for(const [index,q] of questions.entries()){
      const choice=doc.querySelectorAll('.choice')[(q.correct+index)%3];
      choice.click();choice.click();
      assert.equal(doc.querySelector('p').textContent,q.fact);
      doc.querySelector('.primary').click();
    }
    assert.equal(doc.querySelector('.score').textContent,'1 / 2');
    doc.querySelector('.primary').click();
    assert.match(doc.querySelector('.primary').textContent,/Empezar/);
    assert.equal(doc.querySelector('video'),null);
  }finally{window.close();}
});
