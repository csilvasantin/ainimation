import {catalog,searchVideos,generateQuestions,MAX_QUESTIONS} from './quiz-stock.mjs';
import {makeQuiz,readQuestions} from '../interactive-quiz.mjs';
import {fetchResourceIndex} from '../admira-resource-updates.mjs';

const blank=(fact='')=>({prompt:'',clue:'',options:['','',''],correct:0,fact});
const css=new URL('./quiz.css',import.meta.url);
css.search=new URL(import.meta.url).search;

function layout(t){
  return `<link rel="stylesheet" href="${css}">
    <dialog aria-labelledby="heading">
      <header><div><small>Creativito  /  Admira Studio</small>
        <h2 id="heading">${t('Quiz de Stock','Stock quiz')}</h2></div>
        <button id="close" aria-label="${t('Cerrar','Close')}">×</button></header>
      <section id="picker">
        <label>${t('Elige un vídeo de Stock','Choose a Stock video')}
          <input id="query" type="search" maxlength="800" placeholder="${t('Nombre, etiqueta, #número o enlace de Stock','Name, tag, #number or Stock link')}"></label>
        <div class="row"><p id="count" role="status"></p><button id="back" hidden>${t('Volver al borrador','Back to draft')}</button></div>
        <div id="results"></div>
        <button id="more" hidden>${t('Ver más','Show more')}</button>
        <button id="retry" hidden>${t('Reintentar','Retry')}</button>
      </section>
      <section id="work" hidden>
        <div class="source row">
          <div><small id="source"></small><h3 id="video"></h3></div>
          <button id="change">${t('Cambiar vídeo','Change video')}</button>
        </div>
        <div class="columns">
          <div class="editor">
            <div class="fields">
              <label>${t('Título del quiz','Quiz title')}<input id="name" maxlength="80"></label>
              <label>${t('Formato','Format')}<select id="format">
                <option value="portrait">9:16</option><option value="landscape">16:9</option><option value="square">1:1</option>
              </select></label>
            </div>
            <details id="script">
              <summary>${t('Guion de «¿Sabías que…?»','“Did you know?” script')}</summary>
              <label>${t('Un dato por línea · hasta 6 datos de 500 caracteres','One fact per line · up to 6 facts of 500 characters')}
                <textarea id="facts" rows="5" maxlength="3010"></textarea></label>
              <button id="generate">${t('Generar preguntas','Generate questions')}</button>
              <p id="hint"></p>
            </details>
            <div class="row">
              <small>${t('Preguntas','Questions')}</small>
              <nav id="tabs" aria-label="${t('Preguntas','Questions')}"></nav>
              <button id="add" aria-label="${t('Añadir pregunta','Add question')}">＋</button>
              <button id="remove">${t('Quitar','Remove')}</button>
            </div>
            <label>${t('Pregunta','Question')}<input id="prompt" maxlength="100"></label>
            <label>${t('Pista o frase para completar','Hint or sentence to complete')}<textarea id="clue" maxlength="500" rows="2"></textarea></label>
            <fieldset><legend>${t('Respuestas · marca la correcta','Answers · mark the correct one')}</legend>
            ${['A','B','C'].map((letter,i)=>`<div class="answer">
              <label><input id="radio${i}" type="radio" name="right" aria-label="${t('Correcta','Correct')} ${letter}">${letter}</label>
              <input id="choice${i}" maxlength="80" aria-label="${t('Respuesta','Answer')} ${letter}"></div>`).join('')}
            </fieldset>
            <label>${t('¿Sabías que…? · explicación al responder','Did you know? · after answering')}<textarea id="fact" rows="3" maxlength="500"></textarea></label>
          </div>
          <div class="test">
            <div class="row"><small>${t('Vista previa','Preview')}</small>
              <button id="home">${t('Inicio','Start')}</button>
              <button id="try">${t('Probar pregunta','Test question')}</button>
            </div>
            <div class="stage"><iframe title="${t('Probar quiz','Try quiz')}" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>
              <p id="empty">${t('Completa las preguntas para probarlas.','Complete the questions to try them.')}</p>
            </div>
          </div>
        </div>
        <footer><p id="status" role="status"></p><div class="row">
          <button id="copy">${t('Guardar copia','Save a copy')}</button>
          <button id="save" class="primary"></button>
        </div></footer>
      </section>
    </dialog>`;
}

