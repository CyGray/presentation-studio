import {useEffect,useRef,useState} from 'react';
import type {PublicDeck,State} from '../shared/types.ts';
import {IconPrev,IconNext,IconDownload} from './ui/Icons.tsx';
import {splitNote,SpeakerLabel} from './SpeakerNotes.tsx';
import './script-reader.css';

const number=(n:number)=>String(n).padStart(2,'0');
function paragraphs(text:string){return text.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean)}
export function ScriptReader({deck,state,connected}:{deck:PublicDeck;state:State;connected:boolean}){
 const main=deck.slides.filter(s=>!s.appendix),backup=deck.slides.filter(s=>s.appendix);
 const [notes,setNotes]=useState<Record<string,string>|null>(null),[error,setError]=useState(''),[denied,setDenied]=useState(false);
 const [follow,setFollow]=useState(true),[chosen,setChosen]=useState(state.slideId),[size,setSize]=useState(23),[retry,setRetry]=useState(0);
 const article=useRef<HTMLElement>(null);
 const id=follow?state.slideId:chosen;
 const selected=deck.slides.find(s=>s.id===id)||main[0];
 const index=deck.slides.indexOf(selected),liveIndex=deck.slides.findIndex(s=>s.id===state.slideId);
 const sequence=selected.appendix?backup:main,position=sequence.findIndex(s=>s.id===selected.id);
 const text=splitNote(notes?.[selected.id]).body;
 const choose=(id:string)=>{setChosen(id);setFollow(false)};
 useEffect(()=>{let alive=true;void (async()=>{
  try{
   const r=await fetch('/api/notes',{cache:'no-store'});
   if(r.status===403){if(alive){setNotes(null);setDenied(true);setError('Presenter access is required. Sign in again to continue.')}return}
   if(!r.ok)throw Error('Unable to load speaker notes.');
   const data=await r.json() as Record<string,string>;
   if(alive){setNotes(data);setDenied(false);setError('')}
  }catch{if(alive)setError('Connection unavailable. Reconnect to refresh the script.')}
 })();return()=>{alive=false}},[deck.revision,connected,retry]);
 useEffect(()=>{window.scrollTo({top:0,behavior:'instant'});article.current?.scrollTo({top:0,behavior:'instant'})},[selected.id]);
 const minutes=Math.ceil(main.reduce((sum,s)=>sum+splitNote(notes?.[s.id]).body.replace(/\[Cue:[^\]]*\]/g,'').trim().split(/\s+/).filter(Boolean).length,0)/130);
 const download=()=>{
  if(!notes||denied)return;
  const all=['PRESENTATION STUDIO','Private speaker script - '+deck.title,'Main presentation: '+main.length+' slides; appendix: '+backup.length,'Release '+deck.revision,'Reading cues in brackets are not spoken.','',...deck.slides.flatMap((s,i)=>[number(i+1)+' | '+s.section+(s.appendix?' (backup)':''),s.title,'',notes[s.id]||'No script available.','',''])].join('\n');
  const url=URL.createObjectURL(new Blob([all],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='presentation-speaker-script.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 };
 return <main className="script-reader" aria-labelledby="reader-title">
  <header className="reader-header">
   <div className="reader-brand"><a href="/studio" className="reader-home" aria-label="Back to Studio"><IconPrev size={18}/><img src="/assets/studio-icon.svg" alt=""/></a><div><h1 id="reader-title">Speaker script</h1><span>Presentation Studio</span></div><button className="reader-download ghost" onClick={download} disabled={!notes||denied} aria-label="Download full script"><IconDownload size={20}/><span>Save</span></button></div>
   <div className="reader-status"><span className={'reader-live '+(connected?'is-live':'')}><i/>{connected?'Live slide '+(liveIndex+1):'Disconnected'}</span><button aria-pressed={follow} className={'reader-follow '+(follow?'primary':'')} onClick={()=>{setChosen(selected.id);setFollow(!follow)}}>{follow?'Following live':'Follow live'}</button></div>
  </header>
  <div className="reader-content">
   <div className="reader-tools"><label className="reader-jump"><span>Jump to slide</span><select aria-label="Jump to slide" value={selected.id} onChange={e=>choose(e.target.value)}>{[...new Set(main.map(s=>s.section))].map(section=><optgroup key={section} label={section}>{main.filter(s=>s.section===section).map(s=><option key={s.id} value={s.id}>{number(deck.slides.indexOf(s)+1)} · {s.title}</option>)}</optgroup>)}{backup.length>0&&<optgroup label="Appendix / Q&A">{backup.map(s=><option key={s.id} value={s.id}>{number(deck.slides.indexOf(s)+1)} · {s.title}</option>)}</optgroup>}</select></label>
    <div className="reader-size" role="group" aria-label="Reading text size"><button disabled={size<=18} onClick={()=>setSize(v=>Math.max(18,v-2))} aria-label="Decrease text size">A−</button><button disabled={size>=33} onClick={()=>setSize(v=>Math.min(33,v+2))} aria-label="Increase text size">A+</button></div>
   </div>
   {error&&<div className="reader-alert" role="status">{error} {!denied&&<button onClick={()=>setRetry(v=>v+1)}>Retry</button>}</div>}
   <article ref={article} className="reader-paper" aria-labelledby="reader-slide-title">
    <div className="reader-meta"><span className="reader-slide-num">{selected.appendix?'Appendix':'Slide'} {number(index+1)} / {deck.slides.length}</span><span>{selected.section}</span></div>
    <SpeakerLabel note={notes?.[selected.id]}/><h2 id="reader-slide-title">{selected.title}</h2>
    {selected.appendix&&<p className="reader-backup-label">Backup answer · use only when asked</p>}
    {denied?<p>Script unavailable. Return to Studio and sign in as a host or presenter.</p>:notes?<div className="reader-spoken" style={{fontSize:size}}>{paragraphs(text||'No speaking script has been written for this slide.').map((p,i)=>p.startsWith('[Cue:')?<aside key={i} className="reader-cue"><b>Presenter cue</b><p>{p.replace(/^\[Cue:\s*/,'').replace(/\]$/,'')}</p></aside>:<p key={i}>{p}</p>)}</div>:<p role="status">Loading private speaker notes…</p>}
   </article>
   <div className="reader-footnote">{notes&&<span>{minutes} min estimated spoken time · main deck</span>}<span>Reading mode only. Navigation here never changes the audience screen.</span></div>
  </div>
  <footer className="reader-dock" aria-label="Script navigation">
   <div className="reader-progress"><span>{selected.appendix?'Backup '+(position+1)+' / '+sequence.length:'Slide '+(position+1)+' / '+sequence.length}</span><span>{follow?'Following the live deck':'Independent reading'}</span></div>
   <div className="reader-controls"><button disabled={position<=0||denied} onClick={()=>choose(sequence[position-1].id)}><IconPrev size={24}/>Previous</button><button className="primary" disabled={position>=sequence.length-1||denied} onClick={()=>choose(sequence[position+1].id)}>Next slide<IconNext size={24}/></button></div>
  </footer>
 </main>
}
