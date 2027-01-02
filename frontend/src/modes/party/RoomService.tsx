import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatArcadeKey, useArcadeControls } from "@/hooks/useArcadeControls";
import { Bell, Check, ChefHat, ChevronDown, Clock3, CookingPot, Send, Sparkles, UtensilsCrossed } from "lucide-react";
import type { PartyModeProps } from "./types";
import "./RoomService.css";

type Ingredient = string;
type ServiceTicket = {guest:string; station:string; dish?:string; recipe:string[]};
type Supply = {id:string; ingredient:Ingredient};
type Delivery = Supply & {from:string;to:string};
type Result = {player:string;ticket:ServiceTicket;plate:string[];delivered:number;waste:number;correct:boolean;points:number};
type ServiceData = {
  stage:"dispatch"|"plate"|"results";players:string[];stations:string[];guests:string[];
  calls:{player:string;guest:string;ingredient:string}[];
  coverage?:{player:string;ingredient:string;covered:number}[];
  total_correct:number;total_waste:number; wave_name?:string;wave_detail?:string;portion_count?:number;
  ticket?:ServiceTicket;supply?:Supply[];sent?:Delivery[];deliveries?:Delivery[];my_plate?:string[];results?:Result[];
};

const palette = ["#d97e56","#55a18a","#d9ad60","#8a88bc","#e0a4b4","#4da0c4","#a9bc79","#bc834e"];
const faceColors = ["#f8be7b","#efd7b5","#f3be8e","#e3c5a5","#f3ddd5","#f7cfae","#d5edbc","#e4c69c"];
function IngredientIcon({ingredient, className=""}:{ingredient:Ingredient;className?:string}) {
  let art:React.ReactNode;
  switch (ingredient) {
    case "tomato": art=<><path fill="#d43d38" stroke="#a02e39" strokeWidth="2" d="M9 32C9 17 20 11 29 16c11-6 26 1 26 16 0 15-10 23-23 23S9 46 9 32Z"/><path fill="#f6a18b" d="M17 25c2-5 6-6 8-5 1 4-2 9-5 11-3 1-5-2-3-6Z"/><path fill="#4f9468" d="m31 18-12-7 10 1 4-9 3 9 12-4-10 10 5 6-11-5-8 6Z"/></>;break;
    case "cheese": art=<><path fill="#ffde76" stroke="#c98d3e" strokeWidth="2" d="m7 30 35-17 14 15-2 23H7Z"/><path fill="#eeb749" d="M7 30h49l-2 21H7Z"/><circle cx="42" cy="37" r="5" fill="#cd913b"/><circle cx="18" cy="45" r="4" fill="#c98d3e"/><ellipse cx="33" cy="23" rx="4" ry="2.8" fill="#cf9c48"/></>;break;
    case "bread": art=<><path fill="#c9834c" stroke="#985f39" strokeWidth="2.5" d="M12 53V29C1 25 5 9 16 8c6-6 15-5 21-2 12-6 23 1 23 12 0 6-3 10-8 12v23Z"/><path fill="#f0d0a1" d="M17 48V24C6 20 12 12 22 12c6-3 10 0 13 1 9-5 17-1 17 6 0 5-5 7-6 7v22Z"/><path stroke="#b17f4f" strokeLinecap="round" strokeWidth="1.8" d="m23 24 3 3m5 6 2 2m5-14 3 2m-2 17 2 2m-18 0 3 2"/></>;break;
    case "egg": art=<><path fill="#f8f0dd" stroke="#d5bba1" strokeWidth="2" d="M22 12c9-16 23-3 30 12 11 20 0 34-20 34S6 43 13 27Z"/><path fill="#ffcf5d" stroke="#e8aa3e" strokeWidth="2" d="M20 38c-1-9 7-14 15-14 9 1 13 6 12 14 0 8-6 12-14 12-8 0-13-4-13-12Z"/><circle cx="30" cy="31" r="3" fill="#ffe8a0"/></>;break;
    case "mushroom": art=<><path fill="#e1c4a7" stroke="#9d7356" strokeWidth="2" d="M26 29 23 49c2 9 17 9 20 0l-4-20Z"/><path fill="#ad6552" stroke="#774a44" strokeWidth="2.4" d="M7 31C6 14 17 5 31 5s26 10 26 26c-8 5-41 5-50 0Z"/><path stroke="#d99682" strokeLinecap="round" strokeWidth="4" d="M15 21c4-7 10-9 16-9"/><path stroke="#b38a6c" strokeLinecap="round" strokeWidth="1.8" d="M23 36l-8-3m25 3 8-3"/></>;break;
    case "rice": art=<><path fill="#faf4de" stroke="#d0c1a8" strokeWidth="2" d="M10 30c-4-10 6-11 8-15 2-6 7-8 13-6 7-4 15 0 16 5 8 0 13 6 7 16Z"/><path stroke="#bfae99" strokeLinecap="round" strokeWidth="1.6" d="m17 21 5-3m7 6 3-4m8-5 4 3M12 27l4 2m31-4 4-4"/><path fill="#7aadd0" stroke="#517c9d" strokeWidth="2" d="M7 30h50c-2 15-10 25-25 25S10 45 7 30Z"/><path stroke="#e2f0ff" strokeWidth="3" strokeLinecap="round" d="M15 37h34"/></>;break;
    case "avocado": art=<><path fill="#60906d" stroke="#3e6659" strokeWidth="2" d="M13 39C11 27 18 22 24 11c5-10 16-9 21 2 5 9 10 15 10 26 0 12-8 19-21 19-11 0-20-6-21-19Z"/><path fill="#d1d88d" d="M18 38c0-8 7-17 10-23 4-7 8-6 12 0 5 9 10 15 10 23 0 10-5 15-16 15-10 0-16-5-16-15Z"/><circle cx="34" cy="39" r="10" fill="#b47c51"/><path stroke="#dcad78" strokeLinecap="round" strokeWidth="2" d="M29 33c5-4 9 0 9 1"/></>;break;
    case "carrot": art=<><path fill="#f59b42" stroke="#c56e36" strokeWidth="2" d="M21 20c3-8 18-11 26-1 4 6-6 32-14 39-3 3-5 0-6-5-3-8-10-24-6-33Z"/><path stroke="#ba6b38" strokeLinecap="round" strokeWidth="2" d="m25 28 6-1m3 11 7-2m-12 10 4-1"/><path fill="#69a16d" stroke="#538562" strokeWidth="1.5" d="m32 17-9-13c-6 0 0 10 6 14L34 2c5-2 9 5 4 15l14-9c4 4-3 9-13 12Z"/></>;break;
    case "spinach": art=<><path fill="#65a970" stroke="#3a7859" strokeWidth="2" d="M33 53C9 52 4 37 10 16c20 1 30 12 23 37Z"/><path fill="#8bc47d" stroke="#3a7859" strokeWidth="1.8" d="M33 53C29 33 36 15 52 5c11 19 6 38-19 48Z"/><path fill="#3d8b5d" stroke="#3a7859" strokeWidth="1.8" d="M32 53C14 32 20 12 31 3c14 18 15 31 1 50Z"/><path stroke="#d0e6aa" strokeWidth="2" strokeLinecap="round" fill="none" d="m31 54-16-29m18 28 13-28m-14 28-1-29"/></>;break;
    case "pepper": art=<><path fill="#d44743" stroke="#a43135" strokeWidth="2" d="M11 28C8 17 20 13 26 17c6-7 13-6 19 0 10-4 17 7 12 17-4 18-11 23-23 23C17 57 14 46 11 28Z"/><path stroke="#f1a087" strokeLinecap="round" strokeWidth="2.5" d="M18 30c-4-5 0-12 3-11m13 9v19"/><path fill="#5f985e" d="M27 19c0-8 3-14 12-14l4 6c-7 1-8 4-7 9Z"/></>;break;
    case "apple": art=<><path fill="#e55855" stroke="#b33d43" strokeWidth="2" d="M9 31c-1-12 14-19 23-12 9-7 25-1 24 12 0 13-8 25-17 25-3-2-9-4-15 0C16 56 9 44 9 31Z"/><path stroke="#7f5140" strokeLinecap="round" strokeWidth="3" d="M32 18V9"/><path fill="#7bab62" d="M34 13c2-9 9-10 17-6-5 7-10 10-17 6Z"/><path stroke="#f9ac98" strokeLinecap="round" strokeWidth="3" d="M16 30c0-6 4-8 6-7"/></>;break;
    case "berry": art=<><path fill="#65a57d" d="M16 17 24 5l10 11 14-7 2 16Z"/><g fill="#aa638e" stroke="#754e83" strokeWidth="1.7"><circle cx="22" cy="24" r="11"/><circle cx="42" cy="24" r="11"/><circle cx="14" cy="39" r="10"/><circle cx="33" cy="39" r="12"/><circle cx="50" cy="39" r="10"/><circle cx="32" cy="51" r="10"/></g><path stroke="#ebc3d9" strokeLinecap="round" strokeWidth="2.4" d="m17 20 3-2m20-1 4 2m-12 13 3-2m-5 17 3-2"/></>;break;
    default: art=<><circle cx="32" cy="32" r="20" fill="#d9b185" stroke="#865e51" strokeWidth="2"/><path stroke="#805e51" d="M23 32h18" strokeWidth="3" strokeLinecap="round"/></>;
  }
  return <svg aria-hidden="true" viewBox="0 0 64 64" className={className}>{art}</svg>;
}

