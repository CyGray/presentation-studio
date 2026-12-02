import {chromium} from 'playwright';
import {PDFDocument} from 'pdf-lib';
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
const origin=new URL(process.env.STUDIO_EXPORT_ORIGIN||'http://127.0.0.1:4173');
if(!['127.0.0.1','localhost','[::1]'].includes(origin.hostname))throw Error('PDF export is restricted to a local presentation host');
const dest=resolve(process.argv[2]||'artifacts/emergency.pdf');
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}});
 await page.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===origin.origin||u.protocol==='data:'?r.continue():r.abort()});
 if(process.env.STUDIO_EXPORT_OWNER_KEY){const auth=await page.request.post(new URL('/api/owner/login',origin).href,{data:{key:process.env.STUDIO_EXPORT_OWNER_KEY}});if(!auth.ok())throw Error('Local export authorization failed')}
 await page.goto(new URL('/export',origin).href);await page.locator('.print-slide').first().waitFor();await page.evaluate(()=>document.fonts.ready);
 await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()))});
 const count=await page.locator('.print-slide').count();
 const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
 const doc=await PDFDocument.load(pdf);
 if(doc.getPageCount()!==count||doc.getPages().some(p=>Math.abs(p.getWidth()/p.getHeight()-16/9)>.01))throw Error('Unexpected PDF pagination or aspect ratio');
 mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,pdf);
 console.log(JSON.stringify({file:dest,pages:count,bytes:pdf.length,aspect:'16:9',notes:'public slides only'}));
}finally{await browser.close()}
