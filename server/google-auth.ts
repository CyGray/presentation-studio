import {readFileSync,existsSync} from 'node:fs';
import {createPublicKey,verify} from 'node:crypto';
import {join} from 'node:path';
export type GoogleConfig={firebase:{projectId:string;apiKey:string;authDomain:string};ownerEmails:string[]};
export function loadGoogleConfig(data:string):GoogleConfig|null{
 const p=join(data,'google-auth.json');if(!existsSync(p))return null;
 const c=JSON.parse(readFileSync(p,'utf8')) as GoogleConfig;
 if(!c.firebase||!(/^[a-z0-9][a-z0-9-]{1,100}$/.test(c.firebase.projectId))||!(/^[A-Za-z0-9_-]{20,160}$/.test(c.firebase.apiKey))||c.firebase.authDomain!==c.firebase.projectId+'.firebaseapp.com'||!Array.isArray(c.ownerEmails)||!c.ownerEmails.length||c.ownerEmails.some(x=>typeof x!=='string'||!x.includes('@')||x!==x.toLowerCase().trim()))throw Error('Invalid Google authentication configuration');
 return c
}
type Claims={iss?:string;aud?:string;sub?:string;iat?:number;exp?:number;auth_time?:number;email?:string;email_verified?:boolean;firebase?:{sign_in_provider?:string}};
const now=()=>Math.floor(Date.now()/1000);
let certs:Record<string,string>={},expires=0,pending:Promise<void>|null=null;
async function refresh(){
 if(!pending)pending=(async()=>{const r=await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Identity verification unavailable');const v=await r.json();if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Identity verification unavailable');certs=v;const ttl=Number(/max-age=(\d+)/i.exec(r.headers.get('cache-control')||'')?.[1]||300);expires=Date.now()+Math.max(30,Math.min(ttl,86400))*1000})().finally(()=>{pending=null});
 await pending
}
export function validateClaims(c:Claims,config:GoogleConfig,t=now()){
 return c.iss==='https://securetoken.google.com/'+config.firebase.projectId&&c.aud===config.firebase.projectId&&typeof c.sub==='string'&&c.sub.length>0&&c.sub.length<=128&&typeof c.iat==='number'&&Number.isInteger(c.iat)&&c.iat<=t+30&&typeof c.exp==='number'&&Number.isInteger(c.exp)&&c.exp>t&&c.exp-c.iat<=3700&&typeof c.auth_time==='number'&&Number.isInteger(c.auth_time)&&c.auth_time<=t+30&&c.auth_time>=t-600&&c.auth_time<=c.iat+30&&c.email_verified===true&&c.firebase?.sign_in_provider==='google.com'&&typeof c.email==='string'&&config.ownerEmails.includes(c.email.toLowerCase().trim())
}
export async function verifyGoogleToken(token:unknown,config:GoogleConfig):Promise<boolean>{
 if(typeof token!=='string'||token.length>16000||!(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)))return false;
 try{
 const [h,p,sig]=token.split('.'),header=JSON.parse(Buffer.from(h,'base64url').toString('utf8')),claims=JSON.parse(Buffer.from(p,'base64url').toString('utf8')) as Claims;
 if(header.alg!=='RS256'||typeof header.kid!=='string'||!(/^[A-Za-z0-9_-]{1,128}$/.test(header.kid))||!validateClaims(claims,config))return false;
 if(Date.now()>=expires)await refresh();
 if(!Object.hasOwn(certs,header.kid))return false;
 const key=createPublicKey(certs[header.kid]);
 return verify('RSA-SHA256',Buffer.from(h+'.'+p),key,Buffer.from(sig,'base64url'));
 }catch{return false}
}
