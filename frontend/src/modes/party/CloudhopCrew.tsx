import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, ArrowRight, ChevronUp, CloudSun, Flag, Gamepad2, Keyboard, Play, RotateCcw, Star, Trophy, Zap, Check, Pause, Coins, Gem } from "lucide-react";
import { formatArcadeKey, useArcadeControls, type ArcadeAction } from "@/hooks/useArcadeControls";
import type { PartyModeProps } from "./types";
import { HOP_DASH,HOP_HZ,HOP_JUMP,HOP_LEFT,HOP_RIGHT,MAX_HOP_TICKS,encodeHopReplay,hopPoints,startHop,starCount,stepHop,type HopCourse,type HopRunner } from "./cloudhopPhysics";
import { drawHop,HOP_SKINS,prepareHopArt } from "./cloudhopArt";
import {betterHop as better,readHopResume,saveHopResume,clearHopResume,type HopAttempt as Attempt} from "./cloudhopAttempt";
import AudioManager from "@/lib/audioManager";
import "./CloudhopCrew.css";

interface HopResult {player:string;ticks:number;checkpoints:number;stars:number;gems?:number;combo?:number;rewards?:number;deaths:number;finished:boolean;points:number;abstained:boolean}
interface HopData {course:HopCourse;maxTicks:number;replayPacking?:number;resumeKey?:string;canPlay:boolean;myRun?:HopResult;results?:HopResult[]}
type Status="ready"|"running"|"paused"|"finished"|"locked";
const controls: {action:ArcadeAction; mask:number; label:string}[]=[
  {action:"moveLeft",mask:HOP_LEFT,label:"Move left"},{action:"moveRight",mask:HOP_RIGHT,label:"Move right"},
  {action:"jump",mask:HOP_JUMP,label:"Jump"},{action:"dash",mask:HOP_DASH,label:"Dash"}
];
const iconFor: Record<number,typeof ArrowLeft> = {[HOP_LEFT]:ArrowLeft,[HOP_RIGHT]:ArrowRight,[HOP_JUMP]:ChevronUp,[HOP_DASH]:Zap};
function clock(ticks:number) {return (ticks/HOP_HZ).toFixed(1)+"s";}
function editable(target:EventTarget|null) {
  return target instanceof HTMLElement && (target.matches("input,textarea,select,[contenteditable=true]") || Boolean(target.closest("[contenteditable=true]")));
}
function gamepadInput() {
  const pads=navigator.getGamepads?.();
  const p=pads&&Array.from(pads).find(v=>v&&v.connected&&v.mapping==="standard");
  if(!p)return 0;
  return ((p.axes[0]<-.3||p.buttons[14]?.pressed)?HOP_LEFT:0) |
    ((p.axes[0]>.3||p.buttons[15]?.pressed)?HOP_RIGHT:0) |
    (p.buttons[0]?.pressed?HOP_JUMP:0) |
    ((p.buttons[1]?.pressed||p.buttons[2]?.pressed)?HOP_DASH:0);
}
function resultSort(a:HopResult,b:HopResult) {
  return b.points-a.points || Number(b.finished)-Number(a.finished) ||
    (a.finished&&b.finished?a.ticks-b.ticks:0) || a.player.localeCompare(b.player);
}
function Results({results,round,total,course,username,done,scores}:{
  results:HopResult[];round:number;total:number;course:HopCourse;username:string;done:boolean;scores:Record<string,number>;
}) {
  const sorted=[...results].sort(resultSort);
  const finishers=sorted.filter(r=>r.finished);
  const fastest=finishers.length?Math.min(...finishers.map(r=>r.ticks)):null;
  const mostGems=Math.max(0,...sorted.filter(r=>!r.abstained).map(r=>r.gems??0));
  const rankings=new Map<string,number>();
  if(done){
    const entries=Object.entries(scores).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
    let rank=1;
    entries.forEach(([player,score],i)=>{if(i>0&&score!==entries[i-1][1])rank=i+1;rankings.set(player,rank);});
  }else{
    let rank=1;
    sorted.forEach((entry,i)=>{
      const prev=sorted[i-1];
      if(prev&&(prev.points!==entry.points||prev.finished!==entry.finished||(prev.finished&&prev.ticks!==entry.ticks)))rank=i+1;
      rankings.set(entry.player,rank);
    });
  }
  return <section className="cloudhop-results" aria-label="Cloudhop results">
    <header className="cloudhop-result-header">
      <span className="cloudhop-kicker"><Trophy size={14}/> {done?"Race complete":`Leg ${round} of ${total}`}</span>
      <h2>{done?"The crew has landed.":finishers.length?"Summit reached!":"The clouds are closing."}</h2>
      <p>{done?"Your verified totals from all three courses.":`${course.name} · ${finishers.length} of ${results.length} runners reached the arch.`}</p>
    </header>
    <div className="cloudhop-result-list">
      {(done?Object.entries(scores).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([player,points])=>({player,points,final:true as const})):
       sorted.map(r=>({...r,final:false as const}))).map(r=><div className={`cloudhop-result-row ${r.player===username?"mine":""}`} key={r.player}>
        <span className="cloudhop-rank">{String(rankings.get(r.player)??0).padStart(2,"0")}</span>
        <div className="cloudhop-racer">
          <strong>{r.player}{r.player===username?" · You":""}</strong>
          {r.final ? <small>Final verified score</small> :
            <><small>{r.abstained?"No run submitted":`${r.finished?"Finished":"Partial run"} · ${clock(r.ticks)} · ${r.checkpoints}/3 flags · ${r.stars-(r.gems??0)} coins · ${r.gems??0} gems${r.combo&&r.combo>=3?` · chain ×${r.combo}`:""}`}</small>
            {!r.abstained&&<div className="cloudhop-result-medals">
              {fastest!==null&&r.finished&&r.ticks===fastest&&<span><Zap size={12}/> Fastest summit</span>}
              {mostGems>0&&(r.gems??0)===mostGems&&<span><Gem size={12}/> Gem finder</span>}
              {r.finished&&r.deaths===0?<span><Flag size={12}/> Clean landing</span>:r.deaths>0?<span className="quiet">{r.deaths} {r.deaths===1?"recovery":"recoveries"}</span>:null}
            </div>}
            {typeof r.rewards==="number"&&!r.abstained&&<small className="cloudhop-score-breakdown">{r.rewards} reward + {r.checkpoints*25} flags{r.finished?` + ${r.points-r.rewards-r.checkpoints*25} summit & speed`:""}</small>}</>}
        </div>
        <span className="cloudhop-racer-points">{r.points}<small> pts</small></span>
      </div>)}
    </div>
    {!done&&<p className="cloudhop-next">Next course starts automatically. No score is based on network latency.</p>}
  </section>;
}
function RunnerBadge({skin}:{skin:string}) {
  const p=HOP_SKINS[skin]?.palette??HOP_SKINS.russet.palette;
  return <svg viewBox="0 0 52 46" aria-hidden="true" className="cloudhop-badge">
    <path d="M9 22 8 4Q19 5 24 16Q34 4 44 6L42 25Q47 40 26 42Q5 40 9 22Z" fill={p.body} stroke={p.shade} strokeWidth="1.7" />
    <path d="m11 9 9 8-8 1zm29 1-9 7 9 2Z" fill="#ebafab"/>
    <path d="M8 29Q18 19 26 29Q35 21 44 31Q40 41 26 41Q13 41 8 29Z" fill={p.light}/>
    <ellipse cx="19" cy="25" rx="3" ry="4.7" fill="#364756"/><ellipse cx="34" cy="25" rx="3" ry="4.7" fill="#364756"/>
    <circle cx="20" cy="23.3" r="1" fill="#fff"/><circle cx="35" cy="23.3" r="1" fill="#fff"/>
    <path d="M22 31Q26 28 30 31L26 35Z" fill="#704f5a"/><path d="M22 36Q26 39 31 36" fill="none" stroke="#805a58" strokeLinecap="round"/>
    <path d="M13 39Q26 43 39 37L38 44Q22 48 11 43Z" fill={p.scarf}/>
  </svg>;
}
function CloudhopRace({state,username,onAction,timeRemaining,data}:PartyModeProps&{data:HopData}) {
  const course=useRef(data.course).current, member=!!data.canPlay;
  const locked=state.locked.includes(username)||!!data.myRun;
  const playing=state.phase==="playing";
  const active=playing&&member&&!locked;
  const {settings,matchesKey,keyFor}=useArcadeControls();
  const [skin,setSkin]=useState(()=>{
    try {const saved=localStorage.getItem("bw.cloudhop.skin");return saved&&saved in HOP_SKINS?saved:"russet";}catch{return "russet";}
  });
  const [showGhost,setShowGhost]=useState(true);
  const [autoRun,setAutoRun]=useState(()=>{
    try{return localStorage.getItem("bw.cloudhop.autoRun")==="true";}catch{return false;}
  });
  const resumeKey=typeof data.resumeKey==="string"?data.resumeKey+":"+username:"";
  const [restored]=useState(()=>{
    if(!active||!resumeKey)return null;
    try{return readHopResume(sessionStorage,resumeKey,course);}catch{return null;}
  });
  const initialStatus:Status=locked?"locked":restored?(restored.current.runner.finish||restored.current.runner.tick>=MAX_HOP_TICKS?"finished":"paused"):"ready";
  const [status,setStatusState]=useState<Status>(initialStatus);
  const statusRef=useRef<Status>(initialStatus);
  const setStatus=useCallback((v:Status)=>{statusRef.current=v;setStatusState(v);},[]);
  const runner=useRef<HopRunner>(restored?{...restored.current.runner}:startHop(course));
  const masks=useRef<number[]>(restored?[...restored.current.masks]:[]);
  const best=useRef<Attempt|null>(restored?.best??null);
  const oldGhost=useRef<Attempt|null>(null);
  const ghostRunner=useRef<HopRunner|null>(null);
  const [display,setDisplay]=useState({...runner.current});
  const [bestDisplay,setBestDisplay]=useState<HopRunner|null>(restored?.best?.runner??null);
  const [resumedNotice,setResumedNotice]=useState(!!restored);
  const [submitting,setSubmitting]=useState(false);
  const [error,setError]=useState("");
  const [canvasReady,setCanvasReady]=useState(true);
  const canvas=useRef<HTMLCanvasElement>(null);
  const buttonRefs=useRef(new Map<number,HTMLButtonElement>());
  const renderPose=useRef({x:runner.current.x,y:runner.current.y});
  const debugPose=typeof location!=="undefined"&&(location.hostname==="localhost"||location.hostname==="127.0.0.1");
  const serializedPlatforms=useMemo(()=>debugPose?JSON.stringify(course.platforms):undefined,[course,debugPose]);
  const backgroundFile=course.theme==="twilight"?"starfall.webp":course.theme==="daylight"?"windglass.webp":"sky.webp";
  const keys=useRef(new Set<string>());
  const pointers=useRef(new Map<number,number>());
  const touchPads=useRef(new Map<number,DOMRect>());
  // Short action taps remain pending until a simulation frame records them.
  const pendingActions=useRef(0);
  const lastInput=useRef(0);
  const facing=useRef(1);
  const camera=useRef(0);
  const cameraY=useRef(104);
  const lastHud=useRef(0);
  const submitTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const autoSends=useRef(0);
  const retryAt=useRef(0);
  const options=useRef({skin,showGhost,autoRun,settings,matchesKey,active,locked,playing,timeRemaining});
  options.current={skin,showGhost,autoRun,settings,matchesKey,active,locked,playing,timeRemaining};
  const onActionRef=useRef(onAction);onActionRef.current=onAction;
  const sampleHeld=useCallback(()=>{
    const o=options.current;let input=0;
    if(!editable(document.activeElement))for(const key of keys.current)for(const c of controls){
      if(o.matchesKey(c.action,key))input|=c.mask;
    }
    for(const v of pointers.current.values())input|=v;
    if(o.autoRun&&!(input&(HOP_LEFT|HOP_RIGHT)))input|=HOP_RIGHT;
    return input;
  },[]);
  // Touch feedback is a direct, tiny class update—not a render of the
  // whole React arena while a finger is pressing/sliding across controls.
  const paintPressed=useCallback((input:number)=>{
    if(input===lastInput.current)return;
    lastInput.current=input;
    // Turn toward a freshly held direction immediately, without changing
    // momentum or the server-authoritative replay. Keep dash art aligned.
    const horizontal=input&(HOP_LEFT|HOP_RIGHT);
    if(runner.current.dash===0&&(horizontal===HOP_LEFT||horizontal===HOP_RIGHT))facing.current=horizontal===HOP_LEFT?-1:1;
    for(const [mask,button] of buttonRefs.current)button.classList.toggle("pressed",!!(input&mask));
  },[]);
  const syncPressed=useCallback(()=>{
    paintPressed(statusRef.current==="running"?sampleHeld():0);
  },[sampleHeld,paintPressed]);

  const clearControls=useCallback(()=>{
    keys.current.clear();pointers.current.clear();touchPads.current.clear();pendingActions.current=0;paintPressed(0);
  },[paintPressed]);
  const persistAttempt=useCallback(()=>{
    if(!resumeKey||!runner.current.tick||!options.current.active)return;
    try{saveHopResume(sessionStorage,resumeKey,{runner:runner.current,masks:masks.current},best.current);}catch{/* Private storage may be disabled. */}
  },[resumeKey]);
  useEffect(()=>{
    if(!resumeKey)return;
    const timer=window.setInterval(()=>{if(statusRef.current==="running")persistAttempt();},900);
    const save=()=>persistAttempt();
    window.addEventListener("pagehide",save);document.addEventListener("visibilitychange",save);
    return()=>{window.clearInterval(timer);window.removeEventListener("pagehide",save);document.removeEventListener("visibilitychange",save);persistAttempt();};
  },[persistAttempt,resumeKey]);
  const storeAttempt=useCallback(()=>{
    if(!runner.current.tick)return;
    const attempt={runner:{...runner.current},masks:[...masks.current]};
    best.current=better(best.current,attempt);
    setBestDisplay(best.current?{...best.current.runner}:null);persistAttempt();
  },[persistAttempt]);
  const finishAttempt=useCallback(()=>{
    storeAttempt();clearControls();setDisplay({...runner.current});setStatus("finished");
  },[clearControls,setStatus,storeAttempt]);
  const startRun=useCallback(()=>{
    if(!options.current.active||statusRef.current==="locked")return;
    if(runner.current.tick)storeAttempt();
    setResumedNotice(false);
    oldGhost.current=best.current;
    ghostRunner.current=oldGhost.current?startHop(course):null;
    runner.current=startHop(course);renderPose.current={x:runner.current.x,y:runner.current.y};masks.current=[];camera.current=0;cameraY.current=104;facing.current=1;
    setDisplay({...runner.current});setError("");clearControls();setStatus("running");
    // Keep focus in the arena so movement keys do not click a focused
    // start button or cause the chat/page to scroll.
    canvas.current?.focus({preventScroll:true});
  },[clearControls,course,setStatus,storeAttempt]);
  const submitRun=useCallback(()=>{
    if(!options.current.active||statusRef.current==="locked")return;
    storeAttempt();
    if(!best.current?.masks.length)return;
    try{
      const replay=encodeHopReplay(best.current.masks,data.replayPacking===1);
      setError("");setSubmitting(true);clearControls();setStatus("locked");
      retryAt.current=performance.now()+1800;
      onActionRef.current({kind:"run",choices:replay});
      if(submitTimer.current)clearTimeout(submitTimer.current);
      submitTimer.current=setTimeout(()=>{
        // A rejected/disconnected send must not trap the player in a fake
        // lock. The server's named lock is always the authoritative state.
        if(options.current.active){
          setSubmitting(false);setStatus("finished");
          setError("Still waiting for the server. You can lock your run again.");
        }
      },1800);
    }catch(e){
      setError(e instanceof Error?e.message:"The run could not be encoded. Try again.");
      setStatus("finished");
    }
  },[clearControls,setStatus,storeAttempt,data.replayPacking]);
  const pause=useCallback(()=>{
    if(statusRef.current==="running"){clearControls();setStatus("paused");setDisplay({...runner.current});persistAttempt();}
    else if(statusRef.current==="paused"&&options.current.active){setResumedNotice(false);clearControls();setStatus("running");canvas.current?.focus({preventScroll:true});}
  },[clearControls,setStatus,persistAttempt]);

  useEffect(()=>{
    if(!active){
      clearControls();
      if(locked){setStatus("locked");setSubmitting(false);setError("");}
      if(locked||!playing)try{clearHopResume(sessionStorage,resumeKey);}catch{/* optional */}
      if(submitTimer.current){clearTimeout(submitTimer.current);submitTimer.current=null;}
    }
  },[active,locked,playing,resumeKey,clearControls,setStatus]);
  useEffect(()=>{
    // Close to deadline, save the best run while allowing an unacknowledged
    // send one bounded retry. A server-confirmed lock always cancels this.
    if(!active||timeRemaining<=0||!(runner.current.tick||best.current))return;
    if(timeRemaining<=4&&autoSends.current===0&&statusRef.current!=="locked"){
      autoSends.current=1;submitRun();
    }else if(timeRemaining<=2&&autoSends.current===1&&performance.now()>=retryAt.current){
      autoSends.current=2;setStatus("finished");submitRun();
    }
  },[active,timeRemaining,submitRun,setStatus]);
  useEffect(()=>()=>{if(submitTimer.current)clearTimeout(submitTimer.current);},[]);
  useEffect(()=>prepareHopArt(course,skin,settings.reducedMotion),[course,skin,settings.reducedMotion]);
  useEffect(()=>{
    const handleKey=(e:KeyboardEvent,down:boolean)=>{
      if(!options.current.active)return;
      if(down&&(editable(e.target)||document.querySelector('[role="dialog"][aria-modal="true"]')))return;
      const binding=controls.find(c=>options.current.matchesKey(c.action,e.code));
      if(binding&&statusRef.current==="running"){
        if(down)e.preventDefault();
        if(down){
          if(!keys.current.has(e.code)&&!e.repeat)pendingActions.current|=binding.mask&(HOP_JUMP|HOP_DASH);
          keys.current.add(e.code);
        }else keys.current.delete(e.code);
        syncPressed();
      }else if(!down){keys.current.delete(e.code);syncPressed();}
      else if(!e.repeat&&options.current.matchesKey("cancel",e.code)&&["running","paused"].includes(statusRef.current)){
        e.preventDefault();pause();
      }else if(!e.repeat&&options.current.matchesKey("confirm",e.code)&&e.target===canvas.current){
        if(statusRef.current==="ready"){e.preventDefault();startRun();}
        else if(statusRef.current==="finished"){e.preventDefault();submitRun();}
      }
    };
    const kd=(e:KeyboardEvent)=>handleKey(e,true),ku=(e:KeyboardEvent)=>handleKey(e,false);
    const clean=()=>{clearControls();if(statusRef.current==="running"){setStatus("paused");setDisplay({...runner.current});persistAttempt();}};
    const vis=()=>{if(document.hidden)clean();};
    window.addEventListener("keydown",kd);window.addEventListener("keyup",ku);
    window.addEventListener("blur",clean);document.addEventListener("visibilitychange",vis);
    return ()=>{window.removeEventListener("keydown",kd);window.removeEventListener("keyup",ku);window.removeEventListener("blur",clean);document.removeEventListener("visibilitychange",vis);};
  },[clearControls,pause,setStatus,startRun,submitRun,syncPressed,persistAttempt]);
  const releasePointer=useCallback((id:number,canceled:boolean)=>{
    const mask=pointers.current.get(id);
    if(mask===undefined)return;
    pointers.current.delete(id);touchPads.current.delete(id);
    if(canceled)pendingActions.current&=~(mask&~sampleHeld());
    syncPressed();
  },[sampleHeld,syncPressed]);
  useEffect(()=>{
    const release=(e:PointerEvent)=>releasePointer(e.pointerId,false);
    const cancel=(e:PointerEvent)=>releasePointer(e.pointerId,true);
    window.addEventListener("pointerup",release);window.addEventListener("pointercancel",cancel);
    return()=>{window.removeEventListener("pointerup",release);window.removeEventListener("pointercancel",cancel);};
  },[releasePointer]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const ctx=el.getContext("2d",{alpha:true,desynchronized:true});
    if(!ctx){setCanvasReady(false);return;}
    const viewport={width:960,height:540};
    const mobilePointer=window.matchMedia?.("(pointer: coarse)")?.matches??false;
    // DPR 2/3 on a tall phone burns fill rate on invisible detail. Keep the
    // original 1080p scenery in a separate compositor layer; the transparent
    // action canvas uses a bounded pixel budget and crisp vector sprites.
    let quality=1,forcePaint=true;
    const resize=()=>{
      const r=el.getBoundingClientRect();
      if(r.width<1||r.height<1)return;
      const aspect=r.width/r.height;
      // Closer portrait camera, with at least 430 world pixels of lookahead.
      const logicalH=aspect<1.5?Math.max(420,430/aspect):r.height<440?470:540;
      viewport.width=logicalH*aspect;viewport.height=logicalH;
      // Cap the backing buffer at ≥1080p on a wide display, and keep a
      // budget for mobile GPUs instead of blindly using a 3x DPR canvas.
      const pixelBudget=mobilePointer?600000:2100000;
      const dpr=Math.max(.65,Math.min(window.devicePixelRatio||1,mobilePointer?1.3:2,Math.sqrt(pixelBudget/(r.width*r.height)),1920/r.width,1440/r.height)*quality);
      el.width=Math.max(1,Math.round(r.width*dpr));el.height=Math.max(1,Math.round(r.height*dpr));
      ctx.setTransform(el.width/viewport.width,0,0,el.height/viewport.height,0,0);
      if(runner.current.tick&&statusRef.current!=="running"){
        camera.current=Math.max(0,Math.min(course.length-viewport.width,runner.current.x-viewport.width*.25));
        cameraY.current=Math.max(-35,Math.min(200,runner.current.y-viewport.height*.72));
      }
      forcePaint=true;
    };
    resize();const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(resize):null;observer?.observe(el);
    const resizeWindow=()=>{if(pointers.current.size)clearControls();resize();};
    window.addEventListener("resize",resizeWindow);
    let handle=0,lastFrame=0,lastSim=performance.now(),acc=0,animationTick=0,lastPaint=0,averageMs=16.7,lagCount=0,fastCount=0,lastQualityChange=0;
    // Physics and input sampling are independent from the renderer's
    // presentation cadence. In particular a weak GPU, offscreen paint or
    // an expensive texture compositing frame should not change game time.
    // The bounded catch-up never exceeds 15 fixed 60 Hz steps.
    const simulate=()=>{
      const now=performance.now(),delta=Math.min(Math.max(0,now-lastSim)/1000,.25);
      lastSim=now;
      const o=options.current;
      // A modal may claim the keyboard during a run. Freeze rather than
      // reading inputs behind the modal; the multiplayer deadline continues.
      if(statusRef.current==="running"&&document.querySelector('[role="dialog"][aria-modal="true"]')){
        clearControls();setStatus("paused");persistAttempt();
      }
      if(o.active&&statusRef.current==="running"&&!document.hidden){
        acc+=delta;
        let input=sampleHeld();
        if(!editable(document.activeElement)&&o.settings.gamepadEnabled){
          try{const pad=gamepadInput();if(pad&(HOP_LEFT|HOP_RIGHT))input&=~(HOP_LEFT|HOP_RIGHT);input|=pad;}catch{/* gamepad unavailable */}
        }
        paintPressed(input);
        while(acc>=1/HOP_HZ&&statusRef.current==="running"){
          acc-=1/HOP_HZ;
          // If released/repressed between frames, emit a release tick then
          // replay the pending press. No privileged server action.
          const pulses=pendingActions.current,repeat=pulses&runner.current.prev;
          const tickInput=(input|pulses)&~repeat;
          pendingActions.current=repeat;
          masks.current.push(tickInput);
          const beforeCp=runner.current.cp,beforeDeath=runner.current.deaths,beforeGems=runner.current.gems,beforeCombo=runner.current.combo,beforeStars=runner.current.stars,beforeDash=runner.current.canDash;
          stepHop(course,runner.current,tickInput);
          if(ghostRunner.current&&oldGhost.current){
            const g=ghostRunner.current;
            const m=oldGhost.current.masks[g.tick];
            if(m!==undefined)stepHop(course,g,m);
          }
          facing.current=runner.current.dash?runner.current.dashDirection:runner.current.facing;
          // A fall must snap the camera to the saved checkpoint instead of
          // making it chase the player offscreen.
          if(runner.current.deaths!==beforeDeath){
            camera.current=Math.max(0,runner.current.x-viewport.width*.27);
            cameraY.current=Math.max(-35,Math.min(200,runner.current.y-viewport.height*.72));
            renderPose.current={x:runner.current.x,y:runner.current.y};
          }
          if(runner.current.cp!==beforeCp||runner.current.deaths!==beforeDeath||runner.current.stars!==beforeStars||runner.current.canDash!==beforeDash)setDisplay({...runner.current});
          // Reuse existing mute-aware effects for meaningful milestones only.
          if(runner.current.gems!==beforeGems||(beforeCombo<3&&runner.current.combo>=3)){
            AudioManager.getInstance().playCorrectAnswer();setDisplay({...runner.current});
          }else if(runner.current.cp!==beforeCp)AudioManager.getInstance().playNotification();
          if(runner.current.finish||runner.current.tick>=MAX_HOP_TICKS)finishAttempt();
        }
        if(now-lastHud.current>120){lastHud.current=now;setDisplay({...runner.current});}
      }else {acc=0;}
      // The pose is public local state, not trusted by the server.
      // It allows accessible tooling and browser QA to observe the actual
      // simulation independently of a slow rendering frame.
      if(debugPose)el.dataset.hopTelemetry=[runner.current.x,runner.current.y,runner.current.groundIndex,runner.current.tick,Number(runner.current.finish),runner.current.deaths,runner.current.coyote,runner.current.combo,runner.current.rewardPoints].join(",");
    };
    const simTimer=window.setInterval(simulate,1000/HOP_HZ);
    const frame=(now:number)=>{
      const rawMs=lastFrame?Math.max(0,now-lastFrame):0;
      const delta=Math.min(rawMs/1000,.25);lastFrame=now;
      if(rawMs&&rawMs<1000)averageMs=averageMs*.88+rawMs*.12;
      if(statusRef.current==="running"&&averageMs>28)lagCount++;else lagCount=0;
      if(statusRef.current==="running"&&averageMs<19)fastCount++;else fastCount=0;
      // Lower only the pixel cost, never deliberately throw away every
      // second available frame on already-slow hardware.
      if(lagCount>=10&&quality>.68&&now-lastQualityChange>650){quality=quality>.83?.82:.67;lastQualityChange=now;fastCount=0;lagCount=0;resize();}
      else if(quality<1&&fastCount>=150&&now-lastQualityChange>3500){quality=quality<.8?.82:1;lastQualityChange=now;lagCount=0;resize();}
      const o=options.current;
      animationTick+=delta*HOP_HZ;
      const target=Math.max(0,Math.min(course.length-viewport.width,runner.current.x-viewport.width*.25+runner.current.vx*3));
      const targetY=Math.max(-35,Math.min(200,runner.current.y-viewport.height*.72));
      camera.current=o.settings.reducedMotion?target:camera.current+(target-camera.current)*Math.min(1,delta*12);
      cameraY.current=o.settings.reducedMotion?targetY:cameraY.current+(targetY-cameraY.current)*Math.min(1,delta*5);
      const running=statusRef.current==="running";
      // Sub-tick interpolation is visual only. Smooth the 60Hz timer/RAF
      // phase mismatch without delaying input recording or altering replay.
      const s=runner.current,pose=renderPose.current;
      const blend=o.settings.reducedMotion||!running?1:Math.min(1,delta*55);
      pose.x+= (s.x-pose.x)*blend;pose.y+=(s.y-pose.y)*blend;
      if(forcePaint||running||(!running&&now-lastPaint>120)) {
        drawHop(ctx,course,s,{image:null,transparentSky:true,viewport,camera:camera.current,cameraY:cameraY.current,
          facing:facing.current,skin:o.skin,reducedMotion:o.settings.reducedMotion,renderPose:pose,
          animTick:animationTick,ghost:o.showGhost&&statusRef.current==="running"?ghostRunner.current??undefined:undefined});
        lastPaint=now;forcePaint=false;
      }
      handle=requestAnimationFrame(frame);
    };
    handle=requestAnimationFrame(frame);
    return()=>{cancelAnimationFrame(handle);window.clearInterval(simTimer);observer?.disconnect();window.removeEventListener("resize",resizeWindow);};
  },[course,clearControls,finishAttempt,setStatus,sampleHeld,persistAttempt,paintPressed,debugPose]);
  const chooseSkin=(s:string)=>{
    if(statusRef.current==="running")return;
    setSkin(s);try{localStorage.setItem("bw.cloudhop.skin",s);}catch{/* optional preference */}
  };
  const pointerDown=(e:ReactPointerEvent<HTMLButtonElement>,mask:number)=>{
    if(!active||statusRef.current!=="running"||(e.pointerType==="mouse"&&e.button!==0))return;
    e.preventDefault();pointers.current.set(e.pointerId,mask);
    if(mask&(HOP_LEFT|HOP_RIGHT)){
      const pad=e.currentTarget.closest(".cloudhop-control-group");
      if(pad)touchPads.current.set(e.pointerId,pad.getBoundingClientRect());
    }
    pendingActions.current|=mask&(HOP_JUMP|HOP_DASH);
    try{e.currentTarget.setPointerCapture?.(e.pointerId);}catch{/* window release fallback */}
    syncPressed();
  };
  const pointerMove=(e:ReactPointerEvent<HTMLButtonElement>,mask:number)=>{
    if(!(mask&(HOP_LEFT|HOP_RIGHT))||!pointers.current.has(e.pointerId))return;
    // Capture the rocker bounds once at pointerdown. Reading layout from
    // every high-frequency pointermove would force synchronous style work.
    const r=touchPads.current.get(e.pointerId);if(!r)return;
    const outside=e.clientY<r.top-34||e.clientY>r.bottom+34||e.clientX<r.left-34||e.clientX>r.right+34;
    const next=outside?0:e.clientX<r.left+r.width/2?HOP_LEFT:HOP_RIGHT;
    if(pointers.current.get(e.pointerId)!==next){pointers.current.set(e.pointerId,next);syncPressed();}
  };
  const pointerUp=(e:ReactPointerEvent<HTMLButtonElement>,canceled=false)=>{
    releasePointer(e.pointerId,canceled);
    try{if(e.currentTarget.hasPointerCapture?.(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}catch{/* already released */}
  };
  const touchStyle={
    "--cloudhop-control-size":`${64*settings.touchScale}px`,
    "--cloudhop-control-gap":`${settings.touchSpacing}px`,
    "--cloudhop-control-opacity":settings.touchOpacity,
  } as CSSProperties;
  const canSubmit=active&&!submitting&&status!=="locked"&&(display.tick>0||!!bestDisplay);
  const shownScore=data.myRun?.points??hopPoints(display);
  const localProgress=Math.round(Math.min(1,display.x/course.finishX)*100);
  const maybeBest=better(best.current,display.tick?{runner:display,masks:[]}:null)?.runner;
  const gemTotal=course.stars.filter(a=>a.kind==="gem").length;
  const coinTotal=course.stars.length-gemTotal;
  const checkpointPositions=course.platforms.filter(p=>p.checkpoint);
  const title=state.phase==="done"?"Tour complete":course.name;
  const mapMarks=useMemo(()=>checkpointPositions.map(p=>(p.x+36)/course.finishX*100),[course]);
  const makeButton=(c:typeof controls[number])=>{
    const Icon=iconFor[c.mask];
    return <button key={c.mask} type="button" className={`cloudhop-control ${lastInput.current&c.mask?"pressed":""} ${c.mask===HOP_DASH&&!display.canDash?"dash-spent":""}`}
      ref={el=>{if(el)buttonRefs.current.set(c.mask,el);else buttonRefs.current.delete(c.mask);}}
      aria-label={c.label} title={`${c.label} (${formatArcadeKey(keyFor(c.action))})`}
      disabled={!active||status!=="running"} onPointerDown={e=>pointerDown(e,c.mask)} onPointerMove={e=>pointerMove(e,c.mask)} onPointerUp={e=>pointerUp(e)}
      onPointerCancel={e=>pointerUp(e,true)} onLostPointerCapture={e=>releasePointer(e.pointerId,true)}>
      <Icon size={24} strokeWidth={2.5}/><span>{c.label==="Move left"?"Left":c.label==="Move right"?"Right":c.label}</span>
    </button>;
  };
  return <section className="bw-party-stage cloudhop-stage" data-party="cloudhop" data-hop-status={status} aria-label="Cloudhop Crew">
    <div className="cloudhop-toolbar">
      <div className="cloudhop-title">
        <span className="cloudhop-kicker"><CloudSun size={15}/> Sky arcade <span aria-hidden="true">·</span> Leg {state.round}/{state.total}</span>
        <h2>{title}</h2>
        <p className="cloudhop-route-line">{(course.routes??[]).join(" · ")}</p>
      </div>
      <div className="cloudhop-round-tags">
        <span className="cloudhop-chip"><Flag size={14}/> {state.locked.length}/{Object.keys(state.scores).length} ready</span>
        <span className="cloudhop-chip"><Trophy size={14}/> {state.scores[username]??0} total</span>
      </div>
    </div>
    <div className="cloudhop-arena">
      <img className="cloudhop-backdrop" src={`/arcade/cloudhop/${backgroundFile}`} alt="" aria-hidden="true" decoding="async" onError={e=>{if(!e.currentTarget.src.endsWith("/sky.webp"))e.currentTarget.src="/arcade/cloudhop/sky.webp";}}/>
      <canvas ref={canvas} data-hop-platforms={serializedPlatforms} className="cloudhop-canvas" aria-label="Sky platforming arena: jump across islands, collect gold coins and optional sky gems; cross the checkpoint flags" tabIndex={0} />
      <div className="cloudhop-hud">
        <div className="cloudhop-hud-pill coins"><Coins size={16} color="#ffdd73"/><span>{starCount(display.stars)-display.gems}/{coinTotal}</span></div>
        <div className="cloudhop-hud-pill gems"><Gem size={16} color="#8dfff1"/><span>{display.gems}/{gemTotal}</span></div>
        <div className="cloudhop-hud-pill"><Flag size={15} color="#efc48e"/><span>{display.checkpointCount}/3</span></div>
        <div className="cloudhop-hud-pill dash-state" aria-label={display.canDash?"Dash ready":"Dash used"}><Zap size={15} color={display.canDash?"#a5ecde":"#9fb2b9"}/><span>{display.canDash?"Ready":"Used"}</span></div>
        <div className="cloudhop-hud-pill live-points" aria-label={`Current run preview: ${hopPoints(display)} points`}><Trophy size={14}/><span>{hopPoints(display)}</span></div>
        <div className="cloudhop-hud-pill clock"><span>{clock(display.tick)}</span></div>
      </div>
      <div className="cloudhop-prog" aria-label={`Course progress ${localProgress}%`}>
        <span className="cloudhop-track-fill" style={{width:`${localProgress}%`}}/>
        {mapMarks.map((x,i)=><span key={i} className={`cloudhop-track-flag ${display.checkpointCount>i?"reached":""}`} style={{left:`${x}%`}}><Flag size={11}/></span>)}
        <span className="cloudhop-track-end"><Star size={13} fill="#ffdf8a"/></span>
      </div>
      {playing&&status==="running"&&display.combo>=3&&<div className="cloudhop-chain">CHAIN <b>×{display.combo}</b> <span>+bonus</span></div>}
      {active&&status==="running"&&timeRemaining<=8&&<div className="cloudhop-deadline-warning" role="status">{timeRemaining>4?`Best run auto-locks in ${timeRemaining-4}s`:"Saving your best run…"}</div>}
      {(!canvasReady||!playing||status!=="running")&&<div className="cloudhop-overlay">
        <div className="cloudhop-overlay-card">
          {!canvasReady?<><h3>Graphics unavailable</h3><p>Your browser could not initialize the canvas. Try a modern browser with graphics enabled.</p></>:
          !playing?<><span className="cloudhop-overline">Flight report</span><h3>{state.phase==="done"?"Tour complete":display.finish?"Beautiful landing!":"Course closed"}</h3><p>Scroll below for the crew’s server-verified results.</p></>:
          !member?<><span className="cloudhop-overline">Spectating</span><h3>Watching the crew</h3><p>Runners submit verified performances when the race ends.</p></>:
          status==="locked"?<><Check className="cloudhop-overlay-icon" size={27}/><h3>{submitting&&!locked?"Verifying your run…":"Run locked!"}</h3><p>{data.myRun?data.myRun.points+" points • "+(data.myRun.finished?"Summit reached":"Checkpoint score"):"Waiting for the crew to lock in."}</p></>:
          status==="paused"?<><span className="cloudhop-overline">Take a breath</span><h3>Run paused</h3><p>{resumedNotice?"Your run was safely recovered. ":""}The room timer continues. Resume whenever you’re ready.</p><div className="cloudhop-overlay-actions"><button className="cloudhop-action primary" onClick={pause}><Play size={16} fill="currentColor"/> Resume run</button>
          <button className="cloudhop-action secondary" disabled={!canSubmit} onClick={submitRun}><Flag size={15}/> Lock best run</button></div></>:
          status==="finished"?<><span className="cloudhop-overline">{display.finish?"Summit reached":"Time expired"}</span><h3>{display.finish?"What a hop!":"Nice try, explorer."}</h3><p>{clock(display.tick)} · {starCount(display.stars)-display.gems} coins · {display.gems} gems · {shownScore} preview pts</p>
          {maybeBest&&hopPoints(maybeBest)>shownScore&&<small>Your earlier {hopPoints(maybeBest)}-point best is saved and will be locked instead.</small>}
          <div className="cloudhop-overlay-actions"><button className="cloudhop-action primary" disabled={!canSubmit} onClick={submitRun}><Flag size={15}/> Lock best run</button><button className="cloudhop-action secondary" onClick={startRun}><RotateCcw size={15}/> Retry</button></div></>:
          <><span className="cloudhop-overline">Today's route</span><h3>Chase the sun.</h3><p>Race along the gold coin trail. Hold jump for high gem shelves; earn chain bonuses. Flags save your progress.</p>
          <button className="cloudhop-action primary" onClick={startRun} disabled={!active}><Play size={17} fill="currentColor"/> Start run</button>
          <small>Easy lower lane · Optional high rewards · Best run locks near the deadline</small></>}
        </div>
      </div>}
      {active&&status==="running"&&<button className="cloudhop-pause" aria-label="Pause run" onClick={pause}><Pause size={17}/></button>}
    </div>
    {playing&&member&&<div className="cloudhop-deck">
      <div className={`cloudhop-controls ${settings.touchLayout==="right"?"reverse":""}`} style={touchStyle}>
        <div className="cloudhop-control-group">{controls.slice(0,2).map(makeButton)}</div>
        <div className="cloudhop-control-hints"><Keyboard size={15}/><span>Move {formatArcadeKey(keyFor("moveLeft"))}/{formatArcadeKey(keyFor("moveRight"))} · Jump {formatArcadeKey(keyFor("jump"))} · Dash {formatArcadeKey(keyFor("dash"))}</span>
          {settings.gamepadEnabled&&<small><Gamepad2 size={14}/> Gamepad: stick · A jump · B dash</small>}
        </div>
        <button className="cloudhop-quick-lock" type="button" disabled={!canSubmit} onClick={pause} aria-label="Review current run"><Flag size={15}/><span>Finish</span></button>
        <div className="cloudhop-control-group">{controls.slice(2).map(makeButton)}</div>
      </div>
      <div className="cloudhop-summary">
        <div className="cloudhop-summary-skin">
          <span className="cloudhop-small-label">Your explorer</span>
          <div className="cloudhop-skin-list" role="group" aria-label="Choose explorer">
            {Object.keys(HOP_SKINS).map(s=><button type="button" key={s} disabled={status==="running"||locked}
              aria-pressed={s===skin} title={HOP_SKINS[s].name} aria-label={`Choose ${HOP_SKINS[s].name}`} onClick={()=>chooseSkin(s)}
              className={s===skin?"selected":""}><RunnerBadge skin={s}/><span>{HOP_SKINS[s].name}</span></button>)}
          </div>
        </div>
        <div className="cloudhop-midstats">
          <span><strong>{maybeBest?hopPoints(maybeBest):0}</strong> Best preview points</span>
          <span><strong>{display.deaths}</strong> Recoveries</span>
          <label className="cloudhop-ghost"><input type="checkbox" checked={showGhost} onChange={e=>setShowGhost(e.target.checked)}/> Show last attempt ghost</label>
          <label className="cloudhop-ghost" title="Move right automatically. Manual direction overrides it.">
            <input type="checkbox" checked={autoRun} disabled={locked} onChange={e=>{
              const enabled=e.target.checked;setAutoRun(enabled);
              try{localStorage.setItem("bw.cloudhop.autoRun",String(enabled));}catch{/* optional preference */}
            }}/> Auto-run right <span className="cloudhop-onehand">(one hand)</span>
          </label>
        </div>
        <div className="cloudhop-submit-zone">
          <button type="button" disabled={!canSubmit} className="cloudhop-action primary" onClick={submitRun}><Flag size={15}/> {locked?"Run verified":submitting?"Verifying…":"Lock best run"}</button>
          <button type="button" disabled={!active||status==="locked"||status==="ready"} className="cloudhop-action secondary" onClick={startRun}><RotateCcw size={15}/> Restart attempt</button>
        </div>
      </div>
      {error&&<p className="cloudhop-error" role="alert">{error}</p>}
    </div>}
    {!playing&&<Results results={data.results??[]} round={state.round} total={state.total} course={course} username={username} done={state.phase==="done"} scores={state.scores}/>}
    <div className="cloudhop-route-tips">
      <span><strong>Checkpoint flags</strong> Falls return you to the latest flag.</span>
      <span><strong>Coin chains & sky gems</strong> Keep collecting quickly; hold jump to reach blue bonus shelves.</span>
      <span><strong>Air dash</strong> Boost in your facing direction once per jump. Land to recharge.</span>
    </div>
  </section>;
}
export default function CloudhopCrew(props:PartyModeProps) {
  const data=props.state.data as unknown as HopData;
  // Each course arrives from the authoritative room snapshot. Round keying
  // clears the previous run; ordinary snapshot updates do not interrupt it.
  if(!data.course?.platforms?.length)return <section className="bw-party-stage" aria-label="Cloudhop Crew"><p>Waiting for the sky course…</p></section>;
  return <CloudhopRace key={props.username+":"+(data.resumeKey??props.state.round+":"+JSON.stringify(data.course))} {...props} data={data}/>;
}
// Optional named export for the existing party-mode lazy loader.
export { CloudhopCrew };
