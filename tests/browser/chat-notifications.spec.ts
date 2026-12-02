import {test,expect} from '@playwright/test';
test('chat previews expire after three seconds; unread survives refresh',async({browser},testInfo)=>{
 const host=await browser.newContext(),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),other=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
 try{
 const owner=await host.newPage();await owner.goto('/presenter#owner=prototype-test-owner-key-0000000000000000000000');await expect(owner.getByText('Presentation console')).toBeVisible();
 const invite=async(label:string,role='controller')=>(await(await host.request.post('/api/pair/create',{data:{label,role}})).json()).url;
 const p=await phone.newPage(),q=await other.newPage();
 await p.goto(await invite('Test A'));await q.goto(await invite('Test B','presenter'));await expect(q.getByText('Presentation console')).toBeVisible();
 const traffic:string[]=[];p.on('request',r=>{if(r.url().includes('/api/chat/messages'))traffic.push(r.url())});
 await expect(p.getByRole('button',{name:'Team chat',exact:true})).toBeVisible();await expect(q.getByRole('button',{name:'Team chat',exact:true})).toBeVisible();
 expect(traffic.length).toBe(0);
 await p.getByRole('button',{name:'Team chat',exact:true}).click();const a=p.getByRole('dialog',{name:'Team chat'});
 await expect(a.getByText('No messages yet.',{exact:false})).toBeVisible();
 await a.getByRole('textbox',{name:'Message'}).fill('Check appendix A25');await a.getByRole('button',{name:'Send message'}).click();await expect(a.getByText('Check appendix A25',{exact:true})).toHaveCount(1);
 const toast=q.locator('.team-chat-toast'),dot=q.locator('.team-chat-badge');
 await expect(toast).toBeVisible();await expect(toast).toContainText('Check appendix A25');await expect(toast).toContainText('Test A');await expect(dot).toBeVisible();
 expect((await toast.boundingBox())!.y).toBeLessThan(100);
 await q.waitForTimeout(2000);await expect(toast).toBeVisible();await expect(toast).toHaveCount(0,{timeout:1800});await expect(dot).toBeVisible();
 await q.reload();await expect(dot).toBeVisible();
 await a.getByRole('textbox',{name:'Message'}).fill('Next question');await a.getByRole('button',{name:'Send message'}).click();
 await expect(toast).toContainText('Next question');await toast.getByRole('button',{name:/Open chat:/}).click();
 const b=q.getByRole('dialog',{name:'Team chat'});await expect(b.getByText('Check appendix A25',{exact:true})).toBeVisible();await expect(b.getByText('Next question',{exact:true})).toBeVisible();await expect(dot).toHaveCount(0);
 await b.getByRole('textbox',{name:'Message'}).fill('Ready for Q&A');await b.getByRole('button',{name:'Send message'}).click();await expect(a.getByText('Ready for Q&A',{exact:true})).toBeVisible();
 for(const width of [320,390,412,844]){await p.setViewportSize({width,height:width===844?390:844});await expect.poll(()=>a.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().height<=innerHeight)).toBeTruthy();await expect(a.getByRole('button',{name:'Send message'})).toBeInViewport()}
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:testInfo.outputPath('presenter-chat-phone.png')});
 await p.reload();await p.getByRole('button',{name:'Team chat',exact:true}).click();await expect(a.getByText('Ready for Q&A',{exact:true})).toBeVisible();
 }finally{await Promise.all([host,phone,other].map(c=>c.close()))}
});