function Chef({index,ready=false}:{index:number;ready?:boolean}) {
  const color=palette[index%palette.length],face=faceColors[index%faceColors.length];
  return <svg className={ready?"rs-chef rs-chef-happy":"rs-chef"} viewBox="0 0 106 113" aria-hidden="true">
    <ellipse cx="53" cy="103" rx="39" ry="7" fill="#241f28" opacity=".35"/>
    <path fill={color} stroke="#44383f" strokeWidth="2.4" d="M17 97V82q3-20 20-22h32q17 2 20 22v15Z"/>
    <path fill="#fff3d8" d="M39 61h28l8 36H31Z"/>
    <path stroke="#cdbb9d" strokeWidth="2" d="M31 97h44M40 80h26"/>
    <path fill={face} stroke="#44383f" strokeWidth="2.5" d={index%3===0?"M21 35 16 8 37 22 69 22 90 8 84 35Q91 63 67 70H39Q15 63 21 35Z":index%3===1?"M25 33q-12-2-10-15 0-9 10-9 12-1 16 16h24q4-17 16-16 10 0 10 9 2 13-10 15 12 20-4 32-10 8-24 8-15 0-24-8-16-12-4-32Z":"M18 41q0-24 20-25h30q20 1 20 25v13q-4 19-22 20H40Q22 73 18 54Z"}/>
    <path fill="#fff4dd" opacity=".85" d="M29 52Q53 44 77 52 70 70 53 69T29 52Z"/>
    <g fill="#44383f"><ellipse cx="40" cy="43" rx="3.5" ry="5.5"/><ellipse cx="66" cy="43" rx="3.5" ry="5.5"/><path d="m49 52 4 5 4-5Z"/></g>
    <path stroke="#44383f" strokeWidth="2" strokeLinecap="round" fill="none" d={ready?"M45 60q8 10 16 0":"M47 61q6 4 12 0"}/>
    <ellipse fill="#e9a3a7" opacity=".6" cx="29" cy="52" rx="5" ry="2.5"/><ellipse fill="#e9a3a7" opacity=".6" cx="77" cy="52" rx="5" ry="2.5"/>
    <path stroke="#b7a28b" strokeWidth="1.8" fill="#fff9e9" d="M35 31v-7c-7-5-8-12-3-16 5-5 13-4 17 1 6-9 16-7 20 0 8-1 15 7 9 14l-5 3v5Z"/><path stroke="#d2c2a5" strokeWidth="1.5" d="M35 26h38"/>
    <circle cx="53" cy="74" r="5" fill="#ebc17a" stroke="#b58a55" strokeWidth="1.4"/>
    <path fill={face} stroke="#44383f" strokeWidth="2" d="M20 84q-3 0-3 5 0 7 10 7h8v-7h-9Q25 84 20 84ZM86 84q3 0 3 5 0 7-10 7h-8v-7h9Q81 84 86 84Z"/>
  </svg>;
}

