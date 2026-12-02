import {DatabaseSync} from 'node:sqlite';
import type {Command,Deck,Result,State} from '../shared/types.ts';
import {step,cueCount} from '../shared/types.ts';
export class Session{
 private db:DatabaseSync;
 private deck:Deck; private revision:string;
 constructor(path:string,deck:Deck,revision:string){
 this.deck=deck;this.revision=revision;
 this.db=new DatabaseSync(path);
 this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS live (key INTEGER PRIMARY KEY CHECK(key=1), value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS commands (principal TEXT NOT NULL,id TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(principal,id));');
 const row=this.db.prepare('SELECT value FROM live WHERE key=1').get();
 if(!row||JSON.parse(String(row.value)).deckRevision!==revision){
 const initial:State={deckRevision:revision,slideId:deck.slides.find(s=>!s.appendix)!.id,cue:0,revision:0,blackout:false};
 this.db.exec('BEGIN IMMEDIATE');
 try{this.db.prepare('INSERT INTO live VALUES(1,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(JSON.stringify(initial));this.db.exec('DELETE FROM commands; COMMIT')}catch(e){this.db.exec('ROLLBACK');throw e}
 }
 }
 get():State{return JSON.parse(String(this.db.prepare('SELECT value FROM live WHERE key=1').get()!.value))}
 replaceDeck(deck:Deck,revision:string):State{
 const prior=this.get(),selected=deck.slides.find(s=>s.id===prior.slideId)||deck.slides.find(s=>!s.appendix)!;
 const next:State={deckRevision:revision,slideId:selected.id,cue:selected.id===prior.slideId?Math.min(prior.cue,cueCount(selected)):0,revision:prior.revision+1,blackout:prior.blackout};
 this.db.exec('BEGIN IMMEDIATE');
 try{this.db.prepare('UPDATE live SET value=? WHERE key=1').run(JSON.stringify(next));this.db.exec('DELETE FROM commands; COMMIT')}catch(e){this.db.exec('ROLLBACK');throw e}
 this.deck=deck;this.revision=revision;return next
 }
 apply(principal:string,c:unknown):Result{
 const current=this.get();
 if(!c||typeof c!=='object')return {ok:false,state:current,reason:'invalid command'};
 const x=c as Command;
 if(typeof x.id!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(x.id)||!Number.isSafeInteger(x.baseRevision)||typeof x.deckRevision!=='string'||!['next','prev','jump','blackout'].includes(x.action)||(x.action==='jump'&&typeof x.slideId!=='string'))return {ok:false,state:current,reason:'invalid command'};
 this.db.exec('BEGIN IMMEDIATE');
 try{
 const state=this.get();
 if(x.deckRevision!==this.revision){this.db.exec('COMMIT');return {ok:false,state,reason:'wrong release'}}
 const duplicate=this.db.prepare('SELECT result FROM commands WHERE principal=? AND id=?').get(principal,x.id);
 if(duplicate){this.db.exec('COMMIT');return {...JSON.parse(String(duplicate.result)),state,duplicate:true}}
 if(x.baseRevision!==state.revision){this.db.exec('COMMIT');return {ok:false,state,reason:'stale command'}}
 const next=step(this.deck,state,x);
 if(!next){this.db.exec('COMMIT');return {ok:false,state,reason:'boundary or invalid jump'}}
 const result:Result={ok:true,state:next};
 this.db.prepare('UPDATE live SET value=? WHERE key=1').run(JSON.stringify(next));
 this.db.prepare('INSERT INTO commands VALUES(?,?,?)').run(principal,x.id,JSON.stringify(result));
 this.db.exec('COMMIT');return result;
 }catch(e){this.db.exec('ROLLBACK');throw e}
 }
 close(){this.db.close()}
}