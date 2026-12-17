// Mismo mapa para el teclado físico del Mac, las teclas 3D y la barra de transporte.
const teclas=new Map([['right','next'],['n','next'],['left','prev'],['p','prev'],
  ['up','first'],['down','last'],['space','togglepause']]);
export const accionDeTecla=(k,fn=false)=>fn?null:teclas.get(k)||null;
export const admiteProtector=d=>!!d?.version?.split(' ').includes('flechas2');
export function destino(accion,i,n){
  if(!Number.isInteger(n)||n<1)return -1;
  if(accion==='first')return 0;
  if(accion==='last')return n-1;
  if(accion==='next')return (i+1)%n;
  if(accion==='prev')return (Math.max(0,i)+n-1)%n;
  return -1;
}
// En la vista local hay que salir de pausa antes de goto. El player ignora play(i) en pausa.
export async function navegarLocal(accion,canal){
  const r=await canal('state');
  if(!r?.ok||!r.state)return false;
  const s=r.state,i=destino(accion,s.cur,s.items?.length);
  if(i<0)return false;
  if(s.paused && !(await canal('resume')).ok)return false;
  if(i===s.cur)return true;
  return (await canal('goto '+i)).ok;
}
