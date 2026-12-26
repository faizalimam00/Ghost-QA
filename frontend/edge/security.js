// Passive checks use only the response that the authorized HTML scan already fetched.
// A missing control is an observation, not proof of exploitability.
export function securityChecks(headers, url, html) {
 const rows=[];
 const add=(name,pass,evidence,recommendation,priority='Medium',documentation='https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers')=>{
  rows.push({group:'Security',name,status:pass==null?'unchecked':pass?'pass':'review',priority:pass===false?priority:'Info',evidence,recommendation,confidence:'confirmed observation',documentation});
 };
 const csp=headers.get('content-security-policy')||'';
 const xfo=(headers.get('x-frame-options')||'').trim().toLowerCase();
 const frame=csp.split(';').some(x=>/^\s*frame-ancestors\s+(?:'none'|'self')(?:\s|$)/i.test(x));
 add('Content Security Policy',!!csp,csp?'Enforced CSP header present':'No enforced CSP header observed','Design and test an appropriate CSP; report-only is not enforcement.');
 add('Clickjacking protection',frame||['deny','sameorigin'].includes(xfo),frame||['deny','sameorigin'].includes(xfo)?'Restrictive framing directive observed':'No recognized restrictive framing directive','Set appropriate frame-ancestors or X-Frame-Options.');
 add('Strict Transport Security',/\bmax-age\s*=\s*[1-9]\d*/i.test(headers.get('strict-transport-security')||''),'HSTS '+(headers.has('strict-transport-security')?'header present':'header absent'),'After confirming HTTPS coverage, configure HSTS.');
 add('MIME sniffing protection',(headers.get('x-content-type-options')||'').trim().toLowerCase()==='nosniff','X-Content-Type-Options '+(headers.has('x-content-type-options')?'present':'absent'),'Set X-Content-Type-Options: nosniff.','Low');
 add('Referrer policy',headers.has('referrer-policy'),'Referrer-Policy '+(headers.has('referrer-policy')?'present':'absent'),'Review the intended referrer policy; modern browsers have defaults.','Low');
 const cors=(headers.get('access-control-allow-origin')||'').trim();
 add('CORS review',cors==='*'?false:null,cors==='*'?'Wildcard origin response header observed':'Cross-origin behavior not tested','Review whether public cross-origin reads are intentional. This does not prove a CORS vulnerability.','Low');
 const mixed=(html.match(/<(?:script|iframe|img|link|audio|video|source)\b[^>]*(?:src|href)\s*=\s*["']http:\/\//gi)||[]).length;
 add('Mixed content references',mixed===0,mixed+' explicit HTTP resource references in source HTML','Use HTTPS for resources and verify actual browser requests.');
 const cookieList=typeof headers.getSetCookie==='function'?headers.getSetCookie():typeof headers.getAll==='function'?headers.getAll('Set-Cookie'):[];
 const insecure=cookieList.filter(c=>!/(?:^|;)\s*secure(?:;|$)/i.test(c)).length;
 add('Cookie Secure attribute',cookieList.length?insecure===0:null,cookieList.length?insecure+' of '+cookieList.length+' observed cookies lack Secure':'No individually readable Set-Cookie headers','Review cookies used for sensitive sessions; use Secure, HttpOnly and appropriate SameSite attributes.');
 add('HTTPS transport',new URL(url).protocol==='https:','Final response used HTTPS','Serve all public pages securely; certificate and TLS configuration were not separately graded.');
 return rows;
}
