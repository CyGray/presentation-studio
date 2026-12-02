import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSearchIndex,searchSlides} from '../src/defense-search.ts';
import type {Slide} from '../shared/types.ts';
const slide=(id:string,title:string,appendix=false,detail=''):Slide=>({id,title,appendix,detail,section:appendix?'Appendix':'Main',label:id,layout:'backup'});
const slides=[slide('start','Opening remarks',false,'energy and cost'),slide('formula','Energy calculation',true,'60 W and cost'),slide('evidence','Testing',true,'Controlled reference'),slide('acceptance','Technology acceptance',false,'survey and scores')];
test('weighted search ranks title, supports prefixes, multiple fields and stable ties',()=>{
 const index=buildSearchIndex(slides,{evidence:'latent private keyword: refrigerator'});
 assert.equal(searchSlides(index,'energy')[0].slide.id,'formula');
 assert.equal(searchSlides(index,'ener')[0].slide.id,'formula');
 assert.equal(searchSlides(index,'energy 60')[0].slide.id,'formula');
 assert.equal(searchSlides(index,'refrigerator')[0].source,'Private script / notes');
 assert.equal(searchSlides(index,'opening',true).length,0);
 assert.deepEqual(searchSlides(index,'').map(x=>x.slide.id),['formula','evidence','start','acceptance']);
 assert.equal(searchSlides(index,'not-found').length,0);
 assert.equal(searchSlides(buildSearchIndex(slides),'refrigerator').length,0);
});
test('search remains bounded at maximum 200 slides and long note size',()=>{
 const corpus=Array.from({length:200},(_,i)=>slide('s-'+i,'Energy '+i,true,'controlled example'));
 const notes=Object.fromEntries(corpus.map(s=>[s.id,'simulated electricity '.repeat(530)+'unique end']));
 const t=performance.now(),index=buildSearchIndex(corpus,notes),init=performance.now()-t,times:number[]=[];
 for(let i=0;i<50;i++){const t0=performance.now();const res=searchSlides(index,['energy','simulated electricity','unique end','notpresent'][i%4]);times.push(performance.now()-t0);assert.equal(res.length,i%4===3?0:200)}
 times.sort((a,b)=>a-b);console.log('200 slides, long notes: index '+init.toFixed(2)+' ms; search p95 '+times[Math.ceil(times.length*.95)-1].toFixed(2)+' ms (Node host, not mobile)');
});
