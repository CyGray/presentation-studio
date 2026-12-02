/* Explicit offline public-release cache. Never caches auth, private notes or drafts. */
const PREFIX='presentation-studio-pack-';
const META='presentation-studio-meta-v1';
const META_KEY='/__offline_pack_metadata';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
async function metadata(){const c=await caches.open(META);const r=await c.match(META_KEY);return r?await r.json():null}
self.addEventListener('message',e=>{
 const port=e.ports[0];if(!port)return;
 if(e.data?.type==='STATUS'){e.waitUntil(metadata().then(v=>port.postMessage({ok:true,pack:v})).catch(err=>port.postMessage({ok:false,error:String(err)})));return}
 if(e.data?.type!=='PREPARE')return;
 e.waitUntil((async()=>{
 let name;
 try{
 const manifestResponse=await fetch('/api/offline-manifest',{cache:'no-store',credentials:'omit'});
 if(!manifestResponse.ok)throw Error('Offline manifest unavailable');
 const m=await manifestResponse.json();if(!/^[a-f0-9]{64}$/.test(m.revision)||!Array.isArray(m.files)||m.files.length>2000)throw Error('Invalid offline manifest');
 name=PREFIX+m.revision+'-'+Date.now();const cache=await caches.open(name);
 const urls=[...new Set(m.files)];let bytes=0;
 for(let i=0;i<urls.length;i++){
 const u=new URL(urls[i],self.location.origin);
 if(u.origin!==self.location.origin||!(/^\/(?:assets|media)\//.test(u.pathname)||['/','/studio','/display','/offline','/export','/api/deck','/api/state'].includes(u.pathname)))throw Error('Unexpected cache path');
 const response=await fetch(u.href,{cache:'no-store',credentials:'omit'});if(!response.ok)throw Error('Offline file failed: '+u.pathname);
 const size=Number(response.headers.get('content-length')||0);bytes+=size;
 await cache.put(u.href,response);
 if(i%8===0||i===urls.length-1)port.postMessage({progress:i+1,total:urls.length});
 }
 const deck=await (await cache.match('/api/deck')).json(),state=await (await cache.match('/api/state')).json();
 if(deck.revision!==m.revision||state.deckRevision!==m.revision)throw Error('Release changed during offline preparation; retry');
 const result={revision:m.revision,cache:name,files:urls.length,bytes,created:Date.now()};
 const meta=await caches.open(META);await meta.put(META_KEY,new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}}));
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==name)await caches.delete(key);
 port.postMessage({ok:true,pack:result});
 }catch(err){if(name)await caches.delete(name);port.postMessage({ok:false,error:String(err)})}
 })());
});
async function cached(request){
 const m=await metadata();if(!m)return null;const cache=await caches.open(m.cache),url=new URL(request.url);
 const response=await cache.match(url.pathname==='/studio'?'/studio':url.pathname);
 if(!response)return null;
 const range=request.headers.get('range');if(!range)return response;
 const match=/^bytes=(\d+)-(\d*)$/.exec(range);if(!match)return response;
 const blob=await response.blob(),start=Number(match[1]),end=match[2]?Math.min(Number(match[2]),blob.size-1):blob.size-1;
 if(start>end||start>=blob.size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
 return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Type':response.headers.get('content-type')||blob.type,'Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+blob.size,'Accept-Ranges':'bytes'}});
}
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==self.location.origin)return;
 if(u.pathname==='/api/me'){e.respondWith(fetch(req).catch(()=>new Response(JSON.stringify({id:'anonymous',role:'viewer',label:'Offline viewer'}),{headers:{'Content-Type':'application/json'}})));return}
 const allowed=['/','/studio','/studio','/display','/offline','/export','/api/deck','/api/state'].includes(u.pathname)||/^\/(?:assets|media)\//.test(u.pathname);
 if(!allowed)return;
 e.respondWith((async()=>{try{const r=await fetch(req);if(r.ok||r.status===206)return r;if(r.status<500&&r.status!==404)return r;const backup=await cached(req);return backup||r}catch(err){const backup=await cached(req);if(backup)return backup;throw err}})());
});