import {useState,useEffect,useLayoutEffect,useRef,useCallback,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import Reveal from 'reveal.js';
import 'reveal.js/dist/reveal.css';
import '@fontsource-variable/baloo-2';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import {io,type Socket} from 'socket.io-client';
import {SlideContent,Preview} from './Slide.tsx';
import {Authoring} from './Authoring.tsx';
import {OfflinePanel} from './Offline.tsx';
import {InstallPrompt} from './InstallPrompt.tsx';
import {useSlideComments} from './ReviewComments.tsx';
import {ScriptReader} from './ScriptReader.tsx';
import {SpeakerNotes,SpeakerLabel} from './SpeakerNotes.tsx';
import {DefenseSearch} from './DefenseSearch.tsx';
import {TeamChat} from './TeamChat.tsx';
import {GoogleLogin} from './GoogleLogin.tsx';
import {IconPlay,IconPrev,IconNext,IconEye,IconEyeOff,IconMenu,IconMonitor,IconPhone,IconExternal,IconCopy} from './ui/Icons.tsx';
import {step,cueCount,type PublicDeck,type Role,type State,type Command,type Result} from '../shared/types.ts';
import './styles.css';
import './authoring.css';
import './templates.css';
type User={id:string;role:Role;label:string};
type Device={id:string;role:Role;label:string;expires:number;revoked:number};
async function api<T>(path:string,body?:unknown):Promise<T>{const r=await fetch(path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok){let error='Request failed ('+r.status+')';try{error=(await r.json()).error||error}catch{}throw Error(error)}return r.json()}
function uid(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}
const studioPath='/studio';
const studioTitle='Presentation Studio';
const path=location.pathname.replace(/\/$/,'')||'/studio';
const route=path===studioPath?'/studio':path;
if(path==='/studio'&&location.pathname!==studioPath)history.replaceState(null,'',studioPath+location.search+location.hash);
function BrandMark(){return <img className="brand-mark" src="/assets/studio-icon.svg" alt="" aria-hidden="true"/>}
const EMPTY_REMOTE_NOTES:Record<string,string>={};
const roleLabel:Record<Role,string>={owner:'Host',presenter:'Presenter',controller:'Controller',viewer:'Viewer'};

function Header({user,connected,latency,remoteTools,reviewTools,remoteSearch,remoteChat}:{user:User;connected:boolean;latency:number|null;remoteTools?:ReactNode;reviewTools?:ReactNode;remoteSearch?:ReactNode;remoteChat?:ReactNode}){
 const links:[string,string][]=[[studioPath,'Studio'],['/presenter','Presenter'],['/remote','Remote']];
 if(['owner','presenter'].includes(user.role))links.push(['/script','Script']);
 if(user.role==='owner')links.push(['/draft','Edit'],['/review','History'],['/session','Session']);
 const navLinks=links.map(([href,label])=><a key={href} href={href} aria-current={(href===studioPath?route==='/studio':route===href)?'page':undefined}>{label}</a>);
 const signOut=async()=>{await api('/api/logout',{});location.href=studioPath};
 const menu=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{const close=(e:PointerEvent)=>{const m=menu.current;if(m?.open&&!m.contains(e.target as Node))m.open=false};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);
 return <header className={'topbar'+(route==='/remote'?' remote-topbar':'')}>
  <a className="brand" href={studioPath}><BrandMark/><span className="brand-name">{studioTitle}</span></a>
  <nav className="topnav" aria-label="Workspace">{navLinks}</nav>
  <div className="top-status">{reviewTools}
   <span className={'connection '+(connected?'online':'offline')}><i aria-hidden="true"/><span role="status">{connected?'Connected':'Disconnected'}</span>{latency!==null&&connected&&<small className="latency">{latency} ms</small>}</span>
   <span className="role-badge" title={'Signed in as '+roleLabel[user.role]}>{roleLabel[user.role]}</span>
   {user.role!=='viewer'&&<button className="signout ghost" onClick={signOut}>Sign out</button>}
   {route!=='/studio'&&route!=='/remote'&&<a className="button primary present-button" href="/display" target="_blank" rel="noreferrer"><IconPlay size={14}/>Present<span className="visually-hidden"> (audience display opens in a new tab)</span></a>}
   {remoteSearch}{remoteChat}<details className="nav-menu" ref={menu} onKeyDown={e=>{const m=menu.current;if(e.key==='Escape'&&m?.open){m.open=false;m.querySelector('summary')?.focus()}}}>
    <summary><IconMenu/><span className="visually-hidden">Menu</span></summary>
    <div className="nav-menu-panel"><nav aria-label="Workspace menu">{navLinks}{route==='/remote'&&<a href="/display" target="_blank" rel="noreferrer"><IconPlay size={16}/>Present</a>}</nav>{remoteTools&&<div className="remote-menu-tools">{remoteTools}</div>}<div className="nav-menu-footer"><span className="role-badge">{roleLabel[user.role]}</span>{user.role!=='viewer'&&<button className="ghost" onClick={signOut}>Sign out</button>}</div></div>
   </details>
  </div>
 </header>
}

function Login({message,onLogin,teamOnly=false}:{message:string;onLogin:()=>void;teamOnly?:boolean}){const [key,setKey]=useState(''),[error,setError]=useState(message),[pending,setPending]=useState(false);
 return <main className="login-page"><div className="login-card">
  <div className="login-brand"><BrandMark/><span>{studioTitle}</span></div>
  <div className="login-copy"><h1>{teamOnly?'Team presentation':'Join presentation'}</h1><p>{teamOnly?'Sign in with an approved team account, or ask the host for a pairing link.':'Ask the host for a one-time pairing QR code. Host operators can sign in with their local owner key.'}</p></div>
  <GoogleLogin onLogin={onLogin}/>
  <details className="local-login"><summary>Use host key / offline login</summary><form onSubmit={async e=>{e.preventDefault();setPending(true);try{await api('/api/owner/login',{key});setKey('');onLogin()}catch(e){setError(String(e))}finally{setPending(false)}}}><label>Owner key<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} required/></label><button className="primary" disabled={pending}>{pending?'Signing in…':'Sign in as host'}</button></form></details>
  {error&&<p className="error" role="alert">{error}</p>}
  {!teamOnly&&<a className="login-alt" href="/display">Open audience display instead <IconExternal size={14}/></a>}
 </div></main>}

