// Public DNS metadata via existing Cloudflare DNS API; never probe ports or mutate targets.
export async function domainProfile(host,fetcher=fetch){
 const types=['A','AAAA','CNAME','MX','NS','CAA'];
 return await Promise.all(types.map(async type=>{
  try{
   const response=await fetcher('https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(host)+'&type='+type,{headers:{accept:'application/dns-json'},signal:AbortSignal.timeout(3000)});
   if(!response.ok)return {type,status:'unavailable',records:[]};
   const data=await response.json();
   if(data.Status!==0)return {type,status:'unavailable',records:[]};
   const codes={A:1,AAAA:28,CNAME:5,MX:15,NS:2,CAA:257};
   const records=(data.Answer||[]).filter(r=>r.type===codes[type]).slice(0,12).map(r=>String(r.data).slice(0,300));
   return {type,status:records.length?'observed':'no answer',records};
  }catch{return {type,status:'unavailable',records:[]};}
 }));
}
export function passiveSecurity(headers,html){
 const get=name=>(headers.get(name)||'').slice(0,240);
 const technology=[];
 for(const name of ['server','x-powered-by','x-generator','cf-cache-status','x-vercel-cache'])if(get(name))technology.push({source:name,value:get(name)});
 for(const [name,re] of [['Next.js',/__NEXT_DATA__|\/_next\/static\//],['Nuxt',/__NUXT__|\/_nuxt\//],['WordPress',/\/wp-content\//],['Vite',/\/assets\/index-[a-z0-9_-]+\.js/i]])if(re.test(html))technology.push({source:'HTML signature (heuristic)',value:name});
 const databaseError=/SQLSTATE\[[A-Z0-9]{5}\]|You have an error in your SQL syntax|Microsoft OLE DB Provider for SQL Server|org\.postgresql\.util\.PSQLException/i.test(html);
 return {technology,databaseError};
}
