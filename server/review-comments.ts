import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import type {Deck} from '../shared/types.ts';
import type {ReviewThread,ReviewAnchor,ReviewMessage} from '../shared/review-comments.ts';
type Reviewer={label:string;role:string};
type Release={deck:Deck;revision:string};
const fingerprint=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clean=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):'';
const point=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
const message=(body:unknown,author:Reviewer):ReviewMessage=>{
 const text=clean(body,4000);if(!text)throw Error('Enter a comment or reply');
 return {id:randomUUID(),author:clean(author.label,80)||'Team reviewer',role:author.role,createdAt:new Date().toISOString(),body:text}
};
export class ReviewComments{
 private db:DatabaseSync;
 constructor(path:string){this.db=new DatabaseSync(path);this.db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS slide_comments (id TEXT PRIMARY KEY, deck_id TEXT NOT NULL, payload TEXT NOT NULL); CREATE INDEX IF NOT EXISTS comments_deck ON slide_comments(deck_id)')}
 close(){this.db.close()}
 list(r:Release):ReviewThread[]{
  return this.db.prepare('SELECT payload FROM slide_comments WHERE deck_id=? ORDER BY rowid').all(r.deck.id).map(row=>{
   const t=JSON.parse(String(row.payload)) as ReviewThread,i=r.deck.slides.findIndex(s=>s.id===t.slideId),s=r.deck.slides[i];
   return {...t,orphaned:i<0,currentSlideNumber:i>=0?i+1:undefined,currentSlideTitle:s?.title,anchorChanged:!!s&&fingerprint(s)!==t.slideFingerprint};
  })
 }
 mutate(r:Release,b:Record<string,unknown>,author:Reviewer):ReviewThread[]{
  if(b.revision!==r.revision)throw Error('Stale release; reload Studio');
  if(b.action==='create'){
   const i=r.deck.slides.findIndex(s=>s.id===b.slideId),s=r.deck.slides[i];if(!s)throw Error('Unknown slide');
   const a=b.anchor as ReviewAnchor|undefined;if(!a||!point(a.x)||!point(a.y)||!Number.isInteger(a.cue)||a.cue<0||a.cue>200)throw Error('Invalid slide location');
   const count=this.db.prepare('SELECT COUNT(*) AS n FROM slide_comments WHERE deck_id=?').get(r.deck.id);if(Number(count?.n)>=2000)throw Error('Comment capacity reached');
   const m=message(b.body,author),t:ReviewThread={id:randomUUID(),deckId:r.deck.id,slideId:s.id,slideTitle:s.title,slideNumber:i+1,sourceRevision:r.revision,slideFingerprint:fingerprint(s),anchor:{x:Math.round(a.x*100000)/100000,y:Math.round(a.y*100000)/100000,cue:a.cue,element:clean(a.element,160),text:clean(a.text,280)},messages:[m],status:'open',updatedAt:m.createdAt};
   this.db.prepare('INSERT INTO slide_comments VALUES(?,?,?)').run(t.id,t.deckId,JSON.stringify(t))
  }else{
   const id=clean(b.id,80),row=this.db.prepare('SELECT payload FROM slide_comments WHERE id=? AND deck_id=?').get(id,r.deck.id);if(!row)throw Error('Comment thread not found');
   const t=JSON.parse(String(row.payload)) as ReviewThread;
   if(b.action==='reply'){if(t.status!=='open')throw Error('Reopen the thread first');if(t.messages.length>=200)throw Error('Thread capacity reached');t.messages.push(message(b.body,author))}
   else if(b.action==='resolve'){t.status='resolved';t.resolvedAt=new Date().toISOString();t.resolvedBy=clean(author.label,80)}
   else if(b.action==='reopen'){t.status='open';delete t.resolvedAt;delete t.resolvedBy}
   else throw Error('Unsupported review action');
   t.updatedAt=new Date().toISOString();this.db.prepare('UPDATE slide_comments SET payload=? WHERE id=? AND deck_id=?').run(JSON.stringify(t),t.id,t.deckId)
  }
  return this.list(r)
 }
}
