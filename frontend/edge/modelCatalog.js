// Only provider-owned endpoints. No arbitrary URL, redirects, stored credentials or inference.
const endpoints=Object.freeze({
 openai:'https://api.openai.com/v1/models',
 openrouter:'https://openrouter.ai/api/v1/models/user',
 groq:'https://api.groq.com/openai/v1/models',
 deepseek:'https://api.deepseek.com/models',
 gemini:'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000'
});
const error=(message,status=502)=>Object.assign(new Error(message),{status});
const validId=id=>typeof id==='string'&&/^[-A-Za-z0-9_.:/]{1,128}$/.test(id);
const clearlyNonChat=id=>/(?:^|[-_/:])(embedding|embeddings|whisper|tts|moderation|realtime|transcribe|transcription|rerank|dall-e|imagen|veo|sora)(?:$|[-_/:])/i.test(id)||/^gpt-image/i.test(id);
export async function listProviderModels({provider,key},fetcher=fetch){
 if(typeof provider!=='string'||!Object.hasOwn(endpoints,provider)||typeof key!=='string'||key.length<8||key.length>512||/[^\x21-\x7e]/.test(key))throw error('Choose a supported provider and enter a valid API key.',400);
 const headers={Accept:'application/json',...(provider==='gemini'?{'x-goog-api-key':key}:{Authorization:'Bearer '+key})};
 let response;
 try{response=await fetcher(endpoints[provider],{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(12000)});}catch{throw error('Could not reach the provider model catalog. Try again.');}
 if(!response.ok){await response.body?.cancel().catch(()=>{});const status=response.status;throw error(status===401||status===403?'Provider denied access to the model catalog. Check your key and permissions.':status===429?'Provider rate limited the request. Try again later.':'Provider model catalog returned HTTP '+status+'. Try manual model entry.',status===429?429:502);}
 let data;
 const reader=response.body?.getReader();
 if(!reader)throw error('The provider returned an empty model response.');
 try{
  const decode=new TextDecoder();let raw='',size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4*1024*1024)throw Error('catalog too large');raw+=decode.decode(value,{stream:true});}
  raw+=decode.decode();data=JSON.parse(raw);
 }catch{throw error('The provider returned an invalid or oversized model catalog. Use manual entry.');}
 finally{await reader.cancel().catch(()=>{});}
 const records=provider==='gemini'?data?.models:data?.data;
 if(!Array.isArray(records))throw error('The provider returned an unexpected model catalog. Use manual entry.');
 const models=new Map();
 for(const row of records){
  if(!row||typeof row!=='object')continue;
  const id=provider==='gemini'&&typeof row.name==='string'?row.name.replace(/^models\//,''):row.id;
  if(!validId(id)||id.includes(key)||clearlyNonChat(id)||row.active===false)continue;
  if(provider==='gemini'&&(!Array.isArray(row.supportedGenerationMethods)||!row.supportedGenerationMethods.includes('generateContent')))continue;
  const outputs=row.architecture?.output_modalities;
  if(Array.isArray(outputs)&&!outputs.includes('text'))continue;
  const label=provider==='gemini'?row.displayName:row.name;
  const name=typeof label==='string'&&!label.includes(key)?label.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,120):'';
  if(!models.has(id))models.set(id,{id,name:name||id});
 }
 const ordered=[...models.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return {models:ordered.slice(0,1000),truncated:ordered.length>1000||!!data?.nextPageToken||data?.has_more===true};
}
