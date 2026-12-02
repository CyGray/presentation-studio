import Ajv from 'ajv';
import {readFileSync,existsSync,statSync,realpathSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createHash} from 'node:crypto';
import type {Deck,Slide} from './types.ts';
const ajv=new Ajv({allErrors:true,strict:false});
const text={type:'string',minLength:1,maxLength:240}, id={type:'string',pattern:'^[a-z0-9][a-z0-9-]{0,63}$'};
const schema={type:'object',additionalProperties:false,required:['id','title','slides'],properties:{id,title:text,access:{enum:['team']},slides:{type:'array',minItems:1,maxItems:200,items:{type:'object',additionalProperties:false,required:['id','title','section','label','layout'],properties:{id,title:text,section:text,label:text,appendix:{type:'boolean'},renderer:{enum:['defense-v1']},template:{type:'integer',minimum:1,maximum:16},image:{type:'string',maxLength:200},imageLabel:{type:'string',maxLength:60},metric:{type:'string',maxLength:24},detail:{type:'string',maxLength:500},rows:{type:'array',minItems:1,maxItems:8,items:{type:'object',required:['label','detail'],additionalProperties:false,properties:{label:{type:'string',maxLength:160},detail:{type:'string',maxLength:250},tag:{type:'string',maxLength:40}}}},secondaryRows:{type:'array',minItems:1,maxItems:8,items:{type:'object',required:['label','detail'],additionalProperties:false,properties:{label:{type:'string',maxLength:160},detail:{type:'string',maxLength:250},tag:{type:'string',maxLength:40}}}},chart:{type:'object',additionalProperties:false,required:['label','values','max','categories'],properties:{label:{type:'string',maxLength:100},values:{type:'array',minItems:2,maxItems:8,items:{type:'number',minimum:0}},max:{type:'number',exclusiveMinimum:0},categories:{type:'array',minItems:2,maxItems:8,items:{type:'string',maxLength:40}}}},columns:{type:'array',minItems:2,maxItems:8,items:{type:'string',maxLength:60}},cells:{type:'array',minItems:1,maxItems:10,items:{type:'array',minItems:2,maxItems:8,items:{type:'string',maxLength:100}}},subtitle:{type:'string',maxLength:600},layout:{enum:['roadmap','divider','comparison','backup','media','cover','assertion','modules','split','metric','chart','capture','process','research','scope','takeaway','questions','table']},items:{type:'array',minItems:1,maxItems:5,items:{type:'object',required:['label','duration'],additionalProperties:false,properties:{label:{type:'string',maxLength:60},duration:{type:'string',maxLength:24}}}},active:{type:'integer',minimum:0,maximum:4},number:{type:'string',maxLength:4},groups:{type:'array',minItems:2,maxItems:2,items:{type:'object',required:['label','value','detail'],additionalProperties:false,properties:{label:text,value:{type:'number',minimum:0},detail:{type:'string',maxLength:100}}}},max:{type:'number',exclusiveMinimum:0},source:{type:'string',maxLength:250},media:{type:'string',maxLength:200},poster:{type:'string',maxLength:200},bullets:{type:'array',maxItems:8,items:text}}}}}};
const check=ajv.compile(schema);
export function validateDeck(raw:unknown,assetDir:string):Deck {
 if(!check(raw))throw Error(ajv.errorsText(check.errors));
 const deck=raw as Deck;
 if(new Set(deck.slides.map(s=>s.id)).size!==deck.slides.length)throw Error('Duplicate slide IDs');
 if(!deck.slides.some(s=>!s.appendix))throw Error('At least one main slide required');
 for(const s of deck.slides){
 if(s.layout==='roadmap'&&(!s.items?.length||(s.active??0)>=s.items.length))throw Error(s.id+': invalid roadmap');
 if(s.layout==='divider'&&!s.number)throw Error(s.id+': missing section numeral');
 if(s.layout==='comparison'&&(!s.groups||!s.max||s.groups.some(g=>g.value>s.max!)))throw Error(s.id+': invalid comparison scale');
 if(['cover','assertion','split','capture'].includes(s.layout)&&!s.image)throw Error(s.id+': missing image slot');
 if(['modules','process','research','scope'].includes(s.layout)&&!s.rows?.length)throw Error(s.id+': missing layout rows');
 if(s.layout==='scope'&&!s.secondaryRows?.length)throw Error(s.id+': missing scope limits');
 if(s.layout==='metric'&&!s.metric)throw Error(s.id+': missing metric');
 if(s.layout==='chart'&&(!s.chart||s.chart.values.length!==s.chart.categories.length||s.chart.values.some(v=>v>s.chart!.max)))throw Error(s.id+': invalid chart');
 if(s.layout==='table'&&(!s.columns||!s.cells||s.cells.some(r=>r.length!==s.columns!.length)))throw Error(s.id+': invalid table');
 if(s.layout==='media'&&!s.media)throw Error(s.id+': missing media');
 for(const name of [s.media,s.poster,s.image].filter(Boolean) as string[]) {
   if(!/^[a-zA-Z0-9_/-]+\.[a-zA-Z0-9]+$/.test(name)||name.split('/').some(x=>!x||x==='..'))throw Error(s.id+': unsafe local asset');
   if(!/\.(png|jpe?g|webp|gif|webm|mp4)$/i.test(name))throw Error(s.id+': unsupported asset type');
   const path=resolve(assetDir,name);
   if(!existsSync(path)||!statSync(path).isFile()||!realpathSync(path).startsWith(realpathSync(assetDir)+sep))throw Error(s.id+': missing or external asset '+name);
   if(statSync(path).size===0)throw Error(s.id+': empty asset '+name);
 }
 }
 return deck;
}
export function loadDeck(root:string){const bundle=resolve(root,'draft.json');const raw=existsSync(bundle)?JSON.parse(readFileSync(bundle,'utf8')).deck:JSON.parse(readFileSync(resolve(root,'deck.json'),'utf8'));const deck=validateDeck(raw,resolve(root,'assets'));const revision=createHash('sha256').update(JSON.stringify(deck)).digest('hex');return {deck,revision}}
export function loadNotes(root:string,deck:Deck):Record<string,string>{const path=resolve(root,'notes.json'),bundle=resolve(root,'draft.json');const raw=existsSync(bundle)?JSON.parse(readFileSync(bundle,'utf8')).notes:existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{};return validateNotes(raw,deck)}
export function validateNotes(raw:unknown,deck:Deck):Record<string,string>{if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid notes');for(const [id,value] of Object.entries(raw))if(!deck.slides.some(s=>s.id===id)||typeof value!=='string'||value.length>12000)throw Error('Invalid notes entry '+id);return raw as Record<string,string>}
export function assertSlide(s:Slide){return s}
