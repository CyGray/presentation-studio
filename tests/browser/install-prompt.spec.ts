import {test,expect,devices} from '@playwright/test';

const android={...devices['Pixel 7'],defaultBrowserType:undefined};
const iphone={...devices['iPhone 13'],defaultBrowserType:undefined};

test('mobile Android installation, manifest, dismissal and remote controls',async({browser},testInfo)=>{
 const host=await browser.newContext(),phone=await browser.newContext(android);
 try{
  const page=await host.newPage();await page.goto('/presenter#owner=prototype-test-owner-key-0000000000000000000000');
  await expect(page.getByText('Presentation console')).toBeVisible();
  await expect(page.getByRole('complementary',{name:'Install Presentation Studio'})).toHaveCount(0);
  const pair=await (await host.request.post('/api/pair/create',{data:{label:'Install prompt fixture',role:'presenter'}})).json();
  const p=await phone.newPage();await p.goto(pair.url);await expect(p.getByText('Presentation console')).toBeVisible();
  await p.goto('/remote');await expect(p.locator('.remote-script .speaker-note-text')).toContainText('PRIVATE PROTOTYPE SCRIPT');
  const banner=p.getByRole('complementary',{name:'Install Presentation Studio'});
  await expect(banner).toBeVisible();
  await banner.getByRole('button',{name:'How to'}).click();
  await expect(banner).toContainText('Add to Home screen');
  await banner.getByRole('button',{name:'How to'}).click();
  await expect(banner.getByRole('button',{name:'How to'})).toHaveAttribute('aria-expanded','false');
  const m=await p.request.get('/manifest.webmanifest');expect(m.ok()).toBeTruthy();expect(m.headers()['content-type']).toContain('manifest+json');
  const manifest=await m.json();expect(manifest.start_url).toBe('/remote');expect(manifest.display).toBe('standalone');
  for(const [size,url] of [[180,'/assets/studio-install-180.png'],...manifest.icons.map((i:{sizes:string;src:string})=>[Number(i.sizes.split('x')[0]),i.src])]){
   const response=await p.request.get(url);expect(response.ok()).toBeTruthy();const bytes=await response.body();expect(bytes.readUInt32BE(16)).toBe(size);expect(bytes.readUInt32BE(20)).toBe(size);
  }
  await expect(p.locator('link[rel=manifest]')).toHaveAttribute('href','/manifest.webmanifest');
  expect(await p.evaluate(()=>navigator.serviceWorker.getRegistrations().then(r=>r.length))).toBe(0);
  for(const width of [320,390,412]){
   await p.setViewportSize({width,height:844});
   expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
   const cue=p.getByRole('button',{name:'Next cue',exact:true});await expect(cue).toBeVisible();
   const a=await banner.boundingBox(),b=await cue.boundingBox();expect(a!.y+a!.height).toBeLessThan(b!.y);
  }
  await p.screenshot({path:testInfo.outputPath('android-install-prompt.png')});
  await p.getByRole('button',{name:'Next cue',exact:true}).click();await expect(p.locator('.remote-preview-current')).toContainText('cue 2/5');
  await p.getByRole('button',{name:'Previous cue',exact:true}).click();await expect(p.locator('.remote-preview-current')).toContainText('cue 1/5');
  await p.evaluate(()=>{const w=window as Window&{installCalls?:number};w.installCalls=0;const e=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{prompt:async()=>{w.installCalls!++},userChoice:Promise.resolve({outcome:'accepted'})});window.dispatchEvent(e)});
  await banner.getByRole('button',{name:'Install',exact:true}).click();
  expect(await p.evaluate(()=>(window as Window&{installCalls?:number}).installCalls)).toBe(1);
  await expect(banner).toHaveCount(0);await p.reload();await expect(banner).toHaveCount(0);
  await p.goto('/display');await expect(p.locator('.display-root')).toBeVisible();await expect(banner).toHaveCount(0);
 }finally{await Promise.all([host,phone].map(c=>c.close()))}
});

test('iPhone manual install instructions, dismiss and standalone suppression',async({browser},testInfo)=>{
 const phone=await browser.newContext(iphone);
 try{
  const p=await phone.newPage();await p.goto('/remote');
  const banner=p.getByRole('complementary',{name:'Install Presentation Studio'});
  await expect(banner).toBeVisible();
  await banner.getByRole('button',{name:'How to'}).click();
  await expect(banner).toContainText('Add to Home Screen');await expect(banner).toContainText('Safari');await expect(banner).toContainText('sign-in or pairing');
  await p.screenshot({path:testInfo.outputPath('ios-install-instructions.png')});
  await banner.getByRole('button',{name:'Dismiss install prompt'}).click();await expect(banner).toHaveCount(0);
  await p.goto('/script');await expect(banner).toHaveCount(0);
  await p.evaluate(()=>localStorage.removeItem('studio-install-dismissed-until-v1'));
  await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{configurable:true,value:true}));
  await p.reload();await expect(banner).toHaveCount(0);
 }finally{await phone.close()}
});
