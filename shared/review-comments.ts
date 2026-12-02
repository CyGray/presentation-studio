export type ReviewAnchor={x:number;y:number;cue:number;element?:string;text?:string};
export type ReviewMessage={id:string;author:string;role:string;createdAt:string;body:string};
export type ReviewThread={id:string;deckId:string;slideId:string;slideTitle:string;slideNumber:number;sourceRevision:string;slideFingerprint:string;anchor:ReviewAnchor;messages:ReviewMessage[];status:'open'|'resolved';updatedAt:string;resolvedAt?:string;resolvedBy?:string;currentSlideNumber?:number;currentSlideTitle?:string;anchorChanged?:boolean;orphaned?:boolean};
export type ReviewResult={threads:ReviewThread[]};
