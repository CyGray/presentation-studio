import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
import {inspect,validate,apply,revisions,diff,rollback,release} from './deck.ts';
import type {Slide} from '../shared/types.ts';
import {snapshotDraft,getSnapshot,snapshotHistory,compareSnapshots,saveBundle,restoreBundle,saveNotes} from './bundle.ts';
import {execFileSync} from 'node:child_process';
const server=new McpServer({name:'presentation-studio',version:'0.2.0'});
const respond=(fn:()=>unknown)=>{try{return {content:[{type:'text' as const,text:JSON.stringify(fn(),null,2)}]}}catch(e){return {isError:true,content:[{type:'text' as const,text:String(e)}]}}};
const revision=z.string().regex(/^[a-f0-9]{64}$/);
const id=z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const operation=z.discriminatedUnion('op',[z.object({op:z.literal('update'),id,changes:z.record(z.string(),z.unknown())}).strict(),z.object({op:z.literal('add'),slide:z.record(z.string(),z.unknown())}).strict(),z.object({op:z.literal('remove'),id}).strict(),z.object({op:z.literal('reorder'),ids:z.array(id)}).strict()]);
server.registerTool('list_slides',{description:'Read draft slide IDs, titles, layouts and revision; never private notes.'},()=>respond(()=>{const {deck,revision}=inspect();return {revision,slides:deck.slides.map(s=>({id:s.id,title:s.title,layout:s.layout,appendix:!!s.appendix}))}}));
server.registerTool('get_slide',{description:'Read one editable draft slide, no private notes.',inputSchema:{id}},({id})=>respond(()=>{const {deck,revision}=inspect();const slide=deck.slides.find(s=>s.id===id);if(!slide)throw Error('Unknown slide');return {revision,slide}}));
server.registerTool('list_templates',{description:'Supported editable layouts and required content.'},()=>respond(()=>({roadmap:['items','active'],divider:['number','subtitle'],comparison:['groups','max','source'],backup:['bullets','appendix'],media:['media','poster'],cover:['image','subtitle','bullets'],assertion:['image','rows','source'],modules:['rows'],split:['image','bullets'],metric:['metric','subtitle','rows'],chart:['chart','rows','detail'],capture:['image'],process:['rows'],research:['rows'],scope:['rows','secondaryRows'],takeaway:['title'],questions:['subtitle','detail'],table:['columns','cells','detail']})));
server.registerTool('validate_deck',{description:'Validate schema, stable IDs, notes references and local assets.'},()=>respond(validate));
server.registerTool('apply_batch',{description:'Revision-guarded atomic draft-only edit. Dry-run by default. No live session edits or publishing.',inputSchema:{expectedRevision:revision,operations:z.array(operation).min(1).max(100),dryRun:z.boolean().default(true)}},({expectedRevision,operations,dryRun})=>respond(()=>apply({expectedRevision,operations:operations as Parameters<typeof apply>[0]['operations']},dryRun)));
server.registerTool('list_revisions',{description:'List local deck-history hashes.'},()=>respond(revisions));
server.registerTool('get_deck_diff',{description:'Compare a saved draft revision to current draft.',inputSchema:{revision}},({revision})=>respond(()=>diff(revision)));
server.registerTool('rollback_draft',{description:'Restore a saved draft revision only; requires current expected revision.',inputSchema:{expectedRevision:revision,targetRevision:revision}},({expectedRevision,targetRevision})=>respond(()=>rollback(expectedRevision,targetRevision)));
server.registerTool('freeze_release',{description:'Build a local content-addressed snapshot without publishing or changing live session.'},()=>respond(release));
server.registerTool('get_full_revision',{description:'Read full draft revision and asset hashes. No private script values.',inputSchema:{}},()=>respond(()=>{const s=snapshotDraft();return {revision:s.revision,deck:s.deck,assets:s.assets}}));
server.registerTool('get_private_scripts',{description:'Trusted local authoring tool: read private scripts. Do not publish or copy these into public slides.',inputSchema:{}},()=>respond(()=>{const s=snapshotDraft();return {revision:s.revision,notes:s.notes}}));
server.registerTool('apply_full_batch',{description:'Atomically edit slides and optionally scripts using full revision. Dry-run by default. Never publishes.',inputSchema:{expectedRevision:revision,operations:z.array(operation).min(1).max(100),notes:z.record(z.string(),z.string()).optional(),dryRun:z.boolean().default(true)}},({expectedRevision,operations,notes,dryRun})=>respond(()=>{
 const s=snapshotDraft();if(s.revision!==expectedRevision)throw Error('Stale full draft revision');
 const deck=structuredClone(s.deck),privateNotes={...s.notes,...notes};
 for(const op of operations){
 if(op.op==='update'){const x=deck.slides.find(v=>v.id===op.id);if(!x||Object.keys(op.changes).some(k=>['id','__proto__','constructor','prototype'].includes(k)))throw Error('Unknown slide or forbidden field');Object.assign(x,op.changes)}
 else if(op.op==='add')deck.slides.push(op.slide as Slide);
 else if(op.op==='remove'){if(!deck.slides.some(v=>v.id===op.id))throw Error('Unknown slide');deck.slides=deck.slides.filter(v=>v.id!==op.id);delete privateNotes[op.id]}
 else{if(op.ids.length!==deck.slides.length||new Set(op.ids).size!==op.ids.length)throw Error('Invalid order');deck.slides=op.ids.map(v=>{const x=deck.slides.find(s=>s.id===v);if(!x)throw Error('Unknown slide');return x})}
 }
 return saveBundle(expectedRevision,deck,privateNotes,dryRun)
}));
server.registerTool('list_full_history',{description:'List complete deck/script/asset snapshots.'},()=>respond(snapshotHistory));
server.registerTool('compare_full_revisions',{description:'Compare public slide IDs, notes IDs and asset hashes between snapshots.',inputSchema:{before:revision,after:revision}},({before,after})=>respond(()=>compareSnapshots(before,after)));
server.registerTool('restore_full_revision',{description:'Restore a complete snapshot to draft only, with full revision guard.',inputSchema:{expectedRevision:revision,targetRevision:revision}},({expectedRevision,targetRevision})=>respond(()=>restoreBundle(expectedRevision,targetRevision)));
server.registerTool('visual_qa',{description:'Render two pinned revisions in isolated Chromium and report image differences, missing resources and text bounds. No live session changes.',inputSchema:{revision,compareRevision:revision}},({revision,compareRevision})=>respond(()=>JSON.parse(execFileSync(process.execPath,['tools/qa.mjs',revision,compareRevision],{encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024}))));
await server.connect(new StdioServerTransport());
