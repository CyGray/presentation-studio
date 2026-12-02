import {readFileSync,writeFileSync,mkdirSync,existsSync,mkdtempSync,renameSync,copyFileSync,rmSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {loadDeck,loadNotes} from './deck.ts';
import type {Deck} from './types.ts';
export function assetNames(deck:Deck){return [...new Set(deck.slides.flatMap(s=>[s.media,s.poster,s.image].filter(Boolean) as string[]))].sort()}
function contentHash(deck:Deck,notes:Record<string,string>,root:string){const hash=createHash('sha256').update(JSON.stringify(deck)).update('\0').update(JSON.stringify(notes));for(const name of assetNames(deck))hash.update('\0'+name+'\0').update(readFileSync(join(root,'assets',name)));return hash.digest('hex')}
export function readRelease(data:string,revision:string){if(!/^[a-f0-9]{64}$/.test(revision))throw Error('Invalid release revision');const root=resolve(data,'releases',revision);const deck=loadDeck(root).deck,notes=loadNotes(root,deck);if(contentHash(deck,notes,root)!==revision)throw Error('Release integrity mismatch');return {deck,notes,revision,root}}
export function freezeRelease(draft:string,data:string){
 const {deck}=loadDeck(draft),notes=loadNotes(draft,deck);
 const names=assetNames(deck),revision=contentHash(deck,notes,draft);
 const parent=join(data,'releases');mkdirSync(parent,{recursive:true,mode:0o700});const root=join(parent,revision);
 if(!existsSync(root)){
 const temp=mkdtempSync(join(parent,'.building-'));
 try{
 mkdirSync(join(temp,'assets'));
 writeFileSync(join(temp,'deck.json'),JSON.stringify(deck,null,2));
 writeFileSync(join(temp,'notes.json'),JSON.stringify(notes,null,2),{mode:0o600});
 for(const name of names){const dest=join(temp,'assets',name);mkdirSync(dirname(dest),{recursive:true});copyFileSync(join(draft,'assets',name),dest)}
 renameSync(temp,root);
 }finally{if(existsSync(temp))rmSync(temp,{recursive:true,force:true})}
 }
 return readRelease(data,revision);
}
