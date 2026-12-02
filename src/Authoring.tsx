import {useState,useEffect,useRef} from 'react';
import type {Deck,Slide,PublicDeck} from '../shared/types.ts';
import {Preview} from './Slide.tsx';
import {IconUp,IconDown,IconCopy,IconTrash,IconCheck,IconAlert,IconExternal} from './ui/Icons.tsx';
type Snapshot={revision:string;deck:Deck;notes:Record<string,string>;assets:Record<string,string>};
type History={revision:string;title:string;slides:number;created:number};
type QA={ok:boolean;revision:string;compareRevision:string;slides:number;issues:{slide:string;text:string}[];requestErrors:string[];changes:{id:string;kind:string;changedPercent:number}[]};
type Diff={added:string[];removed:string[];changed:string[];reordered:boolean;notesChanged:string[];assetsChanged:string[]};
async function request<T>(url:string,body?:unknown):Promise<T>{const r=await fetch(url,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d}
export function Authoring({mode,live}:{mode:'draft'|'review';live:PublicDeck}){
 const [snap,setSnap]=useState<Snapshot|null>(null),[selected,setSelected]=useState(''),[json,setJson]=useState(''),[note,setNote]=useState(''),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[history,setHistory]=useState<History[]>([]),[other,setOther]=useState<Snapshot|null>(null),[delta,setDelta]=useState<Diff|null>(null),[target,setTarget]=useState(live.revision),[qa,setQA]=useState<QA|null>(null),[qaBusy,setQABusy]=useState(false);
 const dirtyRef=useRef(false);dirtyRef.current=dirty;
 const load=async()=>{try{const d=await request<Snapshot>('/api/authoring/draft');setSnap(d);if(mode==='review')setHistory(await request<History[]>('/api/authoring/history'));setMessage('')}catch(e){setMessage(String(e))}};
 useEffect(()=>{void load();const timer=setInterval(()=>{if(!dirtyRef.current)void load()},2000);return()=>clearInterval(timer)},[mode]);
 useEffect(()=>{if(!dirtyRef.current)void load()},[live.revision]);
 const s=snap?.deck.slides.find(s=>s.id===selected)||snap?.deck.slides[0];
 useEffect(()=>{if(s&&!dirty){setSelected(s.id);setJson(JSON.stringify(s,null,2));setNote(snap?.notes[s.id]||'')}},[snap?.revision,selected,dirty]);
 useEffect(()=>{if(mode!=='review'||!snap)return;let alive=true;Promise.all([request<Snapshot>('/api/authoring/snapshot/'+target),request<Diff>('/api/authoring/diff',{before:target,after:snap.revision})]).then(([a,d])=>{if(alive){setOther(a);setDelta(d)}}).catch(e=>{if(alive)setMessage(String(e))});return()=>{alive=false}},[mode,snap?.revision,target]);
 async function save(deck:Deck,notes:Record<string,string>){if(!snap)return;setBusy(true);try{await request('/api/authoring/save',{expectedRevision:snap.revision,deck,notes});setDirty(false);await load();setMessage('Saved · all connected screens updated.')}catch(e){setMessage(String(e))}finally{setBusy(false)}}
 async function importAsset(file:File,slot:'image'|'media'|'poster'){
 if(!s)return;setBusy(true);
 try{const ext=file.name.split('.').at(-1)?.toLowerCase();const type=ext==='jpeg'?'jpg':ext;
 if(!['png','jpg','webp','mp4','webm'].includes(type||''))throw Error('Unsupported asset extension');
 if(slot==='media'?!['mp4','webm'].includes(type!):!['png','jpg','webp'].includes(type!))throw Error('File does not match the asset slot');
 const r=await fetch('/api/authoring/asset?type='+type,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Asset import failed');
 const value=JSON.parse(json);value[slot]=d.name;setJson(JSON.stringify(value,null,2));setDirty(true);setMessage('Asset staged. Save to apply it.');
 }catch(e){setMessage(String(e))}finally{setBusy(false)}
 }
 async function saveSlide(){if(!snap||!s)return;try{const value=JSON.parse(json) as Slide;if(value.id!==s.id)throw Error('Slide ID is immutable');const deck={...snap.deck,slides:snap.deck.slides.map(v=>v.id===s.id?value:v)};await save(deck,{...snap.notes,[s.id]:note})}catch(e){setMessage(String(e))}}
 function select(id:string){if(dirty&&!window.confirm('Discard unsaved changes?'))return;setDirty(false);setSelected(id)}
 async function move(dir:number){if(!snap||!s||dirty)return;const slides=[...snap.deck.slides],i=slides.findIndex(v=>v.id===s.id),j=i+dir;if(j<0||j>=slides.length)return;[slides[i],slides[j]]=[slides[j],slides[i]];await save({...snap.deck,slides},snap.notes)}
 async function duplicate(){if(!snap||!s||dirty)return;const id=s.id+'-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36),slides=[...snap.deck.slides],copy={...structuredClone(s),id,title:s.title};slides.splice(slides.findIndex(x=>x.id===s.id)+1,0,copy);await save({...snap.deck,slides},{...snap.notes,[id]:snap.notes[s.id]||''});setSelected(id)}
 async function remove(){if(!snap||!s||dirty||!window.confirm('Remove this slide from the presentation?'))return;const notes={...snap.notes};delete notes[s.id];await save({...snap.deck,slides:snap.deck.slides.filter(v=>v.id!==s.id)},notes)}
 async function restore(){if(!snap||!other||!window.confirm('Restore this version? All connected screens will update.'))return;setBusy(true);try{await request('/api/authoring/restore',{expectedRevision:snap.revision,targetRevision:other.revision});await load();setMessage('Version restored · all connected screens updated.')}catch(e){setMessage(String(e))}finally{setBusy(false)}}
 async function runQA(){if(!snap)return;setQABusy(true);setQA(null);try{setQA(await request<QA>('/api/authoring/qa',{revision:snap.revision,compareRevision:target}))}catch(e){setMessage(String(e))}finally{setQABusy(false)}}
 const messageBar=message&&<div className="notice" role="status"><span>{message}</span></div>;
 if(!snap)return <main className="workspace"><div className="workspace-title"><div><h1>{mode==='draft'?'Slide editor':'Version history'}</h1><p className="muted" role="status">{message||'Loading current deck…'}</p></div></div></main>;
 if(mode==='review'){
  const assetSlides=delta?.assetsChanged.length?snap.deck.slides.filter(s=>[s.image,s.media,s.poster].some(n=>n&&delta.assetsChanged.includes(n))).map(s=>s.id):[];
  const ids=delta?[...new Set([...delta.added,...delta.changed,...delta.removed,...delta.notesChanged,...assetSlides])]:[];
  const tags=(id:string)=>{if(!delta)return [];const t:[string,string][]=[];if(delta.added.includes(id))t.push(['added','Added']);if(delta.changed.includes(id))t.push(['changed','Content changed']);if(delta.removed.includes(id))t.push(['removed','Removed']);if(delta.notesChanged.includes(id))t.push(['notes','Script changed']);if(assetSlides.includes(id))t.push(['assets','Asset changed']);return t};
  return <main className="workspace review-workspace">
   <div className="workspace-title"><div><div className="kicker">Host only · Revision guarded</div><h1>Version history</h1><p className="muted">Compare earlier versions with the current presentation. Restoring a version updates every connected screen.</p></div></div>
   {messageBar}
   <section className="panel review-toolbar" aria-label="Comparison">
    <label className="compare-select">Compare current deck with<select value={target} onChange={e=>setTarget(e.target.value)}>{history.map(h=><option value={h.revision} key={h.revision}>{h.revision.slice(0,12)} · {h.slides} slides {h.revision===live.revision?'· CURRENT':''}</option>)}</select></label>
    <dl className="review-summary"><div><dt>Current</dt><dd><code>{snap.revision.slice(0,12)}</code></dd></div><div><dt>Compared version</dt><dd><code>{target.slice(0,12)}</code></dd></div></dl>
    <div className="review-actions"><button disabled={busy||!other||other.revision===snap.revision} onClick={restore}>Restore selected version</button><button disabled={qaBusy} onClick={runQA}>{qaBusy?'Rendering snapshots…':'Run visual QA'}</button></div>
    {delta&&<div className="review-stats">{[["Added",delta.added.length],["Changed",delta.changed.length],["Removed",delta.removed.length],["Notes",delta.notesChanged.length],["Assets",delta.assetsChanged.length]].map(([label,n])=><div key={label} className={n?'has-changes':''}><strong>{n}</strong><span>{label}</span></div>)}<p>{delta.reordered?'Slide order changed':'Slide order unchanged'}</p></div>}
   </section>
   {qa&&<section className={'panel qa-result '+(qa.ok?'passed':'failed')} aria-labelledby="qa-title"><div className="qa-head"><h2 id="qa-title">Visual QA · {qa.ok?'Passed':'Issues detected'}</h2><span className={'status-badge '+(qa.ok?'ok':'warn')}>{qa.ok?<IconCheck size={13}/>:<IconAlert size={13}/>}{qa.ok?'Passed':'Review needed'}</span></div><p className="muted">{qa.slides} slides checked · {qa.issues.length} text-boundary issues · {qa.requestErrors.length} resource errors</p>{qa.issues.map((i,n)=><p key={n} className="error">{i.slide}: {i.text}</p>)}{qa.requestErrors.map((v,n)=><p className="error" key={n}>{v}</p>)}<div className="qa-grid">{qa.changes.map(c=><div key={c.id} className={'qa-item '+c.kind}><strong>{c.id}</strong><p>{c.kind} · {c.changedPercent}%</p>{c.kind==='changed'&&<a href={'/api/authoring/qa-image/'+qa.revision+'-vs-'+qa.compareRevision+'/'+c.id+'-diff.png'} target="_blank" rel="noreferrer">Inspect pixel diff <IconExternal size={13}/></a>}</div>)}</div></section>}
   {delta&&other&&<section className="review-list" aria-label="Changed slides">{ids.map(id=>{const a=other.deck.slides.find(s=>s.id===id),b=snap.deck.slides.find(s=>s.id===id);return <article key={id} className="panel review-item"><header className="review-item-head"><h2>{b?.title||a?.title||id}</h2><code>{id}</code><span className="review-tags">{tags(id).map(([k,l])=><span key={k} className={'tag '+k}>{l}</span>)}</span></header><div className="compare-grid"><div><p className="compare-label">Before</p>{a?<Preview slide={a} index={other.deck.slides.indexOf(a)} mediaBase={'/api/snapshot-media/'+other.revision}/>:<div className="empty-preview">New slide</div>}{delta.notesChanged.includes(id)&&<p className="review-note">{other.notes[id]||'No script'}</p>}</div><div><p className="compare-label">Current</p>{b?<Preview slide={b} index={snap.deck.slides.indexOf(b)} mediaBase={'/api/snapshot-media/'+snap.revision}/>:<div className="empty-preview">Removed</div>}{delta.notesChanged.includes(id)&&<p className="review-note">{snap.notes[id]||'No script'}</p>}</div></div></article>})}{!delta.added.length&&!delta.changed.length&&!delta.removed.length&&!delta.notesChanged.length&&!delta.assetsChanged.length&&<p className="muted empty-state">No slide or asset changes between these snapshots.</p>}</section>}
  </main>;
 }
 const position=s?snap.deck.slides.indexOf(s):-1;
 return <main className="workspace editor-workspace">
  <div className="workspace-title"><div><div className="kicker">Host only · Automatically synced</div><h1>Slide editor</h1><p className="muted">Saving updates the presentation on every connected screen.</p></div><div className="title-actions"><span className="release-pill" title="Current version">Current {snap.revision.slice(0,8)}</span><a className="button primary" href="/review">Version history</a></div></div>
  {messageBar}
  <div className="editor-layout">
   <nav className="editor-rail" aria-label="Slides">
    <div className="rail-heading"><span>Slides</span><code>{snap.deck.slides.length}</code></div>
    <ol className="rail-list">{snap.deck.slides.map((v,i)=><li key={v.id}><button className={'editor-item '+(s?.id===v.id?'active':'')} aria-current={s?.id===v.id?'true':undefined} onClick={()=>select(v.id)}><code>{String(i+1).padStart(2,'0')}</code><span className="rail-card"><span className="rail-thumb"><Preview slide={v} index={i} mediaBase={'/api/snapshot-media/'+snap.revision} cue={v.active??0}/></span><span className="rail-title">{v.title}{v.appendix?' · Appendix':''}</span></span></button></li>)}</ol>
   </nav>
   <section className="editor-stage" aria-label="Selected slide">
    {s&&<>
     <div className="stage-toolbar">
      <div className="stage-meta"><b>{String(position+1).padStart(2,'0')}</b><span>{s.id} · {s.layout}</span></div>
      <div className="toolbar-group" role="toolbar" aria-label="Slide actions"><button className="ghost" disabled={dirty||busy||position<=0} onClick={()=>move(-1)}><IconUp size={16}/>Move up</button><button className="ghost" disabled={dirty||busy||position>=snap.deck.slides.length-1} onClick={()=>move(1)}><IconDown size={16}/>Move down</button><button className="ghost" disabled={dirty||busy} onClick={duplicate}><IconCopy size={16}/>Duplicate</button><button className="ghost danger" disabled={dirty||busy} onClick={remove}><IconTrash size={16}/>Remove</button></div>
     </div>
     <div className="stage-canvas"><div className="stage-frame"><Preview slide={s} index={snap.deck.slides.indexOf(s)} mediaBase={'/api/snapshot-media/'+snap.revision} cue={s.active??0}/></div></div>
     {dirty&&<p className="stage-hint">Save to apply these changes to all screens.</p>}
    </>}
   </section>
   <aside className="editor-inspector" aria-label="Slide inspector">
    {s&&<>
     <div className="inspector-scroll">
      <section className="inspector-section"><label>Private speaker script<textarea className="script-editor" value={note} onChange={e=>{setNote(e.target.value);setDirty(true)}} maxLength={12000}/></label><small>Owner and presenter only. Never included in the public deck, offline cache or PDF.</small></section>
      <section className="inspector-section"><label>Slide content (structured JSON)<textarea className="json-editor" value={json} onChange={e=>{setJson(e.target.value);setDirty(true)}} spellCheck={false}/></label><small>Validated against the deck schema on save. The slide ID cannot change.</small></section>
      <section className="inspector-section" aria-labelledby="media-title"><h2 id="media-title" className="inspector-title">Media</h2><div className="asset-imports">{(['image','media','poster'] as const).map(slot=><label key={slot} className="asset-control">{slot==='image'?'Image':slot==='media'?'Video':'Video poster'}<input type="file" accept={slot==='media'?'.mp4,.webm':'.png,.jpg,.jpeg,.webp'} disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)void importAsset(file,slot);e.target.value=''}}/></label>)}</div><small>Imported files are staged into the JSON above; save to apply them.</small></section>
     </div>
     <div className="inspector-footer"><span className={'save-state '+(dirty?'dirty':'clean')} role="status">{busy?'Saving…':dirty?'Unsaved changes':'Saved · synced'}</span><button disabled={!dirty||busy} onClick={()=>setDirty(false)}>Discard edits</button><button className="primary" disabled={!dirty||busy} onClick={saveSlide}>Save changes</button></div>
    </>}
   </aside>
  </div>
 </main>
}
