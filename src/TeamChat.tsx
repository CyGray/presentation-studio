import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {Socket} from 'socket.io-client';
import {CHAT_MAX_LENGTH,type ChatMessage,type ChatPage} from '../shared/chat.ts';
import './team-chat.css';
const merge=(a:ChatMessage[],b:ChatMessage[])=>Array.from(new Map([...a,...b].map(m=>[m.id,m])).values()).sort((x,y)=>x.id-y.id);
function uid(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}
async function request<T>(path:string,body?:unknown):Promise<T>{const r=await fetch(path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok){const e=await r.json().catch(()=>({}));throw Error(e.error||'Chat request failed')}return r.json()}
const time=(ms:number)=>new Date(ms).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const day=(ms:number)=>new Date(ms).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'});
function storedCursor(key:string){try{const n=Number(localStorage.getItem(key)||0);return Number.isSafeInteger(n)&&n>=0?n:0}catch{return 0}}
export function TeamChat({socket,connected,userId,deckId}:{socket:Socket|null;connected:boolean;userId:string;deckId:string}){
 const readKey='studio-chat-read:'+deckId+':'+userId;
 const [readId,setReadId]=useState(()=>storedCursor(readKey)),[latestOther,setLatestOther]=useState(0),[toast,setToast]=useState<ChatMessage|null>(null);
 const readRef=useRef(readId),latestOtherRef=useRef(0);
 const unread=latestOther>readId;
 const markRead=useCallback((id:number)=>{const n=Math.max(readRef.current,storedCursor(readKey),id);readRef.current=n;setReadId(n);try{localStorage.setItem(readKey,String(n))}catch{}},[readKey]);
 const noteIncoming=useCallback((id:number)=>{latestOtherRef.current=Math.max(latestOtherRef.current,id);setLatestOther(latestOtherRef.current)},[]);
 useEffect(()=>{const onStorage=(e:StorageEvent)=>{if(e.key===readKey){readRef.current=Math.max(readRef.current,storedCursor(readKey));setReadId(readRef.current)}};window.addEventListener('storage',onStorage);return()=>window.removeEventListener('storage',onStorage)},[readKey]);
 useEffect(()=>{if(!toast)return;const timer=window.setTimeout(()=>setToast(null),3000);return()=>window.clearTimeout(timer)},[toast?.id]);

 const [open,setOpen]=useState(false),[subscribed,setSubscribed]=useState(false),[messages,setMessages]=useState<ChatMessage[]>([]),[before,setBefore]=useState<number|null>(null),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(false),[sending,setSending]=useState(false),[error,setError]=useState(''),[draft,setDraft]=useState(''),[newBelow,setNewBelow]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),scroller=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null),opened=useRef(false),epoch=useRef(0),fetching=useRef(false),sendBusy=useRef(false),ready=useRef(false),scrollPlan=useRef<{bottom?:boolean;height?:number;top?:number}|null>(null),retry=useRef<{text:string;clientId:string}|null>(null);
 const nearBottom=()=>{const e=scroller.current;return !e||e.scrollHeight-e.clientHeight-e.scrollTop<100};
 const toBottom=()=>{const e=scroller.current;if(e)e.scrollTop=e.scrollHeight;setNewBelow(false);if(opened.current&&!fetching.current)markRead(latestOtherRef.current)};
 const latest=useCallback(async()=>{
  if(!opened.current||!ready.current)return;
  const generation=++epoch.current;fetching.current=true;setLoading(true);setError('');setBefore(null);setHasMore(false);setMessages([]);
  try{const page=await request<ChatPage>('/api/chat/messages');if(generation!==epoch.current||!opened.current)return;scrollPlan.current={bottom:true};setMessages(old=>merge(page.messages,old));setBefore(page.before);setHasMore(page.hasMore);const seen=Math.max(0,...page.messages.filter(m=>m.senderId!==userId).map(m=>m.id));noteIncoming(seen);markRead(latestOtherRef.current)}
  catch(e){if(generation===epoch.current)setError(String((e as Error).message))}
  finally{if(generation===epoch.current){fetching.current=false;setLoading(false)}}
 },[markRead,noteIncoming,userId]);
 useEffect(()=>{
  setSubscribed(false);ready.current=false;
  if(!socket||!connected)return;
  let active=true;
  const onMessage=(message:ChatMessage)=>{
   if(!active)return;
   const incoming=message.senderId!==userId;
   if(incoming)noteIncoming(message.id);
   if(!opened.current){if(incoming&&message.id>readRef.current&&document.visibilityState==='visible')setToast(message);return}
   if(nearBottom()){scrollPlan.current={bottom:true};if(incoming&&!fetching.current)markRead(message.id)}else if(incoming)setNewBelow(true);
   setMessages(old=>merge(old,[message]));
  };
  socket.on('chat:message',onMessage);
  socket.timeout(2500).emit('chat:subscribe',(err:Error|null,result?:{ok:boolean;latestOtherId?:number})=>{if(!active)return;if(err||!result?.ok){setError('Chat connection unavailable. Refresh or reconnect.');return}ready.current=true;setSubscribed(true);if(Number.isSafeInteger(result.latestOtherId))noteIncoming(result.latestOtherId!);if(opened.current)void latest()});
  return()=>{active=false;ready.current=false;socket.off('chat:message',onMessage);if(socket.connected)socket.emit('chat:unsubscribe');++epoch.current;fetching.current=false;setLoading(false)};
 },[socket,connected,userId,latest,markRead,noteIncoming]);
 useLayoutEffect(()=>{const e=scroller.current,p=scrollPlan.current;if(!e||!p)return;scrollPlan.current=null;if(p.bottom)toBottom();else if(p.height!==undefined)e.scrollTop=(p.top??0)+e.scrollHeight-p.height},[messages,open]);
 const show=()=>{opened.current=true;setOpen(true);setToast(null);setError('');setNewBelow(false);dialog.current?.showModal();if(ready.current)void latest()};
 const close=()=>{dialog.current?.close()};
 const closed=()=>{opened.current=false;++epoch.current;fetching.current=false;setOpen(false);setMessages([]);setBefore(null);setHasMore(false);setLoading(false);setNewBelow(false);trigger.current?.focus()};
 const older=async()=>{
  if(fetching.current||!hasMore||before===null||!ready.current||!opened.current)return;
  const generation=epoch.current;fetching.current=true;setLoading(true);setError('');
  try{const page=await request<ChatPage>('/api/chat/messages?before='+before);if(generation!==epoch.current||!opened.current)return;const el=scroller.current;if(el)scrollPlan.current={height:el.scrollHeight,top:el.scrollTop};setMessages(old=>merge(page.messages,old));setBefore(page.before);setHasMore(page.hasMore)}
  catch(e){if(generation===epoch.current)setError((e as Error).message)}
  finally{if(generation===epoch.current){fetching.current=false;setLoading(false)}}
 };
 const send=async()=>{
  const text=draft.trim();if(!text||!connected||!subscribed||sendBusy.current||text.length>CHAT_MAX_LENGTH)return;
  const attempt=retry.current?.text===text?retry.current:{text,clientId:uid()};retry.current=attempt;sendBusy.current=true;setSending(true);setError('');
  try{const m=await request<ChatMessage>('/api/chat/messages',attempt);retry.current=null;setDraft(old=>old.trim()===text?'':old);if(opened.current){scrollPlan.current={bottom:true};setMessages(old=>merge(old,[m]));input.current?.focus()}}
  catch(e){setError((e as Error).message)}
  finally{sendBusy.current=false;setSending(false)}
 };
 useEffect(()=>{if(!open)return;const vv=window.visualViewport,el=dialog.current;if(!vv||!el)return;const resize=()=>{el.style.setProperty('--chat-height',vv.height+'px');el.style.setProperty('--chat-keyboard',Math.max(0,window.innerHeight-vv.height-vv.offsetTop)+'px')};resize();vv.addEventListener('resize',resize);vv.addEventListener('scroll',resize);return()=>{vv.removeEventListener('resize',resize);vv.removeEventListener('scroll',resize);el.style.removeProperty('--chat-height');el.style.removeProperty('--chat-keyboard')}},[open]);
 return <>
 <button ref={trigger} type="button" className="team-chat-trigger" aria-label={unread?'Team chat, unread messages':'Team chat'} title="Team chat" onClick={show}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7A8.38 8.38 0 0 1 4 11.5a8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z"/><path d="M8 11.5h8M8 14.5h5"/></svg>{unread&&<span className="team-chat-badge" aria-hidden="true"/>}</button>
 {toast&&!open&&<div className="team-chat-toast" role="status" aria-live="polite"><button type="button" className="team-chat-toast-body" onClick={show} aria-label={'Open chat: '+toast.senderLabel+' sent a message'}><span className="team-chat-toast-icon" aria-hidden="true">●</span><span className="team-chat-toast-copy"><b>{toast.senderLabel}</b><span>{toast.text}</span></span><span className="team-chat-toast-open" aria-hidden="true">›</span></button><button type="button" className="team-chat-toast-close" aria-label="Dismiss chat preview" onClick={()=>setToast(null)}>×</button></div>}
 <dialog ref={dialog} className="team-chat" aria-labelledby="team-chat-title" onClose={closed} onKeyDown={e=>e.stopPropagation()}>
 <header className="team-chat-head"><div><h2 id="team-chat-title">Team chat</h2><p><span className={'chat-dot '+(connected&&subscribed?'online':'')}/>{connected&&subscribed?'Live · session members only':'Connecting · messages paused'}</p></div><button className="ghost team-chat-close" onClick={close} aria-label="Close team chat">×</button></header>
 <div className="team-chat-notice">Private to signed-in team members. Messages are retained; do not post participant data.</div>
 <div className="team-chat-log" ref={scroller} role="log" aria-label="Chat messages" aria-live="polite" onScroll={e=>{if(nearBottom()){setNewBelow(false);if(!fetching.current)markRead(latestOtherRef.current)}if(e.currentTarget.scrollTop<40&&e.currentTarget.scrollHeight>e.currentTarget.clientHeight+80&&!fetching.current&&hasMore)void older()}}>
 {hasMore&&<button className="team-chat-older ghost" disabled={loading||!subscribed} onClick={()=>void older()}>{loading?'Loading…':'Load older messages'}</button>}
 {!hasMore&&messages.length>0&&!loading&&<p className="chat-history-start">Beginning of chat</p>}
 {loading&&!messages.length&&<p className="chat-history-start">Loading messages…</p>}
 {!loading&&!messages.length&&!error&&<p className="chat-empty">No messages yet. Send a quick note to your team.</p>}
 {messages.map((m,i)=><div key={m.id}>{(i===0||day(messages[i-1].createdAt)!==day(m.createdAt))&&<p className="chat-day">{day(m.createdAt)}</p>}<article className={'chat-message '+(m.senderId===userId?'own':'')}><div className="chat-message-meta"><b>{m.senderId===userId?'You':m.senderLabel}</b><time dateTime={new Date(m.createdAt).toISOString()}>{time(m.createdAt)}</time></div><div className="chat-bubble">{m.text}</div></article></div>)}
 </div>
 {newBelow&&<button className="chat-new primary" onClick={toBottom}>↓ New messages</button>}
 {error&&<div className="chat-error" role="alert">{error}{!loading&&connected&&subscribed&&messages.length===0&&<button className="ghost" onClick={()=>void latest()}>Retry history</button>}</div>}
 <form className="team-chat-composer" onSubmit={e=>{e.preventDefault();void send()}}><textarea ref={input} aria-label="Message" placeholder={connected&&subscribed?'Message the team…':'Reconnecting…'} rows={2} maxLength={CHAT_MAX_LENGTH} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}}/><button type="submit" className="primary" aria-label="Send message" disabled={!connected||!subscribed||!draft.trim()||sending}>{sending?'…':<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/></svg>}</button></form>
 </dialog></>
}
