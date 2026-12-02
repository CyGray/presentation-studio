import {DatabaseSync} from 'node:sqlite';
import {chmodSync,closeSync,openSync} from 'node:fs';
import {CHAT_MAX_LENGTH,CHAT_PAGE_SIZE,type ChatMessage,type ChatPage} from '../shared/chat.ts';
import type {Role} from '../shared/types.ts';
type Member={id:string;label:string;role:Role};
export class ChatError extends Error{status:number;constructor(status:number,message:string){super(message);this.status=status}}
export class TeamChat{
 private db:DatabaseSync;
 constructor(path:string){
  closeSync(openSync(path,'a',0o600));chmodSync(path,0o600);
  this.db=new DatabaseSync(path);this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,deck TEXT NOT NULL,sender_id TEXT NOT NULL,sender_label TEXT NOT NULL,role TEXT NOT NULL,client_id TEXT NOT NULL,text TEXT NOT NULL,created_at INTEGER NOT NULL,UNIQUE(deck,sender_id,client_id));
   CREATE INDEX IF NOT EXISTS chat_history ON messages(deck,id);
   CREATE INDEX IF NOT EXISTS chat_sender_rate ON messages(deck,sender_id,created_at);`);
 }
 private member(p:Member){if(!['owner','presenter','controller'].includes(p.role))throw new ChatError(403,'Team access required')}
 private decode(row:Record<string,unknown>):ChatMessage{return {id:Number(row.id),senderId:String(row.sender_id),senderLabel:String(row.sender_label),role:row.role as ChatMessage['role'],text:String(row.text),createdAt:Number(row.created_at)}}
 latestOtherId(deck:string,p:Member):number{
  this.member(p);const row=this.db.prepare('SELECT id FROM messages WHERE deck=? AND sender_id<>? ORDER BY id DESC LIMIT 1').get(deck,p.id);return Number(row?.id??0);
 }
 page(deck:string,p:Member,before?:unknown):ChatPage{
  this.member(p);let cursor:number|undefined;
  if(before!==undefined){if(typeof before!=='string'||!/^\d{1,16}$/.test(before)||!Number.isSafeInteger(Number(before))||Number(before)<1)throw new ChatError(400,'Invalid history cursor');cursor=Number(before)}
  const rows=(cursor===undefined?this.db.prepare('SELECT * FROM messages WHERE deck=? ORDER BY id DESC LIMIT ?').all(deck,CHAT_PAGE_SIZE+1):this.db.prepare('SELECT * FROM messages WHERE deck=? AND id<? ORDER BY id DESC LIMIT ?').all(deck,cursor,CHAT_PAGE_SIZE+1));
  const messages=rows.slice(0,CHAT_PAGE_SIZE).reverse().map(r=>this.decode(r));return {messages,hasMore:rows.length>CHAT_PAGE_SIZE,before:messages[0]?.id??null};
 }
 send(deck:string,p:Member,input:unknown,now=Date.now()):{message:ChatMessage;duplicate:boolean}{
  this.member(p);if(!input||typeof input!=='object')throw new ChatError(400,'Invalid message');
  const {clientId,text}=input as {clientId?:unknown;text?:unknown};
  if(typeof clientId!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(clientId)||typeof text!=='string'||!text.trim()||text.length>CHAT_MAX_LENGTH||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text))throw new ChatError(400,'Enter 1–1500 characters of text.');
  const body=text.trim();
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const prior=this.db.prepare('SELECT * FROM messages WHERE deck=? AND sender_id=? AND client_id=?').get(deck,p.id,clientId);
   if(prior){if(prior.text!==body)throw new ChatError(409,'Message changed; send as a new message');this.db.exec('COMMIT');return {message:this.decode(prior),duplicate:true}}
   const recent=this.db.prepare('SELECT count(*) AS n FROM messages WHERE deck=? AND sender_id=? AND created_at>?').get(deck,p.id,now-10000);
   if(Number(recent?.n)>=8)throw new ChatError(429,'Too many messages. Try again in a few seconds.');
   const result=this.db.prepare('INSERT INTO messages(deck,sender_id,sender_label,role,client_id,text,created_at) VALUES(?,?,?,?,?,?,?)').run(deck,p.id,p.label.slice(0,50),p.role,clientId,body,now);
   const row=this.db.prepare('SELECT * FROM messages WHERE id=?').get(result.lastInsertRowid)!;
   this.db.exec('COMMIT');return {message:this.decode(row),duplicate:false};
  }catch(e){this.db.exec('ROLLBACK');throw e}
 }
 close(){this.db.close()}
}
