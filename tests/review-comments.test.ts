import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ReviewComments} from '../server/review-comments.ts';
import {loadDeck} from '../shared/deck.ts';
test('review threads persist and retain stable anchors across revisions',()=>{
 const dir=mkdtempSync(join(tmpdir(),'studio-comment-test-'));const db=join(dir,'comments.sqlite');
 const deck=loadDeck('tests/fixtures/prototype').deck,release={deck,revision:'rev-1'},author={label:'Fixture reviewer',role:'owner'};
 let store=new ReviewComments(db);
 try{
  const [t]=store.mutate(release,{revision:'rev-1',action:'create',slideId:deck.slides[0].id,anchor:{x:.3,y:.4,cue:0,element:'h1',text:'Synthetic title'},body:'Synthetic review'},author);
  store.close();store=new ReviewComments(db);assert.equal(store.list(release)[0].id,t.id);
  const reordered={...deck,slides:[...deck.slides].reverse()},r2={deck:reordered,revision:'rev-2'};
  assert.equal(store.list(r2)[0].currentSlideNumber,deck.slides.length);assert.equal(store.list(r2)[0].anchorChanged,false);
  const changed={...deck,slides:deck.slides.map(s=>s.id===t.slideId?{...s,title:'Changed fixture title'}:s)},r3={deck:changed,revision:'rev-3'};
  assert.equal(store.list(r3)[0].anchorChanged,true);
  const removed={...deck,slides:deck.slides.slice(1)};assert.equal(store.list({deck:removed,revision:'rev-4'})[0].orphaned,true);
  assert.throws(()=>store.mutate(r2,{revision:'rev-1',action:'resolve',id:t.id},author),/Stale/);
  assert.equal(store.mutate(r2,{revision:'rev-2',action:'resolve',id:t.id},author)[0].status,'resolved');
  assert.throws(()=>store.mutate(r2,{revision:'rev-2',action:'reply',id:t.id,body:'Reply'},author),/Reopen/);
  assert.equal(store.mutate(r2,{revision:'rev-2',action:'reopen',id:t.id},author)[0].status,'open');
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});
