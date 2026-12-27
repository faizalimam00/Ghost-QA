import {useEffect,useRef} from 'react';
import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

const marks=['M5 6h22v20H5z M5 12h22 M10 19l4 4 8-8','M10 3h12q2 0 2 2v22q0 2-2 2H10q-2 0-2-2V5q0-2 2-2 M15 25h2','M11 10l-7 6 7 6 M21 10l7 6-7 6 M18 6l-4 20','M16 3l11 5v8q-1 8-11 13Q6 24 5 16V8z M11 16l4 4 7-8','M16 2Q17 15 30 16Q17 17 16 30Q15 17 2 16Q15 15 16 2Z','M6 14a10 10 0 0 1 18-5l3 4 M27 6v7h-7 M26 18A10 10 0 0 1 8 23l-3-4 M5 26v-7h7'];
// A single luminous arch atlas for every station and its reflection.
function roundedPath(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
 ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
 ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function artwork(station=-1){
 const c=document.createElement('canvas');
 const arch=station<0;
 c.width=arch?1536:1024;c.height=arch?1024:384;
 const g=c.getContext('2d')!;
 if(arch){
  g.beginPath();roundedPath(g,75,50,1386,924,218);
  const metal=g.createLinearGradient(0,0,1410,1024);
  ['#252936','#b9c3c9','#383848','#868899','#15192a','#9996a0','#3b4051'].forEach((color,i)=>metal.addColorStop(i/6,color));
  g.strokeStyle=metal;g.lineWidth=98;g.stroke();
  g.strokeStyle='#181c28';g.lineWidth=77;g.stroke();
  g.shadowColor='#ff5f19';g.shadowBlur=35;g.strokeStyle='#ff671c';g.lineWidth=15;
  g.stroke();g.stroke();g.strokeStyle='#ffedbc';g.lineWidth=6;g.stroke();
  g.shadowBlur=0;
  for(let j=0;j<2;j++){
   for(let k=0;k<14;k++){
    g.fillStyle=k%4?'#8a8390':'#fff';g.fillRect(j?1419:98,423+k*14, k%4?17:23,3)
   }
  }
 }else{
  const titles=['GhostQA','Viewport','Search','Private','Repair','Release'];
  const labels=['SITE AUDIT','1280  /  390 PX','<HEAD>','04 DAYS','PROMPT','POST  /SCANS'];
  g.beginPath();roundedPath(g,8,8,1008,368,40);
  g.fillStyle='#111523';g.fill();g.strokeStyle='#818596';g.lineWidth=4;g.stroke();
  g.fillStyle='#ff7643';g.font='bold 38px monospace';g.fillText('0'+(station+1)+'    /    '+labels[station],69,98);
  g.fillStyle='#fff';g.font='bold 122px Arial';g.fillText(titles[station],65,262);
  g.fillStyle='#ff6936';g.fillRect(66,320,880,7);
  for(let j=0;j<6;j++){
   g.fillStyle=j===station?'#ff6936':'#393d4e';g.fillRect(732+j*38,108,23,149);
  }
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map
}
export default function Sculpture({progress}:{progress:{current:number}}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current!;
  let renderer:T.WebGLRenderer;
  try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})}catch{return}
  const fallback=()=>{canvas.style.opacity='0';delete canvas.dataset.ready;canvas.parentElement?.classList.remove('gpu-ready')};
  try{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.1,145);
  const room=new RoomEnvironment(),gen=new T.PMREMGenerator(renderer);
  const env=gen.fromScene(room,.04);scene.environment=env.texture;room.dispose();gen.dispose();
  scene.fog=new T.FogExp2(0xdedee5,.021);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.86;
  const ghost=new T.Group(),tunnel=new T.Group();scene.add(ghost,tunnel);
  const shell=new T.MeshStandardMaterial({color:0xece7e5,metalness:.42,envMapIntensity:.59,roughness:.29,side:T.DoubleSide});
  const dark=new T.MeshStandardMaterial({color:0x110f19,metalness:.56,roughness:.18});
  const geo=new T.PlaneGeometry(1,1,96,60),pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const a=(i%97)*Math.PI/48,v=Math.floor(i/97)/60,k=Math.max(0,(v-.5)*2),angle=Math.min(1,v*2)*Math.PI/2;
    const r=1.06*Math.sin(angle)+k*k*(.14+.075*Math.cos(5*a));
    pos.setXYZ(i,r*Math.cos(a),1.08*Math.cos(angle)-k*1.17+.15*Math.cos(5*a)*k**3,r*Math.sin(a));
  }
  geo.computeVertexNormals();
  ghost.add(new T.Mesh(geo,shell));
  for(const sign of [-1,1]){
    const eye=new T.Mesh(new T.CapsuleGeometry(.089,.25,8,20),dark);
    eye.position.set(sign*.33,.06,1.005);eye.rotation.y=sign*.3;ghost.add(eye);
  }
  const key=new T.DirectionalLight(0xfffaff,2.75);key.position.set(-3,5,4);
  const orange=new T.MeshStandardMaterial({color:0xff4814,roughness:.23,metalness:.33});
  for(const side of [-1,1]){
   const hand=new T.Mesh(new T.SphereGeometry(.28,24,16),shell);
   hand.scale.set(1.58,.86,1);hand.position.set(side*1.13,-.35,0);hand.rotation.z=-side*.43;ghost.add(hand);
   const ear=new T.Mesh(new T.CylinderGeometry(.34,.34,.22,36),orange);
   ear.rotation.z=Math.PI/2;ear.position.set(side*1.04,.13,0);ghost.add(ear);
   const trim=new T.Mesh(new T.TorusGeometry(.2,.025,8,32),dark);
   trim.rotation.y=Math.PI/2;trim.position.set(side*1.156,.13,0);ghost.add(trim);
  }
  const band=new T.Mesh(new T.TorusGeometry(1.085,.055,12,56,Math.PI),orange);
  band.position.y=.105;ghost.add(band);
  const glow=new T.PointLight(0xff5a22,27,9);glow.position.set(1.8,-1.5,-.65);ghost.add(glow);scene.add(key);
  const sky=new T.Color(0xefe7dc),night=new T.Color(0x101324);
  scene.background=sky.clone();
  const basic=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false});
  const wall=basic(0x121729),rail=basic(0xffcd8c),rib=basic(0x373b4e);
  const box=new T.BoxGeometry();
  function beam(x:number,y:number,w:number,h:number,material:T.Material){
   const m=new T.Mesh(box,material);m.scale.set(w,h,220);m.position.set(x,y,-95);tunnel.add(m);
  }
  beam(0,8.1,14,.2,wall);
  for(const side of [-1,1]){
   beam(side*6.6,4,.2,8,wall);
   beam(side*1.22,7.96,.06,.04,rail);
   beam(side*5.92,.16,.12,.09,rail);
   const ribs=new T.InstancedMesh(box,rib,180);
   for(let j=0;j<180;j++)ribs.setMatrixAt(j,new T.Matrix4().makeScale(.52,8,.18).setPosition(side*6.27,4,5-j*1.15));
   tunnel.add(ribs)
  }
  const archMat=new T.MeshBasicMaterial({map:artwork(),transparent:true,toneMapped:false,depthWrite:false});
  const arches=new T.PlaneGeometry(12,8);
  for(let j=0;j<39;j++){
   const portal=new T.Mesh(arches,archMat);portal.position.set(0,4,-j*4.8);tunnel.add(portal)
  }
  const boards=Array.from({length:6},(_,j)=>{
   const m=new T.Mesh(new T.PlaneGeometry(4.1,1.54),new T.MeshBasicMaterial({map:artwork(j),alphaTest:.45,toneMapped:false}));
   m.position.set(j%2?-2.8:2.8,4.82,-10-j*14.4);m.rotation.y=j%2?.24:-.24;tunnel.add(m);return m
  });
  const emblems=marks.map((path,j)=>{
   const c=document.createElement('canvas');c.width=c.height=128;
   const ctx=c.getContext('2d')!;ctx.scale(4,4);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.lineJoin=ctx.lineCap='round';ctx.stroke(new Path2D(path));
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
   const token=new T.Mesh(new T.CylinderGeometry(.46,.46,.14,48),orange);
   token.geometry.rotateX(Math.PI/2);
   const glyph=new T.Mesh(new T.PlaneGeometry(.62,.62),new T.MeshBasicMaterial({map,alphaTest:.45,toneMapped:false}));
   glyph.position.z=.072;
   const back=glyph.clone();back.position.z=-.072;back.rotation.y=Math.PI;
   token.add(glyph,back);
   token.position.set(j%2?-3.36:3.36,2.55,-7-j*14.4);tunnel.add(token);return token
  });
  const mirror=tunnel.clone();mirror.scale.y=-1;scene.add(mirror);
  const floor=new T.Mesh(new T.PlaneGeometry(16,220),new T.MeshBasicMaterial({color:0xa3a5ad,transparent:true,opacity:.68,depthWrite:false,toneMapped:false}));
  floor.rotation.x=-Math.PI/2;floor.position.z=-95;floor.renderOrder=2;scene.add(floor);
  // Composite a soft contact shadow over the reflective floor.
  const shadow=new T.Mesh(new T.PlaneGeometry(4.8,3.6),new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 st; void main(){gl_FragColor=vec4(.04,.03,.08,.53*(1.-smoothstep(.0,.5,length(st-.5))));}'
  }));
  shadow.rotation.x=-Math.PI/2;shadow.renderOrder=3;scene.add(shadow);
  const reflection=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,opacity:.24,color:0xffffff,side:T.DoubleSide,depthWrite:false}));
  reflection.renderOrder=3;scene.add(reflection);
  let frame=0,visible=false,last=0,px=0,py=0;
  const resize=new ResizeObserver(()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
   renderer.setPixelRatio(Math.min(devicePixelRatio,w<900?1:1.45,1800/Math.max(w,h)));
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  });resize.observe(canvas);
  const pointer=(e:PointerEvent)=>{px=e.clientX/innerWidth-.5;py=e.clientY/innerHeight-.5};
  function draw(now:number){
   if(!visible||document.hidden||renderer.getContext().isContextLost())return;
   frame=requestAnimationFrame(draw);if(now-last<(canvas.clientWidth<900?40:32))return;last=now;
   const t=now*.001,p=progress.current,phase=Math.PI*p;
   const drift=Math.cos(phase),dive=1-drift*drift;
   const compact=canvas.clientWidth<900,aspect=camera.aspect;
   const dusk=T.MathUtils.smoothstep(p,2.13,2.95);
   (scene.background as T.Color).copy(sky).lerp(night,dusk);
   scene.fog!.color.copy(scene.background as T.Color);
   floor.material.color.setHex(0xbab6b4).lerp(night,dusk);
   camera.position.set((compact?2.35:.45)*drift+px*.32,2.95+.52*dive+py*.18,-14.4*p);
   camera.rotation.set(0,0,.046*Math.sin(2*phase));
   camera.updateProjectionMatrix();
   camera.projectionMatrix.elements[8]=compact?0:-.32*drift;
   const depth=(7.2+12*dive)/Math.min(1,aspect*1.55);
   ghost.position.set(camera.position.x+drift*(compact?Math.min(1.24,aspect*1.28):Math.min(2,.51*aspect))+.43*Math.sin(phase*2),
     2.12+.64*dive+.105*Math.sin(t*1.7),camera.position.z-depth);
   ghost.rotation.set(.05+py*.15+.27*dive,-.43*drift+px*.41+3.14*dive,.09*Math.sin(t*1.25)-.43*Math.sin(phase*2));
   ghost.scale.setScalar(1+.09*Math.sin(phase*2));
   for(let i=97*31;i<pos.count;i++){
    const a=(i%97)*Math.PI/48,k=Math.floor(i/97)/30-1;
    pos.setY(i,-k*1.17+.17*Math.cos(5*a-t*2.6)*k**3);
   }
   pos.needsUpdate=true;geo.computeVertexNormals();
   shadow.position.set(ghost.position.x,.02,ghost.position.z);
   reflection.position.copy(ghost.position);reflection.position.y*=-1;
   reflection.rotation.copy(ghost.rotation);reflection.scale.set(1,-1,1);
   emblems.forEach((token,j)=>{
    token.position.y=2.49+.16*Math.sin(t+j);
    token.rotation.set(.15,(j%2?.3:-.3)+.28*Math.sin(t)+p*Math.PI*2,.15*Math.cos(t));
    token.visible=!compact;
   });
   boards.forEach((board,j)=>{board.position.y=4.82+.055*Math.cos(t+j)});
   try{renderer.render(scene,camera)}catch{cancelAnimationFrame(frame);fallback();return}
   if(!canvas.dataset.ready){canvas.style.opacity='1';canvas.dataset.ready='true';canvas.parentElement?.classList.add('gpu-ready')}
  }
  const start=()=>{cancelAnimationFrame(frame);if(visible&&!document.hidden)frame=requestAnimationFrame(draw)};
  const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting;start()});observer.observe(canvas);
  const lost=(event:Event)=>{event.preventDefault();cancelAnimationFrame(frame);fallback()};
  canvas.addEventListener('webglcontextrestored',start);
  canvas.addEventListener('webglcontextlost',lost);document.addEventListener('visibilitychange',start);window.addEventListener('pointermove',pointer);
  return()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();document.removeEventListener('visibilitychange',start);window.removeEventListener('pointermove',pointer);canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',start);fallback();
   scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}});env.dispose();renderer.dispose()};
  }catch{fallback();renderer.dispose();return}
 },[progress]);
 return <canvas aria-hidden ref={ref}/>;
}
