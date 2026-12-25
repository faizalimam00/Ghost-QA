import {useEffect,useRef} from 'react';
import * as T from 'three';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
export default function Sculpture(){
 const el=useRef<HTMLDivElement>(null);
 useEffect(()=>{
 const host=el.current!;
 let renderer:T.WebGLRenderer;
 try{renderer=new T.WebGLRenderer({alpha:true,antialias:true})}catch{return}
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));host.appendChild(renderer.domElement);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-5,5,3,-3,.1,40);camera.position.z=12;
 const shapes=[new T.TorusGeometry(.61,.24,32,80),new T.IcosahedronGeometry(.68,0),new T.TorusKnotGeometry(.44,.17,100,16)];
 const paints=[0x263cf1,0x789cff,0xe0e7ff].map(color=>new T.MeshPhysicalMaterial({color,roughness:.23,metalness:.21,clearcoat:1}));
 const pieces=Array.from({length:12},(_,i)=>new T.Mesh(shapes[i%3],paints[(i*2+Math.floor(i/3))%3]));
 const sun=new T.DirectionalLight(0xffffff,4);sun.position.set(-3,6,5);scene.add(...pieces,sun,new T.HemisphereLight(0xffffff,0x8099ff,2));
 const draw=(p:number)=>{
 const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
 const ratio=w/h;camera.left=-3*ratio;camera.right=3*ratio;camera.updateProjectionMatrix();
 pieces.forEach((m,i)=>{const side=i%2?1:-1;const a=Math.floor(i/2);m.position.set(side*ratio*(.65+p*(1.45+.44*(a%3))),((a-2.5)*.92)*(.32+.68*p),-a*.4);m.rotation.set(i+p*2,i*.65+p*3,i*.5+p);m.scale.setScalar((.56+.18*(i%4))*Math.min(1,ratio*.58));});renderer.render(scene,camera)};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const st=ScrollTrigger.create({trigger:host,start:'top bottom',end:'65% 70%',onUpdate:t=>draw(reduced?1:t.progress)});
 const ro=new ResizeObserver(()=>{renderer.setSize(host.clientWidth,host.clientHeight);draw(reduced?1:st.progress)});ro.observe(host);
 return ()=>{ro.disconnect();st.kill();shapes.forEach(g=>g.dispose());paints.forEach(m=>m.dispose());renderer.dispose();renderer.domElement.remove()};
 },[]);return <div ref={el} aria-hidden className="sculpt"/>;
}
