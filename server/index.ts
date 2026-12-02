import express from 'express';
import {createServer} from 'node:http';
import {createServer as createTlsServer} from 'node:https';
import {execFile} from 'node:child_process';
import {Server} from 'socket.io';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,renameSync,realpathSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import QRCode from 'qrcode';
import {freezeRelease,readRelease,assetNames} from '../shared/release.ts';
import {snapshotDraft,getSnapshot,snapshotHistory,compareSnapshots,saveBundle,restoreBundle} from '../tools/bundle.ts';
import {loadDeck,loadNotes} from '../shared/deck.ts';
import {Session} from './session.ts';
import {ReviewComments} from './review-comments.ts';
import {TeamChat,ChatError} from './team-chat.ts';
import {loadGoogleConfig,verifyGoogleToken} from './google-auth.ts';
import type {Role,Result} from '../shared/types.ts';
const root=resolve(fileURLToPath(new URL('..',import.meta.url))),draft=resolve(process.env.STUDIO_DECK_DIR||join(root,'deck'));
const data=resolve(process.env.STUDIO_DATA_DIR||join(root,'.studio'));mkdirSync(data,{recursive:true,mode:0o700});
const port=Number(process.env.PORT||4173),host=process.env.STUDIO_BIND||'127.0.0.1';
const external=process.env.STUDIO_PUBLIC_ORIGIN?new URL(process.env.STUDIO_PUBLIC_ORIGIN).origin:null;
const secure=external?.startsWith('https://')??false,dev=process.env.STUDIO_DEV==='1';
const loopback=['127.0.0.1','::1','localhost'].includes(host);
const privateIp=/^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2[0-9]|3[01])\.\d{1,3}\.\d{1,3})$/.test(host);
const tlsCert=process.env.STUDIO_TLS_CERT,tlsKey=process.env.STUDIO_TLS_KEY;
const localTls=!!(tlsCert&&tlsKey);
if((tlsCert&&!tlsKey)||(!tlsCert&&tlsKey))throw Error('Provide both TLS certificate and key');
const insecureLan=process.env.STUDIO_ALLOW_PRIVATE_HTTP==='1'&&privateIp&&external===('http://'+host+':'+port);
if(!loopback&&!(privateIp&&((localTls&&secure)||insecureLan)))throw Error('LAN binding requires a private IP and explicit TLS or trusted-private-LAN HTTP opt-in');
if(insecureLan)console.warn('WARNING: HTTP LAN mode is unencrypted; use only on an isolated trusted network with non-sensitive demo content.');

const google=loadGoogleConfig(data);
const keyPath=join(data,'owner.key');let ownerKey=process.env.STUDIO_OWNER_KEY;
if(!ownerKey){if(!existsSync(keyPath))writeFileSync(keyPath,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});ownerKey=readFileSync(keyPath,'utf8').trim()}
if(ownerKey.length<32)throw Error('Owner key must have at least 32 characters');
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const token=()=>randomBytes(32).toString('hex');
const match=(a:string,b:string)=>timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
const activePath=join(data,'active-release');
let frozen=existsSync(activePath)?readRelease(data,readFileSync(activePath,'utf8').trim()):freezeRelease(draft,data);
function persistActive(revision:string){const temp=activePath+'.'+token().slice(0,12);writeFileSync(temp,revision+'\n',{mode:0o600,flag:'wx'});renameSync(temp,activePath)}
if(!existsSync(activePath))persistActive(frozen.revision);
let session=new Session(join(data,'session.sqlite'),frozen.deck,frozen.revision);
// The validated working deck is authoritative. Immutable snapshots remain recovery history.
function sourceStamp(){return ['draft.json','deck.json','notes.json'].map(name=>{try{const st=statSync(join(draft,name));return [st.ino,st.mtimeMs,st.size].join(':')}catch{return '-'}}).join('|')}
let seenStamp='',lastSyncError='';
function sameWorkspace(deck:{id:string;access?:'team'}){if(deck.id!==frozen.deck.id||deck.access!==frozen.deck.access)throw Error('Deck identity and access policy cannot change through an edit')}
function syncCurrent(force=false){
 const stamp=sourceStamp();if(!force&&stamp===seenStamp)return;
 const current=snapshotDraft();sameWorkspace(current.deck);
 if(current.revision!==frozen.revision){const next=readRelease(data,current.revision);session.replaceDeck(next.deck,next.revision);persistActive(next.revision);frozen=next;broadcastState()}
 seenStamp=stamp;lastSyncError='';
}
function pollCurrent(){try{syncCurrent()}catch(e){const msg=String(e);if(!msg.includes('locked')&&msg!==lastSyncError){lastSyncError=msg;console.error('Current deck update rejected; retaining last valid deck:',msg)}}}

