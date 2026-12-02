import {useEffect,useState} from 'react';
import './install-prompt.css';

type InstallEvent=Event&{prompt:()=>Promise<unknown>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
const dismissKey='studio-install-dismissed-until-v1';
const week=7*24*60*60*1000;
function platform(){
 const ua=navigator.userAgent;
 if(/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1))return 'ios';
 if(/Android/i.test(ua))return 'android';
 return null;
}
function standalone(){return matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true}
function postponed(){try{return Number(localStorage.getItem(dismissKey)||0)>Date.now()}catch{return false}}
function remember(){try{localStorage.setItem(dismissKey,String(Date.now()+week))}catch{/* Private browsing can disable storage. */}}

export function InstallPrompt({enabled}:{enabled:boolean}){
 const [device]=useState(platform);
 const [hidden,setHidden]=useState(()=>standalone()||postponed());
 const [native,setNative]=useState<InstallEvent|null>(null);
 const [expanded,setExpanded]=useState(false);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!enabled||!device||!window.isSecureContext)return;
  const capture=(event:Event)=>{event.preventDefault();setNative(event as InstallEvent)};
  const installed=()=>{remember();setHidden(true);setNative(null)};
  const mode=matchMedia('(display-mode: standalone)');
  const changed=()=>{if(standalone())setHidden(true)};
  window.addEventListener('beforeinstallprompt',capture);
  window.addEventListener('appinstalled',installed);
  mode.addEventListener('change',changed);
  return()=>{window.removeEventListener('beforeinstallprompt',capture);window.removeEventListener('appinstalled',installed);mode.removeEventListener('change',changed)};
 },[enabled,device]);
 const dismiss=()=>{remember();setHidden(true)};
 const install=async()=>{
  if(!native){setExpanded(v=>!v);return}
  setBusy(true);
  try{
   await native.prompt();
   await native.userChoice;
   dismiss();
  }catch{setExpanded(true)}
  finally{setNative(null);setBusy(false)}
 };
 if(!enabled||!device||hidden||!window.isSecureContext)return null;
 return <aside className="install-prompt" aria-label="Install Presentation Studio">
  <div className="install-prompt-row">
   <img src="/assets/studio-install-192.png" alt="" width={36} height={36}/>
   <div className="install-prompt-copy"><strong>Install Presentation Studio</strong><span>Open the remote from your home screen.</span></div>
   <button className="primary install-prompt-action" onClick={install} disabled={busy} aria-expanded={native?undefined:expanded}>{busy?'Opening…':native?'Install':'How to'}</button>
   <button className="ghost install-prompt-dismiss" onClick={dismiss} aria-label="Dismiss install prompt" title="Not now">×</button>
  </div>
  {expanded&&<div className="install-prompt-help">{device==='ios'?<p>Open this site in Safari, tap <b>Share</b>, choose <b>Add to Home Screen</b>, then tap <b>Add</b>. If offered, enable <b>Open as Web App</b>.</p>:<p>Open this site in Chrome, tap the browser’s <b>⋮ menu</b>, then choose <b>Install app</b> or <b>Add to Home screen</b>. If you are in a messaging app’s browser, open the link in Chrome first.</p>}<p>Internet access and sign-in or pairing are still required for the live presentation.</p></div>}
 </aside>;
}
