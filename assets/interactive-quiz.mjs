import {isStockVideo,MAX_QUESTIONS} from './creativito/quiz-stock.mjs';

export function makeQuiz({video,capsule,questions,title,orientation,lang='es',color='#c1fa78',resetSeconds=60}) {
  const t=(es,en)=>lang==='en'?en:es;
  const scenes=[{id:'intro',title,body:video.title,buttons:[{label:t('Empezar quiz','Start quiz'),target:'q1'}]}];
  for (const [index,q] of questions.entries()) {
    const n=index+1, next=n===questions.length?'score':'q'+(n+1);
    scenes.push({id:'q'+n,title:q.prompt.trim(),body:q.clue.trim(),
      buttons:q.options.map((label,i)=>({label:label.trim(),target:(q.correct===i?'yes':'no')+n}))});
    for (const ok of [true,false]) scenes.push({
      id:(ok?'yes':'no')+n,
      title:ok?t('¡Correcto!','Correct!'):t('Era ','It was ')+(q.options[q.correct]||'').trim(),
      body:q.fact.trim(),buttons:[{label:n===questions.length?t('Ver resultado','See results'):t('Siguiente','Next'),target:next}]
    });
  }
  scenes.push({id:'score',title:t('Fin del quiz','Quiz complete'),body:video.title,buttons:[{label:t('Volver a jugar','Play again'),target:'intro'}]});
  // Standard screens keep their buttons and explanations in readers without scoring.
  return {format:'ainimation-interactive',version:1,presentation:'cards',title,orientation,color,resetSeconds,
    start:'intro',scenes,quiz:{version:1,lang,video:{id:video.id,num:video.num,title:video.title,url:video.url},...(capsule?{capsule}:{})}};
}

export function readQuestions(p) {
  const out=[], {quiz,scenes}=p, count=(scenes.length-2)/3;
  const check=ok=>{if(!ok)throw Error('Revisa el vídeo, las preguntas y los destinos del quiz.');};
  check(quiz?.version===1 && ['en','es'].includes(quiz.lang) && isStockVideo(quiz.video));
  check(typeof quiz.video.title==='string' && quiz.video.title.length<=200 && quiz.video.title.trim());
  check(quiz.capsule===undefined || Number.isSafeInteger(quiz.capsule) && quiz.capsule>0);
  check(p.presentation==='cards' && Number.isInteger(count) && count>0 && count<=MAX_QUESTIONS);
  check(p.start==='intro' || scenes.some(s=>s.id===p.start && /^q\d+$/.test(s.id)));
  check(scenes[0].id==='intro' && scenes[0].buttons[0]?.target==='q1' && scenes.at(-1).id==='score' && scenes.at(-1).buttons[0]?.target==='intro');
  for(let n=1;n<=count;n++){
    const [q,yes,no]=scenes.slice(3*n-2,3*n+1);
    check(q.id==='q'+n && yes.id==='yes'+n && no.id==='no'+n);
    const next=n===count?'score':'q'+(n+1);
    check(yes.buttons[0]?.target===next && no.buttons[0]?.target===next && yes.body?.trim() && yes.body===no.body);
    const options=q.buttons.map(b=>b.label.trim());
    check(options.length===3 && new Set(options.map(s=>s.toLowerCase())).size===3);
    check(q.buttons.filter(b=>b.target===yes.id).length===1 && q.buttons.every(b=>[yes.id,no.id].includes(b.target)));
    out.push({prompt:q.title,clue:q.body||'',options,correct:q.buttons.findIndex(b=>b.target===yes.id),fact:yes.body});
  }
  return out;
}

