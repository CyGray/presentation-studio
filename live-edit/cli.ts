import {readFileSync} from 'node:fs';
import {listLiveSlides,readLiveSlide,editLiveSlide,addLiveSlide} from './transactions.ts';
try{
 const [command,id,version,path]=process.argv.slice(2);
 const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
 const result=command==='list'?listLiveSlides():command==='get'?readLiveSlide(id,version==='--notes'):command==='patch'?editLiveSlide({id,expectedVersion:version,changes:read(path)}):command==='replace'?editLiveSlide({id,expectedVersion:version,replacement:read(path)}):command==='apply'?editLiveSlide(read(id)):command==='remove'?editLiveSlide({id,expectedVersion:version,remove:true}):command==='add'?addLiveSlide(read(version),id):null;
 if(result===null)throw Error('Usage: node live-edit/cli.ts list | get ID [--notes] | patch ID VERSION FILE | replace ID VERSION FILE | apply EDIT.json | remove ID VERSION | add AFTER_ID SLIDE.json');
 console.log(JSON.stringify(result,null,2))
}catch(e){console.error(String(e));process.exitCode=1}
