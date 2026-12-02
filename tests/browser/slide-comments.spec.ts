import {test,expect} from '@playwright/test';
test('desktop slide review threads, copy metadata, persistence and access controls',async({browser},testInfo)=>{
 const host=await browser.newContext({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']}),other=await browser.newContext({viewport:{width:1440,height:900}}),viewer=await browser.newContext(),mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 try{
 const p=await host.newPage();await p.goto('/studio#owner=prototype-test-owner-key-0000000000000000000000');
 const page=p.locator('.studio-preview-page').first();await expect(page.locator('.commentable-stage')).toBeAttached();
 const before=await (await host.request.get('/api/state')).json(),deck=await (await host.request.get('/api/deck')).json();
 const preview=page.locator('.preview');await preview.scrollIntoViewIfNeeded();const box=await preview.boundingBox();expect(box).not.toBeNull();
 await p.mouse.click(box!.x+box!.width*.35,box!.y+box!.height*.4,{button:'right'});
 await p.getByRole('menuitem',{name:'Comment',exact:true}).click();
 const sidebar=p.getByRole('complementary',{name:'Slide review comments'});await expect(sidebar).toBeVisible();
 await sidebar.getByRole('textbox',{name:/Comment on /}).fill('Synthetic anchor review: improve the heading.');
 await sidebar.getByRole('button',{name:'Post',exact:true}).click();
 await expect(sidebar.getByText('Synthetic anchor review: improve the heading.',{exact:true})).toBeVisible();
 const copy=p.getByRole('button',{name:'Copy all unresolved comments'});await expect(copy).toBeVisible();await copy.click();
 const payload=JSON.parse(await p.evaluate(()=>navigator.clipboard.readText()));
 expect(payload.comments.length).toBe(1);const t=payload.comments[0];expect(t.slideId).toBe(deck.slides[0].id);expect(t.sourceRevision).toBe(deck.revision);expect(t.anchor.x).toBeCloseTo(.35,1);expect(t.anchor.y).toBeCloseTo(.4,1);expect(t.location.x1920).toBeCloseTo(672,-1);expect(t.slideFingerprint).toMatch(/^[a-f0-9]{64}$/);
 expect((await (await host.request.get('/api/state')).json()).slideId).toBe(before.slideId);
 await expect(p.locator('.comment-pin')).toHaveCount(1);
 const pair=await (await host.request.post('/api/pair/create',{data:{role:'presenter',label:'Fixture reviewer'}})).json();const q=await other.newPage();await q.goto(pair.url);await expect(q.getByText('Presentation console')).toBeVisible();await q.goto('/studio');await q.getByRole('button',{name:'Review comments',exact:true}).click();
 const second=q.getByRole('complementary',{name:'Slide review comments'});await second.getByRole('textbox',{name:'Reply',exact:true}).fill('Synthetic reply.');await second.getByRole('button',{name:'Post',exact:true}).click();
 await expect(sidebar.getByText('Synthetic reply.',{exact:true})).toBeVisible({timeout:7000});
 await p.screenshot({path:testInfo.outputPath('comments-desktop.png')});
 await p.reload();await p.getByRole('button',{name:'Review comments',exact:true}).click();await expect(sidebar.getByText('Synthetic reply.',{exact:true})).toBeVisible();await sidebar.getByRole('button',{name:'Resolve',exact:true}).click();await expect(copy).toHaveCount(0);
 await sidebar.getByLabel('Show resolved').check();await expect(sidebar.getByText('Synthetic reply.',{exact:true})).toBeVisible();await sidebar.getByRole('button',{name:'Reopen',exact:true}).click();await expect(copy).toBeVisible();
 const inv=await (await host.request.post('/api/pair/create',{data:{role:'controller',label:'Fixture controller'}})).json(),v=await viewer.newPage();await v.goto(inv.url);await expect(v.getByRole('heading',{name:'Control the presentation'})).toBeVisible();expect((await viewer.request.get('/api/review/comments')).status()).toBe(403);
 expect((await viewer.request.post('/api/review/comments',{data:{revision:deck.revision,action:'resolve',id:t.id}})).status()).toBe(403);
 const invalid=await host.request.post('/api/review/comments',{data:{revision:deck.revision,action:'create',slideId:t.slideId,anchor:{x:2,y:0,cue:0},body:'invalid'}});expect(invalid.status()).toBe(422);
 const stale=await host.request.post('/api/review/comments',{data:{revision:'wrong',action:'resolve',id:t.id}});expect(stale.status()).toBe(409);
 const m=await mobile.newPage();await m.goto('/studio#owner=prototype-test-owner-key-0000000000000000000000');await expect(m.locator('.studio-filmstrip')).toBeVisible();await expect(m.getByRole('button',{name:'Review comments',exact:true})).toHaveCount(0);await expect(m.locator('.commentable-stage')).toHaveCount(0);
 await p.goto('/display');await expect(p.locator('.display-root')).toBeVisible();await expect(p.locator('.comment-pin,.review-sidebar,.comment-toolbar')).toHaveCount(0);
 }finally{await Promise.all([host,other,viewer,mobile].map(c=>c.close()))}
});
