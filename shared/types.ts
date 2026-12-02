export type Role = 'owner'|'presenter'|'controller'|'viewer';
export type RoadmapItem = {label:string;duration:string};
export type Row = {label:string;detail:string;tag?:string};
export type Group = {label:string;value:number;detail:string};
export type Slide = {id:string;title:string;section:string;appendix?:boolean;label:string;subtitle?:string;layout:'roadmap'|'divider'|'comparison'|'backup'|'media'|'cover'|'assertion'|'modules'|'split'|'metric'|'chart'|'capture'|'process'|'research'|'scope'|'takeaway'|'questions'|'table';template?:number;renderer?:'defense-v1';image?:string;imageLabel?:string;rows?:Row[];secondaryRows?:Row[];metric?:string;detail?:string;chart?:{label:string;values:number[];max:number;categories:string[]};columns?:string[];cells?:string[][];items?:RoadmapItem[];active?:number;number?:string;groups?:Group[];max?:number;source?:string;media?:string;poster?:string;bullets?:string[]};
export type Deck = {id:string;title:string;access?:'team';slides:Slide[]};
export type State = {deckRevision:string;slideId:string;cue:number;revision:number;blackout:boolean};
export type Command = {id:string;baseRevision:number;deckRevision:string;action:'next'|'prev'|'jump'|'blackout';slideId?:string};
export type Result = {ok:boolean;state:State;reason?:string;duplicate?:boolean};
export type PublicDeck = Deck & {revision:string};
export function cueCount(s:Slide){return s.layout==='roadmap'?Math.max(0,(s.items?.length??1)-1):s.layout==='process'||s.layout==='modules'?Math.max(0,(s.rows?.length??1)-1):(s.layout==='chart'||(s.layout==='comparison'&&s.template))?2:0}
export function step(deck:Deck,state:State,c:Command):State|null{
 const current=deck.slides.find(s=>s.id===state.slideId);if(!current)return null;
 const regular=deck.slides.filter(s=>Boolean(s.appendix)===Boolean(current.appendix)), index=regular.findIndex(s=>s.id===current.id);
 let slideId=state.slideId,cue=state.cue,blackout=state.blackout;
 if(c.action==='jump'){if(!deck.slides.some(s=>s.id===c.slideId))return null;slideId=c.slideId!;cue=0}
 else if(c.action==='blackout')blackout=!blackout;
 else if(c.action==='next'){if(cue<cueCount(current))cue++;else if(index>=0&&index<regular.length-1){slideId=regular[index+1].id;cue=0}else return null}
 else if(c.action==='prev'){if(cue>0)cue--;else if(index>0){slideId=regular[index-1].id;cue=cueCount(regular[index-1])}else return null}
 else return null;
 if(slideId===state.slideId&&cue===state.cue&&blackout===state.blackout)return null;
 return {...state,slideId,cue,blackout,revision:state.revision+1}
}