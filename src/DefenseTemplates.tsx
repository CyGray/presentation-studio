import type {Slide} from '../shared/types.ts';
// Defense v1 renderer; isolated from rehearsal templates.
// Consumes the unchanged canonical schema. Differences from canonical are documented in LAYOUT-PROPOSAL.md.

// 1. Ten-section tracker with a fallback for arbitrary sections.
export const OFFICIAL=['Overview','Context','Objectives','Scope','Approach','Design','Implementation','Testing','Results','Summary'];;
export function Tracker({section}:{section:string}){
 const i=OFFICIAL.indexOf(section);
 if(i<0)return <div className="slide-tracker official"><b>{section==='Appendix'?'Appendix · backup':section}</b></div>;
 return <div className="slide-tracker official"><b>{String(i+1).padStart(2,'0')}</b><span className="tracker-of">/ 10</span><span className="tracker-bars">{OFFICIAL.map((_,k)=><i key={k} className={k===i?'active':k<i?'done':''}/>)}</span></div>
}

// 2. Honest evidence badges parsed from the first segment of `source` ("Kind · rest").
const BADGE:Record<string,{cls:string;text:string}>={
 'Manuscript result':{cls:'draft',text:'Manuscript result'},
 'Internal draft':{cls:'draft',text:'Internal draft'},
 'Exploratory':{cls:'limit',text:'Exploratory diagnostic'},
 'Limitation':{cls:'limit',text:'Limitation'},
 'Development capture':{cls:'capture',text:'Development capture'},
 'Published statistic':{cls:'neutral',text:'Published statistic'},
 'Worked example':{cls:'neutral',text:'Worked example'},
 'Method':{cls:'neutral',text:'Method'},
 'Design':{cls:'neutral',text:'Design'},
};
export function parseSource(source?:string){if(!source)return null;const at=source.indexOf(' · ');const kind=at<0?source:source.slice(0,at),rest=at<0?'':source.slice(at+3);const b=BADGE[kind];return b?{...b,rest}:{cls:'neutral',text:kind,rest}}
export function SourceLine({slide,className=''}:{slide:Slide;className?:string}){const p=parseSource(slide.source);if(!p)return null;return <div className={'source-line evidence '+className} data-fit><b className={'badge '+p.cls}>{p.text}</b><span>{p.rest}</span></div>}
function tone(slide:Slide){return parseSource(slide.source)?.cls??'neutral'}

function ImageFrame({slide,base,style}:{slide:Slide;base:string;style?:React.CSSProperties}){return <div className="template-image" style={style}><img src={base+'/'+slide.image} alt={slide.imageLabel||slide.title}/>{slide.imageLabel&&<span className="image-label">{slide.imageLabel}</span>}</div>}
function RowList({slide,cue,numbered=false}:{slide:Slide;cue:number;numbered?:boolean}){return <div className="template-rows">{slide.rows?.map((r,i)=><div className={'template-row '+(numbered&&cue===i?'emphasized':'')} key={i}><span className={numbered?'number-badge':'dot-badge'}>{numbered?i+1:''}</span><div><h2 data-fit>{r.label}</h2><p data-fit>{r.detail}</p></div></div>)}</div>}

// 3. Dot-count figures for metric slides that carry a `chart` (participants, prespecified cases).
function Dots({slide}:{slide:Slide}){
 const c=slide.chart!;
 if(c.values.length<=3){
  const kinds=['mint','sky','hollow'];const dots:string[]=[];c.values.forEach((v,k)=>{for(let n=0;n<Math.min(200,Math.max(0,Math.floor(v)));n++)dots.push(kinds[k]??'hollow')});
  return <div className="dot-figure grid"><p className="dot-caption">{c.label}</p><div className="dot-grid" aria-label={c.categories.map((x,k)=>c.values[k]+' '+x).join(', ')}>{dots.map((k,i)=><i key={i} className={k}/>)}</div><div className="dot-legend">{c.categories.map((x,k)=><span key={k}><i className={kinds[k]??'hollow'}/><b>{c.values[k]}</b> {x}</span>)}</div></div>
 }
 return <div className="dot-figure rows"><p className="dot-caption">{c.label}</p>{c.categories.map((x,k)=><div className="dot-row" key={k}><div className="dot-row-label"><span>{x}</span><b>{c.values[k]} / {c.values[k]}</b></div><div className="dot-line">{Array.from({length:Math.min(200,Math.max(0,Math.floor(c.values[k])))},(_,i)=><i key={i} className="mint"/>)}</div></div>)}</div>
}

