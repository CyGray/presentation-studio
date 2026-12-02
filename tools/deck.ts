import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync,readdirSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {loadDeck,loadNotes,validateDeck} from '../shared/deck.ts';
import {freezeRelease} from '../shared/release.ts';
import type {Deck,Slide} from '../shared/types.ts';
const root=resolve(process.env.STUDIO_DECK_DIR||'deck'),data=resolve(process.env.STUDIO_DATA_DIR||(existsSync('.studio/online')?'.studio/online':'.studio')),history=join(data,'history');
const digest=(d:Deck)=>createHash('sha256').update(JSON.stringify(d)).digest('hex');
function read(path:string){return JSON.parse(readFileSync(path,'utf8'))}
function atomic(path:string,data:unknown){const temp=path+'.'+randomUUID()+'.tmp';writeFileSync(temp,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});renameSync(temp,path)}
export function validate(){const {deck,revision}=loadDeck(root);loadNotes(root,deck);return {ok:true,revision,slides:deck.slides.length}}
export function inspect(){return loadDeck(root)}
function record(deck:Deck){mkdirSync(history,{recursive:true,mode:0o700});const path=join(history,digest(deck)+'.json');if(!existsSync(path))atomic(path,deck)}
type Patch={expectedRevision:string;operations:({op:'update';id:string;changes:Partial<Slide>}|{op:'add';slide:Slide}|{op:'remove';id:string}|{op:'reorder';ids:string[]})[]};
export function lock<T>(fn:()=>T):T{mkdirSync(data,{recursive:true,mode:0o700});const path=join(data,'draft-edit.lock');let fd:number;try{fd=openSync(path,'wx',0o600)}catch{throw Error('Draft is locked; do not delete lock until owner has stopped')};try{return fn()}finally{closeSync(fd);unlinkSync(path)}}
export function compare(before:Deck,after:Deck){const old=new Map(before.slides.map(s=>[s.id,s])),next=new Map(after.slides.map(s=>[s.id,s]));return {added:after.slides.filter(s=>!old.has(s.id)).map(s=>s.id),removed:before.slides.filter(s=>!next.has(s.id)).map(s=>s.id),changed:after.slides.filter(s=>old.has(s.id)&&JSON.stringify(s)!==JSON.stringify(old.get(s.id))).map(s=>s.id),reordered:JSON.stringify(before.slides.map(s=>s.id))!==JSON.stringify(after.slides.map(s=>s.id))}}
export function apply(patch:Patch,dryRun=false){return lock(()=>{
 const {deck,revision}=loadDeck(root);if(patch.expectedRevision!==revision)throw Error('Stale draft revision; inspect again');
 if(!Array.isArray(patch.operations)||!patch.operations.length||patch.operations.length>100)throw Error('Expected 1–100 patch operations');
 const candidate=structuredClone(deck);
 for(const op of patch.operations){
 if(op.op==='update'){const s=candidate.slides.find(s=>s.id===op.id);if(!s||!op.changes||typeof op.changes!=='object'||Array.isArray(op.changes)||Object.keys(op.changes).some(k=>['id','__proto__','constructor','prototype'].includes(k)))throw Error('Unknown slide or unsafe/immutable field');Object.assign(s,op.changes)}
 else if(op.op==='add'){candidate.slides.push(op.slide)}
 else if(op.op==='remove'){if(!candidate.slides.some(s=>s.id===op.id))throw Error('Unknown slide');candidate.slides=candidate.slides.filter(s=>s.id!==op.id)}
 else if(op.op==='reorder'){if(!Array.isArray(op.ids)||op.ids.length!==candidate.slides.length||new Set(op.ids).size!==op.ids.length)throw Error('Reorder must list every ID exactly once');candidate.slides=op.ids.map(id=>{const s=candidate.slides.find(s=>s.id===id);if(!s)throw Error('Unknown ID '+id);return s})}
 else throw Error('Invalid operation');
 }
 validateDeck(candidate,join(root,'assets'));loadNotes(root,candidate);
 const changes=compare(deck,candidate),next=digest(candidate);
 if(!dryRun){freezeRelease(root,data);record(deck);record(candidate);const notes=loadNotes(root,candidate);atomic(join(root,'draft.json'),{deck:candidate,notes});freezeRelease(root,data)}
 return {ok:true,dryRun,revision:next,changes}
 })}
export function revisions(){if(!existsSync(history))return [];return readdirSync(history).filter(f=>/^[a-f0-9]{64}\.json$/.test(f)).map(f=>f.slice(0,-5))}
function readRevision(revision:string){if(!/^[a-f0-9]{64}$/.test(revision))throw Error('Invalid revision');const deck=validateDeck(read(join(history,revision+'.json')),join(root,'assets'));if(digest(deck)!==revision)throw Error('Corrupt history');return deck}
export function diff(revision:string){return compare(readRevision(revision),loadDeck(root).deck)}
export function rollback(expected:string,target:string){return lock(()=>{const {deck,revision}=loadDeck(root);if(revision!==expected)throw Error('Stale draft');const candidate=readRevision(target);loadNotes(root,candidate);freezeRelease(root,data);record(deck);atomic(join(root,'draft.json'),{deck:candidate,notes:loadNotes(root,candidate)});freezeRelease(root,data);return {ok:true,revision:target,changes:compare(deck,candidate)}})}
export function release(){const r=freezeRelease(root,data);return {revision:r.revision,slides:r.deck.slides.length,path:r.root}}
if(process.argv[1]?.endsWith('tools/deck.ts')){try{const [cmd,a,b]=process.argv.slice(2);const result=cmd==='validate'?validate():cmd==='inspect'?inspect():cmd==='apply'?apply(read(a),b==='--dry-run'):cmd==='history'?revisions():cmd==='diff'?diff(a):cmd==='rollback'?rollback(a,b):cmd==='freeze'?release():null;if(result===null)throw Error('Use validate|inspect|apply PATCH [--dry-run]|history|diff REV|rollback EXPECTED TARGET|freeze');console.log(JSON.stringify(result,null,2))}catch(e){console.error(String(e));process.exitCode=1}}
