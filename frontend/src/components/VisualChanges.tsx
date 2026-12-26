import {useEffect,useRef,useState} from 'react';
import {Box,Button,Typography} from '@mui/material';
import {highlight} from './pixels';

export function VisualChanges({before,after,mobile}:{before:string;after:string;mobile:boolean}){
 const [device,setDevice]=useState('desktop'),[view,show]=useState('Changes'),[noise,filter]=useState(36);
 const [frames,setFrames]=useState<ImageData[]>([]),[message,setMessage]=useState('');
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const controller=new AbortController(),signal=controller.signal;
  setFrames([]);setMessage('Loading previews…');
  async function frame(id:string){
   const res=await fetch('/api/v1/scans/'+id+'/capture?device='+device,{signal,credentials:'same-origin'});
   if(!res.ok)throw Error();
   const bitmap=await createImageBitmap(await res.blob());
   try{
    const surface=document.createElement('canvas');
    surface.width=bitmap.width;surface.height=bitmap.height;
    const context=surface.getContext('2d')!;
    context.drawImage(bitmap,0,0);
    return context.getImageData(0,0,bitmap.width,bitmap.height);
   }finally{bitmap.close()}
  }
  Promise.all([frame(before),frame(after)]).then(([a,b])=>{
   if(signal.aborted)return;
   if(a.width!==b.width||a.height!==b.height)throw Error();
   setFrames([a,b])
  }).catch(()=>{if(!signal.aborted)setMessage('Matching previews unavailable. Check that both captures are current and the same size.')});
  return ()=>controller.abort()
 },[before,after,device]);
 useEffect(()=>{
  if(!frames.length||!canvas.current)return;
  const [a,b]=frames,el=canvas.current;el.width=b.width;el.height=b.height;
  const ctx=el.getContext('2d')!;
  if(view==='Changes'){
   const {overlay,count}=highlight(a.data,b.data,noise);
   const output=ctx.createImageData(b.width,b.height);
   output.data.set(overlay);ctx.putImageData(output,0,0);
   setMessage(count.toLocaleString()+' pixels highlighted · '+(count*100/(b.width*b.height)).toFixed(2)+'% of the frame')
  }else{ctx.putImageData(view==='Earlier'?a:b,0,0);setMessage(view+' · '+b.width+' × '+b.height)}
 },[frames,view,noise]);
 return <Box sx={{my:3}}>
 <Typography variant="h6">Visual changes</Typography>
 <Typography variant="body2" color="text.secondary">Orange marks changed pixels. Animation, dynamic content and JPEG compression can contribute. Review before reporting a regression.</Typography>
 {mobile&&<Box>{['desktop','mobile'].map(d=><Button key={d} variant={device===d?'contained':'text'} aria-pressed={device===d} onClick={()=>setDevice(d)}>{d}</Button>)}</Box>}
 <Box sx={{my:1}}>{['Earlier','Current','Changes'].map(v=><Button key={v} variant={view===v?'outlined':'text'} aria-pressed={view===v} onClick={()=>show(v)}>{v}</Button>)}</Box>
 {view==='Changes'&&<label>Ignore RGB differences up to {noise} / 255 <input type="range" min={0} max={128} value={noise} onChange={e=>filter(Number(e.target.value))}/></label>}
 <Typography role="status" sx={{my:1}}>{message}</Typography>
 <canvas ref={canvas} aria-label={device+' screenshot comparison'} style={{display:frames.length?'block':'none',width:'100%',maxWidth:device==='mobile'?390:1280,margin:'auto'}}/>
 </Box>
}
