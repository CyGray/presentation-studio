import {test,expect} from '@playwright/test';
test('compact remote uses full-width reading surface and fixed glass cue controls',async({browser},testInfo)=>{
 const host=await browser.newContext(),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
 const page=await host.newPage();
 await page.goto('/presenter#owner=prototype-test-owner-key-0000000000000000000000');
 await expect(page.getByText('Presentation console')).toBeVisible();
 const pair=await (await host.request.post('/api/pair/create',{data:{label:'Compact remote fixture',role:'presenter'}})).json();
 const p=await phone.newPage();
 await p.goto(pair.url);await expect(p.getByText('Presentation console')).toBeVisible();
 await p.goto('/remote');await expect(p.locator('.remote-script .speaker-note-text')).toContainText('PRIVATE PROTOTYPE SCRIPT');
 const current=p.locator('.remote-preview-current'),next=p.locator('.remote-up-next');
 await expect(next.locator('.preview')).toHaveCount(1);
 await expect(p.locator('.remote-dock')).toHaveCount(0);
 for(const [width,height] of [[320,568],[360,640],[390,844],[412,915],[844,390],[1440,900]]){
 await p.setViewportSize({width,height});await p.evaluate(()=>document.fonts.ready);
 const g=await p.evaluate(()=>{
 const rect=(sel:string)=>document.querySelector(sel)!.getBoundingClientRect();
 const a=rect('.remote-fab-prev'),b=rect('.remote-fab-next'),text=rect('.remote-script .speaker-note-text'),header=rect('.remote-topbar'),c=rect('.remote-preview-current .preview'),n=rect('.remote-up-next .preview');
 return {overflow:document.documentElement.scrollWidth>innerWidth,prevTop:a.top,prevBottom:a.bottom,nextTop:b.top,nextBottom:b.bottom,right:b.right,x:b.left,width:b.width,height:b.height,scriptRight:text.right,scriptTop:text.top,workspaceWidth:rect('.remote-workspace').width,workspacePaddingRight:parseFloat(getComputedStyle(document.querySelector('.remote-workspace')!).paddingRight),panelWidth:rect('.remote-script').width,position:getComputedStyle(document.querySelector('.remote-fabs')!).position,header:header.height,currentWidth:c.width,nextWidth:n.width,glass:getComputedStyle(document.querySelector('.remote-fab-next')!).backdropFilter}
 });
 expect(g.overflow).toBeFalsy();expect(g.width).toBeGreaterThanOrEqual(44);expect(g.height).toBeGreaterThanOrEqual(44);expect(g.prevTop).toBeGreaterThan(0);expect(g.prevBottom).toBeLessThan(g.nextTop);expect(g.nextBottom).toBeLessThanOrEqual(height);expect(g.right).toBeLessThanOrEqual(width);expect(g.position).toBe('fixed');expect(g.workspacePaddingRight).toBeLessThanOrEqual(12);expect(g.panelWidth).toBeGreaterThanOrEqual(g.workspaceWidth-25);expect(g.nextWidth).toBeLessThan(g.currentWidth);expect(g.glass).toContain('blur');expect(g.header).toBeLessThanOrEqual(48);
 if(height>500)expect(g.scriptTop).toBeLessThan(g.prevTop);
 const fixedBottom=await p.locator('.remote-fab-next').evaluate(el=>el.getBoundingClientRect().bottom);await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));expect(await p.locator('.remote-fab-next').evaluate(el=>el.getBoundingClientRect().bottom)).toBeCloseTo(fixedBottom,0);await p.evaluate(()=>window.scrollTo(0,0));
 console.log(width+'x'+height,JSON.stringify(g));
 if(width===390)await p.screenshot({path:testInfo.outputPath('compact-remote.png')});
 }
 await p.setViewportSize({width:390,height:844});
 await p.getByRole('button',{name:'Next cue',exact:true}).click();await expect(current).toContainText('cue 2/5');
 await p.getByRole('button',{name:'Previous cue',exact:true}).click();await expect(current).toContainText('cue 1/5');
 await p.locator('.remote-topbar .nav-menu summary').click();await expect(p.getByRole('button',{name:'Toggle blackout'})).toBeVisible();await p.getByRole('button',{name:'Toggle blackout'}).click();await expect(p.getByText('Audience screen blacked out')).toBeVisible();await p.getByRole('button',{name:'Toggle blackout'}).click();await expect(p.getByText('Audience screen blacked out')).toHaveCount(0);
 }finally{await Promise.all([host,phone].map(c=>c.close()))}
});