function CenterMessage({title,children}:{title?:string;children?:ReactNode}){return <main className="center"><div className="center-card"><BrandMark/>{title&&<h1>{title}</h1>}{children}</div></main>}

function RemotePopover(){
 const panel=useRef<HTMLDetailsElement>(null),input=useRef<HTMLInputElement>(null),[status,setStatus]=useState('');
 const url=new URL('/remote',location.origin).href;
 const close=()=>{if(panel.current)panel.current.open=false};
 useEffect(()=>{const outside=(e:PointerEvent)=>{if(panel.current?.open&&!panel.current.contains(e.target as Node))close()};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside)},[]);
 const copy=async()=>{try{await navigator.clipboard.writeText(url);setStatus('Link copied')}catch{input.current?.focus();input.current?.select();setStatus('Select and copy the link manually.')}};
 return <details className="studio-remote-popover" ref={panel} onToggle={()=>{if(!panel.current?.open)setStatus('')}} onKeyDown={e=>{if(e.key==='Escape'&&panel.current?.open){e.stopPropagation();close();panel.current.querySelector('summary')?.focus()}}}>
  <summary className="button"><IconPhone size={20}/>Remote</summary>
  <div className="studio-remote-panel" aria-label="Remote link"><h2>Universal remote</h2><p>Open on a phone or share with your team. Sign-in or device pairing is required.</p><input ref={input} readOnly value={url} aria-label="Remote URL" onFocus={e=>e.target.select()}/><div className="remote-link-actions"><button onClick={copy}><IconCopy size={16}/>Copy link</button><a className="button primary" href={url} target="_blank" rel="noopener noreferrer" onClick={close}>Open remote <IconExternal size={15}/></a></div>{status&&<p role="status" className="remote-copy-status">{status}</p>}</div>
 </details>
}

