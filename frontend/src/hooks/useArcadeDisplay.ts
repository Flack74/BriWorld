import {useCallback,useEffect,useRef,useState} from "react";
import {useArcadeControls} from "./useArcadeControls";
type Orientation = "landscape"|"portrait"|"auto";
type OrientationLock = ScreenOrientation & {lock?: (orientation:"landscape"|"portrait")=>Promise<void>;unlock?:()=>void};
type FullscreenDocument = Document & {webkitFullscreenElement?:Element|null;webkitExitFullscreen?:()=>void|Promise<void>};
type FullscreenRoot = HTMLElement & {webkitRequestFullscreen?:()=>void|Promise<void>};
function activeElement(){const d=document as FullscreenDocument;return document.fullscreenElement??d.webkitFullscreenElement??null}
function orientationApi(){return window.screen.orientation as OrientationLock|undefined}
function isTouchScreen(){return typeof window.matchMedia==="function" && window.matchMedia("(pointer:coarse)").matches}
function unlock(){try{orientationApi()?.unlock?.()}catch{/* browser manages the lock */}}
async function exitNative(){const d=document as FullscreenDocument;if(!activeElement())return;if(document.exitFullscreen)await document.exitFullscreen();else await d.webkitExitFullscreen?.()}
export async function tryArcadeOrientation(preference:Orientation):Promise<string>{
 if(preference==="auto"){unlock();return ""}
 if(!isTouchScreen())return "";
 const api=orientationApi();
 if(!api?.lock)return "Rotate your device manually for "+preference+" play.";
 try{await api.lock(preference);return ""}catch{return "Rotate your device manually for "+preference+" play."}
}
/** True OS fullscreen when supported, otherwise focus mode (not presented as fullscreen).
 *  Use the document root so Radix portals, score/chat sheets and game modals remain visible.
 *  Fullscreen and orientation are explicitly user-controlled; no automatic re-entry. */
export function useArcadeDisplay(enabled:boolean){
 const {settings}=useArcadeControls();
 const [native,setNative]=useState(false),[focus,setFocus]=useState(false),[notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const mounted=useRef(false),owned=useRef(false),focusRef=useRef(false),nativeRef=useRef(false),opening=useRef(false),operation=useRef(0);
 const preference=useRef(settings.fullscreenOrientation);preference.current=settings.fullscreenOrientation;
 const focusMode=useCallback((text:string)=>{focusRef.current=true;setFocus(true);setNotice(text)},[]);
 const leave=useCallback(async()=>{
  operation.current++;focusRef.current=false;setFocus(false);setNotice("");
  const ownedFullscreen=owned.current&&!!activeElement();
  owned.current=false;nativeRef.current=false;unlock();setNative(false);
  if(ownedFullscreen)try{await exitNative()}catch{/* browser exit is always available */}
 },[]);
 useEffect(()=>{
  mounted.current=true;
  if(!enabled){setNative(false);setFocus(false);setNotice("");return ()=>{mounted.current=false}}
  function onChange(){
   if(owned.current&&activeElement()===document.documentElement){nativeRef.current=true;setNative(true)}
   else if(nativeRef.current){
    operation.current++;owned.current=false;nativeRef.current=false;setNative(false);unlock();setNotice("");focusRef.current=false;setFocus(false)
   }
  }
  document.addEventListener("fullscreenchange",onChange);document.addEventListener("webkitfullscreenchange",onChange);
  return ()=>{
   mounted.current=false;operation.current++;document.removeEventListener("fullscreenchange",onChange);document.removeEventListener("webkitfullscreenchange",onChange);
   if(owned.current){owned.current=false;unlock();void exitNative().catch(()=>{})}
   nativeRef.current=false;focusRef.current=false;
  }
 },[enabled]);
 const toggle=useCallback(async()=>{
  if(!enabled||opening.current)return;
  if(nativeRef.current||focusRef.current){await leave();return}
  opening.current=true;setBusy(true);setNotice("");
  const root=document.documentElement as FullscreenRoot,seq=++operation.current;
  try{
   if(activeElement()){focusMode("Another element is already fullscreen. Exit it to use game fullscreen.");return}
   if(!root.requestFullscreen&&!root.webkitRequestFullscreen){focusMode("Fullscreen isn't available in this browser. Focus mode is on; rotate your device manually.");return}
   owned.current=true;
   if(root.requestFullscreen)await root.requestFullscreen({navigationUI:"hide"});else await root.webkitRequestFullscreen?.();
   if(!mounted.current||operation.current!==seq){owned.current=false;await exitNative().catch(()=>{});return}
   if(activeElement()!==root){owned.current=false;focusMode("Fullscreen was not granted. Focus mode is on; rotate manually if you prefer.");return}
   nativeRef.current=true;setNative(true);
   const message=await tryArcadeOrientation(preference.current);
   if(mounted.current&&operation.current===seq)setNotice(message);
   else unlock();
  }catch{
   owned.current=false;if(mounted.current&&operation.current===seq)focusMode("Fullscreen was not granted. Focus mode is on; rotate your device manually.");
  }finally{opening.current=false;if(mounted.current)setBusy(false)}
 },[enabled,focusMode,leave]);
 // Changing preference while fullscreen should immediately switch to portrait,
 // landscape or unlocked; do not force a new fullscreen request.
 const previousOrientation=useRef(settings.fullscreenOrientation);
 useEffect(()=>{
  if(previousOrientation.current===settings.fullscreenOrientation)return;
  previousOrientation.current=settings.fullscreenOrientation;
  if(nativeRef.current){const seq=operation.current;void tryArcadeOrientation(settings.fullscreenOrientation).then(text=>{if(mounted.current&&seq===operation.current)setNotice(text);else unlock()})}
 },[settings.fullscreenOrientation]);
 return {immersive:native||focus,native,focus,notice,busy,toggle,leave,dismiss:()=>setNotice("")};
}
