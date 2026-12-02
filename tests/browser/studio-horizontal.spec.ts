import {test,expect} from '@playwright/test';
test('Studio horizontal preview fits the desktop and leaves the live audience unchanged',async({browser},testInfo)=>{
 const host=await browser.newContext({viewport:{width:1440,height:900}});
 try{
  const p=await host.newPage();await p.goto('/studio#owner=prototype-test-owner-key-0000000000000000000000');
  const frame=p.getByRole('region',{name:'Scroll horizontally through slide previews'});
  await expect(frame).toBeVisible();await expect(p.getByRole('button',{name:'Next cue'})).toBeEnabled();
  const deck=await (await host.request.get('/api/deck')).json(),before=await (await host.request.get('/api/state')).json();
  const i=deck.slides.findIndex((s:{id:string})=>s.id===before.slideId),target=i===deck.slides.length-1?i-1:i+1;
  const metrics=()=>frame.evaluate(el=>({x:el.scrollLeft,y:el.scrollTop,w:el.clientWidth,h:el.clientHeight,sh:el.scrollHeight,sw:el.scrollWidth,docH:document.documentElement.scrollHeight,vh:innerHeight,overflow:getComputedStyle(el).overflowY,scrollbar:getComputedStyle(el).scrollbarWidth}));
  const first=await metrics();expect(first.sw).toBeGreaterThan(first.w);expect(first.sh).toBeLessThanOrEqual(first.h+1);expect(first.overflow).toBe('hidden');expect(first.docH).toBeLessThanOrEqual(first.vh+1);expect(first.scrollbar).toBe('thin');
  const stage=frame.locator('.studio-preview-page').nth(i).locator('.preview');const box=await stage.boundingBox();expect(box).not.toBeNull();expect(box!.width).toBeGreaterThan(800);expect(box!.width/box!.height).toBeCloseTo(16/9,1);
  await frame.hover();await p.mouse.wheel(0,(target-i)*first.w);
  await expect(p.locator('.studio-stage-top .current-title')).toHaveText(deck.slides[target].title);
  await expect.poll(async()=>Math.abs((await metrics()).x-target*first.w)).toBeLessThan(3);
  expect((await metrics()).y).toBe(0);expect((await (await host.request.get('/api/state')).json()).slideId).toBe(before.slideId);
  await p.screenshot({path:testInfo.outputPath('studio-horizontal.png')});
  await p.setViewportSize({width:1280,height:720});await expect.poll(async()=>{const m=await metrics();return Math.abs(m.x-target*m.w)}).toBeLessThan(3);
  await frame.focus();await p.keyboard.press('Home');await expect(p.locator('.studio-stage-top .current-title')).toHaveText(deck.slides[0].title);
  await p.keyboard.press('End');await expect(p.locator('.studio-stage-top .current-title')).toHaveText(deck.slides.at(-1).title);
  expect((await (await host.request.get('/api/state')).json()).slideId).toBe(before.slideId);
  await p.getByRole('button',{name:'Offline & export'}).click();await expect(p.getByRole('dialog',{name:'Offline and export'})).toBeVisible();await expect(p.getByRole('link',{name:'Emergency PDF'})).toBeVisible();await p.keyboard.press('Escape');
  await expect(p.getByRole('dialog',{name:'Offline and export'})).not.toBeVisible();
  await p.getByRole('button',{name:'Show slide'}).click();await expect.poll(async()=>(await (await host.request.get('/api/state')).json()).slideId).toBe(deck.slides.at(-1).id);
  await p.setViewportSize({width:390,height:844});await expect.poll(async()=>{const m=await metrics();return Math.abs(m.x-(deck.slides.length-1)*m.w)}).toBeLessThan(3);
  const mobile=await metrics();expect(mobile.sh).toBeLessThanOrEqual(mobile.h+1);expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 }finally{await host.close()}
});