// 3b. Interval strip for metric slides whose chart label starts with "Interval" ([lower, estimate, upper]).
function Interval({slide}:{slide:Slide}){
 const c=slide.chart!;const [lo,est,hi]=c.values;const max=c.max;const pct=(v:number)=>(100*v/max)+'%';
 const ticks=Array.from({length:Math.min(21,Math.floor(max)+1)},(_,i)=>i*Math.max(1,Math.ceil(max/20)));
 return <div className="interval-figure"><p className="dot-caption">{c.label.replace(/^Interval:\s*/,'')}</p><div className="interval-track">
  {ticks.map(t=><span key={t} className={'interval-tick'+(t===0?' zero':'')} style={{left:pct(t)}}><i/><b>{t===0?'0 = no difference':t}</b></span>)}
  <div className="interval-bar" style={{left:pct(lo),width:pct(hi-lo)}}/><span className="interval-end" style={{left:pct(lo)}}>{lo.toFixed(2)}</span><span className="interval-end" style={{left:pct(hi)}}>{hi.toFixed(2)}</span>
  <div className="interval-point" style={{left:pct(est)}}/></div></div>
}

// 4. Chart series/axis from `columns`: series labels, plus an optional trailing "Axis: a to b".
function chartModel(slide:Slide){
 const c=slide.chart!;const cols=slide.columns??[];
 const axisCol=cols.find(x=>/^Axis:/i.test(x));const m=axisCol?.match(/(-?[\d.]+)\s*to\s*(-?[\d.]+)/);
 const a=m?Number(m[1]):0,b=m?Number(m[2]):c.max;const min=Number.isFinite(a)&&Number.isFinite(b)&&b>a?a:0,max=Number.isFinite(a)&&Number.isFinite(b)&&b>a?b:c.max;
 const series=cols.filter(x=>!/^Axis:/i.test(x));
 const per=series.length>1&&c.values.length%series.length===0?c.values.length/series.length:c.values.length;
 const groups=series.length>1&&per<c.values.length?series.length:1;
 const range=max-min;const step=range<=5?1:range/3;const ticks:number[]=[];for(let t=max;t>=min-1e-9;t-=step)ticks.push(Math.round(t*100)/100);
 const single=groups===1?(/experimental/i.test(series[0]??'')?'mint':'amber'):'';
 return {c,min,max,series:series.length?series:['Series'],per,groups,ticks,single}
}
function Chart({slide,cue}:{slide:Slide;cue:number}){
 const {c,min,max,series,per,groups,ticks,single}=chartModel(slide);
 return <div className={'bar-chart defense '+(single?'single-'+single:'')}><p className="chart-label" data-fit>{c.label}</p>
  <div className="bar-chart-plot"><div className="chart-axis">{ticks.map((t,i)=><span key={i}>{t}</span>)}</div>
   <div className="plot-area"><div className="gridlines">{ticks.map((_,i)=><i key={i}/>)}</div>
    <div className="bar-groups" style={{gridTemplateColumns:'repeat('+groups+',1fr)'}}>{Array.from({length:groups},(_,g)=><div key={g} className={'bar-group bar-'+g+(groups>1&&cue===g+1?' focused':groups>1&&cue>0?' dimmed':'')} style={{gridTemplateColumns:'repeat('+per+',1fr)'}}>{c.values.slice(g*per,g*per+per).map((v,i)=><div className="bar-column" key={i}><div className="bar-space"><div className="bar-mark" style={{height:Math.max(0,100*(v-min)/(max-min))+'%'}}><span>{v.toFixed(2)}</span></div></div><span className="bar-category" data-fit>{c.categories[g*per+i]}</span></div>)}</div>)}</div>
   </div></div>
  <div className="chart-series" style={{gridTemplateColumns:'repeat('+groups+',1fr)'}}>{series.slice(0,groups).map((s,i)=><span key={i} className={'series-'+(single||i)}><i/>{s}</span>)}</div>
 </div>
}

