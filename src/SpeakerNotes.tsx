import {useState,type CSSProperties,type ReactNode} from 'react';
import {cueCount,type Slide} from '../shared/types.ts';
import {findCueSpans} from './script-cues.ts';
const colors=[{color:'#0F766E',tint:'#CCFBF1'},{color:'#4338CA',tint:'#EEF2FF'},{color:'#C2410C',tint:'#FFEDD5'},{color:'#7E22CE',tint:'#F3E8FF'}];
function speakerColor(name:string){let h=0;for(const c of name)h=(h*31+c.charCodeAt(0))>>>0;return colors[h%colors.length]}
export function splitNote(note=''){const m=note.match(/^\[Speaker: ([^\]\r\n]{1,60})\]\s*/);return {name:m?.[1]||'',body:m?note.slice(m[0].length):note}}
export function SpeakerLabel({note}:{note?:string}){const {name}=splitNote(note);if(!name)return null;const p=speakerColor(name);return <span className="speaker-label" style={{color:p.color,backgroundColor:p.tint}}><i aria-hidden="true" style={{backgroundColor:p.color}}/>{name}</span>}
type CueControl={slide:Slide;cue:number;enabled:boolean;onAdvance:(target:number)=>void};
export function SpeakerNotes({note,fallback='No private notes available.',large=false,control}:{note?:string;fallback?:string;large?:boolean;control?:CueControl}){
 const {name,body}=splitNote(note),p=speakerColor(name);const [size,setSize]=useState(21);
 const style={'--speaker-color':p?.color||'#594840','--speaker-tint':p?.tint||'#fff8ee',...(large?{'--reading-size':size+'px'}:{})} as CSSProperties;
 const paragraphs=(body||fallback).split(/\n\s*\n/),total=control?cueCount(control.slide):0;
 const spans=control&&note&&total?findCueSpans(paragraphs,control.slide.id,total):null;
 const cueButton=(cue:number,text:string,key:string)=>{const status=cue<=control!.cue?'done':cue===control!.cue+1?'next':'later';return <button key={key} type="button" className={'script-advance '+status} disabled={!control!.enabled||status!=='next'} aria-label={'Advance animation cue '+cue+': '+text} data-script-cue={cue} onClick={()=>control!.onAdvance(cue)}>{text}<small aria-hidden="true">{status==='done'?'✓':status==='next'?'▶ '+cue:cue}</small></button>};
 const renderParagraph=(para:string,i:number):ReactNode=>{if(!spans?.[i]?.length)return para;const items:ReactNode[]=[];let cursor=0;for(const span of spans[i]){items.push(para.slice(cursor,span.start));items.push(cueButton(span.cue,para.slice(span.start,span.end),'cue-'+span.cue));cursor=span.end}items.push(para.slice(cursor));return items};
 return <div className={'speaker-notes'+(large?' speaker-notes-large':'')} style={style}><div className="speaker-note-head"><SpeakerLabel note={note}/>{large&&<div className="speaker-text-size" role="group" aria-label="Script text size"><button aria-label="Decrease script text size" disabled={size<=17} onClick={()=>setSize(s=>s-2)}>A−</button><button aria-label="Increase script text size" disabled={size>=31} onClick={()=>setSize(s=>s+2)}>A+</button></div>}</div>
 {control&&note&&total>0&&<div className="script-cue-guide" role="status">{control.cue<total?<>Animation {control.cue}/{total} · tap the highlighted phrase when you say it.</>:<>All {total} animation cues shown · use Next for the next slide.</>}</div>}
 <div className="speaker-note-text">{paragraphs.map((para,i)=>para.startsWith('[Cue:')?<aside className="speaker-cue" key={i}><b>Presenter cue</b><p>{para.replace(/^\[Cue:\s*/,'').replace(/\]$/,'')}</p></aside>:<p key={i}>{renderParagraph(para,i)}</p>)}</div>
 {control&&note&&total>0&&!spans&&<div className="script-cue-fallback"><b>Animation cues</b><p>Script changed; use these cue buttons in sequence.</p>{Array.from({length:total},(_,i)=>cueButton(i+1,'Reveal cue '+(i+1),'fallback-'+i))}</div>}
 </div>
}
