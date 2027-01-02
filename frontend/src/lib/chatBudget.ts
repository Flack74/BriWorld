// Match the server's UTF-8 byte limit and token bucket without splitting emoji
// or relying on browser-specific TextEncoder availability.
export const CHAT_MAX_BYTES=500;
export function chatBytes(value:string):number{
 let bytes=0;
 for(const c of value){const n=c.codePointAt(0)??0;bytes+=n<=0x7f?1:n<=0x7ff?2:n<=0xffff?3:4}
 return bytes
}
export type ChatBudget={tokens:number;last:number};
export function nextChatBudget(budget:ChatBudget,now:number):{allowed:boolean;budget:ChatBudget}{
 const elapsed=Math.max(0,(now-budget.last)/1000);
 const tokens=Math.min(6,budget.tokens+2*elapsed);
 return {allowed:tokens>=1,budget:{tokens:tokens>=1?tokens-1:tokens,last:Math.max(now,budget.last)}}
}