const auth=new DatabaseSync(join(data,'auth.sqlite'));
auth.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS credentials (id TEXT PRIMARY KEY,secret TEXT NOT NULL UNIQUE,role TEXT NOT NULL,label TEXT NOT NULL,expires INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS invites (secret TEXT PRIMARY KEY,role TEXT NOT NULL,label TEXT NOT NULL,expires INTEGER NOT NULL);');
type Principal={id:string;role:Role;label:string};
const anonymous:Principal={id:'anonymous',role:'viewer',label:'Audience'};
function cookieValue(cookie:string|undefined){const pair=(cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('studio_session='));return pair?.slice('studio_session='.length)||''}
function principal(cookie:string|undefined):Principal{
 const raw=cookieValue(cookie);if(!raw)return anonymous;
 const row=auth.prepare('SELECT id,role,label FROM credentials WHERE secret=? AND revoked=0 AND expires>?').get(hash(raw),Date.now());
 return row?{id:String(row.id),role:row.role as Role,label:String(row.label)}:anonymous;
}
function issue(res:express.Response,role:Role,label:string):Principal{
 const raw=token(),id=token().slice(0,24),ttl=role==='owner'&&google?8*60*60*1000:24*60*60*1000;
 auth.prepare('INSERT INTO credentials(id,secret,role,label,expires) VALUES(?,?,?,?,?)').run(id,hash(raw),role,label,Date.now()+ttl);
 res.cookie('studio_session',raw,{httpOnly:true,sameSite:'strict',secure,path:'/',maxAge:ttl});
 return {id,role,label};
}
function allowedOrigin(origin:string|undefined,hostHeader:string|undefined){
 if(!origin)return true;try{const u=new URL(origin);if(external)return u.origin===external;
 return (u.protocol==='http:'||u.protocol==='https:')&&(u.host===hostHeader||dev&&['localhost:5173','127.0.0.1:5173'].includes(u.host));}catch{return false}
}
const app=express();app.disable('x-powered-by');app.use(express.json({limit:'2mb'}));
const loginWindows=new Map<string,{count:number;until:number}>();
function throttle(req:express.Request,res:express.Response,next:express.NextFunction){
 const now=Date.now(),ip=(external&&loopback&&!localTls?req.get('cf-connecting-ip')||req.ip:req.ip)||'unknown';
 if(loginWindows.size>10000)for(const [k,v] of loginWindows)if(v.until<=now)loginWindows.delete(k);
 if(loginWindows.size>=10000&&!loginWindows.has(ip)){res.status(429).json({error:'Try again later'});return}
 let window=loginWindows.get(ip);if(!window||window.until<=now){window={count:0,until:now+60000};loginWindows.set(ip,window)}
 if(++window.count>15){res.status(429).json({error:'Too many attempts; retry in one minute'});return}next()
}

app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
 if(!dev||external){
 const googleSources=google?' https://apis.google.com https://www.gstatic.com':'';
 const googleConnect=google?' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://'+google.firebase.authDomain:'';
 const frames=google?' frame-src https://'+google.firebase.authDomain+' https://accounts.google.com;':'';
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'"+googleSources+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.googleusercontent.com; font-src 'self'; media-src 'self'; connect-src 'self' ws: wss:"+googleConnect+";"+frames+" object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
 if(google)res.setHeader('Cross-Origin-Opener-Policy','same-origin-allow-popups');
 }
 if(req.path.startsWith('/api/')||req.path.startsWith('/draft-media/'))res.setHeader('Cache-Control','no-store');
 if(external){res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');}
 if(req.method!=='GET'&&req.method!=='HEAD'&&!allowedOrigin(req.get('origin'),req.get('host'))){res.status(403).json({error:'Origin denied'});return}
 next()});
