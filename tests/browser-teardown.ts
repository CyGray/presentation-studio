import {rmSync} from 'node:fs';
export default function teardown(){if(process.env.STUDIO_BROWSER_DATA_OWNED==='1'&&process.env.STUDIO_BROWSER_DATA_DIR)rmSync(process.env.STUDIO_BROWSER_DATA_DIR,{recursive:true,force:true})}
