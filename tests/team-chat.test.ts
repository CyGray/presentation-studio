import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {TeamChat,ChatError} from '../server/team-chat.ts';
const member={id:'alice-session',label:'Alice',role:'presenter' as const},controller={id:'bob-session',label:'Bob',role:'controller' as const},viewer={id:'anonymous',label:'Audience',role:'viewer' as const};
const rejected=(status:number)=>(e:unknown)=>e instanceof ChatError&&e.status===status;
test('chat history persists, paginates and enforces membership and send limits',()=>{
 const dir=mkdtempSync(join(tmpdir(),'studio-chat-')),path=join(dir,'chat.sqlite');let chat=new TeamChat(path);
 try{
  const deck='defense-v1',base=Date.now()-1_200_000;
  for(let i=0;i<95;i++)chat.send(deck,member,{clientId:'fixture-message-'+String(i).padStart(4,'0'),text:'History '+i},base+i*11000);
  const newest=chat.page(deck,controller);assert.equal(newest.messages.length,40);assert.equal(newest.messages[0].text,'History 55');assert.equal(newest.messages.at(-1)!.text,'History 94');assert.equal(newest.messages[0].senderLabel,'Alice');assert.equal(newest.hasMore,true);
  const older=chat.page(deck,controller,String(newest.before));assert.equal(older.messages[0].text,'History 15');assert.equal(older.messages.at(-1)!.text,'History 54');
  const oldest=chat.page(deck,controller,String(older.before));assert.equal(oldest.messages.length,15);assert.equal(oldest.hasMore,false);
  assert.equal(new Set([...newest.messages,...older.messages,...oldest.messages].map(m=>m.id)).size,95);
  assert.equal(chat.page('different-deck',controller).messages.length,0);assert.throws(()=>chat.page(deck,viewer),rejected(403));assert.throws(()=>chat.send(deck,viewer,{text:'not a member',clientId:'viewer-message-0001'}),rejected(403));assert.throws(()=>chat.page(deck,member,'NaN'),rejected(400));
  for(const text of ['', '   ', 'a'.repeat(1501)])assert.throws(()=>chat.send(deck,member,{text,clientId:'invalid-message-0001'}),rejected(400));
  const input={text:'Please open A25',clientId:'unique-message-0001'};
  const sent=chat.send(deck,controller,input);const duplicate=chat.send(deck,controller,input);assert.equal(duplicate.duplicate,true);assert.deepEqual(duplicate.message,sent.message);assert.throws(()=>chat.send(deck,controller,{...input,text:'changed'}),rejected(409));
  chat.close();chat=new TeamChat(path);assert.deepEqual(chat.page(deck,member).messages.at(-1),sent.message);assert.equal(statSync(path).mode&0o777,0o600);
  for(let i=0;i<8;i++)chat.send('rate',controller,{text:'Rate test',clientId:'rate-limit-test-'+i});
  assert.throws(()=>chat.send('rate',controller,{text:'rate',clientId:'rate-limit-test-9'}),rejected(429));
 }finally{chat.close();rmSync(dir,{recursive:true,force:true})}
});
