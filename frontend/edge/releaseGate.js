// A conservative source-audit release gate. Missing evidence must never pass.
export function releaseGate(current,baseline){
 const findings=s=>new Map((s.pages||[]).flatMap(p=>[...(p.dom_summary?.seo?.checks||[]).map(c=>({...c,group:'SEO',priority:'Medium'})),...(p.dom_summary?.quality||[])].map(c=>[JSON.stringify([p.url,c.group,c.name]),{url:p.url,...c}])));
 const now=findings(current),before=findings(baseline),newFindings=[],fixed=[],unverified=[];
 for(const [key,c] of now){
   const old=before.get(key);
   if(c.status==='review'&&old?.status!=='review')newFindings.push(c);
   if(c.status==='pass'&&old?.status==='review')fixed.push(c);
 }
 for(const [key,b] of before)if(b.status!=='unchecked'&&(!now.has(key)||now.get(key).status==='unchecked'))unverified.push({url:b.url,group:b.group,name:b.name});
 const newlyUnverified=[...now.values()].filter(c=>c.status==='unchecked');
 const complete=s=>s.status==='completed'&&s.mode==='deep'&&s.pages_tested>=s.pages_discovered&&s.pages_tested>0;
 const blocking=newFindings.filter(c=>c.priority==='High');
 const comparable=complete(current)&&complete(baseline)&&!unverified.length&&!newlyUnverified.length;
 return {status:blocking.length?'fail':!comparable?'inconclusive':newFindings.length?'review':'pass',scope:'Source HTML checks only; browser interactions, backend correctness and security are not certified.',new_findings:newFindings,fixed,unverified,unchecked:newlyUnverified.length,coverage:{current:{tested:current.pages_tested,discovered:current.pages_discovered},baseline:{tested:baseline.pages_tested,discovered:baseline.pages_discovered}}};
}
