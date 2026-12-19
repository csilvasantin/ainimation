// Respaldo sin WebGL. El panel del reproductor sigue montado incluso cuando
// CSS3D ya lo alojó en su cámara. Mover el iframe reiniciaría la reproducción.
export function crearRespaldo(opciones){
  const {host,aviso}=opciones;
  let plano,piel,completa=false;
  function rotulo(){
    const texto=completa?'Vista 2D · Pantalla completa':'Vista 2D · Modo portátil';
    if(aviso.textContent!==texto)aviso.textContent=texto;
  }
  return {
    mostrar(motivo,st){
      plano ??= crearPlano(opciones);
      plano.carcasa(piel);
      plano.refrescar(st);
      host.classList.add('sin-3d');
      aviso.title=motivo;
      aviso.hidden=false;
      rotulo();
    },
    recuperar(){
      plano?.cancelar();
      host.classList.remove('sin-3d');
      aviso.hidden=true;
    },
    formato(abierto){
      if(abierto)plano?.cancelar();
      completa=abierto;
      host.classList.toggle('duo-abierto',abierto);
      if(!aviso.hidden)rotulo();
    },
    carcasa(s){piel=s;plano?.carcasa(s);},
    refrescar(st){plano?.refrescar(st);},
    cancelar(){plano?.cancelar();},
  };
}

function crearPlano({host,panel,filas,alPulsar,alPad}){
  const doc=host.ownerDocument;
  if(!host.contains(panel))host.append(panel);
  function elemento(parent,tag,clase,texto=''){
    const el=doc.createElement(tag);
    el.className=clase;
    el.textContent=texto;
    parent.append(el);
    return el;
  }
  const tapa=elemento(host,'div','duo-tapa');
  const marca=elemento(tapa,'span','duo-marca');
  const base=elemento(host,'div','duo-base');
  const teclado=elemento(base,'div','duo-teclas');
  const teclas=new Map();
  function tecla(parent,k,label,ancho=1){
    const b=elemento(parent,'button','duo-tecla',label);
    b.type='button';
    b.style.flexGrow=ancho;
    b.setAttribute('aria-label',({up:'Arriba',down:'Abajo',left:'Izquierda',right:'Derecha',space:'Espacio',full:'F12'})[k]||label);
    b.onmousedown=e=>e.preventDefault();
    b.onclick=()=>alPulsar(k==='del'?'delete':k,k.length===1?k:null);
    teclas.set(k,b);
  }
  for(const fila of filas){
    const row=elemento(teclado,'div','duo-fila');
    for(const [k,nombre,ancho] of fila){
      if(k==='updown'){
        const par=elemento(row,'div','duo-flechas');
        tecla(par,'up','⌃');tecla(par,'down','⌄');
      }else tecla(row,k,k.length===1?k.toUpperCase():nombre,ancho);
    }
  }
  const pad=elemento(base,'div','duo-pad');
  pad.setAttribute('aria-label','Trackpad del Duo');
  pad.setAttribute('role','group');
  const cancelar=gestos(pad,alPad);
  let piel;
  return {
    carcasa(s){
      if(!s||s===piel)return;
      piel=s;
      marca.textContent=s.brand;
      for(const [key,value] of Object.entries(s)){
        if(typeof value==='string' && value.startsWith('#'))host.style.setProperty('--duo-'+key,value);
      }
    },
    refrescar(st){
      for(const k of ['fn','caps'])teclas.get(k)?.setAttribute('aria-pressed',String(!!st[k]));
      const barra=teclas.get('space');
      if(barra)barra.textContent=st.on?'⏯':'';
    },
    cancelar,
  };
}

// Las mismas acciones de trackpad pasan por el emparejamiento del Duo.
function gestos(pad,emit){
  let g,timer;
  function fin(e){
    if(!g || (e?.pointerId!=null && e.pointerId!==g.id))return;
    const t=g;g=null;clearTimeout(timer);
    emit(e?.type==='pointerup'?'release':'cancel',t.dx,t.dy,t.button,t.moved);
    if(pad.hasPointerCapture(t.id))pad.releasePointerCapture(t.id);
  }
  pad.onpointerdown=e=>{
    if(g)return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    g={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,button:e.button===2?2:1,moved:false};
    emit('start');
    if(g.button===1)timer=setTimeout(()=>emit('hold'),420);
  };
  pad.onpointermove=e=>{
    if(!g || e.pointerId!==g.id)return;
    const r=pad.getBoundingClientRect();
    if(!r.width||!r.height)return fin();
    const dx=(e.clientX-g.x)/r.width,dy=(e.clientY-g.y)/r.height;
    g.x=e.clientX;g.y=e.clientY;g.dx+=dx;g.dy+=dy;
    if(Math.hypot(g.dx,g.dy)>.035){g.moved=true;clearTimeout(timer);}
    emit('move',dx,dy);
  };
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=fin;
  pad.ownerDocument.defaultView.addEventListener('blur',fin);
  pad.oncontextmenu=e=>e.preventDefault();
  pad.onwheel=e=>{e.preventDefault();emit('wheel',0,0,e.deltaY>0?-2:2);};
  return ()=>fin();
}
