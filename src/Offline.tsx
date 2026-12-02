import {useEffect,useState} from 'react';
import {IconCheck,IconAlert,IconDownload,IconExternal} from './ui/Icons.tsx';
type Pack={revision:string;files:number;bytes:number;created:number};
export function OfflinePanel({revision,owner=false,teamOnly=false}:{revision:string;owner?:boolean;teamOnly?:boolean}){
 const [pack,setPack]=useState<Pack|null>(null),[message,setMessage]=useState(''),[progress,setProgress]=useState(''),[busy,setBusy]=useState(false),[supported,setSupported]=useState(()=>'serviceWorker' in navigator&&window.isSecureContext);
 async function worker(){if(!('serviceWorker' in navigator)||!window.isSecureContext)throw Error('Offline caching requires HTTPS or localhost');await navigator.serviceWorker.register('/sw.js',{scope:'/'});return (await navigator.serviceWorker.ready).active!}
 async function send(type:'STATUS'|'PREPARE'){const w=await worker();return new Promise<Pack|null>((resolve,reject)=>{const channel=new MessageChannel();const timeout=window.setTimeout(()=>{channel.port1.close();reject(Error('Offline preparation timed out'))},180000);channel.port1.onmessage=e=>{const d=e.data;if(d.progress){setProgress(d.progress+'/'+d.total+' files');return}clearTimeout(timeout);channel.port1.close();d.ok?resolve(d.pack):reject(Error(d.error))};w.postMessage({type},[channel.port2])})}
 useEffect(()=>{if(teamOnly)return;if('serviceWorker' in navigator&&window.isSecureContext){setSupported(true);send('STATUS').then(setPack).catch(()=>{})}},[]);
 const ready=pack?.revision===revision;
 const status=teamOnly?{tone:'muted',label:'Team access required'}:ready?{tone:'ok',label:'Saved on this browser'}:!supported?{tone:'muted',label:'Requires HTTPS or localhost'}:pack?{tone:'warn',label:'Older release cached'}:{tone:'idle',label:'Not prepared'};
 return <section className="panel offline-panel" aria-labelledby="offline-title">
  <div className="offline-summary">
   <div className="offline-heading"><h2 id="offline-title">Offline playback</h2><span className={'status-badge '+status.tone}>{status.tone==='ok'?<IconCheck size={13}/>:status.tone==='warn'?<IconAlert size={13}/>:null}{status.label}</span></div>
   <p className="muted">{teamOnly?'This team release is not stored in the public browser offline cache. Download the authorized PDF for emergency use.':ready?'This release is saved on this browser. You can reopen standalone mode without internet.':'Save the current public slides, fonts and media for offline use on this browser.'} Private scripts are never cached.</p>
   {pack&&!ready&&<p className="muted">An earlier version is cached; refresh the offline copy before presenting.</p>}
   {message&&<p className="offline-message" role="status">{message}</p>}
   {busy&&<p className="offline-message" role="status">Preparing… {progress}</p>}
  </div>
  <div className="offline-actions">
   <div className="action-group">
    <button className="primary" disabled={teamOnly||!supported||busy} onClick={async()=>{setBusy(true);setMessage('');try{setPack(await send('PREPARE'));setMessage('Offline release saved. Test with internet disconnected.')}catch(e){setMessage(String(e))}finally{setBusy(false)}}}>{teamOnly?'Browser cache disabled':ready?'Refresh offline copy':'Prepare offline playback'}</button>
    <a className="button" href="/offline">Open standalone <IconExternal size={14}/></a>
   </div>
   <div className="action-group" role="group" aria-label="Export">
    <a className="button ghost" href="/export" target="_blank" rel="noreferrer">Print / save PDF <IconExternal size={14}/></a>
    <a className="button ghost" href="/api/emergency.pdf">Emergency PDF <IconDownload size={14}/></a>
    {owner&&<><button className="ghost" disabled={busy} onClick={async()=>{setBusy(true);setProgress('Generating PDF');setMessage('');try{const r=await fetch('/api/authoring/export-pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision})});if(!r.ok)throw Error((await r.json()).error||'Export failed');setMessage('Emergency PDF is ready for the current deck.')}catch(e){setMessage(String(e))}finally{setBusy(false)}}}>Generate current PDF</button><a className="button ghost" href="/api/offline-windows.zip">Private Windows host kit <IconDownload size={14}/></a></>}
   </div>
  </div>
 </section>
}
