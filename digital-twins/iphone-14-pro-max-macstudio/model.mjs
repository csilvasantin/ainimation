import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// Dimensiones en mm. La cara y el vídeo permanecen en la misma malla al girar.
export function mount(canvas, face, action) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio || 1));
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(29,1,1,850);
  const phone = new T.Group();
  scene.add(phone,new T.HemisphereLight(0xfffaff,0x939fa1,1.8));
  for (const [x,y,z,lum,col] of [[3,5,4,2.4,0xffffff],[-3,1,-2,2.7,0xeee4ff],[-5,1,2,1.1,0xc0ffd8],[5,-1,-3,1.8,0xf5f2ee]]) {
    const light = new T.DirectionalLight(col,lum);
    light.position.set(x,y,z);
    scene.add(light);
  }
  const steel = (color,metalness=.5,roughness=.3) => new T.MeshStandardMaterial({color,metalness,roughness});
  const plain = color => new T.MeshBasicMaterial({color});
  const rim = steel(0xb6adc7,.72,.24), purple = steel(0x5b526e,.38,.45);
  const dark = steel(0x201e28), black = plain(0x060609), lens = steel(0x20243a,.7,.14);
  function put(geometry,material,x,y,z,name) {
    const mesh = new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.name = name || '';
    phone.add(mesh);
    return mesh;
  }
  function outline(w,h,r) {
    const x=w/2,y=h/2,s=new T.Shape();
    s.moveTo(-x+r,-y);
    s.lineTo(x-r,-y); s.absarc(x-r,-y+r,r,-Math.PI/2,0,false);
    s.lineTo(x,y-r); s.absarc(x-r,y-r,r,0,Math.PI/2,false);
    s.lineTo(-x+r,y); s.absarc(-x+r,y-r,r,Math.PI/2,Math.PI,false);
    s.lineTo(-x,-y+r); s.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5,false);
    return s;
  }
  function slab(w,h,r,d,x,y,z,mat,name,bevel=.18) {
    const geom = new T.ExtrudeGeometry(outline(w,h,r),{
      depth:d,curveSegments:12,bevelSegments:4,bevelSize:bevel,bevelThickness:bevel});
    return put(geom,mat,x,y,z-d/2,name);
  }
  const disc = (x,y,z,r,d,mat) => {
    const g = new T.CylinderGeometry(r,r,d,56);
    g.rotateX(Math.PI/2);
    return put(g,mat,x,y,z);
  };
  slab(76.5,159.6,11.8,6.65,0,0,0,rim,'',.54);
  slab(76.35,159.45,11.8,.4,0,0,-3.72,purple);
  slab(76.25,159.4,11.8,.38,0,0,3.8,black,'screen');
  let wide=false;
  const texture = new T.CanvasTexture(face);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps=false; texture.minFilter=T.LinearFilter;
  const w=70.75,h=w*932/430;
  const display=new T.ShapeGeometry(outline(w,h,9.3),16);
  const {uv,position}=display.attributes;
  for(let i=0;i<position.count;i++) uv.setXY(i,position.getX(i)/w+.5,position.getY(i)/h+.5);
  put(display,new T.MeshBasicMaterial({map:texture,toneMapped:false}),0,0,4.24,'screen');
  slab(24.6,6.6,3.29,.08,0,70.2,4.41,black,'',.05);
  disc(8.7,70.2,4.55,1.58,.08,lens);
  disc(8.38,70.6,4.63,.43,.06,plain(0x323a55));
  slab(12,.6,.28,.09,0,78.1,4.27,dark,'',.03);
  for(const [x,y,len,key] of [[-38.9,45,6.5,'toggle-mute'],[-38.9,28,12,'vol-up'],[-38.9,12,12,'vol-down'],[38.9,21,19,'side']])
    slab(1.05,len,.48,2.6,x,y,0,rim,key);
  // Tres objetivos, flash y LiDAR. La trasera se ve al girar alrededor del eje Y.
  slab(37.8,39,9,2.2,16,57,-5.18,steel(0x827890,.33));
  for(const [x,y] of [[24.3,66],[24.3,48.3],[8.65,57.2]]) {
    disc(x,y,-7.2,8.05,2,rim);
    disc(x,y,-8.25,7.37,.38,black);
    disc(x,y,-8.5,5.25,.25,lens);
    disc(x,y,-8.72,3.15,.22,black);
    disc(x+.6,y+.8,-8.88,1.3,.16,plain(0x23263a));
    disc(x+1.9,y+2.25,-8.93,.62,.06,plain(0x535271));
  }
  disc(8.6,69.8,-6.68,3.3,.64,plain(0xeee7d6));
  disc(8.6,44.5,-6.67,3.35,.64,dark);
  disc(8.6,44.5,-7.03,1.8,.25,black);
  const port = put(new T.BoxGeometry(9.4,.4,2.6),black,0,-80.35,0);
  for(const side of [-1,1]) for(let i=0;i<5;i++)
    put(new T.SphereGeometry(.83,12,10),dark,side*(10+i*2.7),port.position.y+.33,0);
  const render = () => renderer.render(scene,camera);
  function resize() {
    const {clientWidth:x,clientHeight:y}=canvas.parentElement;
    if(!x || !y) return;
    renderer.setSize(x,y,false);
    camera.aspect=x/y; camera.position.z=wide?Math.max(207,350/camera.aspect):Math.max(350,207/camera.aspect);
    camera.updateProjectionMatrix(); render();
  }
  phone.rotation.set(-.055,-.22,0,'YXZ');
  canvas.hidden=false; face.hidden=true;
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement);resize();
  const ray = new T.Raycaster();
  let start, animation;
  function rotate(y,x) {
    cancelAnimationFrame(animation);
    const from = phone.rotation.y, tilt=phone.rotation.x, time=performance.now();
    const length=matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 420;
    const frame = t=>{
      const a=1-(1-Math.min(1,Math.max(0,(t-time)/length)))**3;
      phone.rotation.set(tilt+(x-tilt)*a,from+(y-from)*a,wide?Math.PI/2:0,'YXZ');
      render();
      if(a<1)animation=requestAnimationFrame(frame);
    };
    animation=requestAnimationFrame(frame);
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return;
    cancelAnimationFrame(animation);
    start={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:phone.rotation.y,tilt:phone.rotation.x,moved:false};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!start || e.pointerId!==start.id)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(Math.hypot(dx,dy)>6)start.moved=true;
    if(start.moved){
      phone.rotation.y=start.yaw+dx*.012;
      phone.rotation.x=T.MathUtils.clamp(start.tilt+dy*.01,-1.45,1.45);render();
    }
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{start=null;};
  canvas.onpointerup=e=>{
    const d=start;
    if(!d || d.id!==e.pointerId)return;
    start=null;
    if(d.moved || Math.hypot(e.clientX-d.x,e.clientY-d.y)>6)return;
    const b=canvas.getBoundingClientRect();
    ray.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-(e.clientY-b.top)/b.height*2},camera);
    const target=ray.intersectObjects(phone.children,false)[0]?.object.name;
    if(target)action(target,e);
  };
  return {
    orient(next){
      cancelAnimationFrame(animation);
      wide=next;
      // La carcasa gira. El contenido y las zonas táctiles conservan su orientación de lectura.
      phone.rotation.set(0,0,wide?Math.PI/2:0,'YXZ');
      for(let i=0;i<position.count;i++){
        const u=position.getX(i)/w+.5,v=position.getY(i)/h+.5;
        uv.setXY(i,wide?1-v:u,wide?u:v);
      }
      uv.needsUpdate=true;
      texture.dispose();texture.needsUpdate=true;resize();
    },
    refresh(){texture.needsUpdate=true;render();},
    flip(){rotate(phone.rotation.y+Math.PI,0);},
    reset(){rotate(Math.round(phone.rotation.y/(2*Math.PI))*2*Math.PI,0);}
  };
}
