import test from 'node:test';
import assert from 'node:assert/strict';
import {securityChecks} from './security.js';
import {runAI} from './ai.js';
import {csvReport,fixPrompt} from '../src/components/reportTools.ts';

test('passive audit reports observations without leaking cookie values',()=>{
 const headers=new Headers({'content-security-policy':"default-src 'self'; frame-ancestors 'none'",'strict-transport-security':'max-age=31536000','set-cookie':'session=SECRET; HttpOnly','access-control-allow-origin':'*'});
 const data=securityChecks(headers,'https://example.com/','<script src="http://example.org/test.js"></script>');
 const find=n=>data.find(r=>r.name===n);
 assert.equal(find('Clickjacking protection').status,'pass');
 assert.equal(find('Mixed content references').status,'review');
 assert.equal(find('CORS review').status,'review');
 assert.equal(find('Cookie Secure attribute').status,'review');
 assert(!JSON.stringify(data).includes('SECRET'));
});
test('AI requests target only fixed endpoints, do not follow redirects and redact echoed keys',async t=>{
 const original=global.fetch;t.after(()=>global.fetch=original);
 let count=0;
 global.fetch=async(url,init)=>{count++;assert.equal(url,'https://api.openai.com/v1/chat/completions');assert.equal(init.redirect,'error');assert.equal(init.headers.authorization,'Bearer test-secret');return Response.json({choices:[{message:{content:'Result test-secret'}}]});};
 await assert.rejects(runAI({provider:'https://127.0.0.1',key:'x',model:'x',prompt:'test'}),/Invalid provider/);
 assert.equal(count,0);
 assert.equal((await runAI({provider:'openai',key:'test-secret',model:'test-model',prompt:'test'})).output,'Result [redacted]');
 assert.equal(count,1);
});
test('CSV prevents spreadsheet formula execution and prompts label evidence',()=>{
 const scan={target_url:'https://example.com',status:'completed',pages_tested:1,checks_completed:1,limitations:['sample only'],issues:[],pages:[{url:'https://example.com',dom_summary:{quality:[{group:'Forms',name:'=1+1',status:'review',evidence:'test',recommendation:'review'}]}}]};
 assert.match(csvReport(scan),/"'=1\+1"/);
 assert.match(fixPrompt(scan,'QA plan'),/untrusted JSON/);
 assert.match(fixPrompt(scan,'QA plan'),/sample only/);
});
