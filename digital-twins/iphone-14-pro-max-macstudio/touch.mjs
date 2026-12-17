// Se resuelve el gesto antes de llamar al mando. No se envía la primera pulsación del doble toque.
export function screenTaps(single, double, timer=globalThis) {
  let first;
  function cancel(){
    if(first)timer.clearTimeout(first.handle);
    first=null;
  }
  function tap({clientX:x,clientY:y}){
    if(first && Math.hypot(first.x-x, first.y-y)<28){
      cancel();double();return;
    }
    cancel();
    first={x,y,handle:timer.setTimeout(()=>{ first=null;single(); },420)};
  }
  return {tap,cancel};
}