export function openStockQuiz({existing,query='',preview,save,index=0}) {
  if(document.getElementById('stockQuiz'))return;
  const en=document.documentElement.lang==='en', t=(es,eng)=>en?eng:es;
  const host=document.createElement('div');
  host.id='stockQuiz';
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=layout(t);
  document.body.append(host);
  const el=id=>root.getElementById(id);
  const dialog=root.querySelector('dialog'), frame=root.querySelector('iframe');
  const controller=new AbortController();
  const editing=!!existing;
  let videos, part, questions=[], pos=0, timer, limit=12, testing=false, changed=false, lastScript='';
  const warn=message=>{el('status').textContent=message;el('status').classList.add('warning');};
  const setHint=text=>{el('hint').textContent=text;};
  const isComplete=q=>q.prompt.trim() && q.fact.trim() && q.options.every(s=>s.trim())
    && new Set(q.options.map(s=>s.trim().toLowerCase())).size===3;
  function draft(){
    return makeQuiz({video:part.video,capsule:part.capsule,title:el('name').value.trim(),orientation:el('format').value,
      questions,lang:existing?.quiz.lang||(en?'en':'es'),color:existing?.color,resetSeconds:existing?.resetSeconds});
  }
  function render(){
    clearTimeout(timer);
    const invalid=questions.findIndex(q=>!isComplete(q));
    let message='';
    if(!el('name').value.trim())message=t('Escribe un título.','Enter a title.');
    else if(invalid>=0)message=t('Pregunta '+(invalid+1)+' · añade el enunciado, tres respuestas distintas y la explicación.',
      'Question '+(invalid+1)+' · add a prompt, three distinct answers and an explanation.');
    if(!message){
      try{
        const p=draft();
        if(testing)p.start='q'+(pos+1);
        frame.className=p.orientation;
        frame.srcdoc=preview(p);
      }catch(e){message=e.message;}
    }
    const blocked=!!message;
    for(const id of ['copy','save','try','home'])el(id).disabled=blocked;
    frame.hidden=blocked;
    el('empty').hidden=!blocked;
    if(blocked){frame.removeAttribute('srcdoc');warn(message);}
    else {
      el('status').classList.remove('warning');
      el('status').textContent=t('Revisa los datos antes de guardar en tu biblioteca.','Check the facts before saving to your library.');
    }
  }
  function tabs(){
    const nav=el('tabs');
    nav.replaceChildren();
    questions.forEach((q,i)=>{
      const b=document.createElement('button');
      b.textContent=i+1;
      b.setAttribute('aria-current',String(i===pos));
      b.ariaLabel=t('Pregunta ','Question ')+(i+1);
      b.onclick=()=>{pos=i;testing=true;populate();};
      nav.append(b);
    });
    el('remove').disabled=questions.length===1;
    el('add').disabled=questions.length>=MAX_QUESTIONS;
  }
  function populate(){
    const q=questions[pos];
    tabs();
    for(const key of ['prompt','clue','fact'])el(key).value=q[key];
    q.options.forEach((text,i)=>{
      el('choice'+i).value=text;
      el('radio'+i).checked=i===q.correct;
    });
    render();
  }
  function queue(){
    changed=true;
    testing=true;
    clearTimeout(timer);
    timer=setTimeout(render,220);
  }
  for(const key of ['prompt','clue','fact'])el(key).oninput=e=>{questions[pos][key]=e.target.value;queue();};
  for(let i=0;i<3;i++){
    el('choice'+i).oninput=e=>{questions[pos].options[i]=e.target.value;queue();};
    el('radio'+i).onchange=()=>{questions[pos].correct=i;queue();};
  }
  el('name').oninput=()=>{queue();testing=false;};
  el('format').onchange=()=>{changed=true;render();};
  el('add').onclick=()=>{
    if(questions.length>=MAX_QUESTIONS)return;
    const unused=lastScript.split('\n').find(f=>!questions.some(q=>q.fact===f));
    questions.push(blank(unused));pos=questions.length-1;changed=testing=true;populate();el('prompt').focus();
  };
  el('remove').onclick=()=>{
    if(questions.length<=1)return;
    questions.splice(pos,1);pos=Math.min(pos,questions.length-1);changed=testing=true;populate();
  };
  el('home').onclick=()=>{testing=false;render();};
  el('try').onclick=()=>{testing=true;render();};
  function generate(automatic=false){
    const lines=el('facts').value.split('\n').map(s=>s.trim()).filter(Boolean);
    if(!lines.length||lines.length>MAX_QUESTIONS||lines.some(s=>s.length>500)){
      setHint(t('Añade entre 1 y 6 líneas, con un máximo de 500 caracteres por línea.','Enter 1 to 6 lines of up to 500 characters each.'));return;
    }
    if(!automatic && questions.some(q=>q.prompt||q.fact||q.options.some(Boolean)) && !confirm(t('¿Sustituir las preguntas del borrador por las del guion?','Replace draft questions with questions from the script?')))return;
    lastScript=lines.join('\n');
    questions=generateQuestions(lines,videos||[],en);
    setHint(t(questions.length+' preguntas propuestas. Puedes añadir el resto a mano.',questions.length+' suggested questions. Add others by hand.'));
    if(!questions.length)questions=lines.map(blank);
    else el('script').open=false;
    pos=0;testing=false;changed=!automatic;populate();
  }
  el('facts').oninput=()=>{changed=true;setHint(t('Pulsa «Generar preguntas» para usar el guion editado.', 'Select “Generate questions” to use the edited script.'));};
  el('generate').onclick=()=>generate();
  function showWork(){
    el('picker').hidden=true;
    el('work').hidden=false;
    dialog.scrollTop=0;
    el('source').textContent='Stock #'+part.video.num+(part.capsule?'  ·  '+t('Cápsula','Capsule')+' #'+part.capsule:'')+
      (part.data||part.capsule?'  ·  Musicólogo / Cuñao':'');
    el('video').textContent=part.video.title;
    el('save').textContent=editing?t('Guardar cambios','Save changes'):t('Crear interactivo','Create interactive');
    el('copy').hidden=!editing;
    el('change').hidden=editing;
  }
  function select(entry){
    if(changed&&!confirm(t('¿Descartar las preguntas del borrador y cambiar de vídeo?','Discard draft questions and change video?')))return;
    part=entry;pos=0;testing=changed=false;
    showWork();
    el('name').value=('Quiz · '+part.video.title).slice(0,80);
    el('format').value=part.orientation;
    el('facts').value=lastScript=part.data?.facts.join('\n')||'';
    el('script').open=!part.data;
    if(part.data)generate(true);
    else{
      questions=[blank()];
      setHint(t('Sin guion asociado. Pega datos con fechas, lugares o nombres, o escribe tu propia pregunta.',
        'No linked script. Paste facts with dates, places or names, or write your own question.'));
      populate();el('facts').focus();
    }
  }
  function results(auto=false){
    if(!videos)return;
    const list=searchVideos(videos,el('query').value);
    const box=el('results');box.replaceChildren();
    el('count').textContent=list.length
      ? t(list.length+' vídeos · primero los que tienen guion de Cuñao',list.length+' videos · Cuñao scripts first')
      :t('Sin coincidencias. Prueba con el nombre o el número de Stock.','No matches. Try the title or Stock number.');
    for(const item of list.slice(0,limit)){
      const b=document.createElement('button'), title=document.createElement('strong'),meta=document.createElement('span');
      title.textContent=item.video.title;
      meta.textContent='#'+item.video.num+(item.data?'  ·  Cuñao  /  '+item.data.facts.length+t(' datos',' facts'):t('  ·  Guion manual','  ·  Manual script'));
      if(item.data)meta.className='cunao';
      b.append(title,meta);b.onclick=()=>select(item);box.append(b);
    }
    el('more').hidden=list.length<=limit;
    if(auto && list.length===1 && el('query').value.trim())select(list[0]);
  }
  async function load(){
    el('retry').hidden=true;
    el('count').textContent=t('Buscando vídeos y cápsulas en Stock…','Finding Stock videos and capsules…');
    try{
      const data=await fetchResourceIndex(fetch,controller.signal);
      if(controller.signal.aborted)return;
      videos=catalog(data);
      results(!!query&&el('query').value===query);
    }catch(error){
      if(controller.signal.aborted)return;
      el('count').textContent=t('Stock no responde. Vuelve a intentarlo.','Could not load Stock. Please retry.');
      el('retry').hidden=false;
    }
  }
  el('retry').onclick=load;
  el('more').onclick=()=>{limit+=24;results();};
  el('query').oninput=()=>{limit=12;results();};
  el('query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results(true);}};
  el('change').onclick=()=>{
    clearTimeout(timer);
    frame.removeAttribute('srcdoc');
    el('work').hidden=true;el('picker').hidden=false;el('back').hidden=false;
    el('query').value='';limit=12;results();el('query').focus();
  };
  el('back').onclick=()=>{showWork();render();};
  function commit(copy){
    render();
    if(el('save').disabled)return;
    const result=save(draft(),copy);
    if(result.ok)dialog.close();else warn(result.error);
  }
  el('save').onclick=()=>commit(!editing);
  el('copy').onclick=()=>commit(true);
  el('close').onclick=()=>dialog.close();
  const options={signal:controller.signal};
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing&&dialog.open){e.stopPropagation();e.preventDefault();dialog.close();}
  },{...options,capture:true});
  window.addEventListener('interactive-signed-out',()=>dialog.close(),options);
  dialog.onclose=()=>{controller.abort();clearTimeout(timer);host.remove();};
  dialog.showModal();
  if(existing){
    part=existing.quiz;questions=readQuestions(existing);pos=Math.min(index,questions.length-1);
    showWork();
    el('name').value=existing.title;el('format').value=existing.orientation;
    el('facts').value=lastScript=questions.map(q=>q.fact).join('\n');
    testing=true;populate();
  }else{
    el('query').value=query;el('query').focus();load();
  }
}
