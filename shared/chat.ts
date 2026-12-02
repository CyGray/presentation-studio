import type {Role} from './types.ts';
export type ChatMessage={id:number;senderId:string;senderLabel:string;role:Exclude<Role,'viewer'>;text:string;createdAt:number};
export type ChatPage={messages:ChatMessage[];hasMore:boolean;before:number|null};
export const CHAT_PAGE_SIZE=40,CHAT_MAX_LENGTH=1500;
