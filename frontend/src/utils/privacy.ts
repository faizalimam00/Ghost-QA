export const privacyFields=[
 {key:'operator',label:'Website operator / legal entity',hint:'Who controls the website and its data?'},
 {key:'url',label:'Website URL',hint:'Full public website address.'},
 {key:'contact',label:'Privacy contact',hint:'Email or other method for privacy requests.'},
 {key:'date',label:'Effective date',hint:'Date the policy takes effect.'},
 {key:'collection',label:'Personal information collected',hint:'Account details, contact forms, IP addresses, payments, user content, or none. Include data collected automatically.'},
 {key:'sources',label:'How information is collected',hint:'Directly from users, cookies, forms, integrations or other sources.'},
 {key:'purposes',label:'Processing purposes and basis',hint:'Describe each use, and any applicable consent or other basis. State what is optional or required.'},
 {key:'cookies',label:'Cookies and tracking',hint:'List technologies, providers, purposes, duration and opt-out controls, or state none.'},
 {key:'sharing',label:'Third-party recipients and disclosure',hint:'Hosting, analytics, payments, AI providers, vendors, legal disclosures and purposes, or none.'},
 {key:'transfers',label:'Data storage and international transfers',hint:'Locations and transfer arrangements; describe safeguards if applicable.'},
 {key:'retention',label:'Retention and deletion',hint:'Retention periods or criteria for each category, including backups.'},
 {key:'security',label:'Data security practices',hint:'Actual safeguards; avoid promises of absolute security.'},
 {key:'rights',label:'User choices and privacy requests',hint:'Access, correction, deletion, objections, consent withdrawal or other applicable rights and request process.'},
 {key:'children',label:'Children and age restrictions',hint:'Intended audience and actual practices for children’s information.'},
 {key:'updates',label:'Policy updates and notifications',hint:'How users will learn about material changes.'}
] as const;
export type PrivacyKey=typeof privacyFields[number]['key'];
export type PrivacyAnswers=Record<PrivacyKey,string>;
export const initialPrivacy=Object.fromEntries(privacyFields.map(f=>[f.key,''])) as PrivacyAnswers;
export function buildPrivacy(a:PrivacyAnswers){
 const missing:string[]=privacyFields.filter(f=>!a[f.key]?.trim()).map(f=>f.label);
 let validUrl=false;try{const u=new URL(a.url);validUrl=['https:','http:'].includes(u.protocol)&&!u.username&&!u.password}catch{}
 if(!validUrl&&!missing.includes('Website URL'))missing.push('Valid website URL');
 if(missing.length)return {missing,text:''};
 const sections=privacyFields.slice(4).map(f=>f.label+'\n\n'+a[f.key].trim());
 return {missing:[],text:['Privacy Policy','Effective date: '+a.date.trim(),a.operator.trim()+' operates '+a.url.trim()+'. This policy describes the information practices for this website.',...sections,'Contact\n\nFor privacy questions or requests, contact '+a.contact.trim()+'.'].join('\n\n')+'\n'};
}
