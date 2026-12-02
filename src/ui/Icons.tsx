// Small decorative inline icons for the workspace chrome. All are aria-hidden;
// the surrounding control always carries the accessible name.
import type {ReactNode} from 'react';
type P={size?:number};
function Svg({size=18,children}:P&{children:ReactNode}){return <svg className="ui-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>}
export const IconPlay=(p:P)=><Svg {...p}><path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/></Svg>;
export const IconPrev=(p:P)=><Svg {...p}><path d="M15 5l-7 7 7 7"/></Svg>;
export const IconNext=(p:P)=><Svg {...p}><path d="M9 5l7 7-7 7"/></Svg>;
export const IconEyeOff=(p:P)=><Svg {...p}><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0 1 12 6c5 0 8.5 4 9.5 6a12.5 12.5 0 0 1-2.9 3.6M6.5 7.6C4.4 8.9 3 10.8 2.5 12c1 2 4.5 6 9.5 6 1.5 0 2.8-.3 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2"/></Svg>;
export const IconEye=(p:P)=><Svg {...p}><path d="M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6z"/><circle cx="12" cy="12" r="3"/></Svg>;
export const IconExternal=(p:P)=><Svg {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></Svg>;
export const IconDownload=(p:P)=><Svg {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></Svg>;
export const IconMenu=(p:P)=><Svg {...p}><path d="M4 7h16M4 12h16M4 17h16"/></Svg>;
export const IconCheck=(p:P)=><Svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5"/></Svg>;
export const IconAlert=(p:P)=><Svg {...p}><path d="M12 8v5M12 16.5v.5"/><path d="M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></Svg>;
export const IconUp=(p:P)=><Svg {...p}><path d="M12 19V5M6 11l6-6 6 6"/></Svg>;
export const IconDown=(p:P)=><Svg {...p}><path d="M12 5v14M6 13l6 6 6-6"/></Svg>;
export const IconCopy=(p:P)=><Svg {...p}><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></Svg>;
export const IconTrash=(p:P)=><Svg {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></Svg>;
export const IconMonitor=(p:P)=><Svg {...p}><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></Svg>;
export const IconPhone=(p:P)=><Svg {...p}><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></Svg>;
