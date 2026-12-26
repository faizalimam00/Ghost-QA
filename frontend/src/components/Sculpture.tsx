import {useEffect,useRef} from 'react';
import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const colors=[0xff5923,0xf6681b,0x5675ed,0x04a793,0x9668ea,0xff4823];
const marks=['M5 6h22v20H5z M5 12h22 M10 19l4 4 8-8','M10 3h12q2 0 2 2v22q0 2-2 2H10q-2 0-2-2V5q0-2 2-2 M15 25h2','M11 10l-7 6 7 6 M21 10l7 6-7 6 M18 6l-4 20','M16 3l11 5v8q-1 8-11 13Q6 24 5 16V8z M11 16l4 4 7-8','M16 2Q17 15 30 16Q17 17 16 30Q15 17 2 16Q15 15 16 2Z','M6 14a10 10 0 0 1 18-5l3 4 M27 6v7h-7 M26 18A10 10 0 0 1 8 23l-3-4 M5 26v-7h7'];
export default function Sculpture({progress}:{progress:{current:number}}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current!;
  let renderer:T.WebGLRenderer;
  try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})}catch{return}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.1,50);
  const room=new RoomEnvironment(),gen=new T.PMREMGenerator(renderer);
  const env=gen.fromScene(room,.04);scene.environment=env.texture;room.dispose();gen.dispose();
  scene.fog=new T.FogExp2(0xffe6d9,.045);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.86;
  const ghost=new T.Group(),tunnel=new T.Group();scene.add(ghost,tunnel);
  const shell=new T.MeshStandardMaterial({color:0xece7e5,metalness:.42,envMapIntensity:.59,roughness:.29,side:T.DoubleSide});
  const dark=new T.MeshStandardMaterial({color:0x110f19,metalness:.56,roughness:.18});
  const chrome=new T.MeshStandardMaterial({color:0xffffff,metalness:.94,roughness:.16});
  const accent=new T.MeshStandardMaterial({color:colors[0],metalness:.5,roughness:.21,emissive:colors[0],emissiveIntensity:.26});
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
  const glow=new T.PointLight(colors[0],24,9);glow.position.set(1.8,-1.5,-.65);scene.add(key,glow);
  // Each portal shares a circular profile and five matching cross sections.
  const profiles=[(a:number)=>.87/Math.pow(Math.cos(a)**8+Math.sin(a)**8,1/8),
    (a:number)=>.88+.12*Math.cos(4*a),
    (a:number)=>.88/Math.cos(((a+Math.PI/6)%(Math.PI/3))-Math.PI/6),
    (a:number)=>.88+.15*Math.sin(5*a),
    (a:number)=>.86+.16*Math.cos(2*a)];
  const hoops=[.103,.024].map(radius=>{
    const geometry=new T.TorusGeometry(2.18,radius,12,116);
    geometry.morphAttributes.position=profiles.map(shape=>{
      const coords=geometry.attributes.position.clone();
      for(let k=0;k<coords.count;k++){
        const x=coords.getX(k),y=coords.getY(k),scale=shape(Math.atan2(y,x)+Math.PI*2);
        coords.setXY(k,x*scale,y*scale);
      }
      return coords;
    });
    return geometry;
  });
  const loops=Array.from({length:21},(_,i)=>{
    const ring=new T.Mesh(hoops[i%3===0?0:1],i%3===0?chrome:accent);
    tunnel.add(ring);return ring;
  });
  const icons=marks.map(path=>{
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d')!;ctx.scale(4,4);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.lineJoin=ctx.lineCap='round';ctx.stroke(new Path2D(path));
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const badge=new T.Mesh(new RoundedBoxGeometry(.66,.66,.19,4,.108),dark);
    const glyph=new T.Mesh(new T.PlaneGeometry(.47,.47),new T.MeshBasicMaterial({map,transparent:true}));glyph.position.z=.1;badge.add(glyph);scene.add(badge);return badge;
  });
  let frame=0,visible=false,last=0,px=0,py=0;
  const resize=new ResizeObserver(()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.45,1050/Math.max(w,h)));
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  });resize.observe(canvas);
  const pointer=(e:PointerEvent)=>{px=e.clientX/innerWidth-.5;py=e.clientY/innerHeight-.5};
  function draw(now:number){
   if(!visible||document.hidden)return;
   frame=requestAnimationFrame(draw);if(now-last<32)return;last=now;
   const t=now*.001,p=progress.current,i=Math.floor(p),u=p-i;
   const tint=accent.color.setHex(colors[i]).lerp(new T.Color(colors[Math.min(i+1,5)]),u);
   accent.emissive.copy(tint);glow.color.copy(tint);scene.fog!.color.copy(tint).lerp(new T.Color(0xffffff),.65);
   camera.position.z=(7.9-1.05*Math.sin(u*Math.PI))/Math.min(1,camera.aspect);
   camera.position.x=.28*Math.sin(p*2.1)+px*.22;
   camera.lookAt(0,0,0);
   ghost.rotation.set(.07+py*.18,-.31+.36*Math.sin(p*2)+px*.45,-.13+.12*Math.sin(t*.87+p));
   ghost.position.y=.09*Math.sin(t*1.6);
   ghost.scale.setScalar(1.06-.26*Math.sin(u*Math.PI));
   tunnel.rotation.z=p*.7+t*.045;
   loops.forEach((ring,j)=>{
    const z=2-((j*1.45+30.45-p*5.8)%30.45);
    ring.position.set(.38*Math.sin(z*.32+p),.22*Math.cos(z*.44),z-.95);
    ring.rotation.set(.14*Math.sin(j+p),.29*Math.cos(z*.15+p),0);
    ring.scale.set(1.04,.92,1);
    const weights=ring.morphTargetInfluences!;
    for(let k=0;k<weights.length;k++)weights[k]=Math.max(0,1-Math.abs(p-k-1));
   });
   icons.forEach((badge,j)=>{
    const theta=(j-p)*Math.PI/3-.55+t*.026;
    badge.position.set(Math.cos(theta)*1.84,Math.sin(theta)*1.78,.85+.34*Math.sin(theta));
    badge.rotation.set(.26*Math.sin(t+j),-.35*Math.cos(theta),.18*Math.sin(theta*2));
    badge.scale.setScalar(.66+.43*Math.max(0,1-Math.abs(j-p)));
    badge.material=Math.abs(j-p)<.5?accent:dark;
   });
   renderer.render(scene,camera);
   if(!canvas.dataset.ready){canvas.style.opacity='1';canvas.dataset.ready='true'}
  }
  const start=()=>{cancelAnimationFrame(frame);if(visible&&!document.hidden)frame=requestAnimationFrame(draw)};
  const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting;start()});observer.observe(canvas);
  const lost=()=>{visible=false;start();canvas.style.opacity='0';delete canvas.dataset.ready};
  canvas.addEventListener('webglcontextlost',lost);document.addEventListener('visibilitychange',start);window.addEventListener('pointermove',pointer);
  return()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();document.removeEventListener('visibilitychange',start);window.removeEventListener('pointermove',pointer);canvas.removeEventListener('webglcontextlost',lost);
   scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}});env.dispose();renderer.dispose()};
 },[progress]);
 return <canvas aria-hidden ref={ref}/>;
}
