import {test,expect} from '@playwright/test';
test('blackout shows the centered Presentation Studio logo and restores the same synchronized slide',async({browser},testInfo)=>{
 const host=await browser.newContext(),audience=await browser.newContext({viewport:{width:1280,height:720}});
 try{
  const p=await host.newPage();await p.goto('/studio#owner=prototype-test-owner-key-0000000000000000000000');
  const button=p.getByRole('button',{name:'Toggle blackout'});await expect(button).toBeEnabled();
  const d=await audience.newPage();await d.goto('/display');await expect(d.locator('.reveal .slides section.present')).toBeVisible();
  const before=await (await host.request.get('/api/state')).json();
  if(before.blackout){await button.click();await expect(d.locator('.blackout')).toHaveCount(0);}
  await button.click();const overlay=d.locator('.blackout'),logo=overlay.getByRole('img',{name:'Presentation Studio'});await expect(logo).toBeVisible();
  await expect.poll(()=>logo.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
  const b=await logo.boundingBox();expect(b).not.toBeNull();expect(b!.x+b!.width/2).toBeCloseTo(640,0);expect(b!.y+b!.height/2).toBeCloseTo(360,0);
  expect(await overlay.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(0, 0, 0)');
  await expect(d.locator('.display-root')).toHaveAttribute('data-current-slide',before.slideId);
  await d.screenshot({path:testInfo.outputPath('branded-blackout.png')});
  await button.click();await expect(overlay).toHaveCount(0);await expect(d.locator('.display-root')).toHaveAttribute('data-current-slide',before.slideId);
  await expect(d.locator('.display-root')).toHaveAttribute('data-cue',String(before.cue));
 }finally{await Promise.all([host.close(),audience.close()])}
});
