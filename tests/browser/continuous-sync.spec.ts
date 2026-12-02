import {test,expect} from '@playwright/test';
import {spawnSync} from 'node:child_process';
const key='prototype-test-owner-key-0000000000000000000000',base='http://127.0.0.1:'+(process.env.STUDIO_BROWSER_PORT||'18473');
test('current deck updates open screens and preserves navigation across API and CLI edits',async({browser})=>{
 const host=await browser.newContext(),audience=await browser.newContext(),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
  const owner=await host.newPage();await owner.goto(base+'/presenter#owner='+key);await expect(owner.getByText('Presentation console')).toBeVisible();
  const studio=await host.newPage(),display=await audience.newPage(),remote=await phone.newPage(),script=await host.newPage();
  const invitation=await (await host.request.post(base+'/api/pair/create',{data:{label:'Sync QA'}})).json();
  await Promise.all([studio.goto(base+'/studio'),display.goto(base+'/display'),remote.goto(invitation.url),script.goto(base+'/script')]);
  await expect(display.locator('section.present')).toBeVisible();await expect(remote.getByRole('button',{name:'Next cue'})).toBeEnabled();
  await remote.getByRole('button',{name:'Next cue'}).click();await expect(display.locator('.display-root')).toHaveAttribute('data-cue','1');
  const before=await (await host.request.get(base+'/api/authoring/draft')).json();
  const deck=structuredClone(before.deck);deck.slides[0].title='Live sync test title';const notes={...before.notes,roadmap:'Live sync test private note'};
  const pages=[owner,studio,display,remote,script];let reloads=0;for(const page of pages)page.on('framenavigated',f=>{if(f===page.mainFrame())reloads++});
  const start=Date.now();const response=await host.request.post(base+'/api/authoring/save',{data:{expectedRevision:before.revision,deck,notes}});expect(response.ok()).toBeTruthy();
  await expect(display.locator('section.present')).toContainText('Live sync test title');await expect(studio.locator('body')).toContainText('Live sync test title');await expect(remote.locator('body')).toContainText('Live sync test title');await expect(owner.locator('body')).toContainText('Live sync test private note');await expect(script.locator('body')).toContainText('Live sync test private note');
  console.log('API save to all five views:',Date.now()-start,'ms');
  await expect(display.locator('.display-root')).toHaveAttribute('data-cue','1');expect(reloads).toBe(0);expect((await phone.request.get(base+'/api/notes')).status()).toBe(403);
  const saved=await response.json();expect((await host.request.post(base+'/api/authoring/save',{data:{expectedRevision:before.revision,deck,notes}})).status()).toBe(409);
  const cli=spawnSync(process.execPath,['--input-type=module','-e','import {snapshotDraft,saveBundle} from "./tools/bundle.ts";const s=snapshotDraft();s.deck.slides[0].title="Agent CLI sync title";console.log(JSON.stringify(saveBundle(s.revision,s.deck,s.notes)))'],{env:{...process.env,STUDIO_DECK_DIR:process.env.STUDIO_BROWSER_DECK_DIR!,STUDIO_DATA_DIR:process.env.STUDIO_BROWSER_DATA_DIR!},encoding:'utf8'});
  expect(cli.status,cli.stderr).toBe(0);const changed=JSON.parse(cli.stdout);const cliStart=Date.now();await expect(display.locator('section.present')).toContainText('Agent CLI sync title');console.log('CLI completion to display:',Date.now()-cliStart,'ms');
  const restored=await host.request.post(base+'/api/authoring/restore',{data:{expectedRevision:changed.revision,targetRevision:before.revision}});expect(restored.ok()).toBeTruthy();await expect(display.locator('section.present')).toContainText(before.deck.slides[0].title);await expect(display.locator('.display-root')).toHaveAttribute('data-cue','1');expect(reloads).toBe(0);
 }finally{await Promise.all([host,audience,phone].map(c=>c.close()))}
});
