import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
const specs=process.argv.length>2?process.argv.slice(2):readdirSync('tests/browser').filter(f=>f.endsWith('.spec.ts')).map(f=>join('tests/browser',f)).sort();
for(const spec of specs){
 const run=spawnSync(process.execPath,['node_modules/@playwright/test/cli.js','test',spec,'--reporter=list'],{stdio:'inherit',env:process.env});
 if(run.error)throw run.error;
 if(run.status!==0)process.exit(run.status??1);
}
