import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRobots} from '../src/utils/robots.ts';
import {buildPrivacy,initialPrivacy,privacyFields} from '../src/utils/privacy.ts';
import {releaseGate} from './releaseGate.js';
import {sitemapLocations} from './audit.js';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync} from 'node:fs';
test('robots: valid query rules, intentional root block, injection and multiple sitemaps',()=>{
 assert.equal(buildRobots('','','').file,'User-agent: *\nDisallow:\n');
 assert.match(buildRobots('/search?*\n/search?*','/search?public=1','https://example.com/a.xml\nhttps://example.com/b.xml').file,/Allow: \/search\?public=1\nDisallow: \/search\?\*\n\nSitemap: /);
 assert.equal(buildRobots('/','','').file,'');
 assert.match(buildRobots('/','','',true).file,/Disallow: \//);
 assert.equal(buildRobots('/bad # comment','','').file,'');
 assert.equal(buildRobots('','','javascript:alert(1)').file,'');
});
test('policy requires answers, rejects invalid URL, uses only supplied practices',()=>{
 assert.equal(buildPrivacy(initialPrivacy).text,'');
 const a=Object.fromEntries(privacyFields.map(f=>[f.key,'None']));
 a.url='https://example.com';a.operator='Example Co';a.collection='Contact email';a.sharing='Hosting vendor only';
 const draft=buildPrivacy(a);
 assert.equal(draft.missing.length,0);assert.match(draft.text,/Contact email/);assert.match(draft.text,/Hosting vendor only/);
 assert.doesNotMatch(draft.text,/Google Analytics|GDPR compliant/);
 assert.equal(buildPrivacy({...a,url:'javascript:alert(1)'}).text,'');
});
test('release gate distinguishes regression, fix and unknown coverage',()=>{
 const scan=status=>({status:'completed',mode:'deep',pages_discovered:1,pages_tested:1,pages:[{url:'https://example.com/',dom_summary:{quality:[{group:'Links',name:'Destination',priority:'High',status}]}}]});
 assert.equal(releaseGate(scan('review'),scan('pass')).status,'fail');
 assert.equal(releaseGate(scan('pass'),scan('review')).fixed.length,1);
 assert.equal(releaseGate({...scan('pass'),pages_discovered:2},scan('pass')).status,'inconclusive');
 assert.equal(releaseGate(scan('unchecked'),scan('pass')).status,'inconclusive');
 assert.equal(releaseGate(scan('pass'),scan('pass')).status,'pass');
});
test('crawl follows nested links, sitemap indexes, records redirect and duplicate metadata',async t=>{
 const modules=['audit.js','quality.js'].map(file=>({type:'ESModule',path:file,contents:readFileSync(new URL(file,import.meta.url),'utf8')}));
 const html=body=>new Response('<html lang="en"><head><title>Shared title</title></head><body>'+body+'</body></html>',{headers:{'content-type':'text/html'}});
 const xml=body=>new Response(body,{headers:{'content-type':'application/xml'}});
 const seen=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2025-09-01',modules:[{type:'ESModule',path:'run.js',contents:"import {auditSite} from './audit.js'; export default {async fetch(){return Response.json(await auditSite('https://example.com/',20))}}"},...modules],outboundService:async request=>{
  const u=new URL(request.url);if(u.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:[{type:1,data:'93.184.216.34'}]});seen.push(u.pathname);
  if(u.pathname==='/')return html('<a href="/one">One</a><a href="/admin">Private</a>');
  if(u.pathname==='/one')return html('<a href="/two">Two</a><a href="/redirect">Redirect</a>');
  if(u.pathname==='/redirect')return Response.redirect('https://example.com/two',301);
  if(u.pathname==='/sitemap.xml')return xml('<sitemapindex><sitemap><loc>https://example.com/nested.xml</loc></sitemap></sitemapindex>');
  if(u.pathname==='/nested.xml')return xml('<urlset><url><loc>https://example.com/orphan</loc></url></urlset>');
  if(u.pathname==='/robots.txt')return new Response('User-agent: *\nDisallow:');
  if(u.pathname==='/llms.txt')return new Response('Not found',{status:404});
  return html('<h1>Content</h1>');
 }}));t.after(()=>mf.dispose());
 const result=await (await mf.dispatchFetch('http://localhost/')).json();
 assert.deepEqual(new Set(result.pages.map(p=>new URL(p.url).pathname)),new Set(['/','/one','/two','/orphan']));
 assert(!seen.includes('/admin'));
 assert(result.pages[0].dom_summary.quality.some(c=>c.name==='Duplicate title'));
 const one=result.pages.find(p=>p.url.endsWith('/one'));
 assert(one.dom_summary.quality.some(c=>c.name.endsWith('/redirect')&&c.status==='review'));
 assert.equal(result.discovered,5);
});
