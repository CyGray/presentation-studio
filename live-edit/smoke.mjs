import {chromium} from 'playwright';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,cpSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import net from 'node:net';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'studio-live-edit-browser-')),deck=join(dir,'deck'),data=join(dir,'data'),root=process.cwd();
cpSync(join(root,'tests/fixtures/prototype'),deck,{recursive:true});
const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));
const base='http://127.0.0.1:'+port,key='synthetic-live-edit-smoke-key-0000000000000000000';
const env={...process.env,STUDIO_DECK_DIR:deck,STUDIO_DATA_DIR:data,STUDIO_OWNER_KEY:key,STUDIO_PUBLIC_ORIGIN:'',STUDIO_DEV:'0',PORT:String(port),STUDIO_BIND:'127.0.0.1'};
const server=spawn(process.execPath,['server/index.ts'],{env,stdio:'ignore'});
let browser;
try {
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext(),owner=await ctx.newPage();await owner.goto(base+'/presenter#owner='+key);await owner.getByText('Presentation console').waitFor();
 const display=await ctx.newPage(),remote=await ctx.newPage(),studio=await ctx.newPage(),script=await ctx.newPage();
 await Promise.all([display.goto(base+'/display'),remote.goto(base+'/remote'),studio.goto(base+'/studio'),script.goto(base+'/script')]);
 await display.locator('section.present').waitFor();
 await owner.getByRole('button',{name:'Next cue'}).click();
 await display.locator('.display-root[data-cue="1"]').waitFor();
 let reloads=0;for(const p of [display,remote,studio,script,owner])p.on('framenavigated',f=>{if(f===p.mainFrame())reloads++});
 const run=(...args)=>JSON.parse(execFileSync(process.execPath,['live-edit/cli.ts',...args],{env,encoding:'utf8'}));
 const slide=run('get','roadmap'),file=join(dir,'change.json');writeFileSync(file,JSON.stringify({id:'roadmap',expectedVersion:slide.version,changes:{title:'Agent live transaction'},note:'Private live transaction smoke note'}));
 const start=Date.now();const result=run('apply',file),saved=Date.now();
 await Promise.all([display.locator('section.present').getByText('Agent live transaction',{exact:true}).waitFor(),studio.getByText('Agent live transaction',{exact:true}).first().waitFor(),remote.getByText('Agent live transaction',{exact:true}).first().waitFor(),script.getByText('Private live transaction smoke note',{exact:true}).waitFor(),owner.getByText('Private live transaction smoke note',{exact:true}).waitFor()]);
 assert.equal(await display.locator('.display-root').getAttribute('data-cue'),'1');assert.equal(reloads,0);
 console.log(JSON.stringify({ok:true,slide:result.id,savedRevision:result.revision,commandToAllFiveViewsMs:Date.now()-start,saveReturnToAllFiveViewsMs:Date.now()-saved,retainedCue:1,reloads,isolated:true}));
}finally{if(browser)await browser.close();server.kill('SIGTERM')}
