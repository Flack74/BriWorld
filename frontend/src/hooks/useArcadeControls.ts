import { useCallback, useSyncExternalStore } from "react";

export const ARCADE_ACTIONS = ["moveLeft", "moveRight", "moveUp", "moveDown", "jump", "dash", "interact", "confirm", "cancel"] as const;
export type ArcadeAction = typeof ARCADE_ACTIONS[number];
export interface ArcadeControlSettings {
  keys: Record<ArcadeAction, string>;
  touchScale: number;
  touchLayout: "left" | "right";
  touchOpacity: number;
  touchSpacing: number;
  reducedMotion: boolean;
  gamepadEnabled: boolean;
  fullscreenOrientation: "landscape" | "portrait" | "auto";
}
const KEY = "briworld.arcade.controls.v1";
const defaultKeys: ArcadeControlSettings["keys"] = {
  moveLeft: "KeyA", moveRight: "KeyD", moveUp: "KeyW", moveDown: "KeyS",
  jump: "Space", dash: "ShiftLeft", interact: "KeyE", confirm: "Enter", cancel: "Escape",
};
export const ARCADE_ACTION_LABELS: Record<ArcadeAction,string> = {
  moveLeft:"Move left",moveRight:"Move right",moveUp:"Move up",moveDown:"Move down",
  jump:"Jump",dash:"Dash",interact:"Interact",confirm:"Confirm",cancel:"Cancel",
};
const validCode = /^(?:Key[A-Z]|Digit[0-9]|Arrow(?:Left|Right|Up|Down)|Space|Enter|Escape|Shift(?:Left|Right)|Control(?:Left|Right)|Alt(?:Left|Right)|Numpad[0-9]|Backspace|BracketLeft|BracketRight|Comma|Period|Slash)$/;
const defaults = (): ArcadeControlSettings => ({
  keys:{...defaultKeys}, touchScale:1,touchLayout:"left",touchOpacity:1,touchSpacing:8,
  reducedMotion: typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  gamepadEnabled:true,fullscreenOrientation:"landscape",
});
const clamp=(v:unknown,min:number,max:number,fallback:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function normalizeArcadeControls(raw:unknown):ArcadeControlSettings {
  const fallback=defaults();
  if (!raw||typeof raw!=="object") return fallback;
  const input=raw as Partial<ArcadeControlSettings>;
  const candidate={...fallback.keys};
  // Migrate the exact old untouched arrow-key defaults, but retain any explicit
  // custom assignments (including a player's chosen arrow keys).
  const oldMovement={moveLeft:"ArrowLeft",moveRight:"ArrowRight",moveUp:"ArrowUp",moveDown:"ArrowDown"} as const;
  const movement=Object.keys(oldMovement) as (keyof typeof oldMovement)[];
  const oldUntouched=!(raw as {bindingVersion?:number}).bindingVersion && movement.every(a=>input.keys?.[a]===oldMovement[a]) &&
    ARCADE_ACTIONS.filter(a=>!movement.includes(a as keyof typeof oldMovement)).every(a=>input.keys?.[a]===fallback.keys[a]);
  for(const action of ARCADE_ACTIONS){
    const k=input.keys?.[action];
    if(typeof k==="string"&&validCode.test(k)&&!(oldUntouched&&movement.includes(action as keyof typeof oldMovement)))candidate[action]=k;
  }
  // Invalid or duplicate stored bindings cannot remove essential controls.
  if(new Set(Object.values(candidate)).size!==ARCADE_ACTIONS.length)Object.assign(candidate,fallback.keys);
  return {keys:candidate,touchScale:clamp(input.touchScale,.8,1.3,1),touchLayout:input.touchLayout==="right"?"right":"left",
    touchOpacity:clamp(input.touchOpacity,.5,1,1),touchSpacing:clamp(input.touchSpacing,0,24,8),
    reducedMotion:typeof input.reducedMotion==="boolean"?input.reducedMotion:fallback.reducedMotion,
    gamepadEnabled:typeof input.gamepadEnabled==="boolean"?input.gamepadEnabled:true,fullscreenOrientation:input.fullscreenOrientation==="portrait"||input.fullscreenOrientation==="auto"?input.fullscreenOrientation:"landscape"};
}
function read() { try { return normalizeArcadeControls(JSON.parse(localStorage.getItem(KEY)||"null")); } catch { return defaults(); } }
let current=read();
const listeners=new Set<()=>void>();
function publish(next:ArcadeControlSettings, persist=true) {
  current=next;if(persist)try{localStorage.setItem(KEY,JSON.stringify({...next,bindingVersion:2}));}catch{/* storage can be unavailable in private mode */}
  listeners.forEach(fn=>fn());
}
function storageChanged(event:StorageEvent){if(event.key===KEY||event.key===null)publish(read(),false);}
function subscribe(fn:()=>void){
  if(listeners.size===0&&typeof window!=="undefined")window.addEventListener("storage",storageChanged);
  listeners.add(fn);return()=>{listeners.delete(fn);if(!listeners.size&&typeof window!=="undefined")window.removeEventListener("storage",storageChanged);};
}
const getSnapshot=()=>current;
export function formatArcadeKey(code:string){return ({ArrowLeft:"←",ArrowRight:"→",ArrowUp:"↑",ArrowDown:"↓",Space:"Space",ShiftLeft:"Left Shift",ShiftRight:"Right Shift",Escape:"Esc",Enter:"Enter"} as Record<string,string>)[code]??code.replace(/^Key|^Digit/,"").replace(/(Left|Right)$/," $1");}
export function useArcadeControls(){
  const settings=useSyncExternalStore(subscribe,getSnapshot,getSnapshot);
  const updateSettings=useCallback((change:Partial<ArcadeControlSettings>)=>publish(normalizeArcadeControls({...current,...change,keys:change.keys??current.keys,bindingVersion:2})),[]);
  const bindKey=useCallback((action:ArcadeAction,code:string)=>{
    if(!validCode.test(code))return false;
    const keys={...current.keys};
    const other=ARCADE_ACTIONS.find(a=>a!==action&&keys[a]===code);
    if(other)keys[other]=keys[action];
    keys[action]=code;publish({...current,keys});return true;
  },[]);
  const resetSettings=useCallback(()=>publish(defaults()),[]);
  const keyFor=useCallback((a:ArcadeAction)=>settings.keys[a],[settings.keys]);
  const matchesKey=useCallback((a:ArcadeAction,code:string)=>{
    if(settings.keys[a]===code)return true;
    // Familiar alternative movement keys only while the corresponding primary key is unchanged,
    // and never steal a binding the player deliberately assigned to another action.
    const alt:Partial<Record<ArcadeAction,string>>={moveLeft:"ArrowLeft",moveRight:"ArrowRight",moveUp:"ArrowUp",moveDown:"ArrowDown",dash:"ShiftRight"};
    return settings.keys[a]===defaultKeys[a]&&alt[a]===code&&!Object.values(settings.keys).includes(code);
  },[settings.keys]);
  return {settings,updateSettings,resetSettings,bindKey,keyFor,matchesKey};
}
