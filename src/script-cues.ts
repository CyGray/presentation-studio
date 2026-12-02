// Explicit, ordered spoken-script anchors. Index 0 advances to animation cue 1.
// If the script is revised and anchors no longer match, the reader shows numbered controls
// rather than putting an advance cue on the wrong words.
export const cuePhrases:Record<string,string[]>={};
export type CueSpan={start:number;end:number;cue:number};
export function findCueSpans(paragraphs:string[],id:string,count:number):CueSpan[][]|null{
 const phrases=cuePhrases[id];
 if(!count)return paragraphs.map(()=>[]);
 if(!phrases||phrases.length!==count)return null;
 const result:CueSpan[][]=paragraphs.map(()=>[]);
 let paragraph=0,offset=0;
 for(let i=0;i<phrases.length;i++){
  const phrase=phrases[i];let found=false;
  for(;paragraph<paragraphs.length;paragraph++,offset=0){
   if(paragraphs[paragraph].startsWith('[Cue:'))continue;
   const start=paragraphs[paragraph].indexOf(phrase,offset);
   if(start<0)continue;
   offset=start+phrase.length;result[paragraph].push({start,end:offset,cue:i+1});found=true;break;
  }
  if(!found)return null;
 }
 return result;
}