export default function RoomService(props:PartyModeProps) {
  const data=props.state.data as unknown as ServiceData;
  return <ServiceRound key={`${props.state.round}:${data.stage}`} {...props} data={data}/>;
}

function ServiceRound({state,username,onAction,timeRemaining,data}:PartyModeProps&{data:ServiceData}) {
  const {settings,matchesKey,keyFor}=useArcadeControls();
  const isPlaying=state.phase==="playing";
  const playerIndex=(data.players??[]).indexOf(username);
  const member=playerIndex>=0;
  const locked=state.locked.includes(username);
  const [assign,setAssign]=useState<Record<string,string>>(()=>Object.fromEntries((data.sent??[]).map(item=>[item.id,String((data.players??[]).indexOf(item.to))])));
  const [plated,setPlated]=useState<string[]>(data.my_plate??[]);
  const [confirmIncomplete,setConfirmIncomplete]=useState(false);
  const [confirmShortTray,setConfirmShortTray]=useState(false);
  const [pending,setPending]=useState(false);
  const pendingRef=useRef(false);const pendingTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const routeTrigger=useRef<Record<string,HTMLButtonElement|null>>({});
  useEffect(()=>()=>{if(pendingTimer.current)clearTimeout(pendingTimer.current)},[]);
  const [routeOpen,setRouteOpen]=useState<string|null>(null);
  const [boardOpen,setBoardOpen]=useState(()=>typeof window!=="undefined"&&!window.matchMedia?.("(max-width: 640px), (orientation: landscape) and (max-height: 620px)").matches);
  useEffect(()=>{
    const mq=window.matchMedia?.("(max-width: 640px), (orientation: landscape) and (max-height: 620px)");
    const resize=(event:MediaQueryListEvent)=>setBoardOpen(!event.matches);
    mq?.addEventListener?.("change",resize);
    return()=>mq?.removeEventListener?.("change",resize);
  },[]);
  const authoritativeAssign=locked&&data.sent!==undefined?Object.fromEntries(data.sent.map(item=>[item.id,String((data.players??[]).indexOf(item.to))])):assign;
  const authoritativePlate=locked&&data.my_plate!==undefined?data.my_plate:plated;
  const dispatchCount=Object.values(authoritativeAssign).filter(v=>v!=="").length;
  const selected=(data.deliveries??[]).filter(item=>authoritativePlate.includes(item.id));
  const recipe=data.ticket?.recipe??[];
  const portions=data.portion_count??(recipe.length||2);
  const portionWord=portions===3?"three":"two";
  const totalOrders=data.players?.length??0;
  const correct=data.results?.filter(r=>r.correct).length??0;
  const stageTitle=data.stage==="dispatch"?"Prep & pass":data.stage==="plate"?"Plate the order":"Service results";
  const canAct=member&&isPlaying&&!locked&&!pending;
  const called=(ingredient:string)=>data.calls?.some(c=>c.player===username&&c.ingredient===ingredient)??false;
  const covered=(player:string,ingredient:string)=>data.coverage?.find(c=>c.player===player&&c.ingredient===ingredient)?.covered??0;
  const missing=recipe.filter(ingredient=>!selected.some(item=>item.ingredient===ingredient));
  const extra=selected.filter((item,i)=>!recipe.includes(item.ingredient)||selected.slice(0,i).some(prior=>prior.ingredient===item.ingredient));
  const plateExact=missing.length===0&&extra.length===0&&selected.length===portions;
  function sendOnce(action:Parameters<typeof onAction>[0]){
    if(pendingRef.current)return;pendingRef.current=true;setPending(true);onAction(action);
    pendingTimer.current=setTimeout(()=>{pendingRef.current=false;setPending(false)},1600);
  }
  function submitDispatch(){
    if(!canAct||dispatchCount>portions)return;
    if(dispatchCount<portions&&!confirmShortTray){setConfirmShortTray(true);return;}
    sendOnce({kind:"dispatch",choices:Object.entries(assign).filter(([,to])=>to!=="").map(([id,to])=>`${id}:${to}`)});
  }
  function submitPlate(){
    if(!canAct||plated.length>portions)return;
    if(!plateExact&&!confirmIncomplete){setConfirmIncomplete(true);return;}
    sendOnce({kind:"plate",choices:plated});
  }
  useEffect(()=>{
    const keydown=(e:KeyboardEvent)=>{
      const t=e.target as HTMLElement|null;
      if(e.key==="Escape"&&routeOpen){e.preventDefault();setRouteOpen(null);routeTrigger.current[routeOpen]?.focus();return;}
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||t?.closest("input,textarea,select,button,[contenteditable=true],[role=dialog]"))return;
      if(!canAct||!matchesKey("confirm",e.code))return;
      if(data.stage==="dispatch"){e.preventDefault();submitDispatch();}
      if(data.stage==="plate"){e.preventDefault();submitPlate();}
    };
    window.addEventListener("keydown",keydown);return()=>window.removeEventListener("keydown",keydown);
  },[matchesKey,canAct,data.stage,dispatchCount,assign,plated,confirmIncomplete,confirmShortTray,onAction,portions,plateExact,routeOpen]);
  return <section className={`rs-stage bw-party-stage ${settings.reducedMotion?"rs-reduced":""}`} style={{"--rs-touch":settings.touchScale} as CSSProperties} data-party="room-service" data-stage={data.stage} data-portions={portions} aria-label="Room Service game">
    <header className="rs-hud">
      <div className="rs-title"><div className="rs-icon"><CookingPot size={23}/></div><div><p className="rs-kicker">Little Bri Café</p><h2>Room Service</h2></div></div>
      <div className="rs-status"><span><Clock3 size={14}/>{isPlaying?Math.max(0,timeRemaining)+"s":"Reveal"}</span><span><UtensilsCrossed size={15}/>{data.total_correct??0} served</span><span><ChefHat size={15}/>Wave {state.round}/{state.total}</span></div>
    </header>
    <div className="rs-scene">
      <div className="rs-scene-shade"></div>
      <div className="rs-stage-note"><span className="rs-kicker">{data.wave_name??"Kitchen"} · {stageTitle}</span><strong>{data.stage==="dispatch"?"Order up!":data.stage==="plate"?"Service, please!":correct===totalOrders?"Perfect service!":"Another busy rush!"}</strong><span>{isPlaying?data.stage==="dispatch"?`Call your ticket. Send ${portionWord} portions.`:"Build your guest’s exact plate.":`${correct}/${totalOrders} plates served correctly`}</span></div>
      <div className="rs-crew" aria-label="Kitchen stations">
        {(data.players??[]).map((p,i)=><div className="rs-station" key={p} data-own={p===username}>
          <Chef index={i} ready={state.locked.includes(p)||(!isPlaying&&data.results?.find(r=>r.player===p)?.correct)}/>
          <div className="rs-station-label"><span className="rs-station-name">{data.stations?.[i]??"Chef"}</span><span className="rs-player">{p===username?"You":p}</span>{isPlaying&&state.locked.includes(p)&&<Check size={11} aria-label="Ready"/>}</div>
        </div>)}
      </div>
    </div>
    <div className="rs-flow" aria-label="Service stages">
      {["dispatch","plate","results"].map((step,i)=><div key={step} className={data.stage===step?"rs-flow-current":""}><span>{i+1}</span>{["Prep & pass","Plate","Results"][i]}</div>)}
    </div>
    {data.wave_detail&&<div className="rs-wave-brief"><strong>{data.wave_name}</strong><span>{data.wave_detail}</span></div>}

    {isPlaying&&data.ticket&&<div className="rs-ticket">
      <div><span className="rs-kicker">Your guest · {data.ticket.station}</span><h3>{data.ticket.dish??data.ticket.guest}</h3><p>{data.ticket.dish?data.ticket.guest+" · ":""}Needs exactly {portionWord} ingredients.</p>{data.stage==="dispatch"&&<button type="button" className="rs-call-all" disabled={!canAct||recipe.every(called)} onClick={()=>onAction({kind:"call_all"})}>{recipe.every(called)?<><Check size={14}/> Ticket called</>:<><Bell size={14}/> Call whole ticket</>}</button>}</div>
      <div className="rs-recipe">{recipe.map(ingredient=>{
        const isCalled=called(ingredient);
        return <div className="rs-recipe-item" key={ingredient}><IngredientIcon ingredient={ingredient}/><strong>{ingredient}</strong>{data.stage==="dispatch"&&<button type="button" aria-label={`${isCalled?"Called":"Call"} ${ingredient}`} disabled={!canAct||isCalled} onClick={()=>onAction({kind:"call",choice:ingredient})}><Bell size={12}/>{isCalled?"Called":"Call"}</button>}</div>;
      })}</div>
    </div>}

    {data.stage==="dispatch"&&isPlaying&&<div className="rs-prep">
      <details className="rs-panel rs-board" open={boardOpen} onToggle={e=>setBoardOpen(e.currentTarget.open)}>
        <summary className="rs-board-summary"><span><span className="rs-kicker">Crew communication</span><strong>Order board</strong></span><span className="rs-board-meta"><span>{data.calls?.length??0}/{totalOrders*portions} called</span><ChevronDown size={17}/></span></summary>
        <div className="rs-board-content"><p className="rs-board-copy">Called ingredients tell teammates what each station needs. Covered calls already have a portion on a sent tray.</p>
        {(data.players??[]).map((p,i)=><div className="rs-call-row" key={p}><div><strong>{p===username?"Your ticket":p}</strong><small>{data.stations?.[i]}</small></div><div className="rs-call-items">{(data.calls??[]).filter(c=>c.player===p).map(c=><span className="rs-call-chip" data-covered={covered(p,c.ingredient)>0} key={c.ingredient}><IngredientIcon ingredient={c.ingredient}/>{c.ingredient}{covered(p,c.ingredient)>0&&<><Check size={12}/><span className="rs-sr-only">covered</span></>}</span>)}{!(data.calls??[]).some(c=>c.player===p)&&<span className="rs-unheard">No call yet</span>}</div></div>)}</div>
      </details>
      <div className="rs-panel rs-pantry">
        <div className="rs-panel-head"><span className="rs-kicker">Your pantry</span><h3>Send ingredients <span className="rs-badge">{dispatchCount}/{portions}</span></h3><p>Direct up to {portionWord} portions to the stations that called for them. Sending fewer is allowed if other trays already cover a request.</p></div>
        {member?<><div className="rs-supplies">{(data.supply??[]).map(supply=>{
 const disabled=!canAct||(!authoritativeAssign[supply.id]&&dispatchCount>=portions);
 const requested=(p:string)=>(data.calls??[]).some(c=>c.player===p&&c.ingredient===supply.ingredient);
 const target=authoritativeAssign[supply.id]??"";
 const route=(to:string)=>{setConfirmShortTray(false);setAssign(a=>({...a,[supply.id]:to}));setRouteOpen(null);routeTrigger.current[supply.id]?.focus()};
 return <div className="rs-supply" key={supply.id} data-assigned={!!target}>
 <IngredientIcon ingredient={supply.ingredient}/><div className="rs-supply-controls"><span>{supply.ingredient}</span><select className="rs-native-route" aria-label={`Destination for ${supply.ingredient} ${supply.id}`} disabled={disabled} value={target} onChange={e=>route(e.target.value)}><option value="">Keep in pantry</option>{(data.players??[]).map((p,i)=><option value={String(i)} key={p}>{data.stations?.[i]}{requested(p)?covered(p,supply.ingredient)>0?" · Already covered":" · Requested":""} · {p===username?"Your counter":p}</option>)}</select>
 <button ref={el=>{routeTrigger.current[supply.id]=el}} type="button" className="rs-touch-route" aria-label={`Choose station for ${supply.ingredient} ${supply.id}`} aria-expanded={routeOpen===supply.id} disabled={disabled} onClick={()=>setRouteOpen(v=>v===supply.id?null:supply.id)}><span>{target!==""?data.stations?.[Number(target)]??"Assigned":"Keep in pantry"}</span>{target!==""?<Check size={16}/>:<ChevronDown size={16}/>}</button></div>
 {routeOpen===supply.id&&!disabled&&<div className="rs-route-picker" role="group" aria-label={`Send ${supply.ingredient} to station`}><button type="button" aria-pressed={target===""} onClick={()=>route("")}>Keep here</button>{(data.players??[]).map((p,i)=><button type="button" key={p} aria-pressed={target===String(i)} data-requested={requested(p)} data-covered={covered(p,supply.ingredient)>0} onClick={()=>route(String(i))}><strong>{data.stations?.[i]}</strong><small>{requested(p)?covered(p,supply.ingredient)>0?"Covered · ":"Requested · ":""}{p===username?"Your counter":p}</small></button>)}</div>}</div>
 })}</div>
          <button type="button" className="rs-primary" disabled={!canAct} onClick={submitDispatch}>{locked?<><Check size={19}/> Tray sent</>:pending?<>Sending tray…</>:<><Send size={17}/> {dispatchCount===portions?`Send ${portionWord} portions`:confirmShortTray?`Confirm ${dispatchCount?dispatchCount+"/"+portions+" portions":"empty tray"}`:dispatchCount?`Send ${dispatchCount}/${portions} portions`:"Send empty tray"} <kbd>{formatArcadeKey(keyFor("confirm"))}</kbd></>}</button>
          <small className="rs-hint" aria-live="polite">{locked?"The crew is preparing the remaining trays.":`${state.locked.length}/${totalOrders} chefs sent trays`}</small></>:<p className="rs-hint">You’re watching the chefs coordinate.</p>}
      </div>
    </div>}

    {isPlaying&&data.stage==="plate"&&<div className="rs-prep">
      <div className="rs-panel rs-plate-panel">
        <div className="rs-panel-head"><span className="rs-kicker">Final assembly</span><h3>Make the guest’s plate</h3><p>Tap up to {portionWord} items you received, then serve.</p></div>
        <div className="rs-plate"><div className="rs-plate-inner">{Array.from({length:portions},(_,i)=>i).map(i=><div className="rs-plate-slot" key={i}>{selected[i]?<IngredientIcon ingredient={selected[i].ingredient}/>:<span>+</span>}</div>)}</div></div>
        <div className="rs-plate-caption">{selected.length}/{portions} portions</div>
      </div>
      <div className="rs-panel">
        <div className="rs-panel-head"><span className="rs-kicker">Delivered to your station</span><h3>Incoming portions</h3><p>{data.deliveries?.length??0} items delivered. Extras are counted as waste. You can still serve an imperfect plate.</p></div>
        {member?<><div className="rs-deliveries">{(data.deliveries??[]).map(item=><button type="button" key={item.id} aria-pressed={authoritativePlate.includes(item.id)} disabled={!canAct||(!authoritativePlate.includes(item.id)&&authoritativePlate.length>=portions)} onClick={()=>{setConfirmIncomplete(false);setPlated(v=>v.includes(item.id)?v.filter(x=>x!==item.id):[...v,item.id]);}} className="rs-delivery"><IngredientIcon ingredient={item.ingredient}/><span>{item.ingredient}<small>From {item.from===username?"you":item.from}</small></span>{authoritativePlate.includes(item.id)&&<Check size={17}/>}</button>)}</div>
          {!data.deliveries?.length&&<p className="rs-empty">No deliveries reached your counter. Submit what you have; a new wave is coming.</p>}
          <div className="rs-plate-check" data-exact={plateExact} aria-live="polite">{plateExact?<><Check size={15}/> Exact order ready</>:<><span>{missing.length?`Missing: ${missing.join(", ")}`:"All required ingredients selected"}</span>{extra.length>0&&<span>{`Extra: ${extra.map(x=>x.ingredient).join(", ")}`}</span>}</>}</div>
          <button type="button" className="rs-primary" disabled={!canAct} onClick={submitPlate}>{locked?<><Check size={18}/> Plate served</>:pending?<>Serving plate…</>:<><Bell size={18}/> {confirmIncomplete?"Confirm imperfect plate":"Serve plate"} <kbd>{formatArcadeKey(keyFor("confirm"))}</kbd></>}</button>
          <small className="rs-hint" aria-live="polite">{state.locked.length}/{totalOrders} chefs served</small></>:<p className="rs-hint">Watching the service rush.</p>}
      </div>
    </div>}

    {!isPlaying&&<div className="rs-panel rs-results">
      <div className="rs-result-banner"><Sparkles size={25}/><div><span className="rs-kicker">Wave complete</span><h3>{correct===totalOrders?"A five-star rush!":`${correct} of ${totalOrders} guests served`}</h3><p>{data.total_correct??0} correct plates across the game · {data.total_waste??0} wasted portions</p></div></div>
      <div className="rs-results-grid">{(data.results??[]).map(result=><article key={result.player} className={`rs-result ${result.correct?"rs-result-ok":""}`}><div><strong>{result.player===username?"Your plate":result.player}</strong><small>{result.ticket.guest}{result.ticket.dish?` · ${result.ticket.dish}`:""}</small></div><span className="rs-badge">+{result.points}</span><div className="rs-result-recipe">{result.ticket.recipe.map(i=><IngredientIcon key={i} ingredient={i}/>)}</div><div><b>{result.correct?"Perfect match":"Missed the order"}</b><small>{result.plate.length?result.plate.join(" + "):"Empty plate"} · {result.waste} waste</small></div></article>)}</div>
    </div>}
    {isPlaying&&!member&&<p className="rs-hint">Spectators can see public calls and progress without seeing private orders.</p>}
  </section>;
}
export { RoomService };