function teamRelease(){return frozen.deck.access==='team'}
function teamAllowed(cookie:string|undefined){return !teamRelease()||principal(cookie).role!=='viewer'}
function audience(req:express.Request,res:express.Response,next:express.NextFunction){
 if(teamRelease()){res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');if(!teamAllowed(req.headers.cookie)){res.status(403).json({error:'Team access required'});return}}
 next()
}
function owner(req:express.Request,res:express.Response,next:express.NextFunction){if(principal(req.headers.cookie).role!=='owner'){res.status(403).json({error:'Owner authorization required'});return}next()}
const reviewComments=new ReviewComments(join(data,'review-comments.sqlite'));
const chat=new TeamChat(join(data,'team-chat.sqlite'));
function chatRoute(fn:(req:express.Request,res:express.Response,p:Principal)=>void){return(req:express.Request,res:express.Response)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');
 const p=principal(req.headers.cookie);
 if(p.role==='viewer'){res.status(403).json({error:'Team access required'});return}
 try{fn(req,res,p)}catch(e){if(e instanceof ChatError){res.status(e.status).json({error:e.message});return}console.error('Team chat operation failed');res.status(500).json({error:'Chat temporarily unavailable'})}
}}
app.get('/api/chat/messages',chatRoute((req,res,p)=>res.json(chat.page(frozen.deck.id,p,req.query.before))));
app.post('/api/chat/messages',chatRoute((req,res,p)=>{
 const result=chat.send(frozen.deck.id,p,req.body);
 if(!result.duplicate)for(const s of io.sockets.sockets.values()){
  if(!s.data.chatSubscribed)continue;
  if(principal(s.request.headers.cookie).role==='viewer'){s.data.chatSubscribed=false;continue}
  s.emit('chat:message',result.message)
 }
 res.status(result.duplicate?200:201).json(result.message);
}));

