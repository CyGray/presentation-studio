import {createHash} from 'node:crypto';
import {snapshotDraft,saveBundle} from '../tools/bundle.ts';
import type {Slide} from '../shared/types.ts';

type Snapshot=ReturnType<typeof snapshotDraft>;
type Edit={id:string;expectedVersion:string;changes?:Record<string,unknown>;replacement?:Slide;note?:string;remove?:boolean};
const idPattern=/^[a-z0-9][a-z0-9-]{0,63}$/;
const versionPattern=/^[a-f0-9]{64}$/;
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sleep=(ms:number)=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
const busy=(e:unknown)=>/Draft is locked|Stale full draft revision/.test(String(e));
const find=(s:Snapshot,id:string)=>{if(!idPattern.test(id))throw Error('Invalid slide ID');const x=s.deck.slides.find(v=>v.id===id);if(!x)throw Error('Unknown slide: '+id);return x};
function version(s:Snapshot,slide:Slide){
 const assets=[slide.image,slide.media,slide.poster].filter((n):n is string=>!!n).map(n=>[n,s.assets[n]]);
 return hash({slide,note:s.notes[slide.id]??null,assets});
}
function retry<T>(fn:()=>T):T{
 for(let i=0;i<12;i++){try{return fn()}catch(e){if(!busy(e)||i===11)throw e;sleep(Math.min(20*(i+1),150))}}
 throw Error('Retry limit reached');
}
export function listLiveSlides(){return retry(()=>{const s=snapshotDraft();return {revision:s.revision,slides:s.deck.slides.map(x=>({id:x.id,title:x.title,layout:x.layout,appendix:!!x.appendix,version:version(s,x)}))}})}
export function readLiveSlide(id:string,includeNote=false){return retry(()=>{const s=snapshotDraft(),slide=find(s,id);return {revision:s.revision,version:version(s,slide),slide,...(includeNote?{note:s.notes[id]??''}:{})}})}
export function editLiveSlide(edit:Edit){
 if(!versionPattern.test(edit.expectedVersion))throw Error('Expected a valid slide version from readLiveSlide');
 if(edit.remove&&(edit.changes||edit.replacement||edit.note!==undefined))throw Error('Remove cannot be combined with edits');
 if(edit.changes&&edit.replacement)throw Error('Choose changes or replacement');
 if(!edit.remove&&!edit.changes&&!edit.replacement&&edit.note===undefined)throw Error('No changes supplied');
 if(edit.changes&&(!Object.keys(edit.changes).length||Array.isArray(edit.changes)||Object.keys(edit.changes).some(k=>['id','__proto__','constructor','prototype'].includes(k))))throw Error('Invalid or immutable slide fields');
 if(edit.replacement&&edit.replacement.id!==edit.id)throw Error('Replacement must preserve slide ID');
 if(edit.note!==undefined&&typeof edit.note!=='string')throw Error('Note must be a string');
 return retry(()=>{
  const s=snapshotDraft(),slide=find(s,edit.id),currentVersion=version(s,slide);
  if(currentVersion!==edit.expectedVersion)throw Error('Slide conflict: '+edit.id+' has changed; read it again and reconcile. Current version: '+currentVersion);
  const deck=structuredClone(s.deck),notes={...s.notes},i=deck.slides.findIndex(x=>x.id===edit.id);
  if(edit.remove){deck.slides.splice(i,1);delete notes[edit.id]}
  else{if(edit.replacement)deck.slides[i]=structuredClone(edit.replacement);else if(edit.changes)Object.assign(deck.slides[i],edit.changes);if(edit.note!==undefined)notes[edit.id]=edit.note}
  // CAS on the complete bundle is the final guard against a writer racing this read.
  // If only another slide changed, retry from the newest bundle. A change to this
  // slide, its note or its asset bytes instead produces a conflict.
  const result=saveBundle(s.revision,deck,notes);
  const saved=snapshotDraftForResult(result.revision);
  return {...result,id:edit.id,version:edit.remove?null:version(saved,find(saved,edit.id)),sync:'automatic'};
 });
}
import {getSnapshot} from '../tools/bundle.ts';
function snapshotDraftForResult(revision:string){return getSnapshot(revision)}
export function addLiveSlide(slide:Slide,afterId:string,note?:string){
 if(!idPattern.test(slide.id)||!idPattern.test(afterId))throw Error('Invalid slide ID');
 if(note!==undefined&&typeof note!=='string')throw Error('Note must be a string');
 return retry(()=>{
  const s=snapshotDraft();if(s.deck.slides.some(x=>x.id===slide.id))throw Error('Slide conflict: ID already exists');
  const after=s.deck.slides.findIndex(x=>x.id===afterId);if(after<0)throw Error('Insertion anchor no longer exists');
  const deck=structuredClone(s.deck),notes={...s.notes};deck.slides.splice(after+1,0,structuredClone(slide));if(note!==undefined)notes[slide.id]=note;
  const result=saveBundle(s.revision,deck,notes);
  return {...result,id:slide.id,version:version(getSnapshot(result.revision),slide),sync:'automatic'};
 });
}
