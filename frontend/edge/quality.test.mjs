import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryCheck} from './quality.js';
import {highlight} from '../src/components/pixels.ts';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync} from 'node:fs';

test('diff threshold, changed pixel count, unchanged originals and dimension rejection',()=>{
 const a=new Uint8ClampedArray([0,0,0,255,0,0,0,255]),b=new Uint8ClampedArray([36,0,0,255,0,37,0,255]);
 const diff=highlight(a,b,36);
 assert.equal(diff.count,1);assert.equal(diff.overlay[4],245);
 assert.equal(b[4],0);assert.equal(highlight(a,b,37).count,0);
 assert.throws(()=>highlight(a,b.slice(0,4),36));
});
test('discovery checks separate file presence and recognizable structure',()=>{
 for(const [file,body,expected] of [
  ['robots.txt','# User-agent: *\nAllow: /','review'],['robots.txt','User-agent: *\nDisallow:','pass'],
  ['sitemap.xml','<html>not a sitemap</html>','review'],['sitemap.xml','<urlset><url><loc>https://example.com/</loc></url>','review'],
  ['sitemap.xml','<?xml version="1.0"?><sitemapindex><sitemap><loc>https://example.com/a.xml</loc></sitemap></sitemapindex>','pass']
 ])assert.equal(discoveryCheck('/'+file,body).status,expected)
});
test('workerd parses source, checks attempted links, respects exclusions and preserves partial results',async t=>{
 const modules=['audit.js','quality.js','domain.js','security.js'].map(file=>({type:'ESModule',path:file,contents:readFileSync(new URL(file,import.meta.url),'utf8')}));
 const seen=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2025-09-01',modules:[
  {type:'ESModule',path:'run.js',contents:"import {auditSite} from './audit.js';export default {async fetch(){return Response.json(await auditSite('https://example.com/',5,['/skip']))}}"},...modules],
  outboundService:async request=>{
   const u=new URL(request.url);
   if(u.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:[{type:1,data:'93.184.216.34'}]});
   seen.push(u.pathname);
   if(u.pathname==='/lost')return new Response('Gone',{status:404});
   if(u.pathname==='/offsite')return Response.redirect('https://example.org/');
   if(u.pathname==='/robots.txt')return new Response('User-agent: *\nAllow: /');
   if(u.pathname==='/sitemap.xml')return new Response('<html></html>',{headers:{'content-type':'application/xml'}});
   if(u.pathname==='/llms.txt')return new Response('x'.repeat(140000));
   return new Response('<html lang="en"><head><script src="/bundle.js"></script></head><body><!-- TODO review .env before release --><h1>A</h1><h3>B</h3><label>Name<input></label><input id="city"><label for="city">City</label><input><div id="a"></div><div id="a"></div><iframe></iframe><a href="/skip">Excluded</a><a href="/lost">Gone</a><a href="/offsite">Moved</a><a href="/ok">OK</a></body></html>',{headers:{'content-type':'text/html'}})
  }}));
 t.after(()=>mf.dispose());
 const response=await mf.dispatchFetch('http://localhost/');
 assert.equal(response.status,200);
 const audit=await response.json(),rows=audit.pages[0].dom_summary.quality;
 const item=name=>rows.find(c=>c.name===name);
 assert.equal(item('Public maintenance comments').status,'review');assert.equal(item('Environment file references in comments').status,'review');assert(!JSON.stringify(audit).includes('TODO review'));
 assert.equal(audit.pages.length,2);assert(!seen.includes('/skip'));
 assert.equal(item('https://example.com/lost').priority,'High');
 assert.equal(item('https://example.com/offsite').status,'unchecked');
 assert.equal(item('https://example.com/ok').status,'pass');
 assert.match(item('Field labels').evidence,/^1 of 3/);
 for(const name of ['Head scripts','Unique IDs','Heading order','Frame titles','/sitemap.xml'])assert.equal(item(name).status,'review');
 assert.equal(item('/robots.txt').status,'pass');assert.equal(item('/llms.txt').status,'unchecked');
});
