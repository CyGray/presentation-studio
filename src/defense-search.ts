import type {Slide} from '../shared/types.ts';

type Field = {source:string;raw:string;text:string;padded:string;weight:number};
export type IndexedSlide = {slide:Slide;index:number;fields:Field[]};
export type SearchResult = IndexedSlide & {score:number;source:string;snippet:string};
export const normalizeSearch = (value:string) => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function buildSearchIndex(slides:Slide[],notes:Record<string,string> = {}):IndexedSlide[]{
 return slides.map((slide,index)=>{
  const fields:Field[]=[];
  const add=(source:string,weight:number,values:(string|number|undefined)[])=>{
   const raw=values.filter(v=>v!==undefined&&v!=='').join(' · ');
   if(raw){const text=normalizeSearch(raw);fields.push({source,raw,text,padded:' '+text+' ',weight})}
  };
  add('Title',10,[slide.title]);
  add('Slide label',7,[slide.label,slide.section,slide.id, String(index+1),slide.appendix?'appendix backup evidence':'main presentation']);
  add('Slide content',4,[slide.subtitle,slide.metric,slide.detail,slide.imageLabel,...(slide.bullets||[]),...(slide.rows||[]).flatMap(r=>[r.label,r.detail,r.tag]),...(slide.secondaryRows||[]).flatMap(r=>[r.label,r.detail,r.tag]),...(slide.items||[]).flatMap(r=>[r.label,r.duration]),...(slide.groups||[]).flatMap(r=>[r.label,r.value,r.detail]),slide.chart?.label,...(slide.chart?.categories||[]),...(slide.chart?.values||[]),...(slide.columns||[]),...(slide.cells||[]).flat()]);
  add('Source',2,[slide.source]);
  if(Object.hasOwn(notes,slide.id))add('Private script / notes',5,[notes[slide.id]]);
  return {slide,index,fields};
 });
}

type Term={text:string;whole:string;prefix:string};
const term=(text:string):Term=>({text,whole:' '+text+' ',prefix:' '+text});
function matchWeight(field:Field,t:Term){
 if(field.text===t.text)return 4;
 if(field.padded.includes(t.whole))return 3;
 if(field.padded.includes(t.prefix))return 2;
 return t.text.length>1&&field.text.includes(t.text)?1:0;
}
function snippet(raw:string,tokens:string[]){
 const lower=raw.toLowerCase();const positions=tokens.map(t=>lower.indexOf(t)).filter(i=>i>=0);
 const start=Math.max(0,(positions.length?Math.min(...positions):0)-34);
 const end=Math.min(raw.length,start+150);
 return (start?'…':'')+raw.slice(start,end).trim()+(end<raw.length?'…':'');
}

export function searchSlides(index:IndexedSlide[],query:string,appendixOnly=false):SearchResult[]{
 const phrase=normalizeSearch(query),tokens=[...new Set(phrase.split(' ').filter(Boolean))];
 const terms=tokens.map(term),phraseTerm=term(phrase);
 const out:SearchResult[]=[];
 for(const item of index){
  if(appendixOnly&&!item.slide.appendix)continue;
  if(!tokens.length){out.push({...item,score:0,source:'Slide label',snippet:item.slide.label});continue}
  let score=0,bestField:Field|undefined,bestScore=-1,matched=true;
  const fieldTotals=item.fields.map(()=>0);
  for(const t of terms){
   let max=0;
   for(let i=0;i<item.fields.length;i++){
    const f=item.fields[i],w=matchWeight(f,t)*f.weight;
    fieldTotals[i]+=w;max=Math.max(max,w);
   }
   if(!max){matched=false;break} score+=max;
  }
  if(!matched)continue;
  for(let i=0;i<item.fields.length;i++){
   const field=item.fields[i],phraseScore=terms.length===1?fieldTotals[i]:matchWeight(field,phraseTerm)*field.weight;
   const fieldScore=fieldTotals[i]+phraseScore*2;
   score+=phraseScore;
   if(fieldScore>bestScore){bestScore=fieldScore;bestField=field}
  }
  out.push({...item,score,source:bestField!.source,snippet:snippet(bestField!.raw,tokens)});
 }
 return out.sort((a,b)=>b.score-a.score||(!tokens.length?Number(!!b.slide.appendix)-Number(!!a.slide.appendix):0)||a.index-b.index);
}