export function TemplateBody({slide,cue,base,index}:{slide:Slide;cue:number;base:string;index:number}){
 const rows=slide.rows??[];
 switch(slide.layout){
 case 'cover':return <><div className="sunburst cover-burst"/><ImageFrame slide={slide} base={base}/><div className="draft-pill">Presentation</div><div className="cover-wordmark" data-fit>{slide.title}</div><div className="watt-glow cover-glow"/><h2 className="cover-subtitle" data-fit>{slide.subtitle}</h2><div className="cover-team" data-fit>{slide.bullets?.map((s,i)=><div key={i}>{s}</div>)}</div><p className="cover-meta" data-fit>{slide.detail}</p></>;
 case 'assertion':return <><ImageFrame slide={{...slide,imageLabel:undefined}} base={base}/><div className="assertion-callout"><h2 data-fit>{rows[0]?.label}</h2><p data-fit>{rows[0]?.detail}</p>{rows[0]?.tag&&<span className="number-badge tag-badge">{rows[0].tag}</span>}</div><SourceLine slide={slide}/></>;
 case 'modules':
  if(rows.length<=2)return <><div className="track-panels">{rows.map((r,i)=><div key={i} className={'track-panel track-'+i+(cue===i?' emphasized':'')}><span className="number-badge">{i+1}</span><h2 data-fit>{r.label}</h2><p data-fit>{r.detail}</p></div>)}</div><SourceLine slide={slide}/></>;
  return <><div className="pipeline" style={{gridTemplateColumns:'repeat('+rows.length+',1fr)'}}>{rows.map((r,i)=><div key={i} className={'pipe-card'+(cue===i?' emphasized':'')}><span className="number-badge">{i+1}</span><h2 data-fit>{r.label}</h2><p data-fit>{r.detail}</p></div>)}</div><div className="feedback-loop"><span>Feedback informs the next step</span></div><SourceLine slide={slide}/></>;
 case 'split':return <><ImageFrame slide={slide} base={base}/><div className="split-bullets">{slide.bullets?.map((b,i)=><div key={i}><i/><p data-fit>{b}</p></div>)}</div></>;
 case 'metric':return <div className={'metric-body tone-'+tone(slide)+(slide.chart?' with-dots':'')}><div className="sunburst metric-burst"/><div className="hero-metric" data-fit>{slide.metric}</div><h2 className="hero-caption" data-fit>{slide.subtitle}</h2><p className="hero-detail" data-fit>{slide.detail}</p>
  {slide.chart&&/^Interval/i.test(slide.chart.label)?<><Interval slide={slide}/><div className="metric-evidence">{rows.map((r,i)=><div key={i} className={'metric-evidence-row metric-'+i}><div data-fit>{r.label}</div><strong data-fit>{r.detail}</strong></div>)}</div></>:slide.chart?<><Dots slide={slide}/><div className="metric-facts">{rows.map((r,i)=><div key={i}><span data-fit>{r.label}</span><strong data-fit>{r.detail}</strong></div>)}</div></>:
  <div className="metric-evidence">{rows.map((r,i)=><div key={i} className={'metric-evidence-row metric-'+i}><div data-fit>{r.label}</div><strong data-fit>{r.detail}</strong></div>)}</div>}<SourceLine slide={slide}/></div>;
 case 'chart':return <><Chart slide={slide} cue={cue}/><div className="chart-explain"><div className="callout"><h2 data-fit>{rows[0]?.label}</h2><p data-fit>{rows[0]?.detail}</p></div><pre data-fit>{slide.detail}</pre></div><SourceLine slide={slide}/></>;
 case 'capture':return <><ImageFrame slide={{...slide,imageLabel:undefined}} base={base}/><div className="capture-caption"><span>{slide.label}</span><p data-fit>{slide.title}</p><code>{String(index+1).padStart(2,'0')}</code></div></>;
 case 'process':return <><div className="process-grid" style={{gridTemplateColumns:'repeat('+rows.length+',1fr)'}}>{rows.map((r,i)=><div key={i} className={'process-step '+(cue===i?'emphasized':'')}><div className="step-top"><span>{i+1}</span>{i<rows.length-1&&<i/>}</div><h2 data-fit>{r.label}</h2><p data-fit>{r.detail}</p></div>)}</div><SourceLine slide={slide}/></>;
 case 'research':return <><div className={'research-rows count-'+rows.length}>{rows.map((r,i)=><div className="research-row" key={i}><span className={'rq-badge'+(/^\d+$/.test(r.tag??'')?' numeric':'')}>{r.tag}</span><h2 data-fit>{r.label}</h2><p data-fit>{r.detail}</p></div>)}</div><SourceLine slide={slide}/></>;
 case 'scope':{const [inH,outH]=slide.columns??['Evidence to report','We do not claim'];return <div className="scope-panels"><div><h2 className="scope-heading">{inH}</h2>{rows.map((r,i)=><div className="scope-row" key={i}><span className="check-dot">✓</span><div><h2 data-fit>{r.label}</h2><p data-fit>{r.detail}{r.tag?' · '+r.tag:''}</p></div></div>)}</div><div className="scope-limits"><h2 className="scope-heading">{outH}</h2>{slide.secondaryRows?.map((r,i)=><div className="scope-row" key={i}><span className="limit-dot">×</span><div><h2 data-fit>{r.label}</h2><p data-fit>{r.detail}</p></div></div>)}</div></div>}
 case 'roadmap':return <SourceLine slide={slide}/>;
 case 'takeaway':return <div className="watt-glow takeaway-glow"/>;
 case 'questions':return <><div className="sunburst questions-burst"/><div className="question-wordmark">Presentation Studio</div><div className="question-label">{slide.label}</div><div className="question-team"><h2 data-fit>{slide.subtitle}</h2><p data-fit>{slide.detail}</p></div></>;
 case 'table':return <><div className="table-flow"><div className="table-wrap"><table><thead><tr>{slide.columns?.map((v,i)=><th key={i} data-fit>{v}</th>)}</tr></thead><tbody>{slide.cells?.map((row,i)=><tr key={i} className={/^Experimental/.test(row[0])?'row-exp':/^Control/.test(row[0])?'row-ctl':''}>{row.map((v,j)=><td key={j} data-fit>{v}</td>)}</tr>)}</tbody></table></div><p className="table-detail" data-fit>{slide.detail}</p></div><SourceLine slide={slide}/></>;
 default:return null
 }
}