function reviewer(req:express.Request,res:express.Response,next:express.NextFunction){
 const p=principal(req.headers.cookie);if(p.role!=='owner'&&p.role!=='presenter'){res.status(403).json({error:'Private review comments'});return}
 res.setHeader('Cache-Control','private, no-store');next()
}
app.get('/api/review/comments',reviewer,(_req,res)=>res.json({threads:reviewComments.list(frozen)}));
app.post('/api/review/comments',reviewer,guarded((req,res)=>res.json({threads:reviewComments.mutate(frozen,req.body||{},principal(req.headers.cookie))})));
app.get('/api/deck',audience,(_req,res)=>res.json({...frozen.deck,revision:frozen.revision}));
app.get('/api/state',audience,(_req,res)=>res.json(session.get()));
app.get('/api/current',audience,(_req,res)=>res.json({deck:{...frozen.deck,revision:frozen.revision},state:session.get()}));
app.get('/api/me',(req,res)=>res.json(principal(req.headers.cookie)));
app.get('/api/notes',(req,res)=>{const p=principal(req.headers.cookie);if(p.role!=='owner'&&p.role!=='presenter'){res.status(403).json({error:'Private notes'});return}res.json(frozen.notes)});
app.get('/api/auth/config',(_req,res)=>res.json({google:google?.firebase??null}));
app.post('/api/auth/google',throttle,async(req,res)=>{
 if(!google||!secure){res.status(403).json({error:'Google sign-in is unavailable on this host'});return}
 if(!await verifyGoogleToken(req.body?.idToken,google)){res.status(403).json({error:'Google account is not approved, or its identity could not be verified'});return}
 res.json(issue(res,'owner','Google-authenticated host'))
});
app.post('/api/owner/login',throttle,(req,res)=>{if(typeof req.body?.key!=='string'||req.body.key.length>256||!match(req.body.key,ownerKey!)){res.status(403).json({error:'Invalid owner key'});return}res.json(issue(res,'owner','Host operator'))});
app.post('/api/pair/create',owner,async(req,res)=>{
 const role=req.body?.role==='presenter'?'presenter':'controller',label=typeof req.body?.label==='string'?req.body.label.trim().slice(0,50):'Team member';
 const raw=token();auth.prepare('INSERT INTO invites VALUES(?,?,?,?)').run(hash(raw),role,label||'Team member',Date.now()+5*60*1000);
 const origin=external||('http://127.0.0.1:'+port),url=origin+(role==='presenter'?'/presenter':'/remote')+'#pair='+raw;
 res.json({url,qr:await QRCode.toDataURL(url,{width:260,margin:2}),expiresIn:300,localOnly:!external});
});
app.post('/api/pair/redeem',throttle,(req,res)=>{
 const raw=req.body?.code;if(typeof raw!=='string'||!/^[a-f0-9]{64}$/.test(raw)){res.status(400).json({error:'Invalid code'});return}
 auth.exec('BEGIN IMMEDIATE');
 try{const row=auth.prepare('SELECT * FROM invites WHERE secret=? AND expires>?').get(hash(raw),Date.now());
 if(!row){auth.exec('COMMIT');res.status(403).json({error:'Expired or used invitation'});return}
 auth.prepare('DELETE FROM invites WHERE secret=?').run(hash(raw));
 const p=issue(res,row.role as Role,String(row.label));auth.exec('COMMIT');res.json(p);
 }catch(e){auth.exec('ROLLBACK');throw e}
});
app.get('/api/draft',owner,(_req,res)=>{if(!dev){res.status(404).json({error:'Draft preview is disabled in release mode'});return}try{const {deck,revision}=loadDeck(draft);loadNotes(draft,deck);res.json({...deck,revision})}catch(e){res.status(422).json({error:String(e)})}});
function guarded(fn:(req:express.Request,res:express.Response)=>void){return(req:express.Request,res:express.Response)=>{try{fn(req,res)}catch(e){const m=String(e);res.status(m.includes('Stale')?409:422).json({error:m.includes('ENOENT')?'Requested revision or asset not found':m.slice(0,500)})}}}
app.get('/api/authoring/draft',owner,guarded((_req,res)=>res.json(snapshotDraft())));
app.post('/api/authoring/asset',owner,express.raw({type:'application/octet-stream',limit:'100mb'}),guarded((req,res)=>{
 const b=req.body;if(!Buffer.isBuffer(b)||b.length<12)throw Error('Expected a nonempty binary image or video');
 const type=String(req.query.type||'');
 const ok=(type==='png'&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||(type==='jpg'&&b[0]===255&&b[1]===216&&b[2]===255)||(type==='webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')||(type==='mp4'&&b.toString('ascii',4,8)==='ftyp')||(type==='webm'&&b.subarray(0,4).equals(Buffer.from([26,69,223,163])));
 if(!ok)throw Error('Unsupported or invalid file. Use PNG, JPEG, WebP, MP4 or WebM.');
 const name='uploads/'+createHash('sha256').update(b).digest('hex')+'.'+type;
 const target=join(draft,'assets',name);mkdirSync(join(draft,'assets','uploads'),{recursive:true,mode:0o700});
 if(!existsSync(target))writeFileSync(target,b,{flag:'wx',mode:0o600});
 res.json({name,bytes:b.length});
}));
app.get('/api/authoring/history',owner,guarded((_req,res)=>res.json(snapshotHistory())));
app.get('/api/authoring/snapshot/:revision',owner,guarded((req,res)=>res.json(getSnapshot(String(req.params.revision)))));
app.post('/api/authoring/diff',owner,guarded((req,res)=>res.json(compareSnapshots(String(req.body?.before),String(req.body?.after)))));
app.post('/api/authoring/save',owner,guarded((req,res)=>{
 sameWorkspace(req.body?.deck||{});const result=saveBundle(String(req.body?.expectedRevision),req.body?.deck,req.body?.notes,req.body?.dryRun===true);if(!result.dryRun)syncCurrent(true);res.json(result)
}));
app.post('/api/authoring/restore',owner,guarded((req,res)=>{
 sameWorkspace(getSnapshot(String(req.body?.targetRevision)).deck);const result=restoreBundle(String(req.body?.expectedRevision),String(req.body?.targetRevision));syncCurrent(true);res.json(result)
}));
// Backwards-compatible endpoint: no separate activation step is needed.
app.post('/api/authoring/activate',owner,guarded((req,res)=>{syncCurrent(true);res.json({ok:true,revision:frozen.revision})}));
function mediaPath(root:string,names:string[],name:string){if(!names.includes(name))throw Error('Unknown asset');return join(root,'assets',name)}
app.get('/api/snapshot-media/:revision/*name',owner,guarded((req,res)=>{const r=readRelease(data,String(req.params.revision)),name=Array.isArray(req.params.name)?req.params.name.join('/'):String(req.params.name);res.sendFile(mediaPath(r.root,assetNames(r.deck),name),{dotfiles:'allow'})}));
let qaBusy=false;
app.post('/api/authoring/qa',owner,(req,res)=>{
 const revision=String(req.body?.revision||''),before=String(req.body?.compareRevision||'');
 if(!/^[a-f0-9]{64}$/.test(revision)||!/^[a-f0-9]{64}$/.test(before)){res.status(400).json({error:'Invalid snapshot revision'});return}
 if(qaBusy){res.status(409).json({error:'Visual QA already running'});return}qaBusy=true;
 execFile(process.execPath,['tools/qa.mjs',revision,before],{cwd:root,env:{...process.env,STUDIO_DATA_DIR:data},timeout:180000,maxBuffer:4*1024*1024},(error,stdout)=>{qaBusy=false;if(error){res.status(422).json({error:'Visual QA failed; run the local QA tool for details'});return}try{res.json(JSON.parse(stdout))}catch{res.status(500).json({error:'Invalid visual QA report'})}});
});
app.get('/api/authoring/qa-image/:pair/:file',owner,guarded((req,res)=>{
 const pair=String(req.params.pair),file=String(req.params.file);
 if(!/^[a-f0-9]{64}-vs-[a-f0-9]{64}$/.test(pair)||!/^[-a-z0-9]{1,64}-(before|after|diff)\.png$/.test(file))throw Error('Invalid QA asset');
 res.sendFile(join(data,'qa',pair,file),{dotfiles:'allow'})
}));
app.get('/api/offline-manifest',audience,(_req,res)=>{if(teamRelease()){res.status(403).json({error:'Team release cannot be saved in a public browser cache'});return}res.json({revision:frozen.revision,files:['/','/studio','/display','/offline','/export','/api/deck','/api/state',...readdirSync(join(root,'dist','assets')).map(n=>'/assets/'+n),...assetNames(frozen.deck).map(n=>'/media/'+frozen.revision+'/'+n)]})});
app.get('/api/health',(_req,res)=>res.json({ok:true,version:'0.2.0',release:frozen.revision,slides:frozen.deck.slides.length}));
app.get('/api/offline-windows.zip',owner,(_req,res)=>{const p=join(data,'exports',frozen.revision+'-windows.zip');if(!existsSync(p)){res.status(404).json({error:'Windows offline package is not prepared for this release'});return}res.download(p,'presentation-studio-windows.zip',{dotfiles:'allow'})});
let exportBusy=false;
app.post('/api/authoring/export-pdf',owner,(req,res)=>{
 const rev=frozen.revision;
 if(req.body?.revision!==rev){res.status(409).json({error:'Stale live revision'});return}
 if(exportBusy){res.status(409).json({error:'PDF generation already running'});return}
 if(localTls){res.status(422).json({error:'Use browser Print / save PDF for local TLS mode'});return}
 exportBusy=true;const path=join(data,'exports',rev+'.pdf');
 execFile(process.execPath,['tools/export-pdf.ts',path],{cwd:root,env:{...process.env,STUDIO_EXPORT_ORIGIN:'http://'+(loopback?'127.0.0.1':host)+':'+port,STUDIO_EXPORT_OWNER_KEY:teamRelease()?ownerKey:undefined},timeout:120000,maxBuffer:1024*1024},error=>{exportBusy=false;if(error||frozen.revision!==rev){res.status(422).json({error:'PDF generation failed or release changed. Try again.'});return}res.json({ok:true,revision:rev})});
});
app.get('/api/emergency.pdf',audience,(_req,res)=>{const p=join(data,'exports',frozen.revision+'.pdf');if(!existsSync(p)){res.status(404).json({error:'PDF not generated for this release; use the print view'});return}res.download(p,'presentation-emergency.pdf',{dotfiles:'allow'})});
app.get('/api/devices',owner,(_req,res)=>res.json(auth.prepare("SELECT id,role,label,expires,revoked FROM credentials WHERE role!='owner' ORDER BY expires DESC").all()));
const server=localTls?createTlsServer({cert:readFileSync(tlsCert!),key:readFileSync(tlsKey!)},app):createServer(app),io=new Server(server,{maxHttpBufferSize:16384,pingInterval:3000,pingTimeout:5000,allowRequest:(req,cb)=>cb(null,allowedOrigin(req.headers.origin,req.headers.host)&&teamAllowed(req.headers.cookie))});
app.post('/api/devices/:id/revoke',owner,(req,res)=>{auth.prepare("UPDATE credentials SET revoked=1 WHERE id=? AND role!='owner'").run(String(req.params.id));for(const s of io.sockets.sockets.values())if(s.data.principalId===String(req.params.id))s.disconnect(true);res.json({ok:true})});
app.post('/api/logout',(req,res)=>{const p=principal(req.headers.cookie);auth.prepare('UPDATE credentials SET revoked=1 WHERE id=?').run(p.id);for(const s of io.sockets.sockets.values())if(s.data.principalId===p.id)s.disconnect(true);res.clearCookie('studio_session',{path:'/',httpOnly:true,sameSite:'strict',secure});res.json({ok:true})});
if(dev)app.use('/draft-media',owner,express.static(join(draft,'assets'),{index:false,fallthrough:false}));
app.get(/^\/media\/([a-f0-9]{64})\/(.+)$/,audience,guarded((req,res)=>{const revision=String(req.params[0]);if(revision!==frozen.revision){res.status(404).json({error:'Release not active'});return}const name=String(req.params[1]);res.setHeader('Cache-Control',teamRelease()?'private, no-store':'public, max-age=31536000, immutable');res.sendFile(mediaPath(frozen.root,assetNames(frozen.deck),name),{dotfiles:'allow'})}));
app.get('/media/*name',audience,guarded((req,res)=>{const name=Array.isArray(req.params.name)?req.params.name.join('/'):String(req.params.name);res.setHeader('Cache-Control',teamRelease()?'private, no-store':'no-cache');res.sendFile(mediaPath(frozen.root,assetNames(frozen.deck),name),{dotfiles:'allow'})}));
app.use(express.static(join(root,'dist'),{index:false}));
app.get('/api/*rest',(_req,res)=>res.status(404).json({error:'Unknown API'}));
app.get(/.*/,(_req,res)=>res.sendFile(join(root,'dist','index.html')));
function broadcastState(){for(const socket of io.sockets.sockets.values()){if(teamAllowed(socket.request.headers.cookie))socket.emit('state',session.get());else socket.disconnect(true)}}
io.on('connection',socket=>{
 if(!teamAllowed(socket.request.headers.cookie)){socket.disconnect(true);return}
 socket.data.principalId=principal(socket.request.headers.cookie).id;
 socket.emit('state',session.get());
 socket.on('chat:subscribe',(ack:unknown)=>{
  const p=principal(socket.request.headers.cookie),ok=p.role!=='viewer';
  socket.data.chatSubscribed=ok;if(typeof ack==='function')ack(ok?{ok,latestOtherId:chat.latestOtherId(frozen.deck.id,p)}:{ok})
 });
 socket.on('chat:unsubscribe',()=>{socket.data.chatSubscribed=false});
 socket.on('snapshot',(ack:unknown)=>{if(!teamAllowed(socket.request.headers.cookie)){socket.disconnect(true);return}if(typeof ack==='function')ack(session.get())});
 socket.on('ping-check',(ack:unknown)=>{if(typeof ack==='function')ack(Date.now())});
 let commandCount=0,commandWindow=Date.now();
 socket.on('command',(cmd:unknown,ack:unknown)=>{
 if(typeof ack!=='function')return;
 if(Date.now()-commandWindow>=1000){commandCount=0;commandWindow=Date.now()}
 if(++commandCount>20){ack({ok:false,state:session.get(),reason:'Rate limit'});return}
 const p=principal(socket.request.headers.cookie);if(!teamAllowed(socket.request.headers.cookie)){socket.disconnect(true);return}let result:Result;
 if(p.role==='viewer')result={ok:false,state:session.get(),reason:'unauthorized'};
 else try{result=session.apply(p.id,cmd)}catch(e){console.error('Command failed',e);result={ok:false,state:session.get(),reason:'server error'}}
 ack(result);if(result.ok&&!result.duplicate)broadcastState();
 });
});
pollCurrent();const syncTimer=setInterval(pollCurrent,250);syncTimer.unref();
server.listen(port,host,()=>console.log('Presentation Studio listening at '+(localTls?'https://':'http://')+host+':'+port+'; release '+frozen.revision.slice(0,12)+'; owner key file '+keyPath));
function shutdown(){clearInterval(syncTimer);io.close();server.close(()=>{session.close();auth.close();reviewComments.close();chat.close();process.exit(0)});setTimeout(()=>process.exit(1),3000).unref()}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
