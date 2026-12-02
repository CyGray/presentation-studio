import {test,expect} from '@playwright/test';
test('remote defense search ranks local matches, protects notes, and jumps only on explicit action',async({browser},testInfo)=>{
 const host=await browser.newContext(),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),controller=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
 try{
 const owner=await host.newPage();await owner.goto('/presenter#owner=prototype-test-owner-key-0000000000000000000000');await expect(owner.getByText('Presentation console')).toBeVisible();
 const initial=await(await host.request.get('/api/state')).json();
 const invite=async(role:string)=>(await(await host.request.post('/api/pair/create',{data:{label:'Search '+role,role}})).json()).url;
 const p=await phone.newPage();await p.goto(await invite('presenter'));await expect(p.getByText('Presentation console')).toBeVisible();await p.goto('/remote');await expect(p.locator('.remote-script .speaker-note-text')).toContainText('PRIVATE PROTOTYPE SCRIPT');
 await p.getByRole('button',{name:'Search defense slides'}).click();const dialog=p.getByRole('dialog',{name:'Defense search'});await expect(dialog).toBeVisible();
 const input=dialog.getByRole('searchbox'),cards=dialog.locator('.defense-search-card');
 await expect(cards.first()).toHaveAttribute('data-slide-id','backup');
 for(const width of [320,390,412,844]){
  await p.setViewportSize({width,height:width===844?390:844});
  expect(await dialog.locator('.defense-search-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length)).toBe(2);
  expect(await dialog.evaluate(e=>e.getBoundingClientRect().width<=innerWidth&&e.getBoundingClientRect().height<=innerHeight&&e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
 }
 await p.setViewportSize({width:390,height:844});
 await input.fill('limitations');await expect(cards).toHaveCount(1);await expect(cards.first()).toHaveAttribute('data-slide-id','backup');
 const requests:string[]=[];p.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.url())});
 await input.fill('cleared versioned');await expect(cards.first()).toHaveAttribute('data-slide-id','backup');
 await input.fill('rehearse questions');await expect(cards.first()).toHaveAttribute('data-slide-id','backup');
 await input.fill('approved design');await expect(cards.first()).toHaveAttribute('data-slide-id','method');await expect(cards.first()).toContainText('Private script / notes');
 expect(requests.filter(x=>x.includes('search')||x.includes('/api/notes'))).toEqual([]);
 expect((await(await host.request.get('/api/state')).json()).revision).toBe(initial.revision);
 await dialog.getByRole('button',{name:'Appendices',exact:true}).click();await expect(dialog.getByText('No matching slides.')).toBeVisible();await input.fill('limitations');await expect(cards.first()).toHaveAttribute('data-slide-id','backup');
 await p.screenshot({path:testInfo.outputPath('defense-search-phone.png')});
 await cards.first().getByRole('button',{name:/Show slide/}).click();await expect(p.locator('.remote-preview-current')).toContainText('Evidence and limitations');
 expect((await(await host.request.get('/api/state')).json()).slideId).toBe('backup');
 await p.getByRole('button',{name:'Search defense slides'}).click();await dialog.getByRole('button',{name:'Return to main slide'}).click();await expect(p.locator('.remote-preview-current')).toContainText('Five parts');
 const c=await controller.newPage();await c.goto(await invite('controller'));await expect(c.getByRole('button',{name:'Search defense slides'})).toBeVisible();await c.getByRole('button',{name:'Search defense slides'}).click();const cd=c.getByRole('dialog',{name:'Defense search'});await cd.getByRole('searchbox').fill('approved design');await expect(cd.getByText('No matching slides.')).toBeVisible();
 expect((await controller.request.get('/api/notes')).status()).toBe(403);expect(await cd.innerText()).not.toContain('PRIVATE PROTOTYPE SCRIPT');await cd.getByRole('searchbox').fill('limitations');await expect(cd.locator('.defense-search-card')).toHaveCount(1);
 }finally{await Promise.all([host,phone,controller].map(c=>c.close()))}
});
