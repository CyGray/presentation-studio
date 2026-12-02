import {useState,useEffect} from 'react';
type FirebaseConfig={projectId:string;apiKey:string;authDomain:string};
declare global{interface Window{firebase?:any}}
let loaded:Promise<void>|null=null;
function script(src:string){return new Promise<void>((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=()=>resolve();s.onerror=()=>reject(Error('Google sign-in library failed to load'));document.head.appendChild(s)})}
function sdk(){if(!loaded)loaded=script('/vendor/firebase-app-compat.js').then(()=>script('/vendor/firebase-auth-compat.js')).catch(e=>{loaded=null;throw e});return loaded}
export function GoogleLogin({onLogin}:{onLogin:()=>void}){
 const [config,setConfig]=useState<FirebaseConfig|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let alive=true;fetch('/api/auth/config',{cache:'no-store'}).then(r=>r.json()).then(async d=>{if(d.google&&alive){setConfig(d.google);await sdk();if(!alive)return;const fb=window.firebase;if(!fb.apps.some((a:any)=>a.name==='slides'))fb.initializeApp(d.google,'slides');const auth=fb.app('slides').auth();await auth.setPersistence(fb.auth.Auth.Persistence.NONE);setReady(true)}}).catch(()=>{if(alive)setError('Google sign-in is unavailable. Use the host login or a pairing invitation.')});return()=>{alive=false}},[]);
 if(!config)return error?<p className="muted">{error}</p>:null;
 return <div className="google-login"><button className="google-button" disabled={!ready||busy} onClick={async()=>{
 setBusy(true);setError('');const fb=window.firebase,auth=fb.app('slides').auth();
 try{
 const provider=new fb.auth.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
 const user=(await auth.signInWithPopup(provider)).user;const token=await user.getIdToken(true);
 const r=await fetch('/api/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
 if(!r.ok)throw Error((await r.json()).error||'Sign-in denied');await auth.signOut();onLogin()
 }catch(e:any){await auth.signOut().catch(()=>{});setError(e?.code==='auth/unauthorized-domain'?'Google has not authorized this hostname yet. Ask the Firebase project administrator to add this domain.':e?.code==='auth/popup-blocked'?'Allow pop-ups for this site and try again.':e?.code==='auth/popup-closed-by-user'?'Google sign-in cancelled.':e?.message||'Google sign-in failed.')}finally{setBusy(false)}
 }}><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.9 6.1-15z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 1.8-6.9 1.8-5.3 0-9.8-3.6-11.4-8.5H5.8v5.3A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7v-5.3H5.8a20 20 0 0 0 0 17.6z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.8 15.2l6.8 5.3C14.2 15.6 18.7 12 24 12z"/></svg>{busy?'Signing in…':'Continue with Google'}</button>{error&&<p className="error" role="alert">{error}</p>}<small>Approved owner account only. Team members join by invitation.</small></div>
}
