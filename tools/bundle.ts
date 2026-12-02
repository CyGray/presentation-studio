import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync,renameSync,copyFileSync,statSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {loadDeck,loadNotes,validateDeck,validateNotes} from '../shared/deck.ts';
import {assetNames,freezeRelease,readRelease} from '../shared/release.ts';
import {lock,compare} from './deck.ts';
import type {Deck} from '../shared/types.ts';
const draft=resolve(process.env.STUDIO_DECK_DIR||'deck'),data=resolve(process.env.STUDIO_DATA_DIR||(existsSync('.studio/online')?'.studio/online':'.studio'));
const digest=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex');
function atomic(path:string,value:unknown){const tmp=path+'.'+randomUUID()+'.tmp';writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});renameSync(tmp,path)}
function summarize(r:ReturnType<typeof readRelease>){return {revision:r.revision,deck:r.deck,notes:r.notes,assets:Object.fromEntries(assetNames(r.deck).map(n=>[n,digest(join(r.root,'assets',n))]))}}
export function snapshotDraft(){return lock(()=>summarize(freezeRelease(draft,data)))}
export function getSnapshot(revision:string){return summarize(readRelease(data,revision))}
export function snapshotHistory(){const dir=join(data,'releases');if(!existsSync(dir))return [];return readdirSync(dir).filter(n=>/^[a-f0-9]{64}$/.test(n)).map(revision=>{const path=join(dir,revision);const deck=loadDeck(path).deck;return {revision,title:deck.title,slides:deck.slides.length,created:statSync(path).mtimeMs}}).sort((a,b)=>b.created-a.created)}
export function compareSnapshots(before:string,after:string){const a=getSnapshot(before),b=getSnapshot(after);const changes=compare(a.deck,b.deck);const noteIds=[...new Set([...Object.keys(a.notes),...Object.keys(b.notes)])].filter(id=>a.notes[id]!==b.notes[id]);const assetIds=[...new Set([...Object.keys(a.assets),...Object.keys(b.assets)])].filter(n=>a.assets[n]!==b.assets[n]);return {...changes,notesChanged:noteIds,assetsChanged:assetIds}}
export function saveBundle(expectedRevision:string,deck:unknown,notes:unknown,dryRun=false){return lock(()=>{
 const before=freezeRelease(draft,data);if(before.revision!==expectedRevision)throw Error('Stale full draft revision; refresh before saving');
 const validated=validateDeck(deck,join(draft,'assets')),privateNotes=validateNotes(notes,validated);
 const changes=compare(before.deck,validated),notesChanged=[...new Set([...Object.keys(before.notes),...Object.keys(privateNotes)])].filter(id=>before.notes[id]!==privateNotes[id]);
 if(dryRun)return {ok:true,dryRun:true,revision:before.revision,changes,notesChanged};
 atomic(join(draft,'draft.json'),{deck:validated,notes:privateNotes});const after=freezeRelease(draft,data);return {ok:true,dryRun:false,revision:after.revision,changes,notesChanged}
})}
export function restoreBundle(expectedRevision:string,targetRevision:string){return lock(()=>{
 const before=freezeRelease(draft,data);if(before.revision!==expectedRevision)throw Error('Stale full draft revision');
 const target=readRelease(data,targetRevision),candidate=structuredClone(target.deck);
 // Restore changed bytes to new immutable names, not over live or draft assets.
 const renamed:Record<string,string>={};
 for(const name of assetNames(candidate)){const source=join(target.root,'assets',name),dest=join(draft,'assets',name);if(existsSync(dest)&&digest(dest)===digest(source))continue;const ext=name.slice(name.lastIndexOf('.')),asset='restored/'+digest(source)+ext,restored=join(draft,'assets',asset);mkdirSync(dirname(restored),{recursive:true});if(!existsSync(restored))copyFileSync(source,restored);renamed[name]=asset}
 for(const slide of candidate.slides)for(const key of ['image','media','poster'] as const){const n=slide[key];if(n&&renamed[n])slide[key]=renamed[n]}
 validateDeck(candidate,join(draft,'assets'));validateNotes(target.notes,candidate);atomic(join(draft,'draft.json'),{deck:candidate,notes:target.notes});const after=freezeRelease(draft,data);return {ok:true,revision:after.revision,restoredFrom:targetRevision,changes:compare(before.deck,after.deck),restoredAssets:Object.keys(renamed)}
})}
export function saveNotes(expectedRevision:string,notes:unknown){const s=snapshotDraft();if(s.revision!==expectedRevision)throw Error('Stale full draft revision');return saveBundle(expectedRevision,s.deck,notes)}