// Runs in an exported HTML file, the sandboxed preview or the delivery player.
// Do not load a media asset before an explicit play gesture.
function playQuiz() {
  const {video,questions,title,lang,resetSeconds,start}=JSON.parse(document.getElementById('payload').textContent);
  const t=(es,en)=>lang==='en'?en:es;
  const el=(name,content,cls)=>{
    const node=document.createElement(name);
    if(content!==undefined) node.textContent=content;
    if(cls) node.className=cls;
    return node;
  };
  const button=(label,action,cls='primary')=>{
    const b=el('button',label,cls);
    b.onclick=action;
    return b;
  };
  const stage=document.querySelector('main');
  let score=0, index=0, answered=0, timer, videoNode;
  function idle(){
    clearTimeout(timer);
    timer=setTimeout(()=>{if(!videoNode||videoNode.paused) home();else idle();},resetSeconds*1000);
  }
  function show(...nodes){
    if(videoNode){videoNode.pause(); videoNode.removeAttribute('src');videoNode.load();videoNode=null;}
    stage.replaceChildren(...nodes);
    (document.scrollingElement||document.documentElement).scrollTop=0;
    if(document.hasFocus() && navigator.userActivation?.isActive)stage.focus({preventScroll:true});
    idle();
  }
  const eyebrow=text=>el('div',text,'eyebrow');
  function home(){
    index=score=answered=0;
    const play=button(t('▶  Ver vídeo','▶  Watch video'),watch,'secondary');
    const symbol=el('div','?','symbol');
    symbol.setAttribute('aria-hidden','true');
    show(eyebrow('QUIZ   /   '+questions.length+' '+(questions.length===1?t('pregunta','question'):t('preguntas','questions'))),symbol,
      el('h1',title==='Quiz · '+video.title?t('¿Sabías que…?','Did you know?'):title),el('p',video.title,'sub'),play,
      button(t('Empezar quiz →','Start quiz →'),question));
  }
  function watch(){
    const v=el('video'),hint=el('p',video.title,'sub');
    v.controls=true;v.playsInline=true;
    show(eyebrow('STOCK   /   #'+video.num),v,hint,button(t('Ir al quiz →','Go to quiz →'),question));
    videoNode=v;
    v.onended=()=>{if(videoNode===v)question();};
    v.onerror=()=>{hint.textContent=t('Vídeo no disponible. Puedes jugar igualmente.','Video unavailable. You can still play.');};
    v.src=video.url;
    v.play().catch(()=>{if(!v.error)hint.textContent=t('Pulsa reproducir o pasa al quiz.','Press play or go to the quiz.');});
  }
  function question(){
    const q=questions[index];
    const track=el('div',undefined,'track');
    const bar=el('span');bar.style.width=(index+1)*100/questions.length+'%';track.append(bar);
    const buttons=q.options.map((choice,i)=>{
      const b=button('',()=>{
        if(!b.isConnected)return;
        const correct=q.correct===i;
        answered++;
        if(correct)score++;
        show(eyebrow(t('¿Sabías que…?','Did you know?')),el('h1',correct?t('¡Correcto!','Correct!'):t('¡Casi!','Almost!'),correct?'ok':'miss'),
          el('strong',q.options[q.correct]),el('p',q.fact),
          button(index+1===questions.length?t('Ver resultado →','See results →'):t('Siguiente →','Next →'),()=>{
            index++;
            if(index<questions.length)question();else finish();
          }));
      },'choice');
      b.append(el('b','ABC'[i]),el('span',choice));return b;
    });
    show(eyebrow(t('Pregunta ','Question ')+(index+1)+' / '+questions.length),track,
      ...(q.options.some(s=>video.title.toLowerCase().includes(s.toLowerCase()))?[]:[el('p',video.title,'sub')]),el('h2',q.prompt),
      ...(q.clue?[el('p',q.clue)]:[]),...buttons);
  }
  function finish(){
    show(eyebrow(t('Resultado','Results')),el('h1',score+' / '+answered,'score'),
      el('h2',score===answered?t('¡Pleno!','Perfect!'):t('Respuestas correctas','Correct answers')),
      el('p',video.title,'sub'),button(t('Volver a jugar ↻','Play again ↻'),home));
  }
  for(const name of ['keydown','pointerdown','scroll'])document.addEventListener(name,idle,{passive:true});
  const first=questions.findIndex((_,i)=>start==='q'+(i+1));
  if(first>=0){index=first;question();}else home();
}

export function quizHtml(project){
  const {quiz:{video,lang},title,color,resetSeconds,start}=project;
  if(typeof color!=='string' || !/^#[a-f0-9]{6}$/i.test(color))throw Error('Color no válido');
  const data=JSON.stringify({video,lang,title,resetSeconds,start,questions:readQuestions(project)}).replaceAll('<','\\u003c');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src https://stock.admira.store; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="no-referrer"><title>Creativito · Quiz</title>
  <style>
  *{box-sizing:border-box}body{margin:0;color:#f8f6ff;background:radial-gradient(ellipse at 87% 2%,#482b76,transparent 58%),#120f23;font:clamp(11px,4.6vmin,30px)/1.35 system-ui,sans-serif;--accent:${color}}
  main{min-height:100dvh;width:min(100%,40em);margin:auto;padding:6vmin;display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:clamp(6px,2.4vmin,20px);outline:none;overflow-wrap:anywhere}
  h1,h2,p{margin:0}h1{font-size:1.75em;line-height:1.06;letter-spacing:-.04em}h2{font-size:1.32em;line-height:1.15}
  p{color:#e4dcf0;white-space:pre-line}.sub{color:#d7c6f4;font-size:.88em;margin-bottom:.6em}
  .eyebrow{font:bold .8em ui-monospace,monospace;text-transform:uppercase;letter-spacing:.11em;color:#dabbff}
  .symbol{margin:.08em 0 .11em;font:900 4em/1 system-ui;text-align:center;background:#d7baff;color:#231745;width:1.25em;aspect-ratio:1;border-radius:38% 50% 40% 42%;box-shadow:.09em .08em 0 var(--accent);transform:rotate(-9deg)}
  button{font:650 1em/1.16 system-ui;cursor:pointer;padding:.8em .9em;overflow-wrap:anywhere;border-radius:.72em;border:1px solid transparent}
  .primary{background:var(--accent);color:#19122b}.choice,.secondary{background:#ffffff0e;color:#fff;border-color:#ad8cd465}
  .choice{display:flex;gap:.72em;align-items:center;text-align:left;padding:.6em}.choice b{flex:none;padding:.38em .6em;border-radius:.45em;background:#d6bdff;color:#241834}
  button:focus-visible{outline:2px solid white;outline-offset:2px}button:hover{border-color:var(--accent);filter:brightness(1.09)}
  .track{height:.3em;background:#ffffff20;border-radius:1em}.track span{display:block;background:var(--accent);height:100%;border-radius:1em}
  .ok,.score{color:var(--accent)}.miss{color:#ffb79b}.score{font-size:3.4em}
  video{display:block;width:100%;max-height:64dvh;background:black;border-radius:.6em}
  @media(min-aspect-ratio:6/5){body{font-size:clamp(10px,4.1vmin,29px)}main{padding:4vmin;gap:2vmin}.symbol{font-size:2em}.choice{padding:.37em .6em}button{padding:.6em}.sub{margin:0}}
  </style></head><body><main tabindex="-1" aria-live="polite"></main>
  <script id="payload" type="application/json">${data}</script><script>(${playQuiz.toString()})();</script></body></html>`;
}
