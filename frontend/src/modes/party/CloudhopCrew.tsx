import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, ArrowRight, ChevronUp, CloudSun, Flag, Gamepad2, Keyboard, Play, RotateCcw, Star, Trophy, Zap, Check, Pause } from "lucide-react";
import { formatArcadeKey, useArcadeControls, type ArcadeAction } from "@/hooks/useArcadeControls";
import type { PartyModeProps } from "./types";
import { HOP_DASH,HOP_HZ,HOP_JUMP,HOP_LEFT,HOP_RIGHT,MAX_HOP_TICKS,encodeHopReplay,hopPoints,startHop,starCount,stepHop,type HopCourse,type HopRunner } from "./cloudhopPhysics";
import { drawHop,HOP_SKINS } from "./cloudhopArt";
import "./CloudhopCrew.css";

interface HopResult {player:string;ticks:number;checkpoints:number;stars:number;deaths:number;finished:boolean;points:number;abstained:boolean}
interface HopData {course:HopCourse;maxTicks:number;canPlay:boolean;myRun?:HopResult;results?:HopResult[]}
type Status="ready"|"running"|"paused"|"finished"|"locked";
interface Attempt {runner:HopRunner; masks:number[]}
const controls: {action:ArcadeAction; mask:number; label:string}[]=[
  {action:"moveLeft",mask:HOP_LEFT,label:"Move left"},{action:"moveRight",mask:HOP_RIGHT,label:"Move right"},
  {action:"jump",mask:HOP_JUMP,label:"Jump"},{action:"dash",mask:HOP_DASH,label:"Dash"}
];
const iconFor: Record<number,typeof ArrowLeft> = {[HOP_LEFT]:ArrowLeft,[HOP_RIGHT]:ArrowRight,[HOP_JUMP]:ChevronUp,[HOP_DASH]:Zap};
function clock(ticks:number) {return (ticks/HOP_HZ).toFixed(1)+"s";}
function better(a:Attempt|null,b:Attempt|null):Attempt|null {
  if(!a)return b;if(!b)return a;
  const aP=hopPoints(a.runner),bP=hopPoints(b.runner);
  if(bP!==aP)return bP>aP?b:a;
  return b.runner.tick<a.runner.tick?b:a;
}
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
  return <section className="cloudhop-results" aria-label="Cloudhop results">
    <header className="cloudhop-result-header">
      <span className="cloudhop-kicker"><Trophy size={14}/> {done?"Race complete":`Leg ${round} of ${total}`}</span>
      <h2>{done?"The crew has landed.":finishers.length?"Summit reached!":"The clouds are closing."}</h2>
      <p>{done?"Your verified totals from all three courses.":`${course.name} · ${finishers.length} of ${results.length} runners reached the arch.`}</p>
    </header>
    <div className="cloudhop-result-list">
      {(done?Object.entries(scores).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([player,points])=>({player,points,final:true as const})):
       sorted.map(r=>({...r,final:false as const}))).map((r,index)=><div className={`cloudhop-result-row ${r.player===username?"mine":""}`} key={r.player}>
        <span className="cloudhop-rank">{String(index+1).padStart(2,"0")}</span>
        <div className="cloudhop-racer">
          <strong>{r.player}{r.player===username?" · You":""}</strong>
          {r.final ? <small>Final verified score</small> :
            <small>{r.abstained?"No run submitted":`${r.finished?"Finished":"Partial run"} · ${clock(r.ticks)} · ${r.checkpoints}/3 flags · ${r.stars} stars`}</small>}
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
  const [status,setStatusState]=useState<Status>(locked?"locked":"ready");
  const statusRef=useRef<Status>(locked?"locked":"ready");
  const setStatus=useCallback((v:Status)=>{statusRef.current=v;setStatusState(v);},[]);
  const runner=useRef<HopRunner>(startHop(course));
  const masks=useRef<number[]>([]);
  const best=useRef<Attempt|null>(null);
  const oldGhost=useRef<Attempt|null>(null);
  const ghostRunner=useRef<HopRunner|null>(null);
  const [display,setDisplay]=useState({...runner.current});
  const [bestDisplay,setBestDisplay]=useState<HopRunner|null>(null);
  const [pressed,setPressed]=useState(0);
  const [submitting,setSubmitting]=useState(false);
  const [error,setError]=useState("");
  const [canvasReady,setCanvasReady]=useState(true);
  const canvas=useRef<HTMLCanvasElement>(null);
  const img=useRef<HTMLImageElement|null>(null);
  const keys=useRef(new Set<string>());
  const pointers=useRef(new Map<number,number>());
  const lastInput=useRef(0);
  const facing=useRef(1);
  const camera=useRef(0);
  const lastHud=useRef(0);
  const submitTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const autoSent=useRef(false);
  const options=useRef({skin,showGhost,autoRun,settings,matchesKey,active});
  options.current={skin,showGhost,autoRun,settings,matchesKey,active};
  const onActionRef=useRef(onAction);onActionRef.current=onAction;

  const clearControls=useCallback(()=>{
    keys.current.clear();pointers.current.clear();lastInput.current=0;setPressed(0);
  },[]);
  const storeAttempt=useCallback(()=>{
    if(!runner.current.tick)return;
    const attempt={runner:{...runner.current},masks:[...masks.current]};
    best.current=better(best.current,attempt);
    setBestDisplay(best.current?{...best.current.runner}:null);
  },[]);
  const finishAttempt=useCallback(()=>{
    storeAttempt();clearControls();setDisplay({...runner.current});setStatus("finished");
  },[clearControls,setStatus,storeAttempt]);
  const startRun=useCallback(()=>{
    if(!options.current.active||statusRef.current==="locked")return;
    if(runner.current.tick)storeAttempt();
    oldGhost.current=best.current;
    ghostRunner.current=oldGhost.current?startHop(course):null;
    runner.current=startHop(course);masks.current=[];camera.current=0;facing.current=1;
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
      const replay=encodeHopReplay(best.current.masks);
      setError("");setSubmitting(true);clearControls();setStatus("locked");
      onActionRef.current({kind:"run",choices:replay});
      if(submitTimer.current)clearTimeout(submitTimer.current);
      submitTimer.current=setTimeout(()=>{
        // A rejected/disconnected send must not trap the player in a fake
        // lock. The server's named lock is always the authoritative state.
        if(options.current.active){
          setSubmitting(false);setStatus("finished");
          setError("Still waiting for the server. You can lock your run again.");
        }
      },4000);
    }catch(e){
      setError(e instanceof Error?e.message:"The run could not be encoded. Try again.");
      setStatus("finished");
    }
  },[clearControls,setStatus,storeAttempt]);
  const pause=useCallback(()=>{
    if(statusRef.current==="running"){clearControls();setStatus("paused");setDisplay({...runner.current});}
    else if(statusRef.current==="paused"&&options.current.active){clearControls();setStatus("running");canvas.current?.focus({preventScroll:true});}
  },[clearControls,setStatus]);

  useEffect(()=>{
    if(!active){
      clearControls();
      if(locked){setStatus("locked");setSubmitting(false);setError("");}
      if(submitTimer.current){clearTimeout(submitTimer.current);submitTimer.current=null;}
    }
  },[active,locked,clearControls,setStatus]);
  useEffect(()=>{
    if(active&&timeRemaining<=2&&timeRemaining>0&&!autoSent.current&&statusRef.current!=="locked"&&(runner.current.tick||best.current)){
      autoSent.current=true;submitRun();
    }
  },[active,timeRemaining,submitRun]);
  useEffect(()=>()=>{if(submitTimer.current)clearTimeout(submitTimer.current);},[]);
  useEffect(()=>{
    const i=new Image();img.current=i;i.src="/arcade/cloudhop/sky.webp";
    return ()=>{img.current=null;};
  },[]);
  useEffect(()=>{
    const handleKey=(e:KeyboardEvent,down:boolean)=>{
      if(!options.current.active)return;
      if(down&&(editable(e.target)||document.querySelector('[role="dialog"][aria-modal="true"]')))return;
      const binding=controls.find(c=>options.current.matchesKey(c.action,e.code));
      if(binding&&statusRef.current==="running"){
        if(down)e.preventDefault();
        if(down)keys.current.add(e.code);else keys.current.delete(e.code);
      }else if(!down){keys.current.delete(e.code);}
      else if(!e.repeat&&options.current.matchesKey("cancel",e.code)&&["running","paused"].includes(statusRef.current)){
        e.preventDefault();pause();
      }else if(!e.repeat&&options.current.matchesKey("confirm",e.code)&&e.target===canvas.current){
        if(statusRef.current==="ready"){e.preventDefault();startRun();}
        else if(statusRef.current==="finished"){e.preventDefault();submitRun();}
      }
    };
    const kd=(e:KeyboardEvent)=>handleKey(e,true),ku=(e:KeyboardEvent)=>handleKey(e,false);
    const clean=()=>{clearControls();if(statusRef.current==="running")setStatus("paused");};
    const vis=()=>{if(document.hidden)clean();};
    window.addEventListener("keydown",kd);window.addEventListener("keyup",ku);
    window.addEventListener("blur",clean);document.addEventListener("visibilitychange",vis);
    return ()=>{window.removeEventListener("keydown",kd);window.removeEventListener("keyup",ku);window.removeEventListener("blur",clean);document.removeEventListener("visibilitychange",vis);};
  },[clearControls,pause,setStatus,startRun,submitRun]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const ctx=el.getContext("2d",{alpha:false});
    if(!ctx){setCanvasReady(false);return;}
    const viewport={width:960,height:540};
    let quality=1,forcePaint=true;
    const resize=()=>{
      const r=el.getBoundingClientRect();
      if(r.width<1||r.height<1)return;
      viewport.width=540*r.width/r.height;viewport.height=540;
      // Cap the backing buffer at ≥1080p on a wide display, and keep a
      // budget for mobile GPUs instead of blindly using a 3x DPR canvas.
      const dpr=Math.max(.65,Math.min(window.devicePixelRatio||1,2,1920/r.width,1440/r.height)*quality);
      el.width=Math.max(1,Math.round(r.width*dpr));el.height=Math.max(1,Math.round(r.height*dpr));
      ctx.setTransform(el.width/viewport.width,0,0,el.height/viewport.height,0,0);
      forcePaint=true;
    };
    resize();const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(resize):null;observer?.observe(el);
    window.addEventListener("resize",resize);
    let handle=0,lastFrame=0,lastSim=performance.now(),acc=0,animationTick=0,lastPaint=0,frameNo=0,averageMs=16.7,lagCount=0;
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
        clearControls();setStatus("paused");
      }
      if(o.active&&statusRef.current==="running"&&!document.hidden){
        acc+=delta;
        let input=0;
        if(!editable(document.activeElement)){
          for(const key of keys.current)for(const c of controls){if(o.matchesKey(c.action,key))input|=c.mask;}
          if(o.settings.gamepadEnabled){try{input|=gamepadInput();}catch{/* gamepad may be disabled */}}
        }
        for(const v of pointers.current.values())input|=v;
        // Optional one-handed accessibility control. It produces the same
        // normal right-input bit as holding the arrow or touch button;
        // manual left/right overrides it and scoring has no special path.
        if(o.autoRun&&!(input&(HOP_LEFT|HOP_RIGHT)))input|=HOP_RIGHT;
        if(input!==lastInput.current){lastInput.current=input;setPressed(input);}
        while(acc>=1/HOP_HZ&&statusRef.current==="running"){
          acc-=1/HOP_HZ;
          masks.current.push(input);
          const beforeCp=runner.current.cp,beforeDeath=runner.current.deaths;
          stepHop(course,runner.current,input);
          if(ghostRunner.current&&oldGhost.current){
            const g=ghostRunner.current;
            const m=oldGhost.current.masks[g.tick];
            if(m!==undefined)stepHop(course,g,m);
          }
          if(runner.current.vx)facing.current=runner.current.vx<0?-1:1;
          // A fall must snap the camera to the saved checkpoint instead of
          // making it chase the player offscreen.
          if(runner.current.deaths!==beforeDeath)camera.current=Math.max(0,runner.current.x-viewport.width*.27);
          if(runner.current.cp!==beforeCp||runner.current.deaths!==beforeDeath)setDisplay({...runner.current});
          if(runner.current.finish||runner.current.tick>=MAX_HOP_TICKS)finishAttempt();
        }
        if(now-lastHud.current>80){lastHud.current=now;setDisplay({...runner.current});}
      }else {acc=0;}
      // The pose is public local state, not trusted by the server.
      // It allows accessible tooling and browser QA to observe the actual
      // simulation independently of a slow rendering frame.
      el.dataset.hopTelemetry=[runner.current.x,runner.current.y,runner.current.groundIndex,runner.current.tick,Number(runner.current.finish),runner.current.deaths].join(",");
    };
    const simTimer=window.setInterval(simulate,1000/HOP_HZ);
    const frame=(now:number)=>{
      const rawMs=lastFrame?Math.max(0,now-lastFrame):0;
      const delta=Math.min(rawMs/1000,.25);lastFrame=now;frameNo++;
      if(rawMs&&rawMs<1000)averageMs=averageMs*.88+rawMs*.12;
      if(statusRef.current==="running"&&averageMs>52)lagCount++;else lagCount=0;
      // Adapt drawing quality only; simulation/scoring stay unchanged.
      if(lagCount>=12&&quality>0.7){quality=.7;resize();}
      const o=options.current;
      animationTick+=delta*HOP_HZ;
      const target=Math.max(0,Math.min(course.length-viewport.width,runner.current.x-viewport.width*.28));
      camera.current=o.settings.reducedMotion?target:camera.current+(target-camera.current)*Math.min(1,delta*10);
      const running=statusRef.current==="running";
      if(forcePaint||(running&&(quality===1||frameNo%2===0))||(!running&&now-lastPaint>90)) {
        drawHop(ctx,course,runner.current,{image:img.current,viewport,camera:camera.current,
          facing:facing.current,skin:o.skin,reducedMotion:o.settings.reducedMotion,
          animTick:animationTick,ghost:o.showGhost&&statusRef.current==="running"?ghostRunner.current??undefined:undefined});
        lastPaint=now;forcePaint=false;
      }
      handle=requestAnimationFrame(frame);
    };
    handle=requestAnimationFrame(frame);
    return()=>{cancelAnimationFrame(handle);window.clearInterval(simTimer);observer?.disconnect();window.removeEventListener("resize",resize);};
  },[course,clearControls,finishAttempt,setStatus]);
  const chooseSkin=(s:string)=>{
    if(statusRef.current==="running")return;
    setSkin(s);try{localStorage.setItem("bw.cloudhop.skin",s);}catch{/* optional preference */}
  };
  const pointerDown=(e:ReactPointerEvent<HTMLButtonElement>,mask:number)=>{
    if(!active||statusRef.current!=="running")return;
    e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId,mask);
  };
  const pointerUp=(e:ReactPointerEvent<HTMLButtonElement>)=>{pointers.current.delete(e.pointerId);};
  const touchStyle={
    "--cloudhop-control-size":`${54*settings.touchScale}px`,
    "--cloudhop-control-gap":`${settings.touchSpacing}px`,
    "--cloudhop-control-opacity":settings.touchOpacity,
  } as CSSProperties;
  const canSubmit=active&&!submitting&&status!=="locked"&&(display.tick>0||!!bestDisplay);
  const shownScore=data.myRun?.points??hopPoints(display);
  const localProgress=Math.round(Math.min(1,display.x/course.finishX)*100);
  const maybeBest=better(best.current,display.tick?{runner:display,masks:[]}:null)?.runner;
  const starTotal=course.stars.length;
  const checkpointPositions=course.platforms.filter(p=>p.checkpoint);
  const title=state.phase==="done"?"Tour complete":course.name;
  const mapMarks=useMemo(()=>checkpointPositions.map(p=>(p.x+36)/course.finishX*100),[course]);
  const makeButton=(c:typeof controls[number])=>{
    const Icon=iconFor[c.mask];
    return <button key={c.mask} type="button" className={`cloudhop-control ${pressed&c.mask?"pressed":""}`}
      aria-label={c.label} title={`${c.label} (${formatArcadeKey(keyFor(c.action))})`}
      disabled={!active||status!=="running"} onPointerDown={e=>pointerDown(e,c.mask)} onPointerUp={pointerUp}
      onPointerCancel={pointerUp} onLostPointerCapture={pointerUp}>
      <Icon size={24} strokeWidth={2.5}/><span>{c.label==="Move left"?"Left":c.label==="Move right"?"Right":c.label}</span>
    </button>;
  };
  return <section className="bw-party-stage cloudhop-stage" data-party="cloudhop" aria-label="Cloudhop Crew">
    <div className="cloudhop-toolbar">
      <div className="cloudhop-title">
        <span className="cloudhop-kicker"><CloudSun size={15}/> Sky arcade <span aria-hidden="true">·</span> Leg {state.round}/{state.total}</span>
        <h2>{title}</h2>
      </div>
      <div className="cloudhop-round-tags">
        <span className="cloudhop-chip"><Flag size={14}/> {state.locked.length}/{Object.keys(state.scores).length} ready</span>
        <span className="cloudhop-chip"><Trophy size={14}/> {state.scores[username]??0} total</span>
      </div>
    </div>
    <div className="cloudhop-arena">
      <canvas ref={canvas} data-hop-platforms={JSON.stringify(course.platforms)} className="cloudhop-canvas" aria-label="Sky platforming arena: jump across islands, collect stars and cross the checkpoint flags" tabIndex={0} />
      <div className="cloudhop-hud">
        <div className="cloudhop-hud-pill"><Star size={16} fill="#ffdd73" color="#ffdd73"/><span>{starCount(display.stars)}/{starTotal}</span></div>
        <div className="cloudhop-hud-pill"><Flag size={15} color="#efc48e"/><span>{display.checkpointCount}/3</span></div>
        <div className="cloudhop-hud-pill"><Zap size={15} color="#a5ecde"/><span>{display.canDash?"Ready":"Used"}</span></div>
        <div className="cloudhop-hud-pill clock"><span>{clock(display.tick)}</span></div>
      </div>
      <div className="cloudhop-prog" aria-label={`Course progress ${localProgress}%`}>
        <span className="cloudhop-track-fill" style={{width:`${localProgress}%`}}/>
        {mapMarks.map((x,i)=><span key={i} className={`cloudhop-track-flag ${display.checkpointCount>i?"reached":""}`} style={{left:`${x}%`}}><Flag size={11}/></span>)}
        <span className="cloudhop-track-end"><Star size={13} fill="#ffdf8a"/></span>
      </div>
      {(!canvasReady||!playing||status!=="running")&&<div className="cloudhop-overlay">
        <div className="cloudhop-overlay-card">
          {!canvasReady?<><h3>Graphics unavailable</h3><p>Your browser could not initialize the canvas. Try a modern browser with graphics enabled.</p></>:
          !playing?<><span className="cloudhop-overline">Flight report</span><h3>{state.phase==="done"?"Tour complete":display.finish?"Beautiful landing!":"Course closed"}</h3><p>Scroll below for the crew’s server-verified results.</p></>:
          !member?<><span className="cloudhop-overline">Spectating</span><h3>Watching the crew</h3><p>Runners submit verified performances when the race ends.</p></>:
          status==="locked"?<><Check className="cloudhop-overlay-icon" size={27}/><h3>{submitting&&!locked?"Verifying your run…":"Run locked!"}</h3><p>{data.myRun?data.myRun.points+" points • "+(data.myRun.finished?"Summit reached":"Checkpoint score"):"Waiting for the crew to lock in."}</p></>:
          status==="paused"?<><span className="cloudhop-overline">Take a breath</span><h3>Run paused</h3><p>The room timer continues. Resume whenever you’re ready.</p><button className="cloudhop-action primary" onClick={pause}><Play size={16} fill="currentColor"/> Resume run</button></>:
          status==="finished"?<><span className="cloudhop-overline">{display.finish?"Summit reached":"Time expired"}</span><h3>{display.finish?"What a hop!":"Nice try, explorer."}</h3><p>{clock(display.tick)} · {starCount(display.stars)} stars · {shownScore} preview pts</p>
          <div className="cloudhop-overlay-actions"><button className="cloudhop-action primary" disabled={!canSubmit} onClick={submitRun}><Flag size={15}/> Lock best run</button><button className="cloudhop-action secondary" onClick={startRun}><RotateCcw size={15}/> Retry</button></div></>:
          <><span className="cloudhop-overline">Today's route</span><h3>Chase the sun.</h3><p>Leap between islands, collect stars, and reach the golden arch. Flags save your progress.</p>
          <button className="cloudhop-action primary" onClick={startRun} disabled={!active}><Play size={17} fill="currentColor"/> Start run</button>
          <small>One 30-second attempt · Retry within the room timer</small></>}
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
      <span><strong>Spring islands</strong> Jump higher from the golden springs.</span>
      <span><strong>Air dash</strong> Boost once per jump. Land to recharge.</span>
    </div>
  </section>;
}
export default function CloudhopCrew(props:PartyModeProps) {
  const data=props.state.data as unknown as HopData;
  // Each course arrives from the authoritative room snapshot. Round keying
  // clears the previous run; ordinary snapshot updates do not interrupt it.
  if(!data.course?.platforms?.length)return <section className="bw-party-stage" aria-label="Cloudhop Crew"><p>Waiting for the sky course…</p></section>;
  return <CloudhopRace key={props.state.round+":"+data.course.name} {...props} data={data}/>;
}
// Optional named export for the existing party-mode lazy loader.
export { CloudhopCrew };
