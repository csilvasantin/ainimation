import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SCREEN,mayLogin,signal,stockId,downloads,playlist,command,receipt,checkAccess,send,endpoints,sources} from '../digital-twins/iphone-14-pro-max-macstudio/channel.mjs';
const a='default:1797441672182-h352bk', b='default:1797438437894-5j6ylt';
const sample={screen:'iphone14',ok:true,lastSeen:101000,item:{id:a,ts:71000,startedAt:11000,dur:130,type:'video',visible:true}};
const data={ok:true,items:[{id:a},null,{id:b,title:'Skydive'}]};
test('dos fichas, dos canales, una sola entrada para el 14 USB',()=>{
  const {objects}=JSON.parse(readFileSync(new URL('../digital-twins/catalogue.json',import.meta.url)));
  const matches=objects.filter(o=>o.id==='iphone-14-pro-max-macstudio');
  assert.equal(matches.length,1);assert.equal(matches[0].channel,SCREEN);
  assert.deepEqual(matches[0].screen,{width:430,height:932});
  assert.equal(matches[0].state,endpoints.now);
  assert.equal(objects.find(o=>o.id==='iphone-pro-max').screen.width,440);
});
test('Google solo se inicializa en el origen oficial, nunca localhost, una copia o una URL parecida',()=>{
  assert.equal(mayLogin('https://www.ainimation.studio'),true);
  for(const origin of ['http://127.0.0.1:49874','http://localhost:9000','https://www.ainimation.studio.example','http://www.ainimation.studio','https://test.pages.dev'])
    assert.equal(mayLogin(origin),false);
});
test('calcula el reloj nativo con su propia referencia y sigue la pausa',()=>{
  assert.equal(signal(sample,106000).seconds,65);
  const x={...sample,item:{...sample.item,playback:{paused:true,seconds:22}}};
  assert.equal(signal(x,106000).seconds,22);
  assert.equal(signal({...sample,standby:true},106000).id,undefined);
  assert.equal(signal({...sample,item:{...sample.item,visible:false}},106000).id,undefined);
  assert.equal(signal(sample,272000).online,false);
  assert.equal(signal({...sample,screen:'iphone-pro-max'},106000).online,false);
});
test('5 de 5, cero, sin dato y acuses cruzados no se confunden',()=>{
  const ready=[a,b,...[1,2,3].map(n=>'default:1797441672182-more'+n)];
  const cache={ready,total:5};
  assert.equal(downloads({...sample,cache}).ready.size,5);
  assert.equal(downloads({...sample,cache:{ready:[],total:5}}).ready.size,0);
  assert.equal(downloads({...sample,cache,screen:'iphone-pro-max'}),null);
  assert.equal(downloads(sample),null);
});
test('solo recursos de stock y variante H.264 de iOS',()=>{
  assert.equal(stockId('https://example.org/1.mp4'),null);
  assert.deepEqual(sources({id:'../test'}),[]);
  assert.match(sources(signal({...sample,item:{...sample.item,url:'https://example.org/asset-h264.mp4'}},106000))[0],/h264\.mp4$/);
});
test('no envía sin sesión ni a otro operador, ni reconoce una entrega como ejecución',async()=>{
  let posts=0;
  await assert.rejects(send('','next',null,()=>posts++));
  await assert.rejects(checkAccess('test',async()=>({ok:true,access:{role:'operator',screens:['iphone-pro-max']}})));
  await checkAccess('test',async()=>({ok:true,access:{role:'operator',screens:['iphone14']}}));
  assert.equal(posts,0);
  assert.equal(receipt({seen:[{id:2,result:'executed'}]},1),null);
  assert.equal(receipt({screen:'iphone-pro-max',seen:[{id:1,result:'executed'}]},1),null);
  assert.equal(receipt({seen:[{id:1}]},1),'delivered');
  for(const result of ['failed','ignored','executed'])assert.equal(receipt({seen:[{id:1,result}]},1),result);
});
test('valida la posición contra la lista efectiva antes de enviar una sola orden',async()=>{
  let posts=0;
  const items=playlist(data);
  assert.equal(command('choose',items[2],items),'goto-2');
  assert.throws(()=>command('choose',items[1],items));
  assert.throws(()=>command('goto-0'));assert.throws(()=>command('reload'));
  assert.throws(()=>playlist({...data,screen:'iphone-pro-max'}));
  await assert.rejects(send('test','choose',items[2],async url=>{
    if(url===endpoints.send)posts++;
    return {...data,items:[{id:b}]};
  }));
  assert.equal(posts,0);
  for(const action of ['prev','next','pause','play','toggle-mute','vol-up','vol-down','choose']){
    const result=await send('test',action,items[2],async(url,opt)=>{
      if(url===endpoints.list)return data;
      assert.equal(url,endpoints.send);assert.equal(opt.method,'POST');
      assert.equal(opt.headers.Authorization,'Bearer test');
      assert.deepEqual(JSON.parse(opt.body),{screen:'iphone14',machine:'iphone14',circuit:'iphone14',cmd:action==='choose'?'goto-2':action});
      posts++;return {ok:true,id:posts};
    });
    assert.equal(result,posts);
  }
  assert.equal(posts,8);
});

test('abre y cierra el panel del iPhone con el mando autenticado y sin alternar la reproducción', async()=>{
  const calls=[];
  const stub=async(url,options)=>{calls.push([url,options.headers.Authorization,JSON.parse(options.body)]);return {ok:true,id:1}};
  await assert.rejects(send('', 'info-show',null,stub));
  for(const cmd of ['info-show','info-hide']){
    await send('prueba',cmd,null,stub);
    assert.deepEqual(calls.at(-1),[endpoints.send,'Bearer prueba',{screen:'iphone14',machine:'iphone14',circuit:'iphone14',cmd}]);
  }
  assert.equal(calls.length,2);
  assert.throws(()=>command('info'));
});
