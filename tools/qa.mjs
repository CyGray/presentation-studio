// Isolated visual QA of a frozen revision; no production login or session mutation.
import {chromium} from 'playwright';
import {PNG} from 'pngjs';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {readRelease} from '../shared/release.ts';
const data=resolve(process.env.STUDIO_DATA_DIR||(existsSync('.studio/online')?'.studio/online':'.studio'));
const revision=process.argv[2],compareRevision=process.argv[3]||revision;
const source=readRelease(data,revision);
const baseline=readRelease(data,compareRevision);
const output=join(data,'qa',revision+'-vs-'+compareRevision);
mkdirSync(output,{recursive:true,mode:0o700});
const temp=mkdtempSync(join(tmpdir(),'studio-visual-'));
async function freePort(){const s=createServer();await new Promise((r,j)=>{s.once('error',j);s.listen(0,'127.0.0.1',r)});const p=s.address().port;await new Promise(r=>s.close(r));return p}
async function render(snapshot){
 const port=await freePort(),origin='http://127.0.0.1:'+port;
 const dir=mkdtempSync(join(temp,'run-'));
 const env={...process.env,PORT:String(port),STUDIO_BIND:'127.0.0.1',STUDIO_PUBLIC_ORIGIN:'',STUDIO_DEV:'0',STUDIO_TLS_CERT:'',STUDIO_TLS_KEY:'',STUDIO_DECK_DIR:snapshot.root,STUDIO_DATA_DIR:dir,STUDIO_OWNER_KEY:'isolated-visual-qa-key-not-production-0000000000000000'};
 const child=spawn(process.execPath,['server/index.ts'],{env,stdio:['ignore','ignore','pipe']});let log='';child.stderr.on('data',b=>{log=(log+b).slice(-2000)});
 try{
 for(let i=0;i<60;i++){if(child.exitCode!==null)throw Error('QA server exited: '+log);try{const r=await fetch(origin+'/api/health');if(r.ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push('Asset request failed: '+new URL(r.url()).pathname));
 page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+': '+new URL(r.url()).pathname)});
 await page.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===origin||u.protocol==='data:'?r.continue():r.abort()});
 try{
 if(snapshot.deck.access==='team'){const auth=await page.request.post(origin+'/api/owner/login',{data:{key:env.STUDIO_OWNER_KEY}});if(!auth.ok())throw Error('Isolated QA authorization failed')}
 await page.goto(origin+'/export');await page.locator('.print-slide').first().waitFor({timeout:15000});await page.evaluate(()=>document.fonts.ready);
 await page.evaluate(async()=>Promise.all([...document.images].map(i=>i.decode())));
 const fit=await page.locator('.print-slide .slide-canvas').evaluateAll(slides=>slides.flatMap(slide=>Array.from(slide.querySelectorAll('[data-fit]')).flatMap(el=>{const b=el.getBoundingClientRect(),s=slide.getBoundingClientRect(),style=getComputedStyle(el);if(style.display==='none'||b.width===0||b.height===0)return [];const max=parseFloat(style.maxHeight),r=document.createRange();r.selectNodeContents(el);const ink=r.getBoundingClientRect(),clipped=el.scrollWidth>el.clientWidth+3||(Number.isFinite(max)&&el.clientHeight>=max-2&&el.scrollHeight>el.clientHeight+3);return clipped||b.left<s.left-3||b.right>s.right+3||b.top<s.top-3||b.bottom>s.bottom+3||ink.left<s.left-3||ink.right>s.right+3||ink.top<s.top-3||ink.bottom>s.bottom+3?[{slide:slide.getAttribute('data-slide-id'),text:el.textContent.slice(0,120)}]:[]})));
 const images=new Map();for(let i=0;i<snapshot.deck.slides.length;i++){const id=snapshot.deck.slides[i].id;images.set(id,await page.locator('.print-slide').nth(i).screenshot({animations:'disabled'}))}
 return {images,errors,fit}
 }finally{await page.close()}
 }finally{child.kill('SIGTERM');await new Promise(r=>{if(child.exitCode!==null)r();else child.once('exit',r)});}
}
const browser=await chromium.launch({headless:true});
try{
 const a=await render(baseline),b=await render(source),changes=[];
 for(const [id,png] of b.images){writeFileSync(join(output,id+'-after.png'),png,{mode:0o600});const before=a.images.get(id);
 if(!before){changes.push({id,kind:'added',changedPercent:100});continue}
 const x=PNG.sync.read(before),y=PNG.sync.read(png);if(x.width!==y.width||x.height!==y.height){changes.push({id,kind:'size changed',changedPercent:100});continue}
 const diff=new PNG({width:x.width,height:x.height});let pixels=0;
 for(let i=0;i<x.data.length;i+=4){const changed=Math.max(Math.abs(x.data[i]-y.data[i]),Math.abs(x.data[i+1]-y.data[i+1]),Math.abs(x.data[i+2]-y.data[i+2]),Math.abs(x.data[i+3]-y.data[i+3]))>8;
 if(changed){pixels++;diff.data[i]=255;diff.data[i+1]=60;diff.data[i+2]=50;diff.data[i+3]=255}else{diff.data[i]=y.data[i];diff.data[i+1]=y.data[i+1];diff.data[i+2]=y.data[i+2];diff.data[i+3]=80}}
 const percent=Math.round(pixels/(x.width*x.height)*10000)/100;changes.push({id,kind:percent>0.2?'changed':'matched',changedPercent:percent});
 if(percent>0.2){writeFileSync(join(output,id+'-before.png'),before,{mode:0o600});writeFileSync(join(output,id+'-diff.png'),PNG.sync.write(diff),{mode:0o600})}
 }
 for(const id of a.images.keys())if(!b.images.has(id))changes.push({id,kind:'removed',changedPercent:100});
 const result={ok:b.errors.length===0&&b.fit.length===0,revision,compareRevision,slides:b.images.size,issues:b.fit,requestErrors:b.errors,baselineIssues:a.fit,changes};
 writeFileSync(join(output,'report.json'),JSON.stringify(result,null,2),{mode:0o600});console.log(JSON.stringify(result));
}finally{await browser.close();rmSync(temp,{recursive:true,force:true})}