function App(){
 const [deck,setDeck]=useState<PublicDeck|null>(null),[user,setUser]=useState<User|null>(null),[state,setState]=useState<State|null>(null),[connected,setConnected]=useState(false),[latency,setLatency]=useState<number|null>(null),[notice,setNotice]=useState(''),[error,setError]=useState(''),[pending,setPending]=useState(false),[notes,setNotes]=useState<Record<string,string>>({}),[local,setLocal]=useState(false),[localState,setLocalState]=useState<State|null>(null);
 const [notesRevision,setNotesRevision]=useState<string|null>(null);
 const socket=useRef<Socket|null>(null),currentRef=useRef<State|null>(null),pendingRef=useRef(false),deckRef=useRef<PublicDeck|null>(null),latestRef=useRef<State|null>(null),refreshingRef=useRef(false);
 const [previewId,setPreviewId]=useState<string|null>(null),[studioFullscreen,setStudioFullscreen]=useState(false);
 const previewViewport=useRef<HTMLDivElement>(null),presentDialog=useRef<HTMLDialogElement>(null),offlineDialog=useRef<HTMLDialogElement>(null),enteredFullscreen=useRef(false),previewIdRef=useRef<string|null>(null);
 const selectPreview=useCallback((id:string)=>{previewIdRef.current=id;setPreviewId(id);const el=previewViewport.current,i=deckRef.current?.slides.findIndex(s=>s.id===id)??-1;if(el&&i>=0)el.scrollLeft=i*el.clientWidth},[]);
 const review=useSlideComments(deck,route==='/studio'&&!studioFullscreen&&!!user&&['owner','presenter'].includes(user.role),selectPreview);
 const leaveStudioPresentation=useCallback(()=>{enteredFullscreen.current=false;setStudioFullscreen(false);setLocal(false);setLocalState(null);if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})},[]);
 useEffect(()=>{const changed=()=>{if(document.fullscreenElement)enteredFullscreen.current=true;else if(enteredFullscreen.current)leaveStudioPresentation()};document.addEventListener('fullscreenchange',changed);return()=>document.removeEventListener('fullscreenchange',changed)},[leaveStudioPresentation]);
 useLayoutEffect(()=>{if(route==='/studio'&&!studioFullscreen&&state&&deck)selectPreview(state.slideId)},[state?.slideId,deck?.revision,studioFullscreen,selectPreview]);
 useLayoutEffect(()=>{const el=previewViewport.current;if(!el||!deck||studioFullscreen)return;let width=el.clientWidth;const ro=new ResizeObserver(()=>{if(el.clientWidth===width)return;width=el.clientWidth;const i=deck.slides.findIndex(s=>s.id===previewIdRef.current);if(i>=0)el.scrollLeft=i*width});ro.observe(el);return()=>ro.disconnect()},[deck?.revision,studioFullscreen]);
 useEffect(()=>{const el=previewViewport.current;if(!el||!deck||studioFullscreen)return;const wheel=(e:WheelEvent)=>{if(e.ctrlKey||e.metaKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;e.preventDefault();const unit=e.deltaMode===1?16:e.deltaMode===2?el.clientWidth:1;el.scrollLeft+=e.deltaY*unit};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)},[deck?.revision,studioFullscreen]);

 const accept=useCallback((s:State)=>{
 const last=latestRef.current;if(last&&last.revision>s.revision)return;
 latestRef.current=s;
 if(deckRef.current?.revision===s.deckRevision){currentRef.current=s;setState(s);return}
 if(refreshingRef.current)return;refreshingRef.current=true;
 void (async()=>{try{
 for(let attempt=0;attempt<4;attempt++){
 const pair=await api<{deck:PublicDeck;state:State}>('/api/current');
 if(!latestRef.current||pair.state.revision>=latestRef.current.revision)latestRef.current=pair.state;
 const newest=latestRef.current;
 if(pair.deck.revision!==newest.deckRevision)continue;
 deckRef.current=pair.deck;currentRef.current=newest;setDeck(pair.deck);setState(newest);
 setLocalState(old=>{if(!old)return old;const selected=pair.deck.slides.find(x=>x.id===old.slideId)||pair.deck.slides.find(x=>!x.appendix)!;return {...old,deckRevision:pair.deck.revision,slideId:selected.id,cue:selected.id===old.slideId?Math.min(old.cue,cueCount(selected)):0}});
 setNotice('');break
 }
 }catch(e){if(String(e).includes('Team access required')){setDeck(null);deckRef.current=null;setState(null);setNotes({});setError('Error: Team access required')}else setNotice('Synchronizing deck; will retry on reconnect.')}finally{refreshingRef.current=false}})();
 },[]);
 useEffect(()=>{void (async()=>{try{
 const fragment=new URLSearchParams(location.hash.slice(1)),pair=fragment.get('pair'),key=fragment.get('owner');
 if(pair||key){history.replaceState(null,'',location.pathname+location.search);try{if(pair)await api('/api/pair/redeem',{code:pair});else await api('/api/owner/login',{key})}catch(e){setNotice(String(e))}}
 const u=await api<User>('/api/me');setUser(u);const {deck:d,state:s}=route==='/offline'?await Promise.all([api<PublicDeck>('/api/deck'),api<State>('/api/state')]).then(([deck,state])=>({deck,state})):await api<{deck:PublicDeck;state:State}>('/api/current');deckRef.current=d;setDeck(d);accept(s);if(route==='/offline'){setLocal(true);setLocalState({...s,blackout:false})}
 }catch(e){setError(String(e))}})()},[]);
 useEffect(()=>{if(!deck||!user||route==='/offline'||route==='/export')return;const client=io({autoConnect:false,reconnection:true,reconnectionDelay:300,reconnectionDelayMax:2000});socket.current=client;
 let alive=true;
 const refreshMe=async()=>{try{const me=await api<User>('/api/me');if(alive&&me.role!==user.role){if(deckRef.current?.access==='team'&&me.role==='viewer'){setDeck(null);deckRef.current=null;setState(null);setError('Error: Team access required')}setUser(me);setNotes({})}}catch{}};
 const sync=()=>{setConnected(false);if(!client.connected)return;client.timeout(1500).emit('snapshot',(err:Error|null,s:State)=>{if(!alive)return;if(!err){accept(s);setConnected(true)}else setNotice('Resynchronization failed');void refreshMe()})};
 client.on('connect',sync);client.on('state',(s:State)=>{accept(s);if(client.connected)setConnected(true)});client.on('disconnect',()=>{if(!alive)return;setConnected(false);setLatency(null);pendingRef.current=false;setPending(false);setNotes({});void refreshMe()});client.on('connect_error',()=>setConnected(false));
 const wake=()=>{if(document.visibilityState==='visible')sync();else{setConnected(false);setLatency(null)}};document.addEventListener('visibilitychange',wake);window.addEventListener('focus',sync);
 const ping=setInterval(()=>{if(!client.connected||document.hidden)return;const start=performance.now();client.timeout(1300).emit('ping-check',(err:Error|null)=>{if(!err){setLatency(Math.round(performance.now()-start));if(latestRef.current?.deckRevision!==deckRef.current?.revision&&latestRef.current)accept(latestRef.current)}else setLatency(null)})},1800);
 client.connect();return()=>{alive=false;clearInterval(ping);document.removeEventListener('visibilitychange',wake);window.removeEventListener('focus',sync);client.disconnect();socket.current=null}
 },[!!deck,user?.role,accept]);
 useEffect(()=>{setNotesRevision(null);if(!['/presenter','/studio','/remote'].includes(route)||!connected||!user||!['owner','presenter'].includes(user.role)){setNotes({});return}let canceled=false;api<Record<string,string>>('/api/notes').then(n=>{if(!canceled){setNotes(n);setNotesRevision(deck?.revision||null)}}).catch(()=>{if(!canceled)setNotes({})});return()=>{canceled=true}},[connected,user?.role,deck?.revision]);
 const send=useCallback((action:Command['action'],slideId?:string,expected?:{slideId:string;cue:number;deckRevision:string})=>{
 const s=local?localState:currentRef.current,d=deckRef.current;if(!s||!d)return;
 if(expected&&(s.slideId!==expected.slideId||s.cue!==expected.cue||s.deckRevision!==expected.deckRevision))return;
 const cmd:Command={id:uid(),baseRevision:s.revision,deckRevision:s.deckRevision,action,slideId};
 if((action==='next'||action==='prev')&&!step(d,s,cmd))return;
 if(local){const next=step(d,s,cmd);if(next)setLocalState(next);return}
 const client=socket.current;if(!client?.connected||!connected||pendingRef.current||document.hidden||!user||user.role==='viewer')return;
 pendingRef.current=true;setPending(true);setNotice('');
 client.volatile.timeout(1800).emit('command',cmd,(err:Error|null,result:Result)=>{pendingRef.current=false;setPending(false);if(err){setNotice('Command not confirmed. Resync before retrying.');setConnected(false);client.timeout(1500).emit('snapshot',(e:Error|null,s:State)=>{if(!e){accept(s);setConnected(true)}});return}accept(result.state);if(!result.ok)setNotice(result.reason||'Command rejected')});
 },[connected,user?.role,local,localState,accept]);
 useEffect(()=>{if(!['/display','/offline','/presenter','/remote','/studio'].includes(route)||(route==='/studio'&&!studioFullscreen&&(!user||user.role==='viewer')))return;
 const key=(e:KeyboardEvent)=>{if(studioFullscreen&&e.key==='Escape'&&!document.fullscreenElement){e.preventDefault();leaveStudioPresentation();return}
 if(presentDialog.current?.open||offlineDialog.current?.open||document.querySelector('dialog.remote-defense-search[open],dialog.team-chat[open]')||(e.target as HTMLElement)?.closest('.studio-primary-frame,.studio-remote-popover,.review-sidebar,.comment-toolbar,.slide-context-menu')||e.repeat||e.ctrlKey||e.metaKey||e.altKey||['INPUT','TEXTAREA','SELECT','BUTTON','VIDEO'].includes((e.target as HTMLElement)?.tagName))return;
 if(e.key==='f'||e.key==='F'){if(route==='/display'||route==='/offline'||studioFullscreen){e.preventDefault();void toggleFull();}return}
 if(['ArrowRight','PageDown',' ','ArrowDown'].includes(e.key)){e.preventDefault();send('next')}else if(['ArrowLeft','PageUp','ArrowUp'].includes(e.key)){e.preventDefault();send('prev')}else if(e.key==='b'||e.key==='B'){e.preventDefault();send('blackout')}};
 window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)
 },[send,user?.role,studioFullscreen,leaveStudioPresentation]);
 // Presentation-only: keep the current slide centred in the presenter filmstrip without scrolling the page.
 useEffect(()=>{const strip=document.querySelector<HTMLElement>('.slide-overview.filmstrip'),el=strip?.querySelector<HTMLElement>('.slide-thumb.selected');if(!strip||!el)return;strip.scrollTo({left:el.offsetLeft-(strip.clientWidth-el.clientWidth)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})},[state?.slideId,deck?.revision,user?.role,previewId,studioFullscreen]);
 useEffect(()=>{if(route==='/remote')window.scrollTo({top:0,behavior:'instant'})},[state?.slideId]);
 if(error==='Error: Team access required')return <Login teamOnly message={notice} onLogin={()=>location.reload()}/>;
 if(error)return <CenterMessage title="Cannot load presentation"><p>{error}</p><button className="primary" onClick={()=>location.reload()}>Retry</button></CenterMessage>;
 if(!deck||!user||!state)return <CenterMessage><p role="status">Loading local presentation…</p></CenterMessage>;
 if(state.deckRevision!==deck.revision)return <CenterMessage><p role="status">Synchronizing presentation…</p></CenterMessage>;
 const effective=local&&localState?localState:state;
 const slide=deck.slides.find(s=>s.id===effective.slideId)!;
 const index=deck.slides.indexOf(slide);const regular=deck.slides.filter(s=>Boolean(s.appendix)===Boolean(slide.appendix)),ri=regular.indexOf(slide),next=ri>=0?regular[ri+1]:undefined;
 const canPrev=state.cue>0||ri>0,canNext=state.cue<cueCount(slide)||!!next;
 const allowed=(user.role!=='viewer'&&connected&&!pending)||local;
 if(route==='/export')return <main className="print-deck">{deck.slides.map((s,i)=><section className="print-slide" key={s.id}><SlideContent slide={s} index={i} cue={s.active??0} mediaBase={'/media/'+deck.revision}/></section>)}</main>;
 if(route==='/display'||route==='/offline'||studioFullscreen)return <Display deck={deck} state={effective} connected={connected} local={local} onLocal={()=>{setLocalState(state);setLocal(true)}} onSync={()=>{setLocal(false);setLocalState(null)}} onStep={send} onExit={studioFullscreen?leaveStudioPresentation:undefined}/>;
 if(['/presenter','/remote','/session','/draft','/review','/script'].includes(route)&&user.role==='viewer')return <Login message={notice} onLogin={()=>location.reload()}/>;
 if(route==='/script')return ['owner','presenter'].includes(user.role)?<ScriptReader deck={deck} state={state} connected={connected}/>:<CenterMessage title="Presenter access required"><p>Speaker scripts are private to hosts and presenters.</p><a className="button" href="/remote">Open remote</a></CenterMessage>;
 if(route==='/presenter'&&user.role==='controller')return <CenterMessage title="Presenter access required"><p>Your controller can navigate without accessing private scripts.</p><a className="button primary" href="/remote">Open remote</a></CenterMessage>;
 if(route==='/draft'||route==='/review')return user.role==='owner'?<><Header user={user} connected={connected} latency={latency}/><Authoring mode={route==='/draft'?'draft':'review'} live={deck}/></>:<CenterMessage title="Host access required"/>;
 if(route==='/session'&&user.role!=='owner')return <CenterMessage title="Host access required"><a className="button primary" href="/remote">Open remote</a></CenterMessage>;
 const media='/media/'+deck.revision;
 const position=`${index+1}/${deck.slides.length} · cue ${state.cue+1}/${cueCount(slide)+1}`;
 const linkState=!connected?'Reconnecting — controls paused':pending?'Sending…':'Connected'+(latency!==null?' · '+latency+' ms':'');
 const prevButton=<button className="transport-prev" disabled={!allowed||!canPrev} aria-label="Previous cue" onClick={()=>send('prev')}><IconPrev size={22}/><span>Previous</span></button>;
 const nextButton=<button className="primary transport-next" disabled={!allowed||!canNext} aria-label="Next cue" onClick={()=>send('next')}><span>Next</span><IconNext size={22}/></button>;
 const blackoutButton=<button className={'transport-blackout'+(state.blackout?' active':'')} disabled={!allowed} aria-label="Toggle blackout" aria-pressed={state.blackout} onClick={()=>send('blackout')}>{state.blackout?<IconEye/>:<IconEyeOff/>}<span>{state.blackout?'Restore':'Blackout'}</span></button>;
 const overview=(variant:string)=><div className={'slide-overview '+variant+(connected?'':' locked')}>{deck.slides.map((s,i)=><button className={'slide-thumb '+(s.id===slide.id?'selected':'')} key={s.id} aria-label={"Jump to "+(s.appendix?"Appendix · ":"")+s.title} aria-current={s.id===slide.id?'true':undefined} disabled={!allowed} onClick={()=>send('jump',s.id)}><Preview slide={s} cue={s.id===slide.id?state.cue:0} index={i} mediaBase={media}/><span><code>{String(i+1).padStart(2,'0')}</code> {s.appendix?'Appendix · ':''}{s.title}</span></button>)}</div>;
 const previewSlide=route==='/studio'?(deck.slides.find(s=>s.id===previewId)||slide):slide;
 const previewIndex=deck.slides.indexOf(previewSlide);
 const studioOverview=<div className="slide-overview filmstrip">{deck.slides.map((s,i)=><button className={'slide-thumb '+(s.id===previewSlide.id?'selected':'')} key={s.id} aria-label={"Jump to "+(s.appendix?"Appendix · ":"")+s.title} aria-current={s.id===previewSlide.id?'true':undefined} onClick={()=>{selectPreview(s.id);if(allowed&&s.id!==slide.id)send('jump',s.id)}}><Preview slide={s} cue={s.id===slide.id?state.cue:0} index={i} mediaBase={media}/><span><code>{String(i+1).padStart(2,'0')}</code> {s.appendix?'Appendix · ':''}{s.title}</span></button>)}</div>;
 const startFullscreen=()=>{
  presentDialog.current?.close();
  enteredFullscreen.current=false;
  setStudioFullscreen(true);
  if(document.documentElement.requestFullscreen)void document.documentElement.requestFullscreen().catch(()=>{});
 };
 const openPresenter=()=>{
  presentDialog.current?.close();
  if(['owner','presenter'].includes(user.role))window.open('/display','_blank','noopener,noreferrer');
  location.assign('/presenter');
 };
 const noticeBar=notice&&<div className="notice" role="status"><span>{notice}</span><button className="ghost" onClick={()=>setNotice('')}>Dismiss</button></div>;
 const blackoutChip=state.blackout&&<span className="state-chip danger" role="status"><IconEyeOff size={14}/>Audience screen blacked out</span>;
 let body:ReactNode;
 if(route==='/session')body=<main className="workspace">{noticeBar}<SessionPanel/></main>;
 else if(route==='/presenter')body=<main className="workspace presenter-workspace">{noticeBar}
  <div className="console-bar">
   <div className="console-title"><h1>Presentation console</h1><span className="release-pill">Synced · {deck.revision.slice(0,8)}</span></div>
   <div className="console-state">{blackoutChip}{!connected&&<span className="state-chip warn" role="status">Reconnecting — controls paused</span>}</div>
   <div className={'transport'+(pending?' is-pending':'')}>{prevButton}{nextButton}{blackoutButton}</div>
  </div>
  <div className="console-grid">
   <section className="console-current" aria-labelledby="current-title">
    <div className="stage"><Preview slide={slide} cue={state.cue} index={index} mediaBase={media}/></div>
    <div className="slide-caption"><span className="caption-label">Current</span><h2 id="current-title" className="current-title">{slide.title}</h2><code className="position">{position}</code></div>
   </section>
   <aside className="console-side" aria-label="Upcoming and script">
    <section className="panel next-panel" aria-labelledby="next-title"><div className="panel-heading"><span>Next slide</span></div>{next?<Preview slide={next} index={deck.slides.indexOf(next)} mediaBase={media}/>:<div className="empty-preview">End of main deck</div>}<h2 id="next-title" className="next-title">{next?.title||(slide.appendix?'End of appendices':'Questions / appendix')}</h2></section>
    <section className="panel notes" aria-labelledby="script-title"><h2 id="script-title" className="panel-heading">Private script</h2><SpeakerNotes note={notes[slide.id]}/></section>
   </aside>
  </div>
  <section className="overview-section" aria-labelledby="overview-title"><div className="section-heading"><h2 id="overview-title">Slide overview</h2><small>Main and appendix sequences stay separate. Jump directly to enter or leave appendices.</small></div>{overview('filmstrip')}</section>
 </main>;
 else if(route==='/remote')body=<main className="workspace remote-workspace">{noticeBar}
  <h1 className="visually-hidden">Control the presentation</h1>{blackoutChip}
  <section className="panel remote-current remote-preview-pair" aria-labelledby="current-title">
   <div className="remote-preview-current">
    <div className="panel-heading"><span>Current</span><code>{position}</code></div>
    <Preview slide={slide} cue={state.cue} index={index} mediaBase={media}/>
    <h2 id="current-title" className="current-title">{slide.title}</h2>
   </div>
   <aside className="remote-up-next" aria-label="Next slide preview"><div className="panel-heading"><span>Up next</span>{next&&<code>{deck.slides.indexOf(next)+1}</code>}</div>{next?<><div className="remote-next-art"><Preview slide={next} index={deck.slides.indexOf(next)} mediaBase={media}/></div><h3>{next.title}</h3><SpeakerLabel note={notes[next.id]}/></>:<p className="remote-end-note">{slide.appendix?'End of appendices':'End of main deck'}</p>}</aside>
  </section>
  {['owner','presenter'].includes(user.role)?<section className="panel remote-script" aria-labelledby="remote-script-title"><div className="remote-script-heading"><h2 id="remote-script-title">Speaker script</h2><a href="/script">Reading mode <IconExternal size={14}/></a></div><SpeakerNotes note={notesRevision===deck.revision?notes[slide.id]:undefined} large control={{slide,cue:state.cue,enabled:allowed&&connected&&notesRevision===deck.revision,onAdvance:target=>{if(target===state.cue+1&&target<=cueCount(slide))send('next',undefined,{slideId:slide.id,cue:state.cue,deckRevision:deck.revision})}}} fallback={!connected?'Reconnecting. Private scripts will return when the connection is restored.':'Loading speaker notes...'}/></section>:<section className="panel remote-script-restricted"><b>Presenter script</b><p>Pair as a Presenter or sign in as a host to read the private speaker notes.</p></section>}
  <div className={'remote-fabs'+(pending?' is-pending':'')} role="group" aria-label="Presentation controls">
   <button className="remote-fab remote-fab-prev" disabled={!allowed||!canPrev} aria-label="Previous cue" title="Previous" onClick={()=>send('prev')}><IconPrev size={27}/></button>
   <button className="remote-fab remote-fab-next" disabled={!allowed||!canNext} aria-label="Next cue" title="Next" onClick={()=>send('next')}><IconNext size={27}/></button>
  </div>
  <section className="overview-section" aria-labelledby="overview-title"><div className="section-heading"><h2 id="overview-title">Slide overview</h2><small>Main and appendix sequences stay separate. Jump directly to enter or leave appendices.</small></div>{overview('grid')}</section>
 </main>;
 else body=<main className="workspace studio-workspace">{noticeBar}
  <div className="studio-heading">
   <div className="studio-heading-copy"><div className="kicker">Current deck <span className="studio-release-id">{deck.revision.slice(0,8)}</span></div><h1>{studioTitle}</h1><p className="muted">{deck.slides.length} slides · Automatically synced</p></div>
   <div className="studio-heading-actions"><button className="ghost" onClick={()=>offlineDialog.current?.showModal()}>Offline &amp; export</button>{user.role==='viewer'?<a className="button" href="/presenter">Host sign-in</a>:user.role==='owner'&&<><a className="button ghost" href="/draft">Edit slides</a><a className="button ghost" href="/review">History</a><a className="button" href="/session">Pair devices</a></>}</div>
  </div>
  <div className={'studio-overview studio-canvas-layout'+(review.open?' has-review':'')}>
   <aside className="studio-notes panel" aria-labelledby="studio-notes-title">
    <div className="studio-notes-heading"><h2 id="studio-notes-title">Notes</h2><span className="status-badge">Private</span></div>
    <div className="studio-note-caption"><code>{String(previewIndex+1).padStart(2,'0')}</code><h3>{previewSlide.title}</h3></div>
    <div className="studio-note-body">{['owner','presenter'].includes(user.role)?<SpeakerNotes note={notes[previewSlide.id]} fallback={!connected?'Reconnecting. Notes will return when the connection is restored.':'Loading speaker notes...'}/>:<><p>{user.role==='viewer'?'Sign in as a host or presenter to view private speaker notes.':'Controller access does not include private speaker notes.'}</p>{user.role==='viewer'&&<a className="button" href="/presenter">Sign in</a>}</>}</div>
    <div className="studio-notes-footer">{['owner','presenter'].includes(user.role)?<><a href="/script" target="_blank" rel="noopener noreferrer">Mobile script <IconExternal size={14}/></a>{user.role==='owner'&&<a href="/draft">Edit notes</a>}</>:<span>Speaker notes are never shown on the audience display.</span>}</div>
   </aside>
   <div className="studio-board">
    <section className="studio-stage" aria-labelledby="now-title">
     <div className="studio-stage-top"><span className="caption-label">{previewSlide.id===slide.id?'Live':'Preview'}</span><h2 id="now-title" className="current-title" title={previewSlide.title}>{previewSlide.title}</h2>{previewSlide.id!==slide.id&&<span className="studio-live-label">Live {index+1}</span>}{blackoutChip}{previewSlide.id!==slide.id&&allowed&&<button className="studio-show-slide" onClick={()=>send('jump',previewSlide.id)}>Show slide</button>}</div>
     <div className="studio-primary-frame" ref={previewViewport} tabIndex={0} role="region" aria-label="Scroll horizontally through slide previews" onKeyDown={e=>{if(e.target!==e.currentTarget||e.altKey||e.ctrlKey||e.metaKey)return;const i=previewIndex,next=e.key==='Home'?0:e.key==='End'?deck.slides.length-1:['ArrowRight','PageDown'].includes(e.key)?i+1:['ArrowLeft','PageUp'].includes(e.key)?i-1:null;if(next===null)return;e.preventDefault();selectPreview(deck.slides[Math.max(0,Math.min(deck.slides.length-1,next))].id)}} onScroll={e=>{const el=e.currentTarget,i=Math.max(0,Math.min(deck.slides.length-1,Math.round(el.scrollLeft/Math.max(1,el.clientWidth))));const id=deck.slides[i].id;previewIdRef.current=id;setPreviewId(id)}}>
      {deck.slides.map((s,i)=><div className="studio-preview-page" key={s.id} aria-label={String(i+1)+'. '+s.title}><div className="stage">{review.wrap(s.id,s.id===slide.id?state.cue:0,<Preview slide={s} cue={s.id===slide.id?state.cue:0} index={i} mediaBase={media}/>)}</div></div>)}
     </div>
    </section>
    <section className="studio-filmstrip" aria-labelledby="slides-title"><div className="section-heading"><h2 id="slides-title">Slides</h2><small>{previewIndex+1} / {deck.slides.length} · Scroll horizontally to preview{allowed?' · Select thumbnail to show live':''}</small></div>{studioOverview}</section>
   </div>
   {review.sidebar}
  </div>
  {review.contextMenu}
  <dialog className="studio-offline-dialog" ref={offlineDialog} aria-label="Offline and export" onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}><button className="ghost studio-offline-close" aria-label="Close offline and export" onClick={()=>offlineDialog.current?.close()}>×</button><OfflinePanel revision={deck.revision} owner={user.role==='owner'} teamOnly={deck.access==='team'}/></dialog>
  <footer className="studio-dock" aria-label="Presentation toolbar">
   <div className="studio-dock-position"><code>{position}</code><span className={'link-state '+(!connected?'offline':pending?'pending':'online')}><i aria-hidden="true"/>{linkState}</span></div>
   <div className={'studio-dock-transport transport'+(pending?' is-pending':'')} aria-label="Presentation controls">{prevButton}{nextButton}{blackoutButton}</div>
   <div className="studio-dock-actions"><RemotePopover/><button className="primary studio-present" aria-haspopup="dialog" onClick={()=>presentDialog.current?.showModal()}><IconMonitor size={20}/>Present</button></div>
  </footer>
  <dialog className="present-chooser" ref={presentDialog} aria-labelledby="present-title" onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}>
   <div className="present-chooser-head"><div><h2 id="present-title">Present</h2><p>Choose how to present your slides.</p></div><button className="ghost" aria-label="Close presentation options" onClick={()=>presentDialog.current?.close()}>×</button></div>
   <button className="present-option" onClick={startFullscreen}><span className="present-option-icon"><IconMonitor size={24}/></span><span><b>Present fullscreen</b><small>Show the live slide in this window. Esc returns to Studio.</small></span><IconNext/></button>
   <button className="present-option" onClick={openPresenter} disabled={user.role==='controller'}><span className="present-option-icon"><IconPlay size={24}/></span><span><b>Presenter view</b><small>{user.role==='controller'?'Presenter access required.':'Private notes, upcoming slide and controls, with a separate audience screen.'}</small></span><IconNext/></button>
   <p className="present-chooser-foot">Starting from live slide {index+1} of {deck.slides.length}.{previewSlide.id!==slide.id?' Your browsed slide is '+String(previewIndex+1)+'. Use Show slide first to present it.':''}</p>
  </dialog>
 </main>;
 return <><Header user={user} connected={connected} latency={latency} reviewTools={review.toolbar} remoteSearch={route==='/remote'?<DefenseSearch deck={deck} notes={notesRevision===deck.revision?notes:EMPTY_REMOTE_NOTES} role={user.role} currentId={slide.id} allowed={allowed} connected={connected} onJump={id=>send('jump',id)}/>:undefined} remoteChat={(route==='/remote'||route==='/presenter')&&user.role!=='viewer'?<TeamChat key={deck.id+":"+user.id} deckId={deck.id} socket={socket.current} connected={connected} userId={user.id}/>:undefined} remoteTools={route==='/remote'?<>{blackoutButton}<span className={'link-state '+(!connected?'offline':pending?'pending':'online')}><i aria-hidden="true"/>{linkState}</span></>:undefined}/>{body}</>
}
function DraftPreview(){
 const [deck,setDeck]=useState<PublicDeck|null>(null),[error,setError]=useState('');
 useEffect(()=>{let alive=true;const refresh=async()=>{try{const d=await api<PublicDeck>('/api/draft');if(alive){setDeck(d);setError('')}}catch(e){if(alive)setError(String(e))}};void refresh();const timer=setInterval(refresh,1500);return()=>{alive=false;clearInterval(timer)}},[]);
 return <main className="workspace"><div className="workspace-title"><div><div className="kicker">CURRENT DECK</div><h1>Current deck preview</h1><p className="muted">Refreshes after validated changes.</p></div>{deck&&<div className="release-pill">Current {deck.revision.slice(0,8)}</div>}</div>{error&&<div className="notice" role="alert">{error}</div>}{deck&&<div className="presentation-grid">{deck.slides.map((s,i)=><section className="panel" key={s.id}><div className="panel-heading">{s.id}</div><Preview slide={s} cue={s.active??0} index={i} mediaBase="/draft-media"/><h2 className="current-title">{s.title}</h2></section>)}</div>}</main>
}
async function toggleFull(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}}
function Display({deck,state,connected,local,onLocal,onSync,onStep,onExit}:{deck:PublicDeck;state:State;connected:boolean;local:boolean;onLocal:()=>void;onSync:()=>void;onStep:(action:Command['action'],slideId?:string)=>void;onExit?:()=>void}){
 const el=useRef<HTMLDivElement>(null),instance=useRef<InstanceType<typeof Reveal>|null>(null),[ready,setReady]=useState(false);const stateRef=useRef(state),deckRef=useRef(deck);stateRef.current=state;deckRef.current=deck;
 useEffect(()=>{const root=el.current;if(!root)return;const reveal=new Reveal(root,{width:1920,height:1080,margin:0,minScale:.05,maxScale:4,controls:false,progress:false,keyboard:false,touch:false,overview:false,hash:false,embedded:true,center:false,transition:'none',backgroundTransition:'none',autoPlayMedia:false,disableLayout:false});
 instance.current=reveal;let alive=true;reveal.initialize().then(()=>{if(alive){reveal.slide(deckRef.current.slides.findIndex(s=>s.id===stateRef.current.slideId));setReady(true)}});return()=>{alive=false;reveal.destroy();instance.current=null}
 },[]);
 useLayoutEffect(()=>{if(ready)instance.current?.sync()},[ready,deck.revision]);
 useEffect(()=>{if(ready){instance.current?.slide(deck.slides.findIndex(s=>s.id===state.slideId));for(const video of Array.from(el.current?.querySelectorAll('video')??[])){if(!video.closest('.present'))video.pause()}}},[ready,state.slideId,deck.revision]);
 return <div className={'display-root'+(onExit?' studio-presenting':'')} data-current-slide={state.slideId} data-cue={state.cue}><div ref={el} className="reveal"><div className="slides">{deck.slides.map((s,i)=><section key={s.id}><SlideContent slide={s} index={i} cue={s.id===state.slideId?state.cue:0} interactive={s.id===state.slideId} mediaBase={'/media/'+deck.revision}/></section>)}</div></div>{state.blackout&&<div className="blackout"><img src="/assets/studio-blackout-logo.png" alt="Presentation Studio"/></div>}<div className="display-controls">{onExit&&<button onClick={onExit}>Back to Studio</button>}<button onClick={toggleFull}>Fullscreen (F)</button>{!local&&<button onClick={onLocal}>{connected?'Standalone preview':'Local keyboard fallback'}</button>}{local&&<><button onClick={()=>onStep('prev')}>← Previous</button><button onClick={()=>onStep('next')}>Next →</button><select aria-label="Jump to slide" value={state.slideId} onChange={e=>onStep('jump',e.target.value)}>{deck.slides.map((s,i)=><option key={s.id} value={s.id}>{i+1}. {s.title}</option>)}</select>{route!=='/offline'&&<button onClick={onSync} disabled={!connected}>Return to synchronized view</button>}</>}</div>{(!connected||local)&&<div className="display-indicator" role="status"><i aria-hidden="true"/>{local?'LOCAL ONLY · keyboard/clicker active':'Disconnected · last slide held'}</div>}</div>
}
function SessionPanel(){
 const [devices,setDevices]=useState<Device[]>([]),[label,setLabel]=useState(''),[role,setRole]=useState('controller'),[invite,setInvite]=useState<{url:string;qr:string;localOnly:boolean}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);
 const refresh=()=>api<Device[]>('/api/devices').then(setDevices).catch(e=>setError(String(e)));
 useEffect(()=>{void refresh();const timer=setInterval(refresh,3000);return()=>clearInterval(timer)},[]);
 const status=(d:Device)=>d.revoked?'revoked':d.expires<Date.now()?'expired':'authorized';
 return <>
  <div className="workspace-title"><div><div className="kicker">Host only</div><h1>Session manager</h1><p className="muted">Create one-time invitations; each expires in five minutes.</p></div></div>
  <div className="session-grid">
   <section className="panel" aria-labelledby="pair-title"><h2 id="pair-title" className="panel-title">Pair a device</h2>
    <form className="pair-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');setCopied(false);try{setInvite(await api('/api/pair/create',{label,role}));setLabel('')}catch(e){setError(String(e))}finally{setBusy(false)}}}><label>Device label<input value={label} onChange={e=>setLabel(e.target.value)} placeholder="Team member's phone" required maxLength={50}/></label><label>Permission<select value={role} onChange={e=>setRole(e.target.value)}><option value="controller">Controller (no scripts)</option><option value="presenter">Presenter (private scripts)</option></select></label><button className="primary" disabled={busy}>{busy?'Creating…':'Create invitation'}</button></form>
    {invite&&<div className="pair-result"><img src={invite.qr} alt="Pairing QR code" width={220} height={220}/><p className="muted">Scan once within five minutes. The code stops working after it is used.</p><div className="pair-actions"><a className="button" href={invite.url} target="_blank" rel="noreferrer">Open one-time invitation <IconExternal size={14}/></a><button onClick={()=>navigator.clipboard?.writeText(invite.url).then(()=>setCopied(true),()=>setCopied(false))}>{copied?'Copied':'Copy invitation'}</button></div>{invite.localOnly&&<p className="notice">Local test only: configure a trusted HTTPS public origin for phones on the LAN.</p>}</div>}
    {error&&<p className="error" role="alert">{error}</p>}
   </section>
   <section className="panel" aria-labelledby="devices-title"><h2 id="devices-title" className="panel-title">Authorized devices <span className="count">{devices.length}</span></h2>{devices.length===0?<p className="muted empty-state">No paired devices yet.</p>:<ul className="device-list">{devices.map(d=><li className="device" key={d.id}><div><b>{d.label}</b><small>{roleLabel[d.role]??d.role} · <span className={'status-badge '+status(d)}>{status(d)}</span></small></div><button className="ghost danger" disabled={!!d.revoked} onClick={async()=>{try{await api('/api/devices/'+d.id+'/revoke',{});await refresh()}catch(e){setError(String(e))}}}>Revoke</button></li>)}</ul>}</section>
  </div>
 </>
}
createRoot(document.getElementById('root')!).render(<><InstallPrompt enabled={['/studio','/remote','/script','/presenter'].includes(route)}/><App/></>);
