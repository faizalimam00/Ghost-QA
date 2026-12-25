import { useEffect, useRef, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import * as THREE from 'three';

export default function SiteGraph() {
  const host = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setFallback(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    node.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
    camera.position.set(0, 4.7, 9.5); camera.lookAt(0, 0, 0);
    const group = new THREE.Group(); scene.add(group);
    const locations = [[0,1.35,0],[-2.1,0,0],[0,0,0],[2.1,0,0],[-2.8,-1.25,.5],[-1.4,-1.25,.5],[1.1,-1.25,.5],[2.8,-1.25,.5]];
    const geometry = new THREE.BoxGeometry(.8,.48,.56);
    const materials = [new THREE.MeshStandardMaterial({ color: 0x2449a8, roughness: .7 }),new THREE.MeshStandardMaterial({ color: 0xc1d2fa, roughness: .7 })];
    locations.forEach((p,i)=>{const mesh=new THREE.Mesh(geometry,materials[i===0?0:1]); mesh.position.set(p[0],p[1],p[2]); group.add(mesh);});
    const links = [[0,1],[0,2],[0,3],[1,4],[1,5],[3,6],[3,7]];
    const points = links.flatMap(([a,b])=>[new THREE.Vector3(...locations[a] as [number,number,number]),new THREE.Vector3(...locations[b] as [number,number,number])]);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
    const lineMat = new THREE.LineBasicMaterial({color:0x8da4cb});
    group.add(new THREE.LineSegments(lineGeo,lineMat));
    scene.add(new THREE.AmbientLight(0xffffff, 2));
    const light = new THREE.DirectionalLight(0xffffff, 3); light.position.set(3,7,5); scene.add(light);
    const render = () => {const w=node.clientWidth,h=node.clientHeight; if(!w||!h)return; renderer.setSize(w,h); camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);};
    const observer = new ResizeObserver(render); observer.observe(node); render();
    return ()=>{observer.disconnect(); geometry.dispose(); materials.forEach(m=>m.dispose()); lineGeo.dispose(); lineMat.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();};
  }, []);
  return <Box sx={{ height: 290, position: 'relative' }}><Box ref={host} aria-hidden="true" sx={{ width:'100%',height:'100%', '& canvas':{display:'block'} }}/>{fallback && <Stack alignItems="center" spacing={2} sx={{position:'absolute',inset:0,justifyContent:'center'}}><Typography fontWeight={650}>Homepage</Typography><Typography color="text.secondary">↓</Typography><Typography>Product · Pricing · Docs</Typography><Typography color="text.secondary">↓</Typography><Typography>Internal routes</Typography></Stack>}</Box>;
}
