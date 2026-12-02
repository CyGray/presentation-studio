import {defineConfig} from '@playwright/test';
import {mkdtempSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
if(!process.env.STUDIO_BROWSER_DATA_DIR){process.env.STUDIO_BROWSER_DATA_DIR=mkdtempSync(join(tmpdir(),'studio-browser-'));process.env.STUDIO_BROWSER_DATA_OWNED='1'}
// Keep the server and CLI on the same disposable deck. Never modify tracked fixtures.
if(!process.env.STUDIO_BROWSER_DECK_DIR){
 const fixture=join(process.env.STUDIO_BROWSER_DATA_DIR!,'test-deck');
 cpSync('tests/fixtures/prototype',fixture,{recursive:true});
 process.env.STUDIO_BROWSER_DECK_DIR=fixture;
}
const port=process.env.STUDIO_BROWSER_PORT||'18473',baseURL='http://127.0.0.1:'+port;
export default defineConfig({testDir:'tests/browser',globalTeardown:'./tests/browser-teardown.ts',fullyParallel:false,workers:1,timeout:60000,use:{baseURL,viewport:{width:1440,height:900},headless:true,launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}},reporter:'list',webServer:{command:'node server/index.ts',env:{PORT:port,STUDIO_DECK_DIR:process.env.STUDIO_BROWSER_DECK_DIR||'tests/fixtures/prototype',STUDIO_DATA_DIR:process.env.STUDIO_BROWSER_DATA_DIR||'.studio/browser-test',STUDIO_OWNER_KEY:'prototype-test-owner-key-0000000000000000000000'},url:baseURL+'/api/state',reuseExistingServer:false,timeout:15000}});