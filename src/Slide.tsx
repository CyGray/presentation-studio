import {useEffect,useRef,useState} from 'react';
import type {Slide} from '../shared/types.ts';
import {TemplateBody,Tracker} from './Templates.tsx';
import './templates.css';
import {TemplateBody as DefenseBody,Tracker as DefenseTracker,SourceLine as DefenseSource} from './DefenseTemplates.tsx';
import './defense.css';
export function SlideContent({slide,cue=0,index,interactive=false,mediaBase='/media'}:{slide:Slide;cue?:number;index:number;interactive?:boolean;mediaBase?:string}){
 const [showDetails,setShowDetails]=useState(true),[selected,setSelected]=useState<number|null>(null);
 useEffect(()=>{setSelected(null);setShowDetails(true)},[slide.id]);
 const defense=slide.renderer==='defense-v1';
 const tracker=defense?<DefenseTracker section={slide.section}/>:slide.template?<Tracker section={slide.section}/>:<div className="slide-tracker">{slide.section}<span>{[0,1,2,3,4].map(i=><i key={i} className={i===2?'active':''}/>)}</span></div>;
 const footer=<div className="slide-footer"><b>Presentation Studio</b><span>{slide.section}</span>{defense&&<em className="footer-draft">Presentation</em>}<code>{String(index+1).padStart(2,'0')}</code></div>;
 return <div className={'slide-canvas '+slide.layout+(defense?' defense-v1':'')} data-slide-id={slide.id} data-template={slide.template}>
 {slide.layout==='divider'?<><div className="sunburst"/><div className="section-number" data-fit>{slide.number}</div><div className="section-copy"><div className="inline-eyebrow">{slide.label}</div><h1 data-fit>{slide.title}</h1><p data-fit>{slide.subtitle}</p></div>{tracker}</>:<>
 <div className="slide-eyebrow"><span/> {slide.label}</div>{tracker}<h1 className="assertion" data-fit>{slide.title}</h1>
 {slide.layout==='roadmap'&&<div className="roadmap-grid" style={{gridTemplateColumns:'repeat('+slide.items!.length+',1fr)'}}>{slide.items!.map((item,i)=><div key={i} className={'roadmap-item '+(cue===i?'now':'')}><strong>{String(i+1).padStart(2,'0')}</strong><div className="rail"><i/></div><h2 data-fit>{item.label}</h2><code data-fit>{item.duration}</code></div>)}</div>}
 {slide.layout==='comparison'&&<><div className="chart-legend"><span><i className="mint"/> {slide.groups![0].label}</span><span><i className="sky"/> {slide.groups![1].label}</span></div><div className="comparison-panels">{slide.groups!.map((g,i)=><div key={i} className={'comparison-panel group-'+i+((slide.template?cue===i+1:selected===i)?' selected':slide.template&&cue>0?' dimmed':'')} onClick={()=>interactive&&!slide.template&&setSelected(old=>old===i?null:i)} role={interactive&&!slide.template?'button':undefined} tabIndex={interactive&&!slide.template?0:undefined} onKeyDown={e=>{if(interactive&&!slide.template&&(e.key==='Enter'||e.key===' ')){e.preventDefault();setSelected(old=>old===i?null:i)}}}><div className="group-label" data-fit>{g.label}</div><div className="group-value" data-fit>{g.value.toFixed(2)}</div><div className="group-caption">Mean gain</div><div className="group-bar" aria-label={g.label+' '+g.value+' out of '+slide.max}><div style={{width:(g.value/slide.max!*100)+'%'}}/></div>{showDetails&&<p data-fit>{g.detail}</p>}</div>)}</div>{slide.template&&<div className="compare-delta">Δ {(slide.groups![0].value-slide.groups![1].value).toFixed(2)}</div>}{interactive&&!slide.template&&<button className="chart-toggle" onClick={()=>setShowDetails(v=>!v)}>{showDetails?'Hide details':'Show details'}</button>}{defense?<DefenseSource slide={slide}/>:<div className="source-line">{slide.source}</div>}</>}
 {slide.layout==='backup'&&<><div className="backup-content">{slide.bullets?.map((b,i)=><div key={i}><code>{String(i+1).padStart(2,'0')}</code><p data-fit>{b}</p></div>)}</div>{defense?<DefenseSource slide={slide}/>:<div className="source-line">{slide.source}</div>}</>}
 {slide.layout==='media'&&<div className="slide-media">{interactive?<video key={slide.id} controls preload="metadata" src={mediaBase+'/'+slide.media} poster={slide.poster?mediaBase+'/'+slide.poster:undefined}/>:slide.poster?<img src={mediaBase+'/'+slide.poster} alt="Demo still"/>:<div>Local demo video · Open in presentation view</div>}</div>}
 {defense?<DefenseBody slide={slide} cue={cue} base={mediaBase} index={index}/>:<TemplateBody slide={slide} cue={cue} base={mediaBase} index={index}/>}
 {footer}</>}
 </div>
}
export function Preview({slide,cue=0,index,mediaBase='/media'}:{slide:Slide;cue?:number;index:number;mediaBase?:string}){
 const ref=useRef<HTMLDivElement>(null);const [scale,setScale]=useState(.3);
 useEffect(()=>{const el=ref.current;if(!el)return;const resize=()=>setScale(el.clientWidth/1920);resize();const ro=new ResizeObserver(resize);ro.observe(el);return()=>ro.disconnect()},[]);
 return <div ref={ref} className="preview"><div className="preview-inner" style={{transform:'scale('+scale+')'}}><SlideContent slide={slide} cue={cue} index={index} mediaBase={mediaBase}/></div></div>
}