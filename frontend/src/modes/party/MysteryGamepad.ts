import {useEffect,useRef,type RefObject} from 'react';
export type MysteryPadAction='left'|'right'|'up'|'down'|'interact'|'confirm'|'cancel';

/** Standard gamepad D-pad/left stick, A/interact, X/confirm, B/cancel.
 * Input is scoped to a focused arena to avoid acting while typing elsewhere.
 * Edge-triggered: holding a stick cannot spam network actions.
 */
export function useMysteryGamepad(enabled:boolean,arena:RefObject<HTMLElement>,action:(value:MysteryPadAction)=>void) {
 const current=useRef(action);current.current=action;
 useEffect(()=>{
  if(!enabled||typeof navigator.getGamepads!=='function')return;
  let previous=new Set<MysteryPadAction>();
  const handle=setInterval(()=>{
    const focused=document.activeElement;
    if(!document.hasFocus()||!focused||!arena.current?.contains(focused)||['INPUT','TEXTAREA','SELECT'].includes(focused.tagName)){previous.clear();return}
    let pad:Gamepad|undefined;
    try{pad=Array.from(navigator.getGamepads()).find((p):p is Gamepad=>!!p?.connected)}catch{return}
    if(!pad){previous.clear();return}
    const pressed=(i:number)=>!!pad?.buttons[i]?.pressed;
    const next=new Set<MysteryPadAction>();
    if(pressed(14)||(pad.axes[0]??0)<-.55)next.add('left');
    if(pressed(15)||(pad.axes[0]??0)>.55)next.add('right');
    if(pressed(12)||(pad.axes[1]??0)<-.55)next.add('up');
    if(pressed(13)||(pad.axes[1]??0)>.55)next.add('down');
    if(pressed(0))next.add('interact');
    if(pressed(2)||pressed(9))next.add('confirm');
    if(pressed(1))next.add('cancel');
    for(const value of next)if(!previous.has(value))current.current(value);
    previous=next;
  },50);
  return ()=>clearInterval(handle);
 },[enabled,arena])
}
