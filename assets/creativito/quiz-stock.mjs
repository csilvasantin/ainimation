// Read only the Stock index. Cuñao's video comment is frequently a *truncated*
// JSON prefix. The companion capsule has the complete, ordered scenes.
const text = s => typeof s === 'string' ? s.replace(/\s+/g,' ').trim() : '';
const norm = s => text(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const trimTitle = s => text(s).replace(/^¿?sabías que[.…? ]*·\s*/i,'');
const unique = array => [...new Map(array.filter(Boolean).map(s=>[norm(s),s])).values()];
export const MAX_QUESTIONS = 6;
export function isStockVideo(video) {
  const match = typeof video?.url === 'string' && /^https:\/\/stock\.admira\.store\/stock\/([\w-]{1,160})\/asset\.(mp4|webm|mov)(?:\?v=\d{1,20})?$/.exec(video.url);
  return !!match && match[1] === video.id && Number.isSafeInteger(video.num) && video.num > 0;
}
function script(raw) {
  if (typeof raw !== 'string' || raw.length>24000) return;
  let d;
  try { d=JSON.parse(raw); } catch { return; }
  if (d?.origen !== 'musicologo-cunao' || !Array.isArray(d.escenas)) return;
  const facts = unique(d.escenas.map(x=>text(x?.texto)).filter(s=>s && s.length<=500)).slice(0,MAX_QUESTIONS);
  if (!facts.length) return;
  return {facts,artist:text(d.artista),song:text(d.titulo)};
}
function available(i) {
  return i && !i.oculto && !i.deleted && !i.private && i.visibility!=='private';
}
export function catalog(items) {
  const capsules=new Map(), videos=[], seen=new Set();
  for (const i of items) {
    if (!available(i) || i.type!=='capsula') continue;
    const data=script(i.comment);
    if (!data || !Number.isSafeInteger(i.num) || i.num<1) continue;
    const key=norm(i.title);
    if (!capsules.has(key)) capsules.set(key,[]);
    capsules.get(key).push({raw:i.comment,num:i.num,data});
  }
  for (const i of items) {
    if (!available(i) || i.type!=='video' || !isStockVideo(i) || seen.has(i.id)) continue;
    seen.add(i.id);
    const title=trimTitle(i.title)||'Stock #'+i.num;
    const video={id:i.id,num:i.num,url:i.url,title:title.slice(0,200)};
    const matches=capsules.get(norm(i.title)) || [];
    const raw=typeof i.comment==='string'?i.comment.trim():'';
    const prefix=raw.replace(/(?:…|\.{1,3})$/,'');
    const exact=matches.filter(c=>prefix.length>=32 && c.raw.startsWith(prefix));
    const cap=exact.length===1 ? exact[0] : null;
    const data=script(raw) || cap?.data;
    const tags=Array.isArray(i.tags)?i.tags.filter(t=>typeof t==='string'):[];
    const orientation=i.alto && i.ancho ? (i.alto>i.ancho?'portrait':i.alto===i.ancho?'square':'landscape')
      : tags.includes('vertical')||i.orientacion==='vertical'?'portrait':'landscape';
    videos.push({video,data,orientation,capsule:cap?.num,
      search:norm([i.title,...tags,data?'cuñao musicólogo sabías que':''].join(' '))});
  }
  return videos.sort((a,b)=>Number(!!b.data)-Number(!!a.data)||b.video.num-a.video.num);
}

export function searchVideos(videos,query) {
  let q=String(query||'').trim();
  if (/^https?:/i.test(q)) {
    let url;
    try { url=new URL(q); } catch { return []; }
    if (url.protocol!=='https:' || url.username || url.password) return [];
    if (url.origin==='https://stock.admira.store') return videos.filter(v=>new URL(v.video.url).pathname===url.pathname);
    if (!['admira.studio','www.admira.studio','admira.store','www.admira.store'].includes(url.host) || !/^\/(?:en\/)?stock(?:\.html|\/)?$/.test(url.pathname)) return [];
    q=url.searchParams.get('highlight')||url.searchParams.get('id')||url.searchParams.get('stockId')||url.searchParams.get('num')||url.hash.slice(1);
    if (!q) return [];
  }
  if (/^#?\d+$/.test(q)) return videos.filter(v=>v.video.num===Number(q.replace('#','')));
  const id=videos.find(v=>v.video.id===q);
  if (id) return [id];
  const parts=norm(q).replaceAll('#','').split(/\s+/);
  return videos.filter(v=>parts.every(word=>v.search.includes(word)));
}

// Fill a gap in an actual statement. Wrong options are choices, never new facts.
const city=/\b(?:rodó|rodado|filmó|grabó|grabado|filmado) en ([\p{Lu}][\p{L}-]*(?: (?:de |del )?[\p{Lu}][\p{L}-]*){0,3})/u;
const year=/\b(?:19|20)\d{2}\b/g;
const quoted=/[«“]([^»”]{2,40})[»”]/;
const proper=/\b(?:por |con |de |a |en )([A-ZÁÉÍÓÚÑ][\p{L}’'-]+(?: [A-ZÁÉÍÓÚÑ][\p{L}’'-]+){1,3})/u;
function gap(fact) {
  const place=fact.match(city)?.[1];
  if (place) return {answer:place,kind:'place'};
  const date=fact.match(year)?.[0];
  if (date) return {answer:date,kind:'date'};
  const term=fact.match(proper)?.[1];
  if (term && !['Mejor Canción Original','Reino Unido','Estados Unidos'].includes(term)) return {answer:term,kind:'name'};
  const quote=fact.match(quoted)?.[1];
  if (quote && quote.split(/\s+/).length<=5 && !/letra|frase|verso|estribillo|canta |dice /i.test(fact)) return {answer:quote,kind:'title'};
  const number=fact.match(/\b(\d{2,3}) (?:años|meses|semanas|días|millones)\b/)?.[1];
  if (number) return {answer:number,kind:'date'};
}
export function generateQuestions(facts, videos=[], english=false) {
  const lines=unique(facts.map(text).filter(s=>s && s.length<=500));
  const sources=[...lines,...videos.flatMap(v=>v.data?.facts||[])];
  const pools={
    place:sources.map(s=>s.match(city)?.[1]).concat(['Madrid','París','Lisboa']),
    name:[...videos.map(v=>v.data?.artist),...sources.map(s=>s.match(proper)?.[1])],
    title:videos.map(v=>v.data?.song)
  };
  const result=[];
  for (const fact of lines.slice(0,MAX_QUESTIONS)) {
    const {answer,kind}=gap(fact)||{};
    if (/\b(?:letra|verso|estribillo)\b/i.test(fact) && /[«“]/.test(fact)) continue;
    if (!answer || answer.length>80 || result.some(q=>norm(q.options[q.correct])===norm(answer))) continue;
    const alternatives=kind==='date'?[-2,3,-4,1,6].map(delta=>String(Number(answer)+delta)):pools[kind];
    const choices=unique(alternatives).filter(s=>s.length<=80 && !norm(fact).includes(norm(s)) && !norm(s).includes(norm(answer)));
    if (choices.length<2) continue;
    const position=(result.length+(lines[0].length%3))%3;
    const options=[choices[result.length%choices.length],choices[(result.length+1)%choices.length]];
    options.splice(position,0,answer);
    let prompt=english?'Complete the fact':'Completa el dato', clue=fact.replaceAll(answer,'____');
    if(kind==='date' && /hit mundial .* en \d{4}/i.test(fact)){
      prompt=english?'When was this track a worldwide hit?':'¿En qué año fue un éxito mundial la canción?';clue='';
    } else if (kind==='place' && /videoclip se rodó en/i.test(fact)) {
      prompt=english?'Where was the music video filmed?':'¿Dónde se rodó el videoclip?';clue='';
    } else if (kind==='date' && /ganó el oscar .* en \d{4}/i.test(fact)) {
      prompt=english?'When did the song win the Oscar?':'¿En qué año ganó el Oscar la canción?';clue='';
    } else if (kind==='date' && /la publicó en \d{4}/i.test(fact)) {
      prompt=english?'When was this track released?':'¿En qué año se publicó la canción?';clue='';
    } else if (kind==='date' && /se formó en \d{4}/i.test(fact)) {
      prompt=english?'When was the band formed?':'¿En qué año se formó el grupo?';clue='';
    }
    result.push({prompt,clue,options,correct:position,fact});
  }
  return result;
}
