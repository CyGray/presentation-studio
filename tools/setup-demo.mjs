import {cpSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const target=resolve(process.env.STUDIO_DECK_DIR||'deck');
if(existsSync(target)){console.log('Deck already exists; leaving it untouched.');process.exit(0)}
cpSync('tests/fixtures/prototype',target,{recursive:true});
console.log('Synthetic example copied to '+target);
