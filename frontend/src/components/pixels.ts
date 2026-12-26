// Return a new overlay so the two decoded frames can be reused at different thresholds.
export function highlight(a:Uint8ClampedArray,b:Uint8ClampedArray,threshold:number){
 if(!a.length||a.length!==b.length||a.length%4)throw Error('Incompatible previews');
 const overlay=new Uint8ClampedArray(b.length);
 let count=0;
 for(let i=0;i<b.length;i+=4){
  const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
  if(delta>threshold){
   count++;overlay[i]=245;overlay[i+1]=58;overlay[i+2]=20;
  }else{
   const gray=150+(b[i]+b[i+1]+b[i+2])*.12;
   overlay[i]=overlay[i+1]=overlay[i+2]=gray;
  }
  overlay[i+3]=255;
 }
 return {overlay,count};
}
