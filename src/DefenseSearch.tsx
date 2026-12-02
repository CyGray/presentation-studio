import {useEffect,useMemo,useRef,useState} from 'react';
import type {PublicDeck,Role} from '../shared/types.ts';
import {buildSearchIndex,searchSlides} from './defense-search.ts';
import './defense-search.css';

const EMPTY_NOTES:Record<string,string>={};
const PAGE_SIZE=16;
export function DefenseSearch({deck,notes,role,currentId,allowed,connected,onJump}:{deck:PublicDeck;notes:Record<string,string>;role:Role;currentId:string;allowed:boolean;connected:boolean;onJump:(id:string)=>void}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[debounced,setDebounced]=useState(''),[appendixOnly,setAppendixOnly]=useState(false),[limit,setLimit]=useState(PAGE_SIZE);
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const lastMain=useRef<string|null>(null);
 const current=deck.slides.find(s=>s.id===currentId);
 useEffect(()=>{if(current&&!current.appendix)lastMain.current=current.id},[current]);
 const authorized=connected&&(role==='owner'||role==='presenter');
 const privateNotes=authorized?notes:EMPTY_NOTES;
 const index=useMemo(()=>buildSearchIndex(deck.slides,privateNotes),[deck.slides,privateNotes]);
 useEffect(()=>{const timer=window.setTimeout(()=>setDebounced(query),100);return()=>window.clearTimeout(timer)},[query]);
 const results=useMemo(()=>open?searchSlides(index,debounced,appendixOnly):[],[index,debounced,appendixOnly,open]);
 useEffect(()=>{
  if(!open)return;const viewport=window.visualViewport,el=dialog.current;
  if(!viewport||!el)return;
  const fit=()=>{el.style.setProperty('--defense-visible-height',viewport.height+'px');el.style.setProperty('--defense-keyboard',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px')};
  fit();viewport.addEventListener('resize',fit);viewport.addEventListener('scroll',fit);
  return()=>{viewport.removeEventListener('resize',fit);viewport.removeEventListener('scroll',fit);el.style.removeProperty('--defense-visible-height');el.style.removeProperty('--defense-keyboard')};
 },[open]);
 const busy=query!==debounced;
 const returnId=current?.appendix?(deck.slides.some(s=>s.id===lastMain.current&&!s.appendix)?lastMain.current:deck.slides.filter(s=>!s.appendix).at(-1)?.id):null;
 const close=()=>dialog.current?.close();
 const show=()=>{setQuery('');setDebounced('');setAppendixOnly(false);setLimit(PAGE_SIZE);setOpen(true);dialog.current?.showModal();input.current?.focus()};
 const jump=(id:string)=>{if(!allowed||busy)return;onJump(id);close()};
 const reset=(value:string)=>{setQuery(value);setLimit(PAGE_SIZE);if(!value)setDebounced('')};
 return <>
  <button ref={trigger} type="button" className="defense-search-trigger" aria-label="Search defense slides" title="Search defense slides" onClick={show}><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg></button>
  <dialog ref={dialog} className="remote-defense-search" aria-labelledby="defense-search-title" onClose={()=>{setOpen(false);trigger.current?.focus()}} onKeyDown={e=>e.stopPropagation()}>
   <div className="defense-search-head"><div><h2 id="defense-search-title">Defense search</h2><p>Find a slide without changing the presentation.</p></div><button type="button" className="ghost defense-search-close" aria-label="Close defense search" onClick={close}>×</button></div>
   <div className="defense-search-input"><input ref={input} type="search" placeholder="Search slides, terms, evidence…" aria-label="Search slides" value={query} maxLength={200} onChange={e=>reset(e.target.value)}/></div>
   <div className="defense-search-filters"><button type="button" aria-pressed={!appendixOnly} onClick={()=>{setAppendixOnly(false);setLimit(PAGE_SIZE)}}>All slides</button><button type="button" aria-pressed={appendixOnly} onClick={()=>{setAppendixOnly(true);setLimit(PAGE_SIZE)}}>Appendices</button>{returnId&&<button type="button" className="defense-return" disabled={!allowed||busy} onClick={()=>jump(returnId)}>Return to main slide</button>}</div>
   <div className="defense-search-meta" role="status" aria-live="polite">{busy?'Searching…':results.length+' '+(results.length===1?'slide':'slides')+(debounced?' found':' · appendices first')}{authorized&&Object.keys(privateNotes).length?' · Includes private notes':' · Slide content only'}</div>
   {!connected&&<p className="defense-search-offline">Disconnected. Browse slide content; live jumps are paused.</p>}
   <div className="defense-search-scroll" aria-busy={busy}>
    <div className="defense-search-grid">
     {open&&results.slice(0,limit).map(result=><article key={result.slide.id} className="defense-search-card" data-slide-id={result.slide.id}><div className="defense-card-meta"><span>{String(result.index+1).padStart(2,'0')} · {result.slide.appendix?'Appendix':'Main'}</span>{result.slide.id===currentId&&<span className="defense-live">Live</span>}</div><h3>{result.slide.title}</h3><p className="defense-match-source">{debounced?'Matched: '+result.source:result.slide.section}</p><p className="defense-match-snippet">{result.snippet}</p><button type="button" disabled={!allowed||busy||result.slide.id===currentId} aria-label={'Show slide '+(result.index+1)+': '+result.slide.title} onClick={()=>jump(result.slide.id)}>{result.slide.id===currentId?'On screen':'Show slide'}</button></article>)}
    </div>
    {open&&!busy&&!results.length&&<p className="defense-search-empty">No matching slides. Try a shorter term or All slides.</p>}
    {open&&results.length>limit&&<button className="defense-search-more" type="button" disabled={busy} onClick={()=>setLimit(n=>n+PAGE_SIZE)}>Show more ({results.length-limit})</button>}
   </div>
  </dialog>
 </>;
}
